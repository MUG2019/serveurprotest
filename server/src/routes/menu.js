/**
 * Routes de gestion du menu
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate, authorize }) {

  // Récupérer tous les articles du menu
  router.get('/', (req, res) => {
    try {
      const items = db.getAllMenuItems();
      res.json({ success: true, data: items });
    } catch (error) {
      console.error('Erreur lors de la récupération du menu:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les articles par catégorie
  router.get('/category/:category', (req, res) => {
    try {
      const items = db.getMenuItemsByCategory(req.params.category);
      res.json({ success: true, data: items });
    } catch (error) {
      console.error('Erreur lors de la récupération des articles:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer un article par ID
  router.get('/:id', (req, res) => {
    try {
      const item = db.getMenuItemById(req.params.id);
      if (!item) {
        return res.status(404).json({ success: false, error: 'Article introuvable' });
      }
      res.json({ success: true, data: item });
    } catch (error) {
      console.error('Erreur lors de la récupération de l\'article:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un article de menu (admin seulement)
  router.post('/', authenticate, authorize('admin'), (req, res) => {
    try {
      const item = db.createMenuItem(req.body);

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'menu_item_created',
          entity_type: 'menu_item',
          entity_id: item.id,
          new_value: { name: item.name, category: item.category, price: item.price },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      io.emit('menu_item_created', item);
      res.status(201).json({ success: true, data: item });
    } catch (error) {
      console.error('Erreur lors de la création de l\'article:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour un article de menu (admin seulement)
  router.patch('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const oldItem = db.getMenuItemById(req.params.id);
      const item = db.updateMenuItem(req.params.id, req.body);

      if (!item) {
        return res.status(404).json({ success: false, error: 'Article introuvable' });
      }

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'menu_item_updated',
          entity_type: 'menu_item',
          entity_id: item.id,
          old_value: { name: oldItem?.name, price: oldItem?.price, available: oldItem?.available },
          new_value: { name: item.name, price: item.price, available: item.available, changed_fields: Object.keys(req.body) },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      io.emit('menu_updated', item);
      res.json({ success: true, data: item });
    } catch (error) {
      console.error('Erreur lors de la mise à jour de l\'article:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer un article de menu (admin seulement)
  router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const itemToDelete = db.getMenuItemById(req.params.id);
      db.deleteMenuItem(req.params.id);

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user.id,
          action: 'menu_item_deleted',
          entity_type: 'menu_item',
          entity_id: req.params.id,
          old_value: { name: itemToDelete?.name, category: itemToDelete?.category, price: itemToDelete?.price },
          ip_address: req.ip
        });
      } catch (e) { /* ignore audit errors */ }

      io.emit('menu_item_deleted', { itemId: req.params.id });
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la suppression de l\'article:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour le stock d'un article (admin ou stock_manager)
  router.patch('/:id/stock', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { quantity } = req.body;
      const item = db.updateStock(req.params.id, quantity);

      if (!item) {
        return res.status(404).json({ success: false, error: 'Article introuvable' });
      }

      io.emit('menu_updated', item);
      res.json({ success: true, data: item });
    } catch (error) {
      console.error('Erreur lors de la mise à jour du stock:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Vérifier le stock d'un article
  router.get('/:id/check-stock', (req, res) => {
    try {
      const quantity = parseInt(req.query.quantity) || 1;
      const result = db.checkStock(req.params.id, quantity);
      res.json({ success: true, data: result });
    } catch (error) {
      console.error('Erreur lors de la vérification du stock:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer le temps de préparation d'un article
  router.get('/:id/prep-time', (req, res) => {
    try {
      const prepTime = db.getPreparationTime(req.params.id);
      res.json({ success: true, data: prepTime });
    } catch (error) {
      console.error('Erreur lors de la récupération du temps de préparation:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les modificateurs d'un article
  router.get('/:menuItemId/modifiers', (req, res) => {
    try {
      const modifiers = db.getMenuItemModifiers(req.params.menuItemId);
      res.json({ success: true, data: modifiers });
    } catch (error) {
      console.error('Erreur lors de la récupération des modificateurs:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Lier un groupe de modificateurs à un article
  router.post('/:menuItemId/modifier-groups/:groupId', authenticate, authorize('admin'), (req, res) => {
    try {
      db.linkModifierGroupToMenuItem(req.params.menuItemId, req.params.groupId);
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la liaison:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Délier un groupe de modificateurs d'un article
  router.delete('/:menuItemId/modifier-groups/:groupId', authenticate, authorize('admin'), (req, res) => {
    try {
      db.unlinkModifierGroupFromMenuItem(req.params.menuItemId, req.params.groupId);
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur lors de la suppression de la liaison:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les ingrédients d'un article
  router.get('/:menuItemId/ingredients', (req, res) => {
    try {
      const ingredients = db.getMenuItemIngredients(req.params.menuItemId);
      res.json({ success: true, data: ingredients });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Lier un ingrédient à un article
  router.post('/:menuItemId/ingredients/:ingredientId', authenticate, authorize('admin'), (req, res) => {
    try {
      const { quantity_used } = req.body;
      db.linkIngredientToMenuItem(req.params.menuItemId, req.params.ingredientId, quantity_used);
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les allergènes d'un article
  router.get('/:menuItemId/allergens', (req, res) => {
    try {
      const allergens = db.getMenuItemAllergens(req.params.menuItemId);
      res.json({ success: true, data: allergens });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Ajouter un allergène à un article
  router.post('/:menuItemId/allergens/:allergenId', authenticate, authorize('admin'), (req, res) => {
    try {
      db.addAllergenToMenuItem(req.params.menuItemId, req.params.allergenId);
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer un allergène d'un article
  router.delete('/:menuItemId/allergens/:allergenId', authenticate, authorize('admin'), (req, res) => {
    try {
      db.removeAllergenFromMenuItem(req.params.menuItemId, req.params.allergenId);
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
