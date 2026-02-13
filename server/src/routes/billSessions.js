/**
 * Routes de gestion des sessions de facturation (additions)
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io) {

  // Récupérer toutes les sessions ouvertes
  router.get('/open', (req, res) => {
    try {
      const sessions = db.getAllOpenBillSessions();
      res.json({ success: true, data: sessions });
    } catch (error) {
      console.error('Erreur lors de la récupération des sessions:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une session par table
  router.get('/table/:tableName', (req, res) => {
    try {
      const session = db.getOpenBillSessionByTable(req.params.tableName);
      res.json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur lors de la récupération de la session:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une session par ID (avec paiements)
  router.get('/:id', (req, res) => {
    try {
      const session = db.getBillSessionById(req.params.id);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Session introuvable' });
      }

      // Récupérer les paiements de la table bill_session_payments
      let payments = db.getBillSessionPayments(req.params.id);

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
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une session
  router.post('/', (req, res) => {
    try {
      const session = db.createBillSession(req.body);
      io.emit('bill_session_created', session);

      // Mettre à jour le statut de la table
      if (session.table_name) {
        const table = db.updateTableStatus(session.table_name, 'occupied');
        io.emit('table_updated', table);
      }

      res.status(201).json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur lors de la création de la session:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Fermer une session (en attente de paiement)
  router.patch('/:id/close', (req, res) => {
    try {
      const session = db.closeBillSession(req.params.id);
      io.emit('bill_session_closed', session);

      // Mettre à jour le statut de la table
      if (session.table_name) {
        const table = db.updateTableStatus(session.table_name, 'waiting_payment');
        io.emit('table_updated', table);
      }

      res.json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur lors de la fermeture de la session:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Payer une session
  router.patch('/:id/pay', (req, res) => {
    try {
      const { paid_amount, paidAmount, payment_method_id, paymentMethodId } = req.body;
      const amount = paid_amount || paidAmount;
      const methodId = payment_method_id || paymentMethodId;
      const session = db.payBillSession(req.params.id, amount, methodId);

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
        });
      } catch (e) {
        console.error('Erreur mouvement caisse:', e);
      }

      // Audit log
      try {
        const paymentMethod = methodId ? db.getPaymentMethodById(methodId) : null;
        db.createAuditLog({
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
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Ajouter un paiement partiel
  router.post('/:id/payments', (req, res) => {
    try {
      const { amount, payment_method_id, paymentMethodId, created_by, createdBy } = req.body;
      const methodId = payment_method_id || paymentMethodId;
      const userId = created_by || createdBy || null;
      const session = db.addPaymentToBillSession(req.params.id, amount, methodId, userId);

      // Enregistrer le mouvement de caisse (revenu partiel)
      try {
        const currentBalance = db.getCurrentCashBalance();
        const newBalance = currentBalance + amount;
        const paymentMethod = methodId ? db.getPaymentMethodById(methodId) : null;
        db.createCashMovement({
          type: 'sale',
          amount: amount,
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
            amount: amount,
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
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les paiements d'une session
  router.get('/:id/payments', (req, res) => {
    try {
      const payments = db.getBillSessionPayments(req.params.id);
      res.json({ success: true, data: payments });
    } catch (error) {
      console.error('Erreur lors de la récupération des paiements:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Diviser une addition
  router.post('/:id/split', (req, res) => {
    try {
      const { splitType, parts, orderIds } = req.body;
      const result = db.splitBillSession(req.params.id, splitType, parts, orderIds);
      res.json({ success: true, data: result });
    } catch (error) {
      console.error('Erreur lors de la division de l\'addition:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
