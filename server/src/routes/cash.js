/**
 * Routes de gestion de la caisse - SECURISEES
 * Toutes les routes nécessitent une authentification
 */

const express = require('express');
const router = express.Router();
const { validate, validateQuery, schemas } = require('../middleware/validation');

module.exports = function(db, { authenticate, authorize, sensitiveLimiter }) {

  // ===== TOUTES LES ROUTES NECESSITENT UNE AUTHENTIFICATION =====

  // Récupérer le solde actuel de la caisse (authentifié uniquement)
  router.get('/balance', authenticate, authorize('admin', 'manager', 'cashier'), (req, res) => {
    try {
      const balance = db.getCurrentCashBalance();
      res.json({ success: true, data: { balance } });
    } catch (error) {
      console.error('Erreur lors de la récupération du solde:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Récupérer les mouvements de caisse (authentifié uniquement)
  router.get('/movements', authenticate, authorize('admin', 'manager', 'cashier'), (req, res) => {
    try {
      const { start, end, limit = 100 } = req.query;

      // Validation des paramètres
      const limitNum = Math.min(parseInt(limit) || 100, 500); // Max 500

      let movements;
      if (start && end) {
        const startNum = parseInt(start);
        const endNum = parseInt(end);

        // Validation des dates
        if (isNaN(startNum) || isNaN(endNum) || startNum > endNum) {
          return res.status(400).json({ success: false, error: 'Dates invalides' });
        }

        movements = db.getCashMovementsByPeriod(startNum, endNum);
      } else {
        movements = db.getAllCashMovements(limitNum);
      }

      res.json({ success: true, data: movements });
    } catch (error) {
      console.error('Erreur lors de la récupération des mouvements:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Créer un mouvement de caisse (admin/manager seulement, rate limité)
  router.post('/movements', sensitiveLimiter, authenticate, authorize('admin', 'manager'), (req, res) => {
    try {
      const currentBalance = db.getCurrentCashBalance();
      const { type, amount, notes } = req.body;

      // Validation du type
      const validTypes = ['deposit', 'withdrawal', 'sale', 'expense', 'opening', 'closing'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({
          success: false,
          error: 'Type de mouvement invalide',
          validTypes
        });
      }

      // Validation du montant
      const amountNum = parseFloat(amount);
      if (isNaN(amountNum) || amountNum <= 0) {
        return res.status(400).json({ success: false, error: 'Montant invalide' });
      }

      let newBalance = currentBalance;
      if (type === 'deposit' || type === 'opening' || type === 'sale') {
        newBalance += amountNum;
      } else if (type === 'withdrawal' || type === 'expense' || type === 'closing') {
        // Vérifier le solde suffisant pour les retraits
        if (newBalance < amountNum) {
          return res.status(400).json({
            success: false,
            error: `Solde insuffisant. Solde actuel: ${currentBalance.toLocaleString()} GNF`
          });
        }
        newBalance -= amountNum;
      }

      const movement = db.createCashMovement({
        type,
        amount: amountNum,
        balance: newBalance,
        notes: notes ? String(notes).substring(0, 500) : null, // Limiter la taille des notes
        created_by: req.user.id // Utiliser l'ID de l'utilisateur authentifié
      });

      // Log d'audit
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'cash_movement',
          entity_type: 'cash',
          entity_id: movement.id,
          new_value: { type, amount: amountNum, balance: newBalance },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      res.status(201).json({ success: true, data: movement });
    } catch (error) {
      console.error('Erreur lors de la création du mouvement:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  // Transférer de la caisse admin vers la caisse stock (admin seulement)
  router.post('/transfer-to-stock', sensitiveLimiter, authenticate, authorize('admin'), (req, res) => {
    try {
      const { amount, notes } = req.body;

      // Validation du montant
      const amountNum = parseFloat(amount);
      if (isNaN(amountNum) || amountNum <= 0) {
        return res.status(400).json({ success: false, error: 'Montant invalide' });
      }

      const currentBalance = db.getCurrentCashBalance();
      if (currentBalance < amountNum) {
        return res.status(400).json({
          success: false,
          error: `Solde insuffisant. Solde actuel: ${currentBalance.toLocaleString()} GNF`
        });
      }

      // 1. Retrait de la caisse admin
      const newAdminBalance = currentBalance - amountNum;
      const adminMovement = db.createCashMovement({
        type: 'withdrawal',
        amount: amountNum,
        balance: newAdminBalance,
        notes: `Transfert vers caisse stock${notes ? ` - ${notes}` : ''}`,
        created_by: req.user.id // Utiliser l'ID de l'utilisateur authentifié
      });

      // 2. Dépôt dans la caisse stock
      const stockMovement = db.recordStockCashMovement(
        'deposit',
        amountNum,
        `Transfert depuis caisse admin${notes ? ` - ${notes}` : ''}`,
        req.user.id, // Utiliser l'ID de l'utilisateur authentifié
        adminMovement.id
      );

      // Log d'audit
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'cash_transfer',
          entity_type: 'cash',
          entity_id: adminMovement.id,
          new_value: {
            amount: amountNum,
            from: 'admin',
            to: 'stock',
            newAdminBalance
          },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      res.status(201).json({
        success: true,
        data: {
          adminMovement,
          stockMovement,
          amount: amountNum,
          newAdminBalance
        }
      });
    } catch (error) {
      console.error('Erreur lors du transfert:', error);
      res.status(500).json({ success: false, error: 'Erreur serveur' });
    }
  });

  return router;
};
