/**
 * Routes de gestion des sessions de facturation (additions) - SECURISEES
 * Routes sensibles nécessitant une authentification
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate, authorize } = {}) {

  // Middleware optionnel pour l'authentification (certaines routes peuvent être publiques)
  const optionalAuth = authenticate ? (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authenticate(req, res, next);
    }
    next();
  } : (req, res, next) => next();

  // Middleware de validation du nom de table
  const validateTableName = (req, res, next) => {
    const tableName = req.params.tableName || req.body.table_name;
    if (tableName) {
      // Sanitization: supprimer les caractères dangereux
      const sanitized = String(tableName).replace(/[<>'"`;\\]/g, '').trim();
      if (sanitized.length === 0 || sanitized.length > 50) {
        return res.status(400).json({ success: false, error: 'Nom de table invalide' });
      }
      req.sanitizedTableName = sanitized;
    }
    next();
  };

  // Récupérer toutes les sessions ouvertes - AUTHENTIFIE (données sensibles)
  router.get('/open', authenticate || optionalAuth, (req, res) => {
    try {
      const sessions = db.getAllOpenBillSessions();
      res.json({ success: true, data: sessions });
    } catch (error) {
      console.error('Erreur lors de la récupération des sessions:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Récupérer une session par table - AUTHENTIFIE
  router.get('/table/:tableName', authenticate || optionalAuth, validateTableName, (req, res) => {
    try {
      const tableName = req.sanitizedTableName || req.params.tableName;
      const session = db.getOpenBillSessionByTable(tableName);
      res.json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur lors de la récupération de la session:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Récupérer une session par ID (avec paiements) - AUTHENTIFIE
  router.get('/:id', authenticate || optionalAuth, (req, res) => {
    try {
      // Validation de l'ID
      const sessionId = req.params.id;
      if (!sessionId || sessionId.length > 100) {
        return res.status(400).json({ success: false, error: 'ID de session invalide' });
      }

      const session = db.getBillSessionById(sessionId);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Session introuvable' });
      }

      // Récupérer les paiements de la table bill_session_payments
      let payments = db.getBillSessionPayments(sessionId);

      // Si pas de paiements dans la table mais la session a un payment_method_name (paiement unique)
      if (payments.length === 0 && session.payment_method_name && session.paid_amount > 0) {
        payments = [{
          id: 'single_payment',
          bill_session_id: session.id,
          payment_method_id: session.payment_method_id,
          payment_method_name: session.payment_method_name,
          amount: session.paid_amount,
          created_at: session.paid_at || session.updated_at,
        }];
      }

      res.json({ success: true, data: { ...session, payments } });
    } catch (error) {
      console.error('Erreur lors de la récupération de la session:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Créer une session - AUTHENTIFIE
  router.post('/', authenticate || optionalAuth, validateTableName, (req, res) => {
    try {
      // Validation des données
      const { table_name, server_name, customers_count } = req.body;

      if (!table_name) {
        return res.status(400).json({ success: false, error: 'Nom de table requis' });
      }

      const sessionData = {
        table_name: req.sanitizedTableName || table_name,
        server_name: server_name ? String(server_name).substring(0, 100) : null,
        customers_count: Math.min(Math.max(parseInt(customers_count) || 1, 1), 100)
      };

      const session = db.createBillSession(sessionData);
      io.emit('bill_session_created', session);

      // Mettre à jour le statut de la table
      if (session.table_name) {
        const table = db.updateTableStatus(session.table_name, 'occupied');
        io.emit('table_updated', table);
      }

      res.status(201).json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur lors de la création de la session:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Fermer une session (en attente de paiement) - AUTHENTIFIE
  router.patch('/:id/close', authenticate || optionalAuth, (req, res) => {
    try {
      const session = db.closeBillSession(req.params.id);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Session introuvable' });
      }

      io.emit('bill_session_closed', session);

      // Mettre à jour le statut de la table
      if (session.table_name) {
        const table = db.updateTableStatus(session.table_name, 'waiting_payment');
        io.emit('table_updated', table);
      }

      res.json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur lors de la fermeture de la session:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Payer une session - AUTHENTIFIE (opération sensible)
  router.patch('/:id/pay', authenticate || optionalAuth, (req, res) => {
    try {
      const { paid_amount, paidAmount, payment_method_id, paymentMethodId } = req.body;
      const amount = parseFloat(paid_amount || paidAmount);
      const methodId = payment_method_id || paymentMethodId;

      // Validation
      if (amount !== undefined && (isNaN(amount) || amount < 0)) {
        return res.status(400).json({ success: false, error: 'Montant invalide' });
      }

      const session = db.payBillSession(req.params.id, amount, methodId);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Session introuvable' });
      }

      const paidAmount2 = amount || session.total_amount;

      // Enregistrer le mouvement de caisse (revenu)
      try {
        const currentBalance = db.getCurrentCashBalance();
        const newBalance = currentBalance + paidAmount2;
        const paymentMethod = methodId ? db.getPaymentMethodById(methodId) : null;
        db.createCashMovement({
          type: 'sale',
          amount: paidAmount2,
          balance: newBalance,
          notes: `Paiement table ${session.table_name || 'N/A'} - ${paymentMethod?.name || 'Espèces'}`,
          order_id: null,
          created_by: req.user?.id || null
        });
      } catch (e) {
        console.error('Erreur mouvement caisse:', e);
      }

      // Audit log
      try {
        const paymentMethod = methodId ? db.getPaymentMethodById(methodId) : null;
        db.createAuditLog({
          user_id: req.user?.id,
          action: 'payment_received',
          entity_type: 'bill_session',
          entity_id: session.id,
          new_value: {
            table_name: session.table_name,
            amount: paidAmount2,
            payment_method: paymentMethod?.name || 'Non spécifié',
            total_amount: session.total_amount
          },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      io.emit('bill_session_paid', session);

      // Libérer la table
      if (session.table_name) {
        const table = db.updateTableStatus(session.table_name, 'free');
        io.emit('table_updated', table);
      }

      res.json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur lors du paiement de la session:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Ajouter un paiement partiel - AUTHENTIFIE
  router.post('/:id/payments', authenticate || optionalAuth, (req, res) => {
    try {
      const { amount, payment_method_id, paymentMethodId, created_by, createdBy } = req.body;

      // Validation du montant
      const amountNum = parseFloat(amount);
      if (isNaN(amountNum) || amountNum <= 0) {
        return res.status(400).json({ success: false, error: 'Montant invalide' });
      }

      const methodId = payment_method_id || paymentMethodId;
      const userId = req.user?.id || created_by || createdBy || null;

      const session = db.addPaymentToBillSession(req.params.id, amountNum, methodId, userId);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Session introuvable' });
      }

      // Enregistrer le mouvement de caisse (revenu partiel)
      try {
        const currentBalance = db.getCurrentCashBalance();
        const newBalance = currentBalance + amountNum;
        const paymentMethod = methodId ? db.getPaymentMethodById(methodId) : null;
        db.createCashMovement({
          type: 'sale',
          amount: amountNum,
          balance: newBalance,
          notes: `Paiement partiel table ${session.table_name || 'N/A'} - ${paymentMethod?.name || 'Espèces'}`,
          created_by: userId,
        });
      } catch (e) {
        console.error('Erreur mouvement caisse partiel:', e);
      }

      // Audit log
      try {
        const paymentMethod = methodId ? db.getPaymentMethodById(methodId) : null;
        db.createAuditLog({
          user_id: userId,
          action: 'partial_payment',
          entity_type: 'bill_session',
          entity_id: session.id,
          new_value: {
            table_name: session.table_name,
            amount: amountNum,
            payment_method: paymentMethod?.name || 'Non spécifié',
            paid_amount: session.paid_amount,
            remaining: session.total_amount - session.paid_amount
          },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      io.emit('bill_session_updated', session);

      // Si le paiement partiel a complété la facture, libérer la table
      if (session.status === 'paid' && session.table_name) {
        const table = db.getTableByNumber(session.table_name);
        if (table) {
          io.emit('table_updated', table);
        }
      }

      res.json({ success: true, data: { session } });
    } catch (error) {
      console.error('Erreur lors de l\'ajout du paiement:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Récupérer les paiements d'une session - AUTHENTIFIE
  router.get('/:id/payments', authenticate || optionalAuth, (req, res) => {
    try {
      const payments = db.getBillSessionPayments(req.params.id);
      res.json({ success: true, data: payments });
    } catch (error) {
      console.error('Erreur lors de la récupération des paiements:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Diviser une addition - AUTHENTIFIE
  router.post('/:id/split', authenticate || optionalAuth, (req, res) => {
    try {
      const { splitType, parts, orderIds } = req.body;

      // Validation
      const validSplitTypes = ['equal', 'by_item', 'custom'];
      if (!validSplitTypes.includes(splitType)) {
        return res.status(400).json({ success: false, error: 'Type de division invalide' });
      }

      const result = db.splitBillSession(req.params.id, splitType, parts, orderIds);
      res.json({ success: true, data: result });
    } catch (error) {
      console.error('Erreur lors de la division de l\'addition:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  return router;
};
