/**
 * Routes de gestion des catégories
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate, authorize }) {

  // Récupérer toutes les catégories
  router.get('/', (req, res) => {
    try {
      const categories = db.getAllCategories();
      res.json({ success: true, data: categories });
    } catch (error) {
      console.error('Erreur lors de la récupération des catégories:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une catégorie (admin seulement)
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const category = db.createCategory(req.body);
      io.emit('category_created', category);
      res.status(201).json({ success: true, data: category });
    } catch (error) {
      console.error('Erreur lors de la création de la catégorie:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une catégorie (admin seulement)
  router.patch('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const category = db.updateCategory(req.params.id, req.body);
      io.emit('category_updated', category);
      res.json({ success: true, data: category });
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la catégorie:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer une catégorie (admin seulement)
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deleteCategory(req.params.id);
      io.emit('category_deleted', { categoryId: req.params.id });
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la suppression de la catégorie:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
