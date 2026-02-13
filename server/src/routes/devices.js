/**
 * Routes de gestion des appareils connectés
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer tous les appareils connectés
  router.get('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const devices = db.getAllConnectedDevices();
      res.json({ success: true, data: devices });
    } catch (error) {
      console.error('Erreur appareils:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour le type d'un appareil
  router.put('/:id/type', authenticate, authorize('admin'), (req, res) => {
    try {
      const { type } = req.body;
      const device = db.updateConnectedDevice(req.params.id, { device_type: type });
      if (!device) {
        return res.status(404).json({ success: false, error: 'Appareil introuvable' });
      }
      res.json({ success: true, data: device });
    } catch (error) {
      console.error('Erreur mise à jour appareil:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer un appareil
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deleteConnectedDevice(req.params.id);
      res.json({ success: true, message: 'Appareil supprimé' });
    } catch (error) {
      console.error('Erreur suppression appareil:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
