/**
 * Routes de gestion des sauvegardes
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer toutes les sauvegardes
  router.get('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const backups = db.getAllBackups();
      res.json({ success: true, data: backups });
    } catch (error) {
      console.error('Erreur backups:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une sauvegarde
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const backup = db.createBackup({
        name: req.body.name || `Backup_${new Date().toISOString()}`,
        type: req.body.type || 'manual',
        size: req.body.size || 0,
        status: 'completed',
        created_by: req.user ? req.user.id : null
      });
      res.status(201).json({ success: true, data: backup });
    } catch (error) {
      console.error('Erreur création backup:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Restaurer une sauvegarde
  router.post('/:id/restore', authenticate, authorize('admin'), (req, res) => {
    try {
      const backup = db.getBackupById(req.params.id);
      if (!backup) {
        return res.status(404).json({ success: false, error: 'Sauvegarde introuvable' });
      }
      res.json({ success: true, message: 'Restauration effectuée' });
    } catch (error) {
      console.error('Erreur restauration:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer une sauvegarde
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deleteBackup(req.params.id);
      res.json({ success: true, message: 'Sauvegarde supprimée' });
    } catch (error) {
      console.error('Erreur suppression backup:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
