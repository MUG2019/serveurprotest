/**
 * Routes des logs d'audit et d'activité
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer les logs d'audit
  router.get('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const { limit = 100 } = req.query;
      const logs = db.getAllAuditLogs(parseInt(limit));
      res.json({ success: true, data: logs });
    } catch (error) {
      console.error('Erreur audit logs:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les logs par entité
  router.get('/entity/:type/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const logs = db.getAuditLogsByEntity(req.params.type, req.params.id);
      res.json({ success: true, data: logs });
    } catch (error) {
      console.error('Erreur audit logs par entité:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
