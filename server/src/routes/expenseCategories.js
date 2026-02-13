/**
 * Routes de gestion des catégories de dépenses
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer toutes les catégories de dépenses
  router.get('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const categories = db.getAllExpenseCategories();
      res.json({ success: true, data: categories });
    } catch (error) {
      console.error('Erreur catégories dépenses:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une catégorie de dépense
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const category = db.createExpenseCategory(req.body);
      res.status(201).json({ success: true, data: category });
    } catch (error) {
      console.error('Erreur création catégorie:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une catégorie
  router.put('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const category = db.updateExpenseCategory(req.params.id, req.body);
      if (!category) {
        return res.status(404).json({ success: false, error: 'Catégorie introuvable' });
      }
      res.json({ success: true, data: category });
    } catch (error) {
      console.error('Erreur mise à jour catégorie:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer une catégorie
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deleteExpenseCategory(req.params.id);
      res.json({ success: true, message: 'Catégorie supprimée' });
    } catch (error) {
      console.error('Erreur suppression catégorie:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
