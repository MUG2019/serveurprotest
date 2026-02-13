/**
 * Routes des logs d'activité
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer les logs d'activité
  router.get('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const { limit = 100 } = req.query;
      const logs = db.getAllActivityLogs(parseInt(limit));
      res.json({ success: true, data: logs });
    } catch (error) {
      console.error('Erreur activity logs:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
