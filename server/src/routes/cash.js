/**
 * Routes de gestion de la caisse
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize, sensitiveLimiter }) {

  // Récupérer le solde actuel de la caisse
  router.get('/balance', (req, res) => {
    try {
      const balance = db.getCurrentCashBalance();
      res.json({ success: true, data: { balance } });
    } catch (error) {
      console.error('Erreur lors de la récupération du solde:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les mouvements de caisse
  router.get('/movements', (req, res) => {
    try {
      const { start, end, limit = 100 } = req.query;

      let movements;
      if (start && end) {
        movements = db.getCashMovementsByPeriod(parseInt(start), parseInt(end));
      } else {
        movements = db.getAllCashMovements(parseInt(limit));
      }

      res.json({ success: true, data: movements });
    } catch (error) {
      console.error('Erreur lors de la récupération des mouvements:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un mouvement de caisse (admin seulement, rate limité)
  router.post('/movements', sensitiveLimiter, authenticate, authorize('admin'), (req, res) => {
    try {
      const currentBalance = db.getCurrentCashBalance();
      const { type, amount, notes, created_by } = req.body;

      let newBalance = currentBalance;
      if (type === 'deposit' || type === 'opening') {
        newBalance += amount;
      } else if (type === 'withdrawal' || type === 'expense') {
        newBalance -= amount;
      }

      const movement = db.createCashMovement({
        type,
        amount,
        balance: newBalance,
        notes,
        created_by
      });

      res.status(201).json({ success: true, data: movement });
    } catch (error) {
      console.error('Erreur lors de la création du mouvement:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Transférer de la caisse admin vers la caisse stock (admin seulement)
  router.post('/transfer-to-stock', sensitiveLimiter, authenticate, authorize('admin'), (req, res) => {
    try {
      const { amount, notes, created_by } = req.body;

      if (!amount || amount <= 0) {
        return res.status(400).json({ success: false, error: 'Montant invalide' });
      }

      const currentBalance = db.getCurrentCashBalance();
      if (currentBalance < amount) {
        return res.status(400).json({
          success: false,
          error: `Solde insuffisant. Solde actuel: ${currentBalance.toLocaleString()} GNF`
        });
      }

      // 1. Retrait de la caisse admin
      const newAdminBalance = currentBalance - amount;
      const adminMovement = db.createCashMovement({
        type: 'withdrawal',
        amount,
        balance: newAdminBalance,
        notes: `Transfert vers caisse stock${notes ? ` - ${notes}` : ''}`,
        created_by
      });

      // 2. Dépôt dans la caisse stock
      const stockMovement = db.recordStockCashMovement(
        'deposit',
        amount,
        `Transfert depuis caisse admin${notes ? ` - ${notes}` : ''}`,
        created_by,
        adminMovement.id
      );

      res.status(201).json({
        success: true,
        data: {
          adminMovement,
          stockMovement,
          amount,
          newAdminBalance
        }
      });
    } catch (error) {
      console.error('Erreur lors du transfert:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
