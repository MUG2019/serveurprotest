/**
 * Routes de gestion des dépenses et catégories de dépenses
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, { authenticate, authorize }) {

  // Récupérer les statistiques de dépenses
  router.get('/stats', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start, end } = req.query;
      const stats = db.getExpenseStatsByCategory(
        start ? parseInt(start) : 0,
        end ? parseInt(end) : Date.now()
      );
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur stats dépenses:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer toutes les dépenses
  router.get('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const { limit = 100, start, end } = req.query;
      let expenses;
      if (start && end) {
        expenses = db.getExpensesByPeriod(parseInt(start), parseInt(end));
      } else {
        expenses = db.getAllExpenses(parseInt(limit));
      }
      res.json({ success: true, data: expenses });
    } catch (error) {
      console.error('Erreur dépenses:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une dépense
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const expense = db.createExpense(req.body);
      res.status(201).json({ success: true, data: expense });
    } catch (error) {
      console.error('Erreur création dépense:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une dépense
  router.put('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const expense = db.updateExpense(req.params.id, req.body);
      if (!expense) {
        return res.status(404).json({ success: false, error: 'Dépense introuvable' });
      }
      res.json({ success: true, data: expense });
    } catch (error) {
      console.error('Erreur mise à jour dépense:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer une dépense
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      db.deleteExpense(req.params.id);
      res.json({ success: true, message: 'Dépense supprimée' });
    } catch (error) {
      console.error('Erreur suppression dépense:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
