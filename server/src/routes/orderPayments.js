/**
 * Routes de gestion des paiements de commandes
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate }) {

  // Récupérer tous les paiements (avec filtres optionnels)
  router.get('/', authenticate, (req, res) => {
    try {
      const { start, end } = req.query;
      let payments;

      if (start && end) {
        payments = db.getOrderPaymentsByPeriod(parseInt(start), parseInt(end));
      } else {
        payments = db.getAllOrderPayments();
      }

      res.json({ success: true, data: payments || [] });
    } catch (error) {
      console.error('Erreur récupération paiements:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un paiement pour une commande
  router.post('/', authenticate, (req, res) => {
    try {
      const payment = db.createOrderPayment(req.body);
      res.status(201).json({ success: true, data: payment });
    } catch (error) {
      console.error('Erreur paiement commande:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les paiements d'une commande
  router.get('/:orderId', authenticate, (req, res) => {
    try {
      const payments = db.getOrderPayments(req.params.orderId);
      res.json({ success: true, data: payments });
    } catch (error) {
      console.error('Erreur récupération paiements:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
