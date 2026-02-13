/**
 * Routes de gestion des tables
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate, authorize }) {

  // Récupérer toutes les tables
  router.get('/', (req, res) => {
    try {
      const { zone_id } = req.query;
      let tables;

      if (zone_id) {
        tables = db.getTablesByZone(zone_id);
      } else {
        tables = db.getAllTables();
      }

      res.json({ success: true, data: tables });
    } catch (error) {
      console.error('Erreur lors de la récupération des tables:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une table par nom (avec zone)
  router.get('/by-name/:name', (req, res) => {
    try {
      const tableName = decodeURIComponent(req.params.name);
      const table = db.getTableByNameWithZone(tableName);
      if (!table) {
        return res.status(404).json({ success: false, error: 'Table introuvable' });
      }
      res.json({ success: true, data: table });
    } catch (error) {
      console.error('Erreur lors de la récupération de la table:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une table par ID
  router.get('/:id', (req, res) => {
    try {
      const table = db.getTableById(req.params.id);
      if (!table) {
        return res.status(404).json({ success: false, error: 'Table introuvable' });
      }
      res.json({ success: true, data: table });
    } catch (error) {
      console.error('Erreur lors de la récupération de la table:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une table (admin seulement)
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const table = db.createTable(req.body);
      io.emit('table_created', table);
      res.status(201).json({ success: true, data: table });
    } catch (error) {
      console.error('Erreur lors de la création de la table:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une table (admin seulement)
  router.patch('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const table = db.updateTable(req.params.id, req.body);
      if (!table) {
        return res.status(404).json({ success: false, error: 'Table introuvable' });
      }
      io.emit('table_updated', table);
      res.json({ success: true, data: table });
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la table:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour le statut d'une table (serveur, cuisine, admin)
  router.patch('/:id/status', authenticate, authorize('server', 'kitchen', 'admin'), (req, res) => {
    try {
      const { status } = req.body;
      const table = db.updateTableStatus(req.params.id, status);

      io.emit('table_updated', table);
      res.json({ success: true, data: table });
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la table:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer une table (admin seulement)
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deleteTable(req.params.id);
      io.emit('table_deleted', { id: req.params.id });
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la suppression de la table:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Réinitialiser toutes les tables (admin seulement)
  router.post('/reset', authenticate, authorize('admin'), (req, res) => {
    try {
      db.resetAllTables();
      const tables = db.getAllTables();

      io.emit('tables_reset', { tables });
      res.json({ success: true, data: tables });
    } catch (error) {
      console.error('Erreur lors de la réinitialisation des tables:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
