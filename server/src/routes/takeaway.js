/**
 * Routes de gestion des commandes à emporter
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate }) {

  // Récupérer les commandes à emporter actives
  router.get('/', authenticate, (req, res) => {
    try {
      const orders = db.getActiveTakeawayOrders();
      res.json({ success: true, data: orders });
    } catch (error) {
      console.error('Erreur commandes à emporter:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une commande à emporter
  router.post('/', authenticate, (req, res) => {
    try {
      const order = db.createTakeawayOrder(req.body);
      io.emit('takeaway_order_created', order);
      res.status(201).json({ success: true, data: order });
    } catch (error) {
      console.error('Erreur création commande à emporter:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une commande à emporter par ID
  router.get('/:id', authenticate, (req, res) => {
    try {
      const order = db.getTakeawayOrderById(req.params.id);
      if (!order) {
        return res.status(404).json({ success: false, error: 'Commande introuvable' });
      }
      res.json({ success: true, data: order });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une commande à emporter
  router.put('/:id', authenticate, (req, res) => {
    try {
      const order = db.updateTakeawayOrder(req.params.id, req.body);
      if (!order) {
        return res.status(404).json({ success: false, error: 'Commande introuvable' });
      }
      io.emit('takeaway_order_updated', order);
      res.json({ success: true, data: order });
    } catch (error) {
      console.error('Erreur mise à jour commande à emporter:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
