/**
 * Routes Cloud Stock Management
 * Gestion complète du stock en mode cloud
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { cloudAuth, requirePermission, requireRole } = require('../middleware/cloudRoles');

// ============================================
// INGRÉDIENTS / STOCK
// ============================================

/**
 * GET /api/cloud/stock/ingredients
 * Liste tous les ingrédients avec leur stock actuel
 * Compatible avec la structure existante: current_stock, min_stock_level, cost_per_unit
 */
router.get('/stock/ingredients', cloudAuth, requirePermission('stock:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { lowStock, search, category } = req.query;

    let query = `
      SELECT
        i.id, i.restaurant_id, i.name, i.unit, i.supplier,
        i.current_stock,
        i.current_stock as quantity,
        i.min_stock_level,
        i.min_stock_level as min_quantity,
        i.cost_per_unit as unit_cost,
        i.cost_per_unit as unit_price,
        i.category_id,
        COALESCE(c.name, i.category_name) as category,
        i.is_active, i.created_at, i.updated_at
      FROM restaurant_ingredients i
      LEFT JOIN restaurant_ingredient_categories c ON i.category_id = c.id
      WHERE i.restaurant_id = ? AND i.is_active = 1
    `;
    const params = [restaurantId];

    if (lowStock === 'true') {
      query += ` AND i.current_stock <= i.min_stock_level`;
    }

    if (search) {
      query += ` AND i.name LIKE ?`;
      params.push(`%${search}%`);
    }

    if (category && category !== 'Tous') {
      query += ` AND (c.name = ? OR i.category_name = ?)`;
      params.push(category, category);
    }

    query += ` ORDER BY i.name ASC`;

    const ingredients = db.prepare(query).all(...params);

    // Calculer les stats de stock
    const stats = {
      total: ingredients.length,
      lowStock: ingredients.filter(i => i.quantity <= i.min_quantity).length,
      outOfStock: ingredients.filter(i => i.quantity <= 0).length,
      totalValue: ingredients.reduce((acc, i) => acc + (i.quantity * (i.unit_cost || 0)), 0)
    };

    res.json({
      success: true,
      data: ingredients,
      stats
    });

  } catch (error) {
    console.error('[CloudStock] Erreur get ingredients:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/stock/ingredients
 * Créer un nouvel ingrédient
 */
router.post('/stock/ingredients', cloudAuth, requirePermission('stock:create'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { name, unit, quantity = 0, min_quantity = 0, min_stock_level, unit_cost = 0, unit_price, supplier, category, category_id } = req.body;
    const now = Date.now();

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Nom requis'
      });
    }

    // Résoudre category_id si category (nom) est fourni
    let resolvedCategoryId = category_id || null;
    const categoryName = category || null;

    if (category && !category_id) {
      // Chercher la catégorie par nom
      const existingCategory = db.prepare(`
        SELECT id FROM restaurant_ingredient_categories
        WHERE restaurant_id = ? AND name = ?
      `).get(restaurantId, category);

      if (existingCategory) {
        resolvedCategoryId = existingCategory.id;
      }
      // Si la catégorie n'existe pas, on stocke juste le nom dans category_name
    }

    const ingredientId = uuidv4();
    const finalMinStock = min_stock_level || min_quantity || 0;
    const finalUnitCost = unit_price || unit_cost || 0;

    db.prepare(`
      INSERT INTO restaurant_ingredients (id, restaurant_id, name, unit, current_stock, min_stock_level, cost_per_unit, supplier, category_id, category_name, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(ingredientId, restaurantId, name, unit || 'unité', quantity, finalMinStock, finalUnitCost, supplier || null, resolvedCategoryId, categoryName, now, now);

    const ingredient = db.prepare(`
      SELECT
        i.id, i.restaurant_id, i.name, i.unit, i.supplier,
        i.current_stock,
        i.current_stock as quantity,
        i.min_stock_level,
        i.min_stock_level as min_quantity,
        i.cost_per_unit as unit_cost,
        i.cost_per_unit as unit_price,
        i.category_id,
        COALESCE(c.name, i.category_name) as category,
        i.is_active, i.created_at, i.updated_at
      FROM restaurant_ingredients i
      LEFT JOIN restaurant_ingredient_categories c ON i.category_id = c.id
      WHERE i.id = ? AND i.restaurant_id = ?
    `).get(ingredientId, restaurantId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('ingredient_created', ingredient);
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'ingredient_created', data: ingredient });
    }

    res.status(201).json({
      success: true,
      data: ingredient
    });

  } catch (error) {
    console.error('[CloudStock] Erreur create ingredient:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/cloud/stock/ingredients/:id
 * Mettre à jour un ingrédient
 */
router.put('/stock/ingredients/:id', cloudAuth, requirePermission('stock:update'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { id } = req.params;
    const updates = req.body;
    const now = Date.now();

    // Mapper les noms alternatifs vers les noms de colonnes
    const fieldMapping = {
      'unit_price': 'cost_per_unit',
      'min_quantity': 'min_stock_level',
      'quantity': 'current_stock'
    };

    const allowedFields = ['name', 'category_id', 'category_name', 'unit', 'current_stock', 'min_stock_level', 'cost_per_unit', 'supplier', 'is_active'];
    const setClauses = [];
    const values = [];

    // Traiter le champ category spécialement
    if (updates.category && !updates.category_id) {
      // Chercher la catégorie par nom
      const existingCategory = db.prepare(`
        SELECT id FROM restaurant_ingredient_categories
        WHERE restaurant_id = ? AND name = ?
      `).get(restaurantId, updates.category);

      if (existingCategory) {
        setClauses.push('category_id = ?');
        values.push(existingCategory.id);
      }
      // Toujours stocker le nom de catégorie
      setClauses.push('category_name = ?');
      values.push(updates.category);
    }

    for (const [key, value] of Object.entries(updates)) {
      // Mapper les champs alternatifs
      const dbField = fieldMapping[key] || key;

      if (allowedFields.includes(dbField) && key !== 'category') {
        setClauses.push(`${dbField} = ?`);
        values.push(value);
      }
    }

    if (setClauses.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Aucun champ à mettre à jour'
      });
    }

    setClauses.push('updated_at = ?');
    values.push(now, id, restaurantId);

    db.prepare(`
      UPDATE restaurant_ingredients SET ${setClauses.join(', ')}
      WHERE id = ? AND restaurant_id = ?
    `).run(...values);

    const ingredient = db.prepare(`
      SELECT
        i.id, i.restaurant_id, i.name, i.unit, i.supplier,
        i.current_stock,
        i.current_stock as quantity,
        i.min_stock_level,
        i.min_stock_level as min_quantity,
        i.cost_per_unit as unit_cost,
        i.cost_per_unit as unit_price,
        i.category_id,
        COALESCE(c.name, i.category_name) as category,
        i.is_active, i.created_at, i.updated_at
      FROM restaurant_ingredients i
      LEFT JOIN restaurant_ingredient_categories c ON i.category_id = c.id
      WHERE i.id = ? AND i.restaurant_id = ?
    `).get(id, restaurantId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('ingredient_updated', ingredient);
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'ingredient_updated', data: ingredient });
    }

    res.json({
      success: true,
      data: ingredient
    });

  } catch (error) {
    console.error('[CloudStock] Erreur update ingredient:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// MOUVEMENTS DE STOCK
// ============================================

/**
 * POST /api/cloud/stock/movement
 * Enregistrer un mouvement de stock (entrée/sortie)
 */
router.post('/stock/movement', cloudAuth, requirePermission('stock:movement'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { ingredient_id, type, quantity, reason, notes, reference_id, unit_cost } = req.body;
    const now = Date.now();

    if (!ingredient_id || !type || quantity === undefined) {
      return res.status(400).json({
        success: false,
        message: 'ingredient_id, type et quantity requis'
      });
    }

    const validTypes = ['in', 'out', 'adjustment', 'waste', 'transfer'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: `Type invalide. Valeurs acceptées: ${validTypes.join(', ')}`
      });
    }

    // Vérifier que l'ingrédient existe
    const ingredient = db.prepare(`
      SELECT * FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?
    `).get(ingredient_id, restaurantId);

    if (!ingredient) {
      return res.status(404).json({
        success: false,
        message: 'Ingrédient non trouvé'
      });
    }

    // Calculer la nouvelle quantité
    const currentStock = ingredient.current_stock || 0;
    const quantityChange = type === 'in' ? quantity : -Math.abs(quantity);
    const newQuantity = currentStock + quantityChange;

    if (newQuantity < 0 && type !== 'adjustment') {
      return res.status(400).json({
        success: false,
        message: 'Stock insuffisant',
        currentQuantity: currentStock,
        requestedQuantity: Math.abs(quantityChange)
      });
    }

    // Créer le mouvement
    const movementId = uuidv4();
    const totalCost = quantity * (unit_cost || ingredient.cost_per_unit || 0);
    db.prepare(`
      INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, quantity_before, quantity_after, reference, notes, reference_id, unit_cost, cost_per_unit, total_cost, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      movementId,
      restaurantId,
      ingredient_id,
      type,
      quantity,
      currentStock,
      newQuantity,
      reason || null,  // 'reference' column stores the reason
      notes || null,
      reference_id || null,
      unit_cost || ingredient.cost_per_unit || 0,
      unit_cost || ingredient.cost_per_unit || 0,
      totalCost,
      req.user.userId,
      now
    );

    // Mettre à jour la quantité de l'ingrédient
    db.prepare(`
      UPDATE restaurant_ingredients SET current_stock = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(newQuantity, now, ingredient_id, restaurantId);

    // Récupérer l'ingrédient mis à jour
    const updatedIngredient = db.prepare(`
      SELECT i.*, c.name as category_name
      FROM restaurant_ingredients i
      LEFT JOIN restaurant_ingredient_categories c ON i.category_id = c.id
      WHERE i.id = ? AND i.restaurant_id = ?
    `).get(ingredient_id, restaurantId);

    const movement = db.prepare(`
      SELECT * FROM restaurant_stock_movements WHERE id = ?
    `).get(movementId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_movement', {
        movement,
        ingredient: updatedIngredient
      });
      // Événement générique pour rafraîchir tous les écrans
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'movement', data: { movement, ingredient: updatedIngredient } });

      // Si stock bas, envoyer une alerte
      if (newQuantity <= ingredient.min_stock_level && newQuantity > 0) {
        cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_low_alert', {
          ingredient: updatedIngredient,
          currentQuantity: newQuantity,
          minQuantity: ingredient.min_stock_level
        });
      }

      // Si rupture de stock
      if (newQuantity <= 0) {
        cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_out_alert', {
          ingredient: updatedIngredient
        });
      }
    }

    res.json({
      success: true,
      data: {
        movement,
        ingredient: updatedIngredient
      }
    });

  } catch (error) {
    console.error('[CloudStock] Erreur stock movement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * GET /api/cloud/stock/movements
 * Historique des mouvements de stock
 */
router.get('/stock/movements', cloudAuth, requirePermission('stock:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { ingredient_id, type, from, to, limit = 100, offset = 0 } = req.query;

    let query = `
      SELECT m.*, i.name as ingredient_name, i.unit
      FROM restaurant_stock_movements m
      JOIN restaurant_ingredients i ON m.ingredient_id = i.id
      WHERE m.restaurant_id = ?
    `;
    const params = [restaurantId];

    if (ingredient_id) {
      query += ` AND m.ingredient_id = ?`;
      params.push(ingredient_id);
    }

    if (type) {
      query += ` AND m.type = ?`;
      params.push(type);
    }

    if (from) {
      query += ` AND m.created_at >= ?`;
      params.push(parseInt(from));
    }

    if (to) {
      query += ` AND m.created_at <= ?`;
      params.push(parseInt(to));
    }

    query += ` ORDER BY m.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const movements = db.prepare(query).all(...params);

    const total = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_stock_movements WHERE restaurant_id = ?
    `).get(restaurantId);

    res.json({
      success: true,
      data: movements,
      pagination: {
        total: total?.count || 0,
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });

  } catch (error) {
    console.error('[CloudStock] Erreur get movements:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// ACHATS / PURCHASES
// ============================================

/**
 * POST /api/cloud/stock/purchase
 * Enregistrer un achat de stock
 */
router.post('/stock/purchase', cloudAuth, requirePermission('stock:purchase'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { supplier_id, items, total_amount, payment_method, notes, invoice_number, status } = req.body;
    const now = Date.now();

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Items requis'
      });
    }

    // Récupérer le nom du fournisseur si supplier_id fourni
    let supplierName = null;
    if (supplier_id) {
      const supplier = db.prepare(`SELECT name FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?`).get(supplier_id, restaurantId);
      supplierName = supplier?.name || null;
    }

    // Calculer le total si non fourni
    let calculatedTotal = total_amount || 0;
    if (!total_amount) {
      calculatedTotal = items.reduce((sum, item) => sum + (item.quantity * (item.unit_cost || 0)), 0);
    }

    const purchaseId = uuidv4();

    // Créer l'achat (utilise 'supplier' et 'reference' au lieu de 'supplier_id' et 'invoice_number')
    // Status par défaut: 'pending' (en attente de paiement) - peut être 'paid', 'pending', 'partial', 'cancelled'
    const purchaseStatus = status || 'pending';
    db.prepare(`
      INSERT INTO restaurant_stock_purchases (id, restaurant_id, supplier, reference, total_amount, payment_method, notes, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(purchaseId, restaurantId, supplierName, invoice_number, calculatedTotal, payment_method, notes, purchaseStatus, req.user.userId, now);

    // Créer les items et mettre à jour le stock
    const purchaseItems = [];
    for (const item of items) {
      const itemId = uuidv4();

      // Vérifier que l'ingrédient existe
      const ingredient = db.prepare(`
        SELECT * FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?
      `).get(item.ingredient_id, restaurantId);

      if (!ingredient) {
        console.warn(`[CloudStock] Ingrédient ${item.ingredient_id} non trouvé, ignoré`);
        continue;
      }

      // Créer l'item d'achat
      const itemTotalPrice = item.quantity * (item.unit_cost || 0);
      db.prepare(`
        INSERT INTO restaurant_stock_purchase_items (id, restaurant_id, purchase_id, ingredient_id, ingredient_name, unit, quantity, unit_price, total_price, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(itemId, restaurantId, purchaseId, item.ingredient_id, ingredient.name, ingredient.unit || 'unité', item.quantity, item.unit_cost || 0, itemTotalPrice, now);

      // Créer un mouvement de stock
      const movementId = uuidv4();
      const currentStock = ingredient.current_stock || 0;
      const newQuantity = currentStock + item.quantity;
      const totalCost = item.quantity * (item.unit_cost || ingredient.cost_per_unit || 0);

      db.prepare(`
        INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, quantity_before, quantity_after, reference, reference_id, unit_cost, cost_per_unit, total_cost, created_by, created_at)
        VALUES (?, ?, ?, 'in', ?, ?, ?, 'Achat', ?, ?, ?, ?, ?, ?)
      `).run(movementId, restaurantId, item.ingredient_id, item.quantity, currentStock, newQuantity, purchaseId, item.unit_cost || ingredient.cost_per_unit || 0, item.unit_cost || ingredient.cost_per_unit || 0, totalCost, req.user.userId, now);

      // Mettre à jour le stock
      db.prepare(`
        UPDATE restaurant_ingredients SET current_stock = ?, cost_per_unit = COALESCE(?, cost_per_unit), updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(newQuantity, item.unit_cost, now, item.ingredient_id, restaurantId);

      purchaseItems.push({
        id: itemId,
        ingredient_id: item.ingredient_id,
        ingredient_name: ingredient.name,
        quantity: item.quantity,
        unit_cost: item.unit_cost,
        total_cost: item.quantity * (item.unit_cost || 0)
      });
    }

    const purchase = {
      id: purchaseId,
      restaurant_id: restaurantId,
      supplier_name: supplierName,
      reference: invoice_number,
      invoice_number: invoice_number,
      total_amount: calculatedTotal,
      payment_method,
      notes,
      status: 'completed',
      created_at: now,
      items: purchaseItems
    };

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_purchase', purchase);
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'purchase', data: purchase });
    }

    res.status(201).json({
      success: true,
      data: purchase
    });

  } catch (error) {
    console.error('[CloudStock] Erreur stock purchase:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * GET /api/cloud/stock/purchases
 * Historique des achats
 */
router.get('/stock/purchases', cloudAuth, requirePermission('stock:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { supplier, from, to, limit = 50, offset = 0 } = req.query;

    let query = `
      SELECT p.*, p.supplier as supplier_name, p.reference as invoice_number
      FROM restaurant_stock_purchases p
      WHERE p.restaurant_id = ?
    `;
    const params = [restaurantId];

    if (supplier) {
      query += ` AND p.supplier LIKE ?`;
      params.push(`%${supplier}%`);
    }

    if (from) {
      query += ` AND p.created_at >= ?`;
      params.push(parseInt(from));
    }

    if (to) {
      query += ` AND p.created_at <= ?`;
      params.push(parseInt(to));
    }

    query += ` ORDER BY p.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const purchases = db.prepare(query).all(...params);

    // Récupérer les items pour chaque achat
    for (const purchase of purchases) {
      purchase.items = db.prepare(`
        SELECT pi.*, i.name as ingredient_name, i.unit
        FROM restaurant_stock_purchase_items pi
        JOIN restaurant_ingredients i ON pi.ingredient_id = i.id
        WHERE pi.purchase_id = ?
      `).all(purchase.id);
    }

    res.json({
      success: true,
      data: purchases
    });

  } catch (error) {
    console.error('[CloudStock] Erreur get purchases:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// PERTES / WASTE
// ============================================

/**
 * POST /api/cloud/stock/waste
 * Enregistrer une perte de stock
 */
router.post('/stock/waste', cloudAuth, requirePermission('stock:waste'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { ingredient_id, quantity, reason, notes } = req.body;
    const now = Date.now();

    if (!ingredient_id || !quantity) {
      return res.status(400).json({
        success: false,
        message: 'ingredient_id et quantity requis'
      });
    }

    const validReasons = ['expired', 'damaged', 'spoiled', 'accident', 'other'];
    if (reason && !validReasons.includes(reason)) {
      return res.status(400).json({
        success: false,
        message: `Raison invalide. Valeurs acceptées: ${validReasons.join(', ')}`
      });
    }

    const ingredient = db.prepare(`
      SELECT * FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?
    `).get(ingredient_id, restaurantId);

    if (!ingredient) {
      return res.status(404).json({
        success: false,
        message: 'Ingrédient non trouvé'
      });
    }

    const wasteId = uuidv4();
    const currentStock = ingredient.current_stock || 0;
    const newQuantity = Math.max(0, currentStock - quantity);
    const costPerUnit = ingredient.cost_per_unit || 0;
    const totalCost = quantity * costPerUnit;

    // Créer l'enregistrement de perte
    db.prepare(`
      INSERT INTO restaurant_stock_waste (id, restaurant_id, ingredient_id, ingredient_name, quantity, unit, reason, notes, cost_per_unit, total_cost, waste_date, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(wasteId, restaurantId, ingredient_id, ingredient.name, quantity, ingredient.unit || 'unité', reason || 'other', notes, costPerUnit, totalCost, now, req.user.userId, now);

    // Créer le mouvement de stock
    const movementId = uuidv4();
    db.prepare(`
      INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, quantity_before, quantity_after, reference, reference_id, unit_cost, cost_per_unit, total_cost, created_by, created_at)
      VALUES (?, ?, ?, 'waste', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(movementId, restaurantId, ingredient_id, quantity, currentStock, newQuantity, reason || 'Perte', wasteId, costPerUnit, costPerUnit, totalCost, req.user.userId, now);

    // Mettre à jour le stock
    db.prepare(`
      UPDATE restaurant_ingredients SET current_stock = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(newQuantity, now, ingredient_id, restaurantId);

    const updatedIngredient = db.prepare(`
      SELECT i.*, c.name as category_name
      FROM restaurant_ingredients i
      LEFT JOIN restaurant_ingredient_categories c ON i.category_id = c.id
      WHERE i.id = ? AND i.restaurant_id = ?
    `).get(ingredient_id, restaurantId);

    const waste = db.prepare(`
      SELECT w.*, i.name as ingredient_name, i.unit
      FROM restaurant_stock_waste w
      JOIN restaurant_ingredients i ON w.ingredient_id = i.id
      WHERE w.id = ?
    `).get(wasteId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_waste', {
        waste,
        ingredient: updatedIngredient
      });
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'waste', data: { waste, ingredient: updatedIngredient } });
    }

    res.status(201).json({
      success: true,
      data: {
        waste,
        ingredient: updatedIngredient
      }
    });

  } catch (error) {
    console.error('[CloudStock] Erreur stock waste:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * GET /api/cloud/stock/waste
 * Historique des pertes
 */
router.get('/stock/waste', cloudAuth, requirePermission('stock:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { from, to, reason, limit = 50, offset = 0 } = req.query;

    let query = `
      SELECT w.*, i.name as ingredient_name, i.unit
      FROM restaurant_stock_waste w
      JOIN restaurant_ingredients i ON w.ingredient_id = i.id
      WHERE w.restaurant_id = ?
    `;
    const params = [restaurantId];

    if (reason) {
      query += ` AND w.reason = ?`;
      params.push(reason);
    }

    if (from) {
      query += ` AND w.created_at >= ?`;
      params.push(parseInt(from));
    }

    if (to) {
      query += ` AND w.created_at <= ?`;
      params.push(parseInt(to));
    }

    query += ` ORDER BY w.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const wastes = db.prepare(query).all(...params);

    // Stats des pertes
    const stats = db.prepare(`
      SELECT
        COUNT(*) as total_count,
        COALESCE(SUM(total_cost), 0) as total_value_lost
      FROM restaurant_stock_waste
      WHERE restaurant_id = ?
        ${from ? 'AND created_at >= ?' : ''}
        ${to ? 'AND created_at <= ?' : ''}
    `).get(restaurantId, ...(from ? [parseInt(from)] : []), ...(to ? [parseInt(to)] : []));

    res.json({
      success: true,
      data: wastes,
      stats
    });

  } catch (error) {
    console.error('[CloudStock] Erreur get waste:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// ALERTES STOCK
// ============================================

/**
 * GET /api/cloud/stock/alerts
 * Récupère les alertes de stock (bas et rupture)
 */
router.get('/stock/alerts', cloudAuth, requirePermission('stock:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    // Ingrédients en stock bas
    const lowStock = db.prepare(`
      SELECT
        id, name, unit, supplier,
        current_stock as quantity,
        min_stock_level as min_quantity,
        cost_per_unit as unit_cost,
        'low' as alert_type,
        (min_stock_level - current_stock) as shortage
      FROM restaurant_ingredients
      WHERE restaurant_id = ? AND is_active = 1 AND current_stock <= min_stock_level AND current_stock > 0
      ORDER BY (current_stock * 1.0 / NULLIF(min_stock_level, 0)) ASC
    `).all(restaurantId);

    // Ingrédients en rupture
    const outOfStock = db.prepare(`
      SELECT
        id, name, unit, supplier,
        current_stock as quantity,
        min_stock_level as min_quantity,
        cost_per_unit as unit_cost,
        'out' as alert_type
      FROM restaurant_ingredients
      WHERE restaurant_id = ? AND is_active = 1 AND current_stock <= 0
      ORDER BY name ASC
    `).all(restaurantId);

    // Suggestions de réapprovisionnement
    const reorderSuggestions = db.prepare(`
      SELECT
        id, name, unit, supplier,
        current_stock as quantity,
        min_stock_level as min_quantity,
        cost_per_unit as unit_cost,
        (min_stock_level * 2 - current_stock) as suggested_quantity
      FROM restaurant_ingredients
      WHERE restaurant_id = ? AND is_active = 1 AND current_stock <= min_stock_level
      ORDER BY name ASC
    `).all(restaurantId);

    res.json({
      success: true,
      data: {
        lowStock,
        outOfStock,
        reorderSuggestions,
        summary: {
          lowStockCount: lowStock.length,
          outOfStockCount: outOfStock.length,
          totalAlerts: lowStock.length + outOfStock.length
        }
      }
    });

  } catch (error) {
    console.error('[CloudStock] Erreur stock alerts:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// FOURNISSEURS
// ============================================

/**
 * GET /api/cloud/stock/suppliers
 * Liste des fournisseurs
 */
router.get('/stock/suppliers', cloudAuth, requirePermission('stock:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    const suppliers = db.prepare(`
      SELECT * FROM restaurant_suppliers
      WHERE restaurant_id = ?
      ORDER BY name ASC
    `).all(restaurantId);

    res.json({
      success: true,
      data: suppliers
    });

  } catch (error) {
    console.error('[CloudStock] Erreur get suppliers:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/stock/suppliers
 * Créer un fournisseur
 */
router.post('/stock/suppliers', cloudAuth, requirePermission('stock:create'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { name, contact_name, phone, email, address, notes } = req.body;
    const now = Date.now();

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Nom requis'
      });
    }

    const supplierId = uuidv4();

    db.prepare(`
      INSERT INTO restaurant_suppliers (id, restaurant_id, name, contact_name, phone, email, address, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(supplierId, restaurantId, name, contact_name, phone, email, address, notes, now);

    const supplier = db.prepare(`
      SELECT * FROM restaurant_suppliers WHERE id = ?
    `).get(supplierId);

    res.status(201).json({
      success: true,
      data: supplier
    });

  } catch (error) {
    console.error('[CloudStock] Erreur create supplier:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// CATÉGORIES D'INGRÉDIENTS
// ============================================

/**
 * GET /api/cloud/stock/categories
 * Liste des catégories d'ingrédients
 */
router.get('/stock/categories', cloudAuth, requirePermission('stock:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    const categories = db.prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM restaurant_ingredients WHERE category_id = c.id) as ingredient_count
      FROM restaurant_ingredient_categories c
      WHERE c.restaurant_id = ?
      ORDER BY c.name ASC
    `).all(restaurantId);

    res.json({
      success: true,
      data: categories
    });

  } catch (error) {
    console.error('[CloudStock] Erreur get categories:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/stock/categories/init-defaults
 * Initialiser les catégories par défaut
 */
router.post('/stock/categories/init-defaults', cloudAuth, requirePermission('stock:create'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();

    // Catégories par défaut
    const defaultCategories = [
      { name: 'Viandes', color: '#E53935', icon: 'coffee', description: 'Boeuf, poulet, porc, agneau...' },
      { name: 'Poissons', color: '#1E88E5', icon: 'anchor', description: 'Poissons, fruits de mer...' },
      { name: 'Legumes', color: '#43A047', icon: 'sun', description: 'Légumes frais et conservés' },
      { name: 'Fruits', color: '#FB8C00', icon: 'heart', description: 'Fruits frais et secs' },
      { name: 'Epices', color: '#8E24AA', icon: 'zap', description: 'Épices et condiments' },
      { name: 'Boissons', color: '#00ACC1', icon: 'droplet', description: 'Boissons et liquides' },
      { name: 'Produits laitiers', color: '#FFB300', icon: 'box', description: 'Lait, fromage, yaourt...' },
      { name: 'Cereales', color: '#6D4C41', icon: 'layers', description: 'Riz, pâtes, farine...' },
      { name: 'Huiles', color: '#FDD835', icon: 'droplet', description: 'Huiles et matières grasses' },
      { name: 'Autres', color: '#757575', icon: 'moreHorizontal', description: 'Autres ingrédients' },
    ];

    const createdCategories = [];

    for (const cat of defaultCategories) {
      // Vérifier si la catégorie existe déjà
      const existing = db.prepare(`
        SELECT id FROM restaurant_ingredient_categories
        WHERE restaurant_id = ? AND name = ?
      `).get(restaurantId, cat.name);

      if (!existing) {
        const categoryId = uuidv4();
        db.prepare(`
          INSERT INTO restaurant_ingredient_categories (id, restaurant_id, name, description, color, icon, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
        `).run(categoryId, restaurantId, cat.name, cat.description, cat.color, cat.icon, now, now);

        createdCategories.push({
          id: categoryId,
          name: cat.name,
          description: cat.description,
          color: cat.color,
          icon: cat.icon
        });
      }
    }

    // Récupérer toutes les catégories
    const allCategories = db.prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM restaurant_ingredients WHERE category_id = c.id OR category_name = c.name) as ingredients_count
      FROM restaurant_ingredient_categories c
      WHERE c.restaurant_id = ?
      ORDER BY c.name ASC
    `).all(restaurantId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'categories_initialized', data: allCategories });
    }

    res.json({
      success: true,
      message: `${createdCategories.length} catégories créées`,
      data: allCategories
    });

  } catch (error) {
    console.error('[CloudStock] Erreur init default categories:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/stock/categories
 * Créer une catégorie d'ingrédients
 */
router.post('/stock/categories', cloudAuth, requirePermission('stock:create'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { name, description } = req.body;
    const now = Date.now();

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Nom requis'
      });
    }

    const categoryId = uuidv4();

    db.prepare(`
      INSERT INTO restaurant_ingredient_categories (id, restaurant_id, name, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(categoryId, restaurantId, name, description || '', now, now);

    const category = db.prepare(`
      SELECT * FROM restaurant_ingredient_categories WHERE id = ? AND restaurant_id = ?
    `).get(categoryId, restaurantId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('ingredient_category_created', category);
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'category_created', data: category });
    }

    res.status(201).json({
      success: true,
      data: category
    });

  } catch (error) {
    console.error('[CloudStock] Erreur create category:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/cloud/stock/categories/:id
 * Mettre à jour une catégorie
 */
router.put('/stock/categories/:id', cloudAuth, requirePermission('stock:update'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { id } = req.params;
    const { name, description } = req.body;
    const now = Date.now();

    db.prepare(`
      UPDATE restaurant_ingredient_categories
      SET name = COALESCE(?, name), description = COALESCE(?, description), updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(name, description, now, id, restaurantId);

    const category = db.prepare(`
      SELECT * FROM restaurant_ingredient_categories WHERE id = ? AND restaurant_id = ?
    `).get(id, restaurantId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('ingredient_category_updated', category);
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'category_updated', data: category });
    }

    res.json({
      success: true,
      data: category
    });

  } catch (error) {
    console.error('[CloudStock] Erreur update category:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * DELETE /api/cloud/stock/categories/:id
 * Supprimer une catégorie
 */
router.delete('/stock/categories/:id', cloudAuth, requirePermission('stock:update'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { id } = req.params;

    // Vérifier qu'aucun ingrédient n'utilise cette catégorie
    const inUse = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_ingredients WHERE category_id = ? AND restaurant_id = ?
    `).get(id, restaurantId);

    if (inUse.count > 0) {
      return res.status(400).json({
        success: false,
        message: `Impossible de supprimer: ${inUse.count} ingrédient(s) utilisent cette catégorie`
      });
    }

    db.prepare(`DELETE FROM restaurant_ingredient_categories WHERE id = ? AND restaurant_id = ?`).run(id, restaurantId);

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('ingredient_category_deleted', { id });
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type: 'category_deleted', data: { id } });
    }

    res.json({
      success: true,
      message: 'Catégorie supprimée'
    });

  } catch (error) {
    console.error('[CloudStock] Erreur delete category:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

module.exports = router;
