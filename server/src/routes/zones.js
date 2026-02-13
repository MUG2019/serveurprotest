/**
 * Routes de gestion des zones
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate, authorize }) {

  // Récupérer toutes les zones
  router.get('/', (req, res) => {
    try {
      const zones = db.getAllZones();
      res.json({ success: true, data: zones });
    } catch (error) {
      console.error('Erreur lors de la récupération des zones:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une zone (admin seulement)
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const zone = db.createZone(req.body);
      io.emit('zone_created', zone);
      res.status(201).json({ success: true, data: zone });
    } catch (error) {
      console.error('Erreur lors de la création de la zone:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une zone (admin seulement)
  router.patch('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const zone = db.updateZone(req.params.id, req.body);
      if (!zone) {
        return res.status(404).json({ success: false, error: 'Zone introuvable' });
      }
      io.emit('zone_updated', zone);
      res.json({ success: true, data: zone });
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la zone:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer une zone (admin seulement)
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deleteZone(req.params.id);
      io.emit('zone_deleted', { id: req.params.id });
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la suppression de la zone:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
