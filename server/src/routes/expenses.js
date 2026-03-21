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
      // 1. Créer la dépense
      const expense = db.createExpense(req.body);

      // 2. Créer automatiquement un mouvement de caisse (sortie)
      try {
        const currentBalance = db.getCurrentCashBalance();
        const expenseAmount = parseFloat(expense.amount) || 0;
        const newBalance = currentBalance - expenseAmount;

        // Récupérer le nom de la catégorie pour la note
        let categoryName = 'Dépense';
        if (expense.category_id) {
          const category = db.getExpenseCategoryById(expense.category_id);
          if (category) {
            categoryName = category.name;
          }
        }

        db.createCashMovement({
          type: 'expense',
          amount: expenseAmount,
          balance: newBalance,
          notes: `${categoryName}: ${expense.description || 'Sans description'}`,
          created_by: req.user?.id || expense.created_by,
          expense_id: expense.id
        });
      } catch (cashError) {
        console.error('Erreur création mouvement caisse pour dépense:', cashError);
        // On ne bloque pas la création de la dépense si le mouvement échoue
      }

      res.status(201).json({ success: true, data: expense });
    } catch (error) {
      console.error('Erreur création dépense:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une dépense
  router.put('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      // Récupérer l'ancienne dépense pour comparer le montant
      const oldExpense = db.getExpenseById(req.params.id);
      if (!oldExpense) {
        return res.status(404).json({ success: false, error: 'Dépense introuvable' });
      }

      const expense = db.updateExpense(req.params.id, req.body);
      if (!expense) {
        return res.status(404).json({ success: false, error: 'Dépense introuvable' });
      }

      // Si le montant a changé, ajuster la caisse
      const oldAmount = parseFloat(oldExpense.amount) || 0;
      const newAmount = parseFloat(expense.amount) || 0;
      const difference = newAmount - oldAmount;

      if (difference !== 0) {
        try {
          const currentBalance = db.getCurrentCashBalance();
          // Si newAmount > oldAmount, on retire la différence (difference est positive)
          // Si newAmount < oldAmount, on ajoute la différence (difference est négative, donc on ajoute)
          const newBalance = currentBalance - difference;

          db.createCashMovement({
            type: difference > 0 ? 'expense' : 'deposit',
            amount: Math.abs(difference),
            balance: newBalance,
            notes: `Ajustement dépense: ${expense.description || 'Sans description'}`,
            created_by: req.user?.id || null,
            expense_id: expense.id
          });
        } catch (cashError) {
          console.error('Erreur ajustement mouvement caisse:', cashError);
        }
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
      // Récupérer la dépense avant suppression pour annuler le mouvement de caisse
      const expense = db.getExpenseById(req.params.id);

      if (!expense) {
        return res.status(404).json({ success: false, error: 'Dépense introuvable' });
      }

      // Supprimer la dépense
      db.deleteExpense(req.params.id);

      // Créer un mouvement de caisse inverse (dépôt) pour annuler la sortie
      try {
        const currentBalance = db.getCurrentCashBalance();
        const expenseAmount = parseFloat(expense.amount) || 0;
        const newBalance = currentBalance + expenseAmount;

        db.createCashMovement({
          type: 'deposit',
          amount: expenseAmount,
          balance: newBalance,
          notes: `Annulation dépense: ${expense.description || 'Sans description'}`,
          created_by: req.user?.id || null
        });
      } catch (cashError) {
        console.error('Erreur annulation mouvement caisse:', cashError);
      }

      res.json({ success: true, message: 'Dépense supprimée' });
    } catch (error) {
      console.error('Erreur suppression dépense:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
