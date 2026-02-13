/**
 * Routes de gestion des alertes
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer les alertes non lues
  router.get('/unread', authenticate, (req, res) => {
    try {
      const alerts = db.getUnreadAlerts();
      res.json({ success: true, data: alerts });
    } catch (error) {
      console.error('Erreur alertes non lues:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Marquer toutes les alertes comme lues
  router.put('/read-all', authenticate, (req, res) => {
    try {
      db.markAllAlertsAsRead();
      res.json({ success: true, message: 'Toutes les alertes marquées comme lues' });
    } catch (error) {
      console.error('Erreur marquer toutes lues:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer toutes les alertes
  router.get('/', authenticate, (req, res) => {
    try {
      const { limit = 50 } = req.query;
      const alerts = db.getAllAlerts(parseInt(limit));
      res.json({ success: true, data: alerts });
    } catch (error) {
      console.error('Erreur alertes:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une alerte
  router.post('/', authenticate, (req, res) => {
    try {
      const alert = db.createAlert(req.body);
      res.status(201).json({ success: true, data: alert });
    } catch (error) {
      console.error('Erreur création alerte:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Marquer une alerte comme lue
  router.put('/:id/read', authenticate, (req, res) => {
    try {
      const alert = db.markAlertAsRead(req.params.id);
      res.json({ success: true, data: alert });
    } catch (error) {
      console.error('Erreur marquer alerte lue:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
