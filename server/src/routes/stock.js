/**
 * Routes de gestion du stock et des ingrédients
 */

const express = require('express');
const router = express.Router();

module.exports = function(db, io, { authenticate, authorize }) {

  // Récupérer les articles en rupture de stock
  router.get('/low', (req, res) => {
    try {
      const threshold = parseInt(req.query.threshold) || 5;
      const items = db.getLowStockItems(threshold);
      res.json({ success: true, data: items });
    } catch (error) {
      console.error('Erreur lors de la récupération des articles en rupture:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les ingrédients en stock bas
  router.get('/low-stock', (req, res) => {
    try {
      const items = db.getLowStockIngredients();
      res.json({ success: true, data: items });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les statistiques du stock
  router.get('/stats', (req, res) => {
    try {
      const ingredients = db.getAllIngredients();
      const lowStockItems = db.getLowStockIngredients();

      const totalIngredients = ingredients.length;
      const lowStockCount = lowStockItems.filter(i => i.current_stock > 0).length;
      const outOfStockCount = lowStockItems.filter(i => i.current_stock === 0).length;
      const totalValue = ingredients.reduce((sum, i) => sum + (i.current_stock * (i.cost_per_unit || 0)), 0);

      // Récupérer les mouvements récents
      const recentMovements = db.db.prepare(`
        SELECT im.*, i.name as ingredient_name, i.unit
        FROM ingredient_movements im
        JOIN ingredients i ON im.ingredient_id = i.id
        ORDER BY im.created_at DESC
        LIMIT 10
      `).all();

      res.json({
        success: true,
        data: {
          totalIngredients,
          lowStockCount,
          outOfStockCount,
          totalValue,
          recentMovements,
        }
      });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer tous les ingrédients
  router.get('/ingredients', (req, res) => {
    try {
      const ingredients = db.getAllIngredients();
      res.json({ success: true, data: ingredients });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un nouvel ingrédient (admin ou stock_manager)
  router.post('/ingredients', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const ingredient = db.createIngredient(req.body);
      res.status(201).json({ success: true, data: ingredient });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour un ingrédient (admin ou stock_manager)
  router.put('/ingredients/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const validFields = ['name', 'unit', 'current_stock', 'min_stock_level', 'cost_per_unit', 'supplier', 'is_active'];
      const updates = {};
      for (const key of validFields) {
        if (req.body[key] !== undefined) {
          updates[key] = req.body[key];
        }
      }
      const ingredient = db.updateIngredient(req.params.id, updates);
      if (!ingredient) {
        return res.status(404).json({ success: false, error: 'Ingrédient introuvable' });
      }
      res.json({ success: true, data: ingredient });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer un ingrédient (admin ou stock_manager)
  router.delete('/ingredients/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const ingredient = db.updateIngredient(req.params.id, { is_active: 0 });
      if (!ingredient) {
        return res.status(404).json({ success: false, error: 'Ingrédient introuvable' });
      }
      res.json({ success: true, message: 'Ingrédient supprimé' });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Enregistrer une entrée de stock (achat)
  router.post('/entries', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { supplier, supplier_contact, reference, notes, entries, paid = false, payment_method, created_by } = req.body;

      if (!entries || entries.length === 0) {
        return res.status(400).json({ success: false, error: 'Aucune entrée fournie' });
      }

      // Calculer le montant total
      let totalAmount = 0;
      for (const entry of entries) {
        if (entry.unit_price && entry.quantity) {
          totalAmount += entry.quantity * entry.unit_price;
        }
      }

      // Créer le bon d'achat
      const purchase = db.createStockPurchase({
        reference,
        supplier,
        supplier_contact,
        notes,
        total_amount: totalAmount,
        status: paid ? 'paid' : 'pending',
        paid_amount: paid ? totalAmount : 0,
        payment_method: paid ? payment_method : null,
        payment_date: paid ? Date.now() : null,
        created_by: created_by || req.user?.id
      });

      const movements = [];

      // Ajouter chaque article au bon d'achat et mettre à jour le stock
      for (const entry of entries) {
        // Ajouter l'article au bon d'achat
        db.addStockPurchaseItem(purchase.id, {
          ingredient_id: entry.ingredient_id,
          quantity: entry.quantity,
          unit_price: entry.unit_price || 0,
          expiry_date: entry.expiry_date,
          batch_number: entry.batch_number
        });

        // Enregistrer le mouvement de stock
        const movement = db.recordIngredientMovement(
          entry.ingredient_id,
          'purchase',
          entry.quantity,
          `Achat #${purchase.reference || purchase.id.substring(0, 8)} - ${supplier || 'Fournisseur non spécifié'}`,
          purchase.id,
          created_by || req.user?.id
        );

        // Mettre à jour le coût unitaire de l'ingrédient
        if (entry.unit_price) {
          db.updateIngredient(entry.ingredient_id, { cost_per_unit: entry.unit_price });
        }

        movements.push(movement);
      }

      // Si payé, enregistrer le mouvement de caisse stock
      if (paid && totalAmount > 0) {
        db.recordStockCashMovement('expense', totalAmount, `Achat #${purchase.reference || purchase.id.substring(0, 8)} - ${supplier || 'Non spécifié'}`, created_by || req.user?.id);
      }

      // Récupérer le bon d'achat complet avec ses articles
      const completePurchase = db.getStockPurchaseById(purchase.id);

      io.emit('stock_updated');
      io.emit('purchase_created', completePurchase);

      res.status(201).json({
        success: true,
        data: {
          purchase: completePurchase,
          movements,
          totalAmount
        }
      });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer l'historique des mouvements
  router.get('/movements', (req, res) => {
    try {
      const { ingredient_id, type, limit = 50 } = req.query;
      let movements;

      if (ingredient_id) {
        movements = db.getIngredientMovements(ingredient_id, parseInt(limit));
      } else {
        movements = db.db.prepare(`
          SELECT im.*, i.name as ingredient_name, i.unit
          FROM ingredient_movements im
          JOIN ingredients i ON im.ingredient_id = i.id
          ${type ? 'WHERE im.type = ?' : ''}
          ORDER BY im.created_at DESC
          LIMIT ?
        `).all(...(type ? [type, parseInt(limit)] : [parseInt(limit)]));
      }

      res.json({ success: true, data: movements });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Effectuer un inventaire
  router.post('/inventory', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { items, notes, created_by } = req.body;

      if (!items || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Aucun article fourni' });
      }

      const results = [];

      for (const item of items) {
        const ingredient = db.getIngredientById(item.ingredient_id);
        if (!ingredient) continue;

        const difference = item.actual_quantity - ingredient.current_stock;

        if (difference !== 0) {
          const movement = db.recordIngredientMovement(
            item.ingredient_id,
            'adjustment',
            difference,
            `Inventaire${notes ? `: ${notes}` : ''} (Écart: ${difference > 0 ? '+' : ''}${difference})`,
            null,
            created_by
          );
          results.push(movement);
        }
      }

      io.emit('stock_updated');
      res.json({ success: true, data: { adjustments: results } });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Caisse stock - Récupérer le solde et totaux
  router.get('/cash', (req, res) => {
    try {
      const cashData = db.getStockCashData();
      res.json({ success: true, data: cashData });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Caisse stock - Récupérer les mouvements
  router.get('/cash/movements', (req, res) => {
    try {
      const { limit = 50 } = req.query;
      const movements = db.getStockCashMovements(parseInt(limit));
      res.json({ success: true, data: movements });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Caisse stock - Enregistrer un mouvement
  router.post('/cash/movement', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { type, amount, notes, description, created_by } = req.body;

      if (!['deposit', 'expense', 'adjustment'].includes(type)) {
        return res.status(400).json({ success: false, error: 'Type invalide' });
      }

      if (!amount || amount <= 0) {
        return res.status(400).json({ success: false, error: 'Montant invalide' });
      }

      const movement = db.recordStockCashMovement(type, amount, description || notes, created_by);
      res.status(201).json({ success: true, data: movement });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== ACHATS (BONS D'ACHAT) ====================

  // Récupérer tous les achats avec filtres et pagination
  router.get('/purchases', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { supplier, status, start_date, end_date, limit = 50, page } = req.query;
      const result = db.getAllStockPurchases({
        supplier,
        status,
        start_date: start_date ? parseInt(start_date) : null,
        end_date: end_date ? parseInt(end_date) : null,
        limit: parseInt(limit),
        page: page ? parseInt(page) : null,
        paginate: !!page // Active le mode paginé si page est fourni
      });

      // Si paginé, retourner avec pagination, sinon format classique
      if (page) {
        res.json({ success: true, data: result.data, pagination: result.pagination });
      } else {
        res.json({ success: true, data: result });
      }
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les statistiques des achats
  router.get('/purchases/stats', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      const stats = db.getStockPurchaseStats(
        start_date ? parseInt(start_date) : null,
        end_date ? parseInt(end_date) : null
      );
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer un achat par ID
  router.get('/purchases/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const purchase = db.getStockPurchaseById(req.params.id);
      if (!purchase) {
        return res.status(404).json({ success: false, error: 'Achat introuvable' });
      }
      res.json({ success: true, data: purchase });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour un achat
  router.put('/purchases/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const purchase = db.updateStockPurchase(req.params.id, req.body);
      if (!purchase) {
        return res.status(404).json({ success: false, error: 'Achat introuvable' });
      }
      io.emit('purchase_updated', purchase);
      res.json({ success: true, data: purchase });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Marquer un achat comme payé
  router.patch('/purchases/:id/pay', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { payment_method, created_by } = req.body;
      const existingPurchase = db.getStockPurchaseById(req.params.id);

      if (!existingPurchase) {
        return res.status(404).json({ success: false, error: 'Achat introuvable' });
      }

      if (existingPurchase.status === 'paid') {
        return res.status(400).json({ success: false, error: 'Cet achat est déjà payé' });
      }

      // Marquer comme payé
      const purchase = db.markPurchaseAsPaid(req.params.id, payment_method);

      // Enregistrer le mouvement de caisse stock
      if (existingPurchase.total_amount > 0) {
        db.recordStockCashMovement(
          'expense',
          existingPurchase.total_amount,
          `Paiement achat #${purchase.reference || purchase.id.substring(0, 8)} - ${purchase.supplier || 'Non spécifié'}`,
          created_by || req.user?.id
        );
      }

      io.emit('purchase_updated', purchase);
      res.json({ success: true, data: purchase });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Supprimer un achat
  router.delete('/purchases/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const purchase = db.getStockPurchaseById(req.params.id);
      if (!purchase) {
        return res.status(404).json({ success: false, error: 'Achat introuvable' });
      }

      // Ne pas permettre la suppression d'un achat payé
      if (purchase.status === 'paid') {
        return res.status(400).json({ success: false, error: 'Impossible de supprimer un achat déjà payé' });
      }

      db.deleteStockPurchase(req.params.id);
      io.emit('purchase_deleted', { id: req.params.id });
      res.json({ success: true, message: 'Achat supprimé' });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer l'historique des achats d'un ingrédient
  router.get('/ingredients/:id/purchases', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { limit = 20 } = req.query;
      const history = db.getIngredientPurchaseHistory(req.params.id, parseInt(limit));
      res.json({ success: true, data: history });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== SORTIES DE STOCK (BONS DE SORTIE) ====================

  // Créer une sortie de stock
  router.post('/outputs', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { destination, recipient_name, reason, notes, items } = req.body;

      if (!items || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Aucun article fourni' });
      }

      // Vérifier le stock disponible pour chaque article
      const insufficientStock = [];
      for (const item of items) {
        const ingredient = db.getIngredientById(item.ingredient_id);
        if (!ingredient) {
          return res.status(400).json({ success: false, error: `Ingrédient ${item.ingredient_id} introuvable` });
        }
        if (ingredient.current_stock < item.quantity) {
          insufficientStock.push({
            name: ingredient.name,
            requested: item.quantity,
            available: ingredient.current_stock,
            unit: ingredient.unit
          });
        }
      }

      if (insufficientStock.length > 0) {
        return res.status(400).json({
          success: false,
          error: 'Stock insuffisant pour certains articles',
          insufficient_stock: insufficientStock
        });
      }

      // Créer la sortie de stock
      const output = db.createStockOutput({
        destination: destination || 'cuisine',
        recipient_name,
        reason,
        notes,
        created_by: req.user?.id
      });

      // Ajouter les articles et décrémenter le stock
      for (const item of items) {
        db.addStockOutputItem(output.id, {
          ingredient_id: item.ingredient_id,
          quantity: item.quantity
        });
      }

      // Récupérer la sortie complète avec ses articles
      const completeOutput = db.getStockOutputById(output.id);

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user?.id,
          action: 'stock_output_created',
          entity_type: 'stock_output',
          entity_id: output.id,
          new_value: {
            reference: output.reference,
            destination: output.destination,
            items_count: items.length,
            total_cost: completeOutput.total_cost
          },
          ip_address: req.ip
        });
      } catch (e) { /* ignore */ }

      io.emit('stock_updated');
      io.emit('stock_output_created', completeOutput);

      res.status(201).json({ success: true, data: completeOutput });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer toutes les sorties de stock
  router.get('/outputs', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { destination, status, start_date, end_date, limit = 50, page } = req.query;
      const result = db.getAllStockOutputs({
        destination,
        status,
        start_date: start_date ? parseInt(start_date) : null,
        end_date: end_date ? parseInt(end_date) : null,
        limit: parseInt(limit),
        page: page ? parseInt(page) : null,
        paginate: !!page
      });

      if (page) {
        res.json({ success: true, data: result.data, pagination: result.pagination });
      } else {
        res.json({ success: true, data: result });
      }
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les statistiques des sorties
  router.get('/outputs/stats', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      const stats = db.getStockOutputStats(
        start_date ? parseInt(start_date) : null,
        end_date ? parseInt(end_date) : null
      );
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une sortie par ID
  router.get('/outputs/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const output = db.getStockOutputById(req.params.id);
      if (!output) {
        return res.status(404).json({ success: false, error: 'Sortie introuvable' });
      }
      res.json({ success: true, data: output });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Annuler une sortie de stock (restaure le stock)
  router.patch('/outputs/:id/cancel', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const output = db.cancelStockOutput(req.params.id, req.user?.id);

      if (!output) {
        return res.status(404).json({ success: false, error: 'Sortie introuvable' });
      }

      // Audit log
      try {
        db.createAuditLog({
          user_id: req.user?.id,
          action: 'stock_output_cancelled',
          entity_type: 'stock_output',
          entity_id: output.id,
          new_value: { reference: output.reference, reason: 'Annulation - stock restauré' },
          ip_address: req.ip
        });
      } catch (e) { /* ignore */ }

      io.emit('stock_updated');
      io.emit('stock_output_updated', output);

      res.json({ success: true, data: output, message: 'Sortie annulée et stock restauré' });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer l'historique des sorties d'un ingrédient
  router.get('/ingredients/:id/outputs', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { limit = 20 } = req.query;
      const history = db.getIngredientOutputHistory(req.params.id, parseInt(limit));
      res.json({ success: true, data: history });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== FOURNISSEURS ====================

  // Récupérer tous les fournisseurs
  router.get('/suppliers', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const includeInactive = req.query.include_inactive === 'true';
      const suppliers = db.getAllSuppliers(includeInactive);
      res.json({ success: true, data: suppliers });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer un fournisseur par ID
  router.get('/suppliers/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const supplier = db.getSupplierById(req.params.id);
      if (!supplier) {
        return res.status(404).json({ success: false, error: 'Fournisseur introuvable' });
      }
      res.json({ success: true, data: supplier });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les statistiques d'un fournisseur
  router.get('/suppliers/:id/stats', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const stats = db.getSupplierStats(req.params.id);
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un fournisseur
  router.post('/suppliers', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const supplier = db.createSupplier({ ...req.body, created_by: req.user?.id });
      io.emit('supplier_created', supplier);
      res.status(201).json({ success: true, data: supplier });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour un fournisseur
  router.put('/suppliers/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const supplier = db.updateSupplier(req.params.id, req.body, req.user?.id);
      if (!supplier) {
        return res.status(404).json({ success: false, error: 'Fournisseur introuvable' });
      }
      io.emit('supplier_updated', supplier);
      res.json({ success: true, data: supplier });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Désactiver un fournisseur
  router.delete('/suppliers/:id', authenticate, authorize('admin'), (req, res) => {
    try {
      const supplier = db.updateSupplier(req.params.id, { is_active: 0 }, req.user?.id);
      if (!supplier) {
        return res.status(404).json({ success: false, error: 'Fournisseur introuvable' });
      }
      io.emit('supplier_deleted', { id: req.params.id });
      res.json({ success: true, message: 'Fournisseur désactivé' });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== CATÉGORIES D'INGRÉDIENTS ====================

  // Récupérer toutes les catégories
  router.get('/categories', (req, res) => {
    try {
      const categories = db.getAllIngredientCategories();
      res.json({ success: true, data: categories });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une catégorie
  router.post('/categories', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const category = db.createIngredientCategory(req.body);
      res.status(201).json({ success: true, data: category });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour une catégorie
  router.put('/categories/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const category = db.updateIngredientCategory(req.params.id, req.body);
      res.json({ success: true, data: category });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== RAISONS DE PERTE ====================

  // Récupérer toutes les raisons de perte
  router.get('/waste-reasons', (req, res) => {
    try {
      const reasons = db.getAllWasteReasons();
      res.json({ success: true, data: reasons });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une raison de perte
  router.post('/waste-reasons', authenticate, authorize('admin'), (req, res) => {
    try {
      const reason = db.createWasteReason(req.body);
      res.status(201).json({ success: true, data: reason });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== PERTES DE STOCK ====================

  // Récupérer toutes les pertes
  router.get('/waste', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { ingredient_id, waste_reason_id, status, start_date, end_date, limit = 50, page } = req.query;
      const result = db.getAllStockWaste({
        ingredient_id,
        waste_reason_id,
        status,
        start_date: start_date ? parseInt(start_date) : null,
        end_date: end_date ? parseInt(end_date) : null,
        limit: parseInt(limit),
        page: page ? parseInt(page) : null,
        paginate: !!page
      });

      if (page) {
        res.json({ success: true, data: result.data, pagination: result.pagination });
      } else {
        res.json({ success: true, data: result });
      }
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les statistiques de pertes
  router.get('/waste/stats', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      const stats = db.getWasteStats(
        start_date ? parseInt(start_date) : null,
        end_date ? parseInt(end_date) : null
      );
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une perte par ID
  router.get('/waste/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const waste = db.getStockWasteById(req.params.id);
      if (!waste) {
        return res.status(404).json({ success: false, error: 'Perte introuvable' });
      }
      res.json({ success: true, data: waste });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Enregistrer une perte
  router.post('/waste', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const waste = db.createStockWaste(req.body, req.user?.id);
      io.emit('stock_updated');
      io.emit('waste_created', waste);
      res.status(201).json({ success: true, data: waste });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Approuver une perte
  router.patch('/waste/:id/approve', authenticate, authorize('admin'), (req, res) => {
    try {
      const waste = db.approveStockWaste(req.params.id, req.user?.id);
      io.emit('stock_updated');
      io.emit('waste_updated', waste);
      res.json({ success: true, data: waste, message: 'Perte approuvée' });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Rejeter une perte
  router.patch('/waste/:id/reject', authenticate, authorize('admin'), (req, res) => {
    try {
      const { rejection_reason } = req.body;
      if (!rejection_reason) {
        return res.status(400).json({ success: false, error: 'Raison du rejet requise' });
      }
      const waste = db.rejectStockWaste(req.params.id, req.user?.id, rejection_reason);
      io.emit('waste_updated', waste);
      res.json({ success: true, data: waste, message: 'Perte rejetée' });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== SESSIONS D'INVENTAIRE ====================

  // Récupérer toutes les sessions d'inventaire
  router.get('/inventory-sessions', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { status, type, limit = 20 } = req.query;
      const sessions = db.getAllInventorySessions({
        status,
        type,
        limit: parseInt(limit)
      });
      res.json({ success: true, data: sessions });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer une session d'inventaire par ID
  router.get('/inventory-sessions/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const session = db.getInventorySessionById(req.params.id);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Session introuvable' });
      }
      res.json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer une session d'inventaire
  router.post('/inventory-sessions', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const session = db.createInventorySession(req.body, req.user?.id);
      io.emit('inventory_session_created', session);
      res.status(201).json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Démarrer une session d'inventaire
  router.patch('/inventory-sessions/:id/start', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const session = db.startInventorySession(req.params.id, req.user?.id);
      io.emit('inventory_session_updated', session);
      res.json({ success: true, data: session });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Enregistrer le comptage d'un article
  router.patch('/inventory-sessions/:id/count', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { ingredient_id, counted_quantity, variance_reason } = req.body;
      if (ingredient_id === undefined || counted_quantity === undefined) {
        return res.status(400).json({ success: false, error: 'ingredient_id et counted_quantity requis' });
      }
      const item = db.recordInventoryCount(req.params.id, ingredient_id, counted_quantity, variance_reason, req.user?.id);
      res.json({ success: true, data: item });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Terminer une session d'inventaire
  router.patch('/inventory-sessions/:id/complete', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { apply_adjustments = true } = req.body;
      const session = db.completeInventorySession(req.params.id, req.user?.id, apply_adjustments);
      io.emit('stock_updated');
      io.emit('inventory_session_completed', session);
      res.json({ success: true, data: session, message: 'Session d\'inventaire terminée' });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== LOTS/BATCHES ====================

  // Récupérer tous les lots
  router.get('/batches', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { status, limit = 100 } = req.query;
      const batches = db.getAllStockBatches({ status, limit: parseInt(limit) });
      res.json({ success: true, data: batches });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les lots d'un ingrédient
  router.get('/batches/ingredient/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const includeExpired = req.query.include_expired === 'true';
      const batches = db.getStockBatchesByIngredient(req.params.id, includeExpired);
      res.json({ success: true, data: batches });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les lots qui expirent bientôt
  router.get('/batches/expiring', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { days = 7 } = req.query;
      const batches = db.getExpiringBatches(parseInt(days));
      res.json({ success: true, data: batches });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les lots expirés
  router.get('/batches/expired', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const batches = db.getExpiredBatches();
      res.json({ success: true, data: batches });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer un lot par ID
  router.get('/batches/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const batch = db.getStockBatchById(req.params.id);
      if (!batch) {
        return res.status(404).json({ success: false, error: 'Lot introuvable' });
      }
      res.json({ success: true, data: batch });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Créer un lot
  router.post('/batches', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const batch = db.createStockBatch(req.body, req.user?.id);
      io.emit('batch_created', batch);
      res.status(201).json({ success: true, data: batch });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour le statut d'un lot
  router.patch('/batches/:id/status', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { status } = req.body;
      if (!['active', 'depleted', 'expired', 'recalled'].includes(status)) {
        return res.status(400).json({ success: false, error: 'Statut invalide' });
      }
      const batch = db.updateBatchStatus(req.params.id, status, req.user?.id);
      io.emit('batch_updated', batch);
      res.json({ success: true, data: batch });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== ALERTES STOCK ====================

  // Récupérer les alertes actives
  router.get('/alerts', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const alerts = db.getActiveStockAlerts();
      res.json({ success: true, data: alerts });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Vérifier et générer les alertes
  router.post('/alerts/check', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const newAlerts = db.checkAndGenerateStockAlerts();
      if (newAlerts.length > 0) {
        io.emit('stock_alerts_generated', newAlerts);
      }
      res.json({ success: true, data: { generated: newAlerts.length, alerts: newAlerts } });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Résoudre une alerte
  router.patch('/alerts/:id/resolve', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const alert = db.resolveStockAlert(req.params.id, req.user?.id);
      io.emit('stock_alert_resolved', alert);
      res.json({ success: true, data: alert });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== RÉAPPROVISIONNEMENT ====================

  // Récupérer les suggestions de réapprovisionnement
  router.get('/reorder-suggestions', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const suggestions = db.getReorderSuggestions();
      res.json({ success: true, data: suggestions });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Mettre à jour les paramètres de réapprovisionnement d'un ingrédient
  router.patch('/ingredients/:id/reorder-settings', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const ingredient = db.updateReorderSettings(req.params.id, req.body, req.user?.id);
      io.emit('ingredient_updated', ingredient);
      res.json({ success: true, data: ingredient });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== AUDIT STOCK (ADMIN ONLY) ====================

  // Récupérer les logs d'audit stock
  router.get('/audit', authenticate, authorize('admin'), (req, res) => {
    try {
      const { user_id, action_category, action_type, entity_type, start_date, end_date, limit = 100, offset = 0, page } = req.query;
      const result = db.getStockAuditLogs({
        user_id,
        action_category,
        action_type,
        entity_type,
        start_date: start_date ? parseInt(start_date) : null,
        end_date: end_date ? parseInt(end_date) : null,
        limit: parseInt(limit),
        offset: parseInt(offset),
        page: page ? parseInt(page) : null,
        paginate: !!page
      });

      if (page) {
        res.json({ success: true, data: result.data, pagination: result.pagination });
      } else {
        res.json({ success: true, data: result });
      }
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer les statistiques d'audit
  router.get('/audit/stats', authenticate, authorize('admin'), (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      const stats = db.getStockAuditStats(
        start_date ? parseInt(start_date) : null,
        end_date ? parseInt(end_date) : null
      );
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Récupérer le résumé d'activité d'un gestionnaire de stock
  router.get('/audit/activity-summary', authenticate, authorize('admin'), (req, res) => {
    try {
      const { user_id, start_date, end_date } = req.query;
      const summary = db.getStockManagerActivitySummary(
        user_id,
        start_date ? parseInt(start_date) : null,
        end_date ? parseInt(end_date) : null
      );
      res.json({ success: true, data: summary });
    } catch (error) {
      console.error('Erreur:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== CONVERSIONS D'UNITÉS ====================

  router.get('/unit-conversions', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getAllUnitConversions() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/unit-conversions', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.createUnitConversion(req.body) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/convert', authenticate, (req, res) => {
    try {
      const { quantity, from_unit, to_unit } = req.body;
      const result = db.convertQuantity(quantity, from_unit, to_unit);
      if (result === null) return res.status(400).json({ success: false, error: 'Conversion non disponible' });
      res.json({ success: true, data: { quantity, from_unit, to_unit, result } });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== VALORISATION ====================

  router.get('/valuation', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getStockValuationReport() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/ingredients/:id/price-history', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getIngredientPriceHistory(req.params.id) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== COMMANDES D'ACHAT (WORKFLOW) ====================

  router.get('/purchase-orders', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getAllPurchaseOrders(req.query) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/purchase-orders/stats', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getPurchaseOrderStats() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/purchase-orders/:id', authenticate, (req, res) => {
    try {
      const po = db.getPurchaseOrderById(req.params.id);
      if (!po) return res.status(404).json({ success: false, error: 'Commande introuvable' });
      res.json({ success: true, data: po });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/purchase-orders', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const po = db.createPurchaseOrder({ ...req.body, created_by: req.user.id });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'purchase_order_created', action_category: 'purchase', entity_type: 'purchase_order', entity_id: po.id, entity_reference: po.reference, description: `Commande achat ${po.reference} créée`, value_change: po.total_amount, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: po });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.patch('/purchase-orders/:id/status', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const po = db.updatePurchaseOrderStatus(req.params.id, req.body.status, req.user.id);
      if (!po) return res.status(404).json({ success: false, error: 'Commande introuvable' });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: `po_status_${req.body.status}`, action_category: 'purchase', entity_type: 'purchase_order', entity_id: po.id, entity_reference: po.reference, description: `PO ${po.reference} → ${req.body.status}`, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: po });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.patch('/purchase-orders/:id/receive', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const po = db.receivePurchaseOrder(req.params.id, req.body.items, req.user.id);
      if (!po) return res.status(404).json({ success: false, error: 'Commande introuvable' });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'po_received', action_category: 'purchase', entity_type: 'purchase_order', entity_id: po.id, entity_reference: po.reference, description: `Réception PO ${po.reference}`, value_change: po.total_amount, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: po });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.put('/purchase-orders/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const po = db.updatePurchaseOrder(req.params.id, req.body);
      res.json({ success: true, data: po });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== RETOURS FOURNISSEURS ====================

  router.get('/supplier-returns', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getAllSupplierReturns(req.query) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/supplier-returns/:id', authenticate, (req, res) => {
    try {
      const ret = db.getSupplierReturnById(req.params.id);
      if (!ret) return res.status(404).json({ success: false, error: 'Retour introuvable' });
      res.json({ success: true, data: ret });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/supplier-returns', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const ret = db.createSupplierReturn({ ...req.body, created_by: req.user.id });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'supplier_return_created', action_category: 'supplier', entity_type: 'supplier_return', entity_id: ret.id, entity_reference: ret.reference, description: `Retour fournisseur ${ret.reference}`, value_change: -ret.total_amount, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: ret });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.patch('/supplier-returns/:id/status', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const ret = db.updateSupplierReturnStatus(req.params.id, req.body.status, req.user.id);
      res.json({ success: true, data: ret });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== ÉVALUATIONS FOURNISSEURS ====================

  router.get('/suppliers/:id/evaluations', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getSupplierEvaluations(req.params.id) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/suppliers/:id/scorecard', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getSupplierScorecard(req.params.id) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/suppliers/:id/evaluations', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const evaluation = db.createSupplierEvaluation({ ...req.body, supplier_id: req.params.id, evaluated_by: req.user.id });
      res.json({ success: true, data: evaluation });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== ANALYTICS ====================

  router.get('/analytics/abc', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.calculateABCClassification() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/analytics/consumption', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const days = parseInt(req.query.days) || 30;
      res.json({ success: true, data: db.getConsumptionAnalytics(days) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/analytics/consumption-trends/:id', authenticate, (req, res) => {
    try {
      const months = parseInt(req.query.months) || 6;
      res.json({ success: true, data: db.getConsumptionTrends(req.params.id, months) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/analytics/turnover', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getStockTurnoverReport() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/analytics/forecast/:id', authenticate, (req, res) => {
    try {
      const days = parseInt(req.query.days) || 30;
      res.json({ success: true, data: db.getDemandForecast(req.params.id, days) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/analytics/aging', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getStockAgingReport() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/analytics/dashboard-report', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getStockDashboardReport() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/analytics/movements-summary', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const start = parseInt(req.query.start_date) || (Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = parseInt(req.query.end_date) || Date.now();
      res.json({ success: true, data: db.getStockMovementsSummary(start, end) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== BUDGETS ====================

  router.get('/budgets', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getAllStockBudgets(req.query) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/budgets/vs-actual', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getBudgetVsActual() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/budgets', authenticate, authorize('admin'), (req, res) => {
    try {
      const budget = db.createStockBudget({ ...req.body, created_by: req.user.id });
      res.json({ success: true, data: budget });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== MULTI-EMPLACEMENT ====================

  router.get('/locations', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getAllStockLocations() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/locations', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.createStockLocation(req.body) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.put('/locations/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.updateStockLocation(req.params.id, req.body) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/locations/:id/stock', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getStockByLocation(req.params.id) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== TRANSFERTS ====================

  router.get('/transfers', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getAllStockTransfers(req.query) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/transfers/:id', authenticate, (req, res) => {
    try {
      const t = db.getStockTransferById(req.params.id);
      if (!t) return res.status(404).json({ success: false, error: 'Transfert introuvable' });
      res.json({ success: true, data: t });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/transfers', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const t = db.createStockTransfer({ ...req.body, created_by: req.user.id });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'transfer_created', action_category: 'adjustment', entity_type: 'transfer', entity_id: t.id, entity_reference: t.reference, description: `Transfert ${t.reference} créé`, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: t });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.patch('/transfers/:id/execute', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const t = db.executeStockTransfer(req.params.id, req.user.id);
      if (!t) return res.status(404).json({ success: false, error: 'Transfert introuvable' });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'transfer_executed', action_category: 'adjustment', entity_type: 'transfer', entity_id: t.id, entity_reference: t.reference, description: `Transfert ${t.reference} exécuté`, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: t });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PROFILS SAISONNIERS ====================

  router.get('/seasonal/:ingredientId', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getSeasonalProfiles(req.params.ingredientId) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/seasonal', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.setSeasonalProfile(req.body) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/seasonal/apply', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.applySeasonalAdjustments() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== NOTIFICATIONS ====================

  router.get('/notifications', authenticate, (req, res) => {
    try {
      const data = db.getStockNotifications({
        target_role: req.user.role,
        target_user_id: req.user.id,
        unread_only: req.query.unread_only === 'true',
        limit: parseInt(req.query.limit) || 50,
      });
      res.json({ success: true, data });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/notifications/count', authenticate, (req, res) => {
    try {
      const count = db.getUnreadNotificationCount(req.user.role, req.user.id);
      res.json({ success: true, data: { count } });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.patch('/notifications/:id/read', authenticate, (req, res) => {
    try { db.markNotificationRead(req.params.id); res.json({ success: true }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/notifications/read-all', authenticate, (req, res) => {
    try { db.markAllNotificationsRead(req.user.role, req.user.id); res.json({ success: true }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/notifications/check', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.checkAndGenerateStockNotifications() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PHOTOS ====================

  router.get('/photos/:entityType/:entityId', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getStockPhotos(req.params.entityType, req.params.entityId) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/photos', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const id = db.addStockPhoto({ ...req.body, uploaded_by: req.user.id });
      res.json({ success: true, data: { id } });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.delete('/photos/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { db.deleteStockPhoto(req.params.id); res.json({ success: true }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== RECETTES / FICHES TECHNIQUES ====================

  router.get('/recipes', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getAllRecipes(req.query) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/recipes/:id', authenticate, (req, res) => {
    try {
      const recipe = db.getRecipeById(req.params.id);
      if (!recipe) return res.status(404).json({ success: false, error: 'Recette introuvable' });
      res.json({ success: true, data: recipe });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/recipes', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const recipe = db.createRecipe({ ...req.body, created_by: req.user.id });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'recipe_created', action_category: 'ingredient', entity_type: 'recipe', entity_id: recipe.id, description: `Recette "${recipe.name}" créée`, ip_address: req.ip }); } catch(e) {}
      io.emit('recipe_created', recipe);
      res.status(201).json({ success: true, data: recipe });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.put('/recipes/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const recipe = db.updateRecipe(req.params.id, req.body);
      if (!recipe) return res.status(404).json({ success: false, error: 'Recette introuvable' });
      io.emit('recipe_updated', recipe);
      res.json({ success: true, data: recipe });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.delete('/recipes/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      db.deleteRecipe(req.params.id);
      io.emit('recipe_deleted', { id: req.params.id });
      res.json({ success: true, message: 'Recette supprimée' });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/recipes/:id/destock', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { portions } = req.body;
      const movements = db.destockRecipe(req.params.id, portions || 1, req.user.id);
      if (!movements) return res.status(404).json({ success: false, error: 'Recette introuvable' });
      io.emit('stock_updated');
      res.json({ success: true, data: movements });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== FOOD COST ====================

  router.get('/food-cost', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      res.json({ success: true, data: db.getFoodCostReport(
        start_date ? parseInt(start_date) : null,
        end_date ? parseInt(end_date) : null
      ) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== QUALITY CHECKS ====================

  router.get('/quality-checks', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getQualityChecks(req.query) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/quality-checks', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const check = db.createQualityCheck(req.body, req.user.id);
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'quality_check_created', action_category: 'purchase', entity_type: 'quality_check', entity_id: check.id, description: `Contrôle qualité: ${check.status}`, ip_address: req.ip }); } catch(e) {}
      io.emit('quality_check_created', check);
      res.status(201).json({ success: true, data: check });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.patch('/quality-checks/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const check = db.updateQualityCheck(req.params.id, req.body, req.user.id);
      io.emit('quality_check_updated', check);
      res.json({ success: true, data: check });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PURCHASE APPROVALS ====================

  router.get('/purchase-approvals', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getPurchaseApprovals(req.query) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/purchase-approvals', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const approval = db.createPurchaseApproval({ ...req.body, requested_by: req.user.id, requested_by_name: req.user.name });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'approval_requested', action_category: 'purchase', entity_type: 'purchase_approval', entity_id: approval.id, description: `Demande approbation: ${approval.amount}`, value_change: approval.amount, ip_address: req.ip }); } catch(e) {}
      io.emit('purchase_approval_requested', approval);
      res.status(201).json({ success: true, data: approval });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.patch('/purchase-approvals/:id/respond', authenticate, authorize('admin'), (req, res) => {
    try {
      const { approved, reason } = req.body;
      const approval = db.respondToPurchaseApproval(req.params.id, approved, req.user.id, req.user.name, reason);
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: approved ? 'approval_approved' : 'approval_rejected', action_category: 'purchase', entity_type: 'purchase_approval', entity_id: approval.id, description: `Approbation ${approved ? 'acceptée' : 'rejetée'}`, ip_address: req.ip }); } catch(e) {}
      io.emit('purchase_approval_responded', approval);
      res.json({ success: true, data: approval });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== AUTO PURCHASE ORDERS ====================

  router.post('/auto-purchase-orders', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const orders = db.generateAutoPurchaseOrders(req.user.id);
      for (const po of orders) {
        try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'auto_po_generated', action_category: 'purchase', entity_type: 'purchase_order', entity_id: po.id, entity_reference: po.reference, description: `PO auto ${po.reference}`, value_change: po.total_amount, ip_address: req.ip }); } catch(e) {}
      }
      io.emit('auto_purchase_orders_generated', orders);
      res.json({ success: true, data: orders, message: `${orders.length} commande(s) générée(s)` });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PACKAGING UNITS ====================

  router.get('/packaging-units', authenticate, (req, res) => {
    try {
      const data = req.query.ingredient_id ? db.getPackagingUnits(req.query.ingredient_id) : db.getAllPackagingUnits();
      res.json({ success: true, data });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/packaging-units', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const unit = db.createPackagingUnit(req.body);
      res.status(201).json({ success: true, data: unit });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.put('/packaging-units/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const unit = db.updatePackagingUnit(req.params.id, req.body);
      res.json({ success: true, data: unit });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.delete('/packaging-units/:id', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      db.deletePackagingUnit(req.params.id);
      res.json({ success: true, message: 'Unité de conditionnement supprimée' });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== SUPPLIER PRICE COMPARISON ====================

  router.get('/price-comparison/:ingredientId', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getSupplierPriceComparison(req.params.ingredientId) }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.get('/price-comparison', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try { res.json({ success: true, data: db.getGlobalPriceComparison() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== DYNAMIC THRESHOLDS ====================

  // GET - Récupérer les suggestions de seuils (sans appliquer)
  router.get('/dynamic-thresholds', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const suggestions = db.getDynamicThresholdSuggestions();
      res.json({ success: true, data: suggestions });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // POST - Appliquer les seuils dynamiques
  router.post('/dynamic-thresholds', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const results = db.calculateDynamicThresholds();
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'dynamic_thresholds_applied', action_category: 'adjustment', entity_type: 'ingredient', description: `Seuils dynamiques: ${results.length} ingrédient(s) mis à jour`, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: results, message: `${results.length} seuil(s) mis à jour` });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== KPI DASHBOARD ====================

  router.get('/kpis', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      res.json({ success: true, data: db.getAdvancedKPIs(
        start_date ? parseInt(start_date) : null,
        end_date ? parseInt(end_date) : null
      ) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PERIOD COMPARISON ====================

  router.get('/comparison', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const { p1_start, p1_end, p2_start, p2_end } = req.query;
      res.json({ success: true, data: db.getComparativeDashboard(
        parseInt(p1_start), parseInt(p1_end), parseInt(p2_start), parseInt(p2_end)
      ) });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== SUPPLIER RETURN CREDIT ====================

  router.post('/supplier-returns/:id/process-credit', authenticate, authorize('admin', 'stock_manager'), (req, res) => {
    try {
      const result = db.processSupplierReturnCredit(req.params.id, req.user.id);
      if (!result) return res.status(400).json({ success: false, error: 'Retour non éligible au crédit' });
      try { db.logStockAudit({ user_id: req.user.id, user_name: req.user.name, user_role: req.user.role, action_type: 'supplier_credit_processed', action_category: 'supplier', entity_type: 'supplier_return', entity_id: result.id, description: `Avoir fournisseur ${result.reference} traité: ${result.total_amount}`, value_change: result.total_amount, ip_address: req.ip }); } catch(e) {}
      res.json({ success: true, data: result, message: 'Avoir enregistré en caisse stock' });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== OFFLINE QUEUE ====================

  router.get('/offline-queue', authenticate, (req, res) => {
    try { res.json({ success: true, data: db.getOfflineQueue() }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.post('/offline-queue/sync', authenticate, (req, res) => {
    try {
      const { items } = req.body;
      const results = [];
      for (const item of items) {
        try {
          db.updateOfflineQueueItem(item.id, 'synced');
          results.push({ id: item.id, status: 'synced' });
        } catch (e) {
          db.updateOfflineQueueItem(item.id, 'failed', e.message);
          results.push({ id: item.id, status: 'failed', error: e.message });
        }
      }
      res.json({ success: true, data: results });
    } catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  router.delete('/offline-queue/clear', authenticate, (req, res) => {
    try { db.clearSyncedOfflineQueue(); res.json({ success: true }); }
    catch (e) { res.status(500).json({ success: false, error: e.message }); }
  });

  return router;
};
