/**
 * Routes CRUD admin pour le portail web
 * Opère sur les tables miroir et enregistre les changements dans sync_changelog
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { getDatabase } = require('../services/database');
const { authenticatePortal, authorizeRestaurant } = require('./portalAuth');

// Appliquer auth + autorisation restaurant sur toutes les routes
router.use('/:restaurantId', authenticatePortal, authorizeRestaurant);

// --- Helper: enregistrer un changement cloud dans sync_changelog ---
function recordCloudChange(db, restaurantId, entityType, entityId, action, data) {
  // Incrémenter la version cloud
  const syncState = db.prepare('SELECT last_cloud_version FROM sync_state WHERE restaurant_id = ?').get(restaurantId);
  const newVersion = (syncState ? syncState.last_cloud_version : 0) + 1;

  db.prepare(
    `INSERT OR REPLACE INTO sync_state (restaurant_id, last_local_version, last_cloud_version)
     VALUES (?, COALESCE((SELECT last_local_version FROM sync_state WHERE restaurant_id = ?), 0), ?)`
  ).run(restaurantId, restaurantId, newVersion);

  db.prepare(
    `INSERT INTO sync_changelog (restaurant_id, entity_type, entity_id, action, data, source, sync_version, created_at)
     VALUES (?, ?, ?, ?, ?, 'cloud', ?, ?)`
  ).run(restaurantId, entityType, entityId, action, JSON.stringify(data), newVersion, Date.now());

  return newVersion;
}

// --- Helper: CRUD générique sur table miroir ---
function createGenericCRUD(entityType, tableName, options = {}) {
  const { idField = 'id', extraFields = [], readOnly = false } = options;

  return {
    getAll(req, res) {
      try {
        const db = getDatabase();
        const items = db.prepare(`SELECT * FROM ${tableName} WHERE restaurant_id = ?`).all(req.params.restaurantId);
        res.json({ success: true, data: items });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    },

    getById(req, res) {
      try {
        const db = getDatabase();
        const item = db.prepare(`SELECT * FROM ${tableName} WHERE ${idField} = ? AND restaurant_id = ?`)
          .get(req.params.id, req.params.restaurantId);
        if (!item) return res.status(404).json({ success: false, error: 'Non trouvé' });
        res.json({ success: true, data: item });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    },

    create(req, res) {
      if (readOnly) return res.status(403).json({ error: 'Lecture seule' });
      try {
        const db = getDatabase();
        const restaurantId = req.params.restaurantId;
        const id = req.body.id || uuidv4();
        const now = Date.now();
        const data = { ...req.body, id, created_at: now, updated_at: now };

        // Obtenir les colonnes de la table
        const columns = db.prepare(`PRAGMA table_info(${tableName})`).all().map(c => c.name);
        const record = { restaurant_id: restaurantId, sync_version: 0 };
        for (const col of columns) {
          if (col === 'restaurant_id' || col === 'sync_version') continue;
          if (data[col] !== undefined) record[col] = data[col];
        }
        record.restaurant_id = restaurantId;

        const cols = Object.keys(record);
        const placeholders = cols.map(() => '?').join(', ');
        db.prepare(`INSERT INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`).run(...cols.map(c => record[c]));

        recordCloudChange(db, restaurantId, entityType, id, 'create', data);

        res.json({ success: true, data: { ...record, id } });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    },

    update(req, res) {
      if (readOnly) return res.status(403).json({ error: 'Lecture seule' });
      try {
        const db = getDatabase();
        const restaurantId = req.params.restaurantId;
        const entityId = req.params.id;

        const existing = db.prepare(`SELECT * FROM ${tableName} WHERE ${idField} = ? AND restaurant_id = ?`)
          .get(entityId, restaurantId);
        if (!existing) return res.status(404).json({ success: false, error: 'Non trouvé' });

        const data = { ...req.body, updated_at: Date.now() };
        const columns = db.prepare(`PRAGMA table_info(${tableName})`).all().map(c => c.name);

        const updates = [];
        const values = [];
        for (const [key, value] of Object.entries(data)) {
          if (key === 'id' || key === 'restaurant_id' || key === 'sync_version') continue;
          if (columns.includes(key)) {
            updates.push(`${key} = ?`);
            values.push(value);
          }
        }

        if (updates.length > 0) {
          values.push(entityId, restaurantId);
          db.prepare(`UPDATE ${tableName} SET ${updates.join(', ')} WHERE ${idField} = ? AND restaurant_id = ?`).run(...values);
        }

        recordCloudChange(db, restaurantId, entityType, entityId, 'update', data);

        res.json({ success: true, data: { ...existing, ...data } });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    },

    delete(req, res) {
      if (readOnly) return res.status(403).json({ error: 'Lecture seule' });
      try {
        const db = getDatabase();
        const restaurantId = req.params.restaurantId;
        const entityId = req.params.id;

        const existing = db.prepare(`SELECT * FROM ${tableName} WHERE ${idField} = ? AND restaurant_id = ?`)
          .get(entityId, restaurantId);
        if (!existing) return res.status(404).json({ success: false, error: 'Non trouvé' });

        db.prepare(`DELETE FROM ${tableName} WHERE ${idField} = ? AND restaurant_id = ?`).run(entityId, restaurantId);
        recordCloudChange(db, restaurantId, entityType, entityId, 'delete', null);

        res.json({ success: true });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    }
  };
}

// --- Instancier les CRUD ---

const menuCRUD = createGenericCRUD('menu_item', 'restaurant_menu_items');
const categoryCRUD = createGenericCRUD('category', 'restaurant_categories');
const userCRUD = createGenericCRUD('user', 'restaurant_users');
const zoneCRUD = createGenericCRUD('zone', 'restaurant_zones');
const tableCRUD = createGenericCRUD('table', 'restaurant_tables');
const paymentMethodCRUD = createGenericCRUD('payment_method', 'restaurant_payment_methods');
const expenseCategoryCRUD = createGenericCRUD('expense_category', 'restaurant_expense_categories');
const expenseCRUD = createGenericCRUD('expense', 'restaurant_expenses');
const ingredientCRUD = createGenericCRUD('ingredient', 'restaurant_ingredients');
const modifierGroupCRUD = createGenericCRUD('modifier_group', 'restaurant_modifier_groups');
const modifierCRUD = createGenericCRUD('modifier', 'restaurant_modifiers');
const allergenCRUD = createGenericCRUD('allergen', 'restaurant_allergens');
const auditLogCRUD = createGenericCRUD('audit_log', 'restaurant_audit_logs', { readOnly: true });
const cashMovementCRUD = createGenericCRUD('cash_movement', 'restaurant_cash_movements', { readOnly: true });

// Données opérationnelles (lecture seule - viennent du restaurant)
const orderCRUD = createGenericCRUD('order', 'restaurant_orders', { readOnly: true });
const orderItemCRUD = createGenericCRUD('order_item', 'restaurant_order_items', { readOnly: true });
const billSessionCRUD = createGenericCRUD('bill_session', 'restaurant_bill_sessions', { readOnly: true });
const orderPaymentCRUD = createGenericCRUD('order_payment', 'restaurant_order_payments', { readOnly: true });
const billSessionPaymentCRUD = createGenericCRUD('bill_session_payment', 'restaurant_bill_session_payments', { readOnly: true });
const reservationCRUD = createGenericCRUD('reservation', 'restaurant_reservations');
const takeawayOrderCRUD = createGenericCRUD('takeaway_order', 'restaurant_takeaway_orders', { readOnly: true });
const tipCRUD = createGenericCRUD('tip', 'restaurant_tips', { readOnly: true });
const alertCRUD = createGenericCRUD('alert', 'restaurant_alerts', { readOnly: true });
const connectedDeviceCRUD = createGenericCRUD('connected_device', 'restaurant_connected_devices', { readOnly: true });

// --- Menu ---
router.get('/:restaurantId/menu', menuCRUD.getAll);
router.get('/:restaurantId/menu/:id', menuCRUD.getById);
router.post('/:restaurantId/menu', menuCRUD.create);
router.put('/:restaurantId/menu/:id', menuCRUD.update);
router.delete('/:restaurantId/menu/:id', menuCRUD.delete);

// --- Categories ---
router.get('/:restaurantId/categories', categoryCRUD.getAll);
router.get('/:restaurantId/categories/:id', categoryCRUD.getById);
router.post('/:restaurantId/categories', categoryCRUD.create);
router.put('/:restaurantId/categories/:id', categoryCRUD.update);
router.delete('/:restaurantId/categories/:id', categoryCRUD.delete);

// --- Users (staff) ---
router.get('/:restaurantId/users', userCRUD.getAll);
router.get('/:restaurantId/users/:id', userCRUD.getById);
router.post('/:restaurantId/users', (req, res) => {
  // Hash du mot de passe avant création
  if (req.body.password) {
    req.body.password_hash = bcrypt.hashSync(req.body.password, 10);
    delete req.body.password;
  }
  userCRUD.create(req, res);
});
router.put('/:restaurantId/users/:id', (req, res) => {
  if (req.body.password) {
    req.body.password_hash = bcrypt.hashSync(req.body.password, 10);
    delete req.body.password;
  }
  userCRUD.update(req, res);
});
router.delete('/:restaurantId/users/:id', userCRUD.delete);

// --- Zones ---
router.get('/:restaurantId/zones', zoneCRUD.getAll);
router.get('/:restaurantId/zones/:id', zoneCRUD.getById);
router.post('/:restaurantId/zones', zoneCRUD.create);
router.put('/:restaurantId/zones/:id', zoneCRUD.update);
router.delete('/:restaurantId/zones/:id', zoneCRUD.delete);

// --- Tables ---
router.get('/:restaurantId/tables', tableCRUD.getAll);
router.get('/:restaurantId/tables/:id', tableCRUD.getById);
router.post('/:restaurantId/tables', tableCRUD.create);
router.put('/:restaurantId/tables/:id', tableCRUD.update);
router.delete('/:restaurantId/tables/:id', tableCRUD.delete);

// Update table status
router.patch('/:restaurantId/tables/:id/status', (req, res) => {
  try {
    const db = getDatabase();
    const { status } = req.body;
    const restaurantId = req.params.restaurantId;
    const tableId = req.params.id;
    const now = Date.now();

    const validStatuses = ['free', 'occupied', 'reserved', 'cleaning'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: `Statut invalide. Valides: ${validStatuses.join(', ')}` });
    }

    db.prepare('UPDATE restaurant_tables SET status = ?, updated_at = ? WHERE id = ? AND restaurant_id = ?')
      .run(status, now, tableId, restaurantId);

    const table = db.prepare('SELECT * FROM restaurant_tables WHERE id = ? AND restaurant_id = ?')
      .get(tableId, restaurantId);

    recordCloudChange(db, restaurantId, 'table', tableId, 'update', { status });

    res.json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Reset all tables to free
router.post('/:restaurantId/tables/reset', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const now = Date.now();

    db.prepare('UPDATE restaurant_tables SET status = \'free\', updated_at = ? WHERE restaurant_id = ?')
      .run(now, restaurantId);

    recordCloudChange(db, restaurantId, 'tables', 'all', 'reset', { status: 'free' });

    res.json({ success: true, message: 'Toutes les tables ont été réinitialisées' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Payment Methods ---
router.get('/:restaurantId/payment-methods', paymentMethodCRUD.getAll);
router.get('/:restaurantId/payment-methods/:id', paymentMethodCRUD.getById);
router.post('/:restaurantId/payment-methods', paymentMethodCRUD.create);
router.put('/:restaurantId/payment-methods/:id', paymentMethodCRUD.update);
router.delete('/:restaurantId/payment-methods/:id', paymentMethodCRUD.delete);

// --- Expense Categories ---
router.get('/:restaurantId/expense-categories', expenseCategoryCRUD.getAll);
router.get('/:restaurantId/expense-categories/:id', expenseCategoryCRUD.getById);
router.post('/:restaurantId/expense-categories', expenseCategoryCRUD.create);
router.put('/:restaurantId/expense-categories/:id', expenseCategoryCRUD.update);
router.delete('/:restaurantId/expense-categories/:id', expenseCategoryCRUD.delete);

// --- Expenses ---
router.get('/:restaurantId/expenses', expenseCRUD.getAll);
router.get('/:restaurantId/expenses/:id', expenseCRUD.getById);
router.post('/:restaurantId/expenses', expenseCRUD.create);
router.put('/:restaurantId/expenses/:id', expenseCRUD.update);
router.delete('/:restaurantId/expenses/:id', expenseCRUD.delete);

// --- Stock (Ingredients) ---
router.get('/:restaurantId/stock', ingredientCRUD.getAll);
router.get('/:restaurantId/stock/:id', ingredientCRUD.getById);
router.post('/:restaurantId/stock', ingredientCRUD.create);
router.put('/:restaurantId/stock/:id', ingredientCRUD.update);
router.delete('/:restaurantId/stock/:id', ingredientCRUD.delete);

// --- Modifier Groups ---
router.get('/:restaurantId/modifier-groups', modifierGroupCRUD.getAll);
router.get('/:restaurantId/modifier-groups/:id', modifierGroupCRUD.getById);
router.post('/:restaurantId/modifier-groups', modifierGroupCRUD.create);
router.put('/:restaurantId/modifier-groups/:id', modifierGroupCRUD.update);
router.delete('/:restaurantId/modifier-groups/:id', modifierGroupCRUD.delete);

// --- Modifiers ---
router.get('/:restaurantId/modifiers', modifierCRUD.getAll);
router.get('/:restaurantId/modifiers/:id', modifierCRUD.getById);
router.post('/:restaurantId/modifiers', modifierCRUD.create);
router.put('/:restaurantId/modifiers/:id', modifierCRUD.update);
router.delete('/:restaurantId/modifiers/:id', modifierCRUD.delete);

// --- Allergens ---
router.get('/:restaurantId/allergens', allergenCRUD.getAll);
router.get('/:restaurantId/allergens/:id', allergenCRUD.getById);
router.post('/:restaurantId/allergens', allergenCRUD.create);
router.put('/:restaurantId/allergens/:id', allergenCRUD.update);
router.delete('/:restaurantId/allergens/:id', allergenCRUD.delete);

// --- Audit Logs (lecture seule) ---
router.get('/:restaurantId/audit-logs', auditLogCRUD.getAll);

// --- Cash Movements (lecture seule) ---
router.get('/:restaurantId/cash-movements', cashMovementCRUD.getAll);

// --- Stock Purchases (lecture seule) ---
router.get('/:restaurantId/stock-purchases', (req, res) => {
  try {
    const db = getDatabase();
    const items = db.prepare('SELECT * FROM restaurant_stock_purchases WHERE restaurant_id = ? ORDER BY created_at DESC').all(req.params.restaurantId);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/:restaurantId/stock-purchases/:id', (req, res) => {
  try {
    const db = getDatabase();
    const purchase = db.prepare('SELECT * FROM restaurant_stock_purchases WHERE id = ? AND restaurant_id = ?')
      .get(req.params.id, req.params.restaurantId);
    if (!purchase) return res.status(404).json({ success: false, error: 'Non trouve' });

    // Get items for this purchase
    purchase.items = db.prepare('SELECT * FROM restaurant_stock_purchase_items WHERE purchase_id = ? AND restaurant_id = ?')
      .all(req.params.id, req.params.restaurantId);

    res.json({ success: true, data: purchase });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Stock Purchase Items (lecture seule) ---
router.get('/:restaurantId/stock-purchase-items', (req, res) => {
  try {
    const db = getDatabase();
    let query = 'SELECT * FROM restaurant_stock_purchase_items WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (req.query.purchase_id) {
      query += ' AND purchase_id = ?';
      params.push(req.query.purchase_id);
    }

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Stock Outputs (lecture seule) ---
router.get('/:restaurantId/stock-outputs', (req, res) => {
  try {
    const db = getDatabase();
    const items = db.prepare('SELECT * FROM restaurant_stock_outputs WHERE restaurant_id = ? ORDER BY created_at DESC').all(req.params.restaurantId);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/:restaurantId/stock-outputs/:id', (req, res) => {
  try {
    const db = getDatabase();
    const output = db.prepare('SELECT * FROM restaurant_stock_outputs WHERE id = ? AND restaurant_id = ?')
      .get(req.params.id, req.params.restaurantId);
    if (!output) return res.status(404).json({ success: false, error: 'Non trouve' });

    // Get items for this output
    output.items = db.prepare('SELECT * FROM restaurant_stock_output_items WHERE output_id = ? AND restaurant_id = ?')
      .all(req.params.id, req.params.restaurantId);

    res.json({ success: true, data: output });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Stock Output Items (lecture seule) ---
router.get('/:restaurantId/stock-output-items', (req, res) => {
  try {
    const db = getDatabase();
    let query = 'SELECT * FROM restaurant_stock_output_items WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (req.query.output_id) {
      query += ' AND output_id = ?';
      params.push(req.query.output_id);
    }

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK AVEC SLASH (pour compatibilité web-admin)
// ============================================

// GET /stock/outputs - Liste des sorties avec stats
router.get('/:restaurantId/stock/outputs', (req, res) => {
  try {
    const db = getDatabase();
    const { status } = req.query;
    const restaurantId = req.params.restaurantId;

    let whereClause = 'WHERE o.restaurant_id = ?';
    const params = [restaurantId];

    if (status && status !== 'all') {
      whereClause += ' AND o.status = ?';
      params.push(status);
    }

    const outputs = db.prepare(`
      SELECT
        o.*,
        COALESCE(items.items_count, 0) as items_count,
        COALESCE(items.total_cost, 0) as total_cost
      FROM restaurant_stock_outputs o
      LEFT JOIN (
        SELECT
          output_id,
          COUNT(*) as items_count,
          SUM(COALESCE(total_cost, quantity * unit_cost, 0)) as total_cost
        FROM restaurant_stock_output_items
        WHERE restaurant_id = ?
        GROUP BY output_id
      ) items ON o.id = items.output_id
      ${whereClause}
      ORDER BY o.created_at DESC
    `).all(restaurantId, ...params);

    res.json({ success: true, data: outputs });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/outputs/stats
router.get('/:restaurantId/stock/outputs/stats', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;

    const countStats = db.prepare(`
      SELECT
        COUNT(*) as total_outputs,
        COUNT(CASE WHEN status = 'validated' THEN 1 END) as validated_count,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_count
      FROM restaurant_stock_outputs
      WHERE restaurant_id = ?
    `).get(restaurantId);

    let totalCost = 0;
    try {
      const costResult = db.prepare(`
        SELECT COALESCE(SUM(i.total_cost), 0) as total_cost
        FROM restaurant_stock_output_items i
        JOIN restaurant_stock_outputs o ON i.output_id = o.id
        WHERE i.restaurant_id = ? AND o.status = 'validated'
      `).get(restaurantId);
      totalCost = costResult?.total_cost || 0;
    } catch (e) {}

    res.json({
      success: true,
      data: {
        total_outputs: countStats?.total_outputs || 0,
        validated_count: countStats?.validated_count || 0,
        cancelled_count: countStats?.cancelled_count || 0,
        total_cost: totalCost
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/outputs/:id
router.get('/:restaurantId/stock/outputs/:id', (req, res) => {
  try {
    const db = getDatabase();
    const output = db.prepare(`
      SELECT * FROM restaurant_stock_outputs WHERE id = ? AND restaurant_id = ?
    `).get(req.params.id, req.params.restaurantId);

    if (!output) {
      return res.status(404).json({ success: false, error: 'Sortie non trouvée' });
    }

    const items = db.prepare(`
      SELECT * FROM restaurant_stock_output_items WHERE output_id = ? AND restaurant_id = ?
    `).all(req.params.id, req.params.restaurantId);

    output.items = items;
    output.items_count = items.length;
    output.total_cost = items.reduce((sum, item) => sum + (item.total_cost || 0), 0);

    res.json({ success: true, data: output });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /stock/outputs - Créer une sortie
router.post('/:restaurantId/stock/outputs', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const id = uuidv4();
    const now = Date.now();
    const { reference, destination, recipient_name, reason, notes, items } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Aucun article fourni' });
    }

    const transaction = db.transaction(() => {
      // Créer la sortie
      db.prepare(`
        INSERT INTO restaurant_stock_outputs (id, restaurant_id, reference, destination, recipient_name, reason, notes, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'validated', ?)
      `).run(id, restaurantId, reference || `SOR-${now}`, destination || 'cuisine', recipient_name || '', reason || '', notes || '', now);

      // Créer les items et mettre à jour le stock
      for (const item of items) {
        const itemId = uuidv4();

        // Récupérer les infos de l'ingrédient
        let ingredientName = item.ingredient_name || item.name;
        let ingredientUnit = item.unit;
        let ingredientCost = item.unit_cost || 0;

        if (item.ingredient_id) {
          const ingredient = db.prepare(`
            SELECT name, unit, cost_per_unit FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?
          `).get(item.ingredient_id, restaurantId);
          if (ingredient) {
            ingredientName = ingredientName || ingredient.name;
            ingredientUnit = ingredientUnit || ingredient.unit;
            ingredientCost = ingredientCost || ingredient.cost_per_unit || 0;
          }
        }

        const totalCost = item.total_cost || ((item.quantity || 0) * ingredientCost);

        // Créer l'item
        db.prepare(`
          INSERT INTO restaurant_stock_output_items (id, restaurant_id, output_id, ingredient_id, ingredient_name, quantity, unit, unit_cost, total_cost)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(itemId, restaurantId, id, item.ingredient_id || null, ingredientName || 'Inconnu', item.quantity || 0, ingredientUnit || 'unité', ingredientCost, totalCost);

        // Mettre à jour le stock
        if (item.ingredient_id) {
          db.prepare(`
            UPDATE restaurant_ingredients SET current_stock = current_stock - ? WHERE id = ? AND restaurant_id = ?
          `).run(item.quantity || 0, item.ingredient_id, restaurantId);

          // Créer le mouvement
          const movementId = uuidv4();
          db.prepare(`
            INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at)
            VALUES (?, ?, ?, 'out', ?, ?, ?, ?, ?, ?)
          `).run(movementId, restaurantId, item.ingredient_id, item.quantity || 0, ingredientCost, totalCost, id, reason || 'Sortie stock', now);
        }
      }

      recordCloudChange(db, restaurantId, 'stock_output', id, 'create', { id, reference, items });
    });

    transaction();
    res.json({ success: true, data: { id } });
  } catch (error) {
    console.error('[Stock Output] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH /stock/outputs/:id/cancel - Annuler une sortie
router.patch('/:restaurantId/stock/outputs/:id/cancel', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const outputId = req.params.id;

    const output = db.prepare(`
      SELECT * FROM restaurant_stock_outputs WHERE id = ? AND restaurant_id = ?
    `).get(outputId, restaurantId);

    if (!output) {
      return res.status(404).json({ success: false, error: 'Sortie non trouvée' });
    }

    if (output.status === 'cancelled') {
      return res.status(400).json({ success: false, error: 'Déjà annulée' });
    }

    const transaction = db.transaction(() => {
      // Mettre à jour le statut
      db.prepare(`
        UPDATE restaurant_stock_outputs SET status = 'cancelled', updated_at = ? WHERE id = ? AND restaurant_id = ?
      `).run(Date.now(), outputId, restaurantId);

      // Restaurer le stock
      const items = db.prepare(`
        SELECT * FROM restaurant_stock_output_items WHERE output_id = ? AND restaurant_id = ?
      `).all(outputId, restaurantId);

      for (const item of items) {
        if (item.ingredient_id) {
          db.prepare(`
            UPDATE restaurant_ingredients SET current_stock = current_stock + ? WHERE id = ? AND restaurant_id = ?
          `).run(item.quantity || 0, item.ingredient_id, restaurantId);

          // Créer un mouvement d'ajustement
          const movementId = uuidv4();
          db.prepare(`
            INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at)
            VALUES (?, ?, ?, 'adjustment', ?, ?, ?, ?, ?, ?)
          `).run(movementId, restaurantId, item.ingredient_id, item.quantity || 0, item.unit_cost || 0, item.total_cost || 0, outputId, 'Annulation sortie', Date.now());
        }
      }

      recordCloudChange(db, restaurantId, 'stock_output', outputId, 'update', { status: 'cancelled' });
    });

    transaction();
    res.json({ success: true, message: 'Sortie annulée' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/movements - Historique des mouvements
router.get('/:restaurantId/stock/movements', (req, res) => {
  try {
    const db = getDatabase();
    const { type, ingredient_id, page = 1, limit = 500 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const restaurantId = req.params.restaurantId;

    // Mapping des types mobile → database
    const typeMapping = {
      'purchase': 'in',
      'output': 'out',
      'usage': 'out',
      'waste': 'waste',
      'adjustment': 'adjustment',
      'transfer': 'transfer',
      'in': 'in',
      'out': 'out'
    };

    let whereClause = 'WHERE m.restaurant_id = ?';
    const params = [restaurantId];

    if (type && type !== 'all') {
      const dbType = typeMapping[type] || type;
      whereClause += ' AND m.type = ?';
      params.push(dbType);
    }
    if (ingredient_id) {
      whereClause += ' AND m.ingredient_id = ?';
      params.push(ingredient_id);
    }

    const countResult = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_stock_movements m ${whereClause}
    `).get(...params);

    const rawMovements = db.prepare(`
      SELECT m.*, i.name as ingredient_name, i.unit as ingredient_unit, i.current_stock
      FROM restaurant_stock_movements m
      LEFT JOIN restaurant_ingredients i ON m.ingredient_id = i.id AND m.restaurant_id = i.restaurant_id
      ${whereClause}
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    // Mapper les types et ajuster les quantités
    const movements = rawMovements.map(m => {
      let mobileType = m.type;
      if (m.type === 'in') mobileType = 'purchase';
      else if (m.type === 'out') mobileType = 'output';

      const isExit = ['out', 'waste', 'transfer'].includes(m.type);
      const displayQuantity = isExit ? -Math.abs(m.quantity) : Math.abs(m.quantity);

      return {
        ...m,
        type: mobileType,
        quantity: displayQuantity,
        unit: m.ingredient_unit || m.unit || 'unité',
        unit_cost: m.cost_per_unit || 0,
        quantity_after: m.current_stock || 0,
        quantity_before: isExit
          ? (m.current_stock || 0) + Math.abs(m.quantity)
          : (m.current_stock || 0) - Math.abs(m.quantity)
      };
    });

    res.json({
      success: true,
      data: movements,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult?.count || 0,
        totalPages: Math.ceil((countResult?.count || 0) / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/stats - Statistiques du stock (aligné avec cloudSync)
router.get('/:restaurantId/stock/stats', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;

    // Compter les ingrédients
    const totalIngredients = db.prepare(
      'SELECT COUNT(*) as count FROM restaurant_ingredients WHERE restaurant_id = ?'
    ).get(restaurantId)?.count || 0;

    // Stock bas (stock <= min mais > 0)
    const lowStockCount = db.prepare(
      'SELECT COUNT(*) as count FROM restaurant_ingredients WHERE restaurant_id = ? AND current_stock <= min_stock AND current_stock > 0'
    ).get(restaurantId)?.count || 0;

    // Rupture de stock (stock <= 0)
    const outOfStockCount = db.prepare(
      'SELECT COUNT(*) as count FROM restaurant_ingredients WHERE restaurant_id = ? AND current_stock <= 0'
    ).get(restaurantId)?.count || 0;

    // Valeur totale du stock
    const totalValue = db.prepare(
      'SELECT COALESCE(SUM(current_stock * cost_per_unit), 0) as total FROM restaurant_ingredients WHERE restaurant_id = ?'
    ).get(restaurantId)?.total || 0;

    // Derniers mouvements de stock
    let recentMovements = [];
    try {
      recentMovements = db.prepare(`
        SELECT sm.*, i.name as ingredient_name, i.unit
        FROM restaurant_stock_movements sm
        LEFT JOIN restaurant_ingredients i ON sm.ingredient_id = i.id
        WHERE sm.restaurant_id = ?
        ORDER BY sm.created_at DESC
        LIMIT 5
      `).all(restaurantId);
    } catch (e) {
      // Table peut ne pas exister
    }

    res.json({
      success: true,
      data: {
        totalIngredients,
        totalItems: totalIngredients,
        lowStockCount,
        outOfStockCount,
        totalValue,
        healthy: totalIngredients - lowStockCount - outOfStockCount,
        recentMovements
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/purchases - Liste des achats
router.get('/:restaurantId/stock/purchases', (req, res) => {
  try {
    const db = getDatabase();
    const purchases = db.prepare(`
      SELECT p.*,
        COALESCE(items.items_count, 0) as items_count
      FROM restaurant_stock_purchases p
      LEFT JOIN (
        SELECT purchase_id, COUNT(*) as items_count
        FROM restaurant_stock_purchase_items
        WHERE restaurant_id = ?
        GROUP BY purchase_id
      ) items ON p.id = items.purchase_id
      WHERE p.restaurant_id = ?
      ORDER BY p.created_at DESC
    `).all(req.params.restaurantId, req.params.restaurantId);

    res.json({ success: true, data: purchases });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/purchases/:id - Détail d'un achat
router.get('/:restaurantId/stock/purchases/:id', (req, res) => {
  try {
    const db = getDatabase();
    const purchase = db.prepare('SELECT * FROM restaurant_stock_purchases WHERE id = ? AND restaurant_id = ?')
      .get(req.params.id, req.params.restaurantId);

    if (!purchase) {
      return res.status(404).json({ success: false, error: 'Achat non trouvé' });
    }

    // Récupérer les items
    purchase.items = db.prepare('SELECT * FROM restaurant_stock_purchase_items WHERE purchase_id = ? AND restaurant_id = ?')
      .all(req.params.id, req.params.restaurantId);

    res.json({ success: true, data: purchase });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /stock/purchases - Créer un achat
router.post('/:restaurantId/stock/purchases', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const id = uuidv4();
    const now = Date.now();
    const { reference, supplier_id, supplier_name, notes, items } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Aucun article fourni' });
    }

    const transaction = db.transaction(() => {
      // Calculer le total
      const total_amount = items.reduce((sum, item) => sum + ((item.quantity || 0) * (item.unit_cost || 0)), 0);

      // Créer l'achat
      db.prepare(`
        INSERT INTO restaurant_stock_purchases (id, restaurant_id, reference, supplier_id, supplier_name, notes, total_amount, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?)
      `).run(id, restaurantId, reference || `ACH-${now}`, supplier_id || null, supplier_name || '', notes || '', total_amount, now);

      // Créer les items et mettre à jour le stock
      for (const item of items) {
        const itemId = uuidv4();

        // Récupérer les infos de l'ingrédient
        let ingredientName = item.ingredient_name || item.name;
        let ingredientUnit = item.unit;

        if (item.ingredient_id) {
          const ingredient = db.prepare('SELECT name, unit FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?')
            .get(item.ingredient_id, restaurantId);
          if (ingredient) {
            ingredientName = ingredientName || ingredient.name;
            ingredientUnit = ingredientUnit || ingredient.unit;
          }
        }

        const totalCost = (item.quantity || 0) * (item.unit_cost || 0);

        // Créer l'item
        db.prepare(`
          INSERT INTO restaurant_stock_purchase_items (id, restaurant_id, purchase_id, ingredient_id, ingredient_name, quantity, unit, unit_cost, total_cost)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(itemId, restaurantId, id, item.ingredient_id || null, ingredientName || 'Inconnu', item.quantity || 0, ingredientUnit || 'unité', item.unit_cost || 0, totalCost);

        // Mettre à jour le stock
        if (item.ingredient_id) {
          db.prepare('UPDATE restaurant_ingredients SET current_stock = current_stock + ? WHERE id = ? AND restaurant_id = ?')
            .run(item.quantity || 0, item.ingredient_id, restaurantId);

          // Créer le mouvement
          const movementId = uuidv4();
          db.prepare(`
            INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at)
            VALUES (?, ?, ?, 'in', ?, ?, ?, ?, ?, ?)
          `).run(movementId, restaurantId, item.ingredient_id, item.quantity || 0, item.unit_cost || 0, totalCost, id, 'Achat stock', now);
        }
      }

      recordCloudChange(db, restaurantId, 'stock_purchase', id, 'create', { id, reference, items });
    });

    transaction();
    res.json({ success: true, data: { id } });
  } catch (error) {
    console.error('[Stock Purchase] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/waste - Pertes/gaspillage
router.get('/:restaurantId/stock/waste', (req, res) => {
  try {
    const db = getDatabase();
    const waste = db.prepare(`
      SELECT m.*, i.name as ingredient_name
      FROM restaurant_stock_movements m
      LEFT JOIN restaurant_ingredients i ON m.ingredient_id = i.id AND m.restaurant_id = i.restaurant_id
      WHERE m.restaurant_id = ? AND m.type = 'waste'
      ORDER BY m.created_at DESC
    `).all(req.params.restaurantId);

    res.json({ success: true, data: waste });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/suppliers - Fournisseurs
router.get('/:restaurantId/stock/suppliers', (req, res) => {
  try {
    const db = getDatabase();
    // Créer la table si elle n'existe pas
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurant_stock_suppliers (
        id TEXT NOT NULL,
        restaurant_id TEXT NOT NULL,
        name TEXT NOT NULL,
        contact TEXT,
        phone TEXT,
        email TEXT,
        address TEXT,
        notes TEXT,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER,
        updated_at INTEGER,
        PRIMARY KEY (id, restaurant_id)
      )
    `);

    const suppliers = db.prepare(`
      SELECT * FROM restaurant_stock_suppliers WHERE restaurant_id = ? ORDER BY name
    `).all(req.params.restaurantId);

    res.json({ success: true, data: suppliers });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/suppliers/:id - Fournisseur par ID
router.get('/:restaurantId/stock/suppliers/:id', (req, res) => {
  try {
    const db = getDatabase();
    const supplier = db.prepare(`
      SELECT * FROM restaurant_stock_suppliers WHERE id = ? AND restaurant_id = ?
    `).get(req.params.id, req.params.restaurantId);

    if (!supplier) {
      return res.status(404).json({ success: false, error: 'Fournisseur non trouvé' });
    }

    res.json({ success: true, data: supplier });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /stock/suppliers - Créer un fournisseur
router.post('/:restaurantId/stock/suppliers', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const id = req.body.id || uuidv4();
    const now = Date.now();
    const { name, contact, phone, email, address, notes, is_active } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, error: 'Le nom est requis' });
    }

    db.prepare(`
      INSERT INTO restaurant_stock_suppliers (id, restaurant_id, name, contact, phone, email, address, notes, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, restaurantId, name, contact || '', phone || '', email || '', address || '', notes || '', is_active !== undefined ? is_active : 1, now, now);

    const supplier = db.prepare('SELECT * FROM restaurant_stock_suppliers WHERE id = ? AND restaurant_id = ?').get(id, restaurantId);

    recordCloudChange(db, restaurantId, 'stock_supplier', id, 'create', supplier);

    res.json({ success: true, data: supplier });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /stock/suppliers/:id - Modifier un fournisseur
router.put('/:restaurantId/stock/suppliers/:id', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const supplierId = req.params.id;
    const now = Date.now();

    const existing = db.prepare('SELECT * FROM restaurant_stock_suppliers WHERE id = ? AND restaurant_id = ?')
      .get(supplierId, restaurantId);

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Fournisseur non trouvé' });
    }

    const { name, contact, phone, email, address, notes, is_active } = req.body;

    db.prepare(`
      UPDATE restaurant_stock_suppliers
      SET name = COALESCE(?, name),
          contact = COALESCE(?, contact),
          phone = COALESCE(?, phone),
          email = COALESCE(?, email),
          address = COALESCE(?, address),
          notes = COALESCE(?, notes),
          is_active = COALESCE(?, is_active),
          updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(name, contact, phone, email, address, notes, is_active, now, supplierId, restaurantId);

    const supplier = db.prepare('SELECT * FROM restaurant_stock_suppliers WHERE id = ? AND restaurant_id = ?').get(supplierId, restaurantId);

    recordCloudChange(db, restaurantId, 'stock_supplier', supplierId, 'update', supplier);

    res.json({ success: true, data: supplier });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /stock/suppliers/:id - Supprimer un fournisseur
router.delete('/:restaurantId/stock/suppliers/:id', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const supplierId = req.params.id;

    const existing = db.prepare('SELECT * FROM restaurant_stock_suppliers WHERE id = ? AND restaurant_id = ?')
      .get(supplierId, restaurantId);

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Fournisseur non trouvé' });
    }

    db.prepare('DELETE FROM restaurant_stock_suppliers WHERE id = ? AND restaurant_id = ?')
      .run(supplierId, restaurantId);

    recordCloudChange(db, restaurantId, 'stock_supplier', supplierId, 'delete', null);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Settings ---
router.get('/:restaurantId/settings', (req, res) => {
  try {
    const db = getDatabase();
    const settings = db.prepare('SELECT * FROM restaurant_settings WHERE restaurant_id = ?').get(req.params.restaurantId);
    res.json({ success: true, data: settings || {} });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/:restaurantId/settings', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const data = { ...req.body, updated_at: Date.now() };

    const existing = db.prepare('SELECT * FROM restaurant_settings WHERE restaurant_id = ?').get(restaurantId);

    if (existing) {
      const updates = [];
      const values = [];
      for (const [key, value] of Object.entries(data)) {
        if (key === 'restaurant_id') continue;
        updates.push(`${key} = ?`);
        values.push(value);
      }
      if (updates.length > 0) {
        values.push(restaurantId);
        db.prepare(`UPDATE restaurant_settings SET ${updates.join(', ')} WHERE restaurant_id = ?`).run(...values);
      }
    } else {
      db.prepare(
        `INSERT INTO restaurant_settings (restaurant_id, name, address, phone, email, website, opening_hours, tax_rate, currency, logo_url, updated_at, sync_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      ).run(restaurantId, data.name, data.address, data.phone, data.email, data.website, data.opening_hours, data.tax_rate, data.currency, data.logo_url, data.updated_at);
    }

    recordCloudChange(db, restaurantId, 'settings', restaurantId, 'update', data);

    res.json({ success: true, data: { restaurant_id: restaurantId, ...data } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Stats (lecture seule, depuis restaurant_stats) ---
router.get('/:restaurantId/stats', (req, res) => {
  try {
    const db = getDatabase();
    const stats = db.prepare('SELECT * FROM restaurant_stats WHERE restaurant_id = ? ORDER BY last_sync DESC LIMIT 1')
      .get(req.params.restaurantId);
    res.json({ success: true, data: stats || {} });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Sync Status ---
router.get('/:restaurantId/sync-status', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;

    const syncState = db.prepare('SELECT * FROM sync_state WHERE restaurant_id = ?').get(restaurantId);
    const license = db.prepare('SELECT last_sync, status FROM licenses WHERE restaurant_id = ? LIMIT 1').get(restaurantId);

    const pendingChanges = db.prepare(
      `SELECT COUNT(*) as count FROM sync_changelog WHERE restaurant_id = ? AND source = 'cloud' AND applied_to_local = 0`
    ).get(restaurantId);

    res.json({
      success: true,
      data: {
        syncState: syncState || { last_local_version: 0, last_cloud_version: 0, last_full_sync: null },
        lastLicenseSync: license ? license.last_sync : null,
        licenseStatus: license ? license.status : 'unknown',
        pendingCloudChanges: pendingChanges.count
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// ROUTES POUR DONNÉES OPÉRATIONNELLES (lecture seule)
// =====================================================

// --- Orders (Commandes) ---
router.get('/:restaurantId/orders', (req, res) => {
  try {
    const db = getDatabase();
    const { start, end, status, limit = 100, offset = 0 } = req.query;
    let query = 'SELECT * FROM restaurant_orders WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (start) {
      query += ' AND created_at >= ?';
      params.push(parseInt(start));
    }
    if (end) {
      query += ' AND created_at <= ?';
      params.push(parseInt(end));
    }
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const items = db.prepare(query).all(...params);

    // Compter le total
    let countQuery = 'SELECT COUNT(*) as total FROM restaurant_orders WHERE restaurant_id = ?';
    const countParams = [req.params.restaurantId];
    if (start) { countQuery += ' AND created_at >= ?'; countParams.push(parseInt(start)); }
    if (end) { countQuery += ' AND created_at <= ?'; countParams.push(parseInt(end)); }
    if (status) { countQuery += ' AND status = ?'; countParams.push(status); }
    const total = db.prepare(countQuery).get(...countParams);

    res.json({ success: true, data: items, total: total.total });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/:restaurantId/orders/:id', (req, res) => {
  try {
    const db = getDatabase();
    const order = db.prepare('SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?')
      .get(req.params.id, req.params.restaurantId);
    if (!order) return res.status(404).json({ success: false, error: 'Non trouvé' });

    // Récupérer les items de la commande
    order.items = db.prepare('SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?')
      .all(req.params.id, req.params.restaurantId);

    // Récupérer les paiements
    order.payments = db.prepare('SELECT * FROM restaurant_order_payments WHERE order_id = ? AND restaurant_id = ?')
      .all(req.params.id, req.params.restaurantId);

    res.json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Order Items ---
router.get('/:restaurantId/order-items', (req, res) => {
  try {
    const db = getDatabase();
    let query = 'SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (req.query.order_id) {
      query += ' AND order_id = ?';
      params.push(req.query.order_id);
    }

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Bill Sessions ---
router.get('/:restaurantId/bill-sessions', (req, res) => {
  try {
    const db = getDatabase();
    const { start, end, status, limit = 100, offset = 0 } = req.query;
    let query = 'SELECT * FROM restaurant_bill_sessions WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (start) { query += ' AND created_at >= ?'; params.push(parseInt(start)); }
    if (end) { query += ' AND created_at <= ?'; params.push(parseInt(end)); }
    if (status) { query += ' AND status = ?'; params.push(status); }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/:restaurantId/bill-sessions/:id', (req, res) => {
  try {
    const db = getDatabase();
    const session = db.prepare('SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?')
      .get(req.params.id, req.params.restaurantId);
    if (!session) return res.status(404).json({ success: false, error: 'Non trouvé' });

    // Récupérer les commandes de la session
    session.orders = db.prepare('SELECT * FROM restaurant_orders WHERE bill_session_id = ? AND restaurant_id = ?')
      .all(req.params.id, req.params.restaurantId);

    // Récupérer les paiements de la session
    session.payments = db.prepare('SELECT * FROM restaurant_bill_session_payments WHERE bill_session_id = ? AND restaurant_id = ?')
      .all(req.params.id, req.params.restaurantId);

    res.json({ success: true, data: session });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Payments ---
router.get('/:restaurantId/payments', (req, res) => {
  try {
    const db = getDatabase();
    const { start, end } = req.query;

    // Combiner les paiements de commandes et de sessions
    let orderPaymentsQuery = 'SELECT *, "order" as payment_type FROM restaurant_order_payments WHERE restaurant_id = ?';
    let sessionPaymentsQuery = 'SELECT *, "session" as payment_type FROM restaurant_bill_session_payments WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (start) {
      orderPaymentsQuery += ' AND created_at >= ?';
      sessionPaymentsQuery += ' AND created_at >= ?';
    }
    if (end) {
      orderPaymentsQuery += ' AND created_at <= ?';
      sessionPaymentsQuery += ' AND created_at <= ?';
    }

    const queryParams = [...params];
    if (start) queryParams.push(parseInt(start));
    if (end) queryParams.push(parseInt(end));

    const orderPayments = db.prepare(orderPaymentsQuery).all(...queryParams);
    const sessionPayments = db.prepare(sessionPaymentsQuery).all(...queryParams);

    const allPayments = [...orderPayments, ...sessionPayments].sort((a, b) => b.created_at - a.created_at);

    res.json({ success: true, data: allPayments });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Reservations ---
router.get('/:restaurantId/reservations', (req, res) => {
  try {
    const db = getDatabase();
    const { start, end, status } = req.query;
    let query = 'SELECT * FROM restaurant_reservations WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (start) { query += ' AND reservation_date >= ?'; params.push(parseInt(start)); }
    if (end) { query += ' AND reservation_date <= ?'; params.push(parseInt(end)); }
    if (status) { query += ' AND status = ?'; params.push(status); }

    query += ' ORDER BY reservation_date DESC, reservation_time DESC';

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/:restaurantId/reservations/:id', reservationCRUD.getById);
router.post('/:restaurantId/reservations', reservationCRUD.create);
router.put('/:restaurantId/reservations/:id', reservationCRUD.update);
router.delete('/:restaurantId/reservations/:id', reservationCRUD.delete);

// --- Takeaway Orders ---
router.get('/:restaurantId/takeaway-orders', (req, res) => {
  try {
    const db = getDatabase();
    const { start, end, status } = req.query;
    let query = 'SELECT * FROM restaurant_takeaway_orders WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (start) { query += ' AND created_at >= ?'; params.push(parseInt(start)); }
    if (end) { query += ' AND created_at <= ?'; params.push(parseInt(end)); }
    if (status) { query += ' AND status = ?'; params.push(status); }

    query += ' ORDER BY created_at DESC';

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/:restaurantId/takeaway-orders/:id', takeawayOrderCRUD.getById);

// --- Tips (Pourboires) ---
router.get('/:restaurantId/tips', (req, res) => {
  try {
    const db = getDatabase();
    const { start, end } = req.query;
    let query = 'SELECT * FROM restaurant_tips WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (start) { query += ' AND created_at >= ?'; params.push(parseInt(start)); }
    if (end) { query += ' AND created_at <= ?'; params.push(parseInt(end)); }

    query += ' ORDER BY created_at DESC';

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Alerts ---
router.get('/:restaurantId/alerts', (req, res) => {
  try {
    const db = getDatabase();
    const { is_read, severity, type } = req.query;
    let query = 'SELECT * FROM restaurant_alerts WHERE restaurant_id = ?';
    const params = [req.params.restaurantId];

    if (is_read !== undefined) { query += ' AND is_read = ?'; params.push(parseInt(is_read)); }
    if (severity) { query += ' AND severity = ?'; params.push(severity); }
    if (type) { query += ' AND type = ?'; params.push(type); }

    query += ' ORDER BY created_at DESC';

    const items = db.prepare(query).all(...params);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Support both PUT and PATCH for marking alerts as read
router.put('/:restaurantId/alerts/:id/read', (req, res) => {
  try {
    const db = getDatabase();
    db.prepare('UPDATE restaurant_alerts SET is_read = 1, read_at = ? WHERE id = ? AND restaurant_id = ?')
      .run(Date.now(), req.params.id, req.params.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.patch('/:restaurantId/alerts/:id/read', (req, res) => {
  try {
    const db = getDatabase();
    db.prepare('UPDATE restaurant_alerts SET is_read = 1, read_at = ? WHERE id = ? AND restaurant_id = ?')
      .run(Date.now(), req.params.id, req.params.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mark all alerts as read
router.patch('/:restaurantId/alerts/read-all', (req, res) => {
  try {
    const db = getDatabase();
    db.prepare('UPDATE restaurant_alerts SET is_read = 1, read_at = ? WHERE restaurant_id = ? AND is_read = 0')
      .run(Date.now(), req.params.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Connected Devices ---
router.get('/:restaurantId/connected-devices', connectedDeviceCRUD.getAll);

// =====================================================
// ROUTES POUR STATISTIQUES ET RAPPORTS
// =====================================================

// --- Dashboard Stats ---
router.get('/:restaurantId/dashboard', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = today.getTime();

    // Stats du jour
    const todayOrders = db.prepare(
      `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as revenue
       FROM restaurant_orders WHERE restaurant_id = ? AND created_at >= ?`
    ).get(restaurantId, todayTimestamp);

    const todayBillSessions = db.prepare(
      `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as revenue
       FROM restaurant_bill_sessions WHERE restaurant_id = ? AND status = 'paid' AND created_at >= ?`
    ).get(restaurantId, todayTimestamp);

    // Stats globales
    const totalStats = db.prepare('SELECT * FROM restaurant_stats WHERE restaurant_id = ?').get(restaurantId);

    // Alertes non lues
    const unreadAlerts = db.prepare(
      'SELECT COUNT(*) as count FROM restaurant_alerts WHERE restaurant_id = ? AND is_read = 0'
    ).get(restaurantId);

    // Stock bas (alertes stock_low)
    const lowStockAlerts = db.prepare(
      `SELECT COUNT(*) as count FROM restaurant_alerts
       WHERE restaurant_id = ? AND type = 'stock_low' AND is_read = 0`
    ).get(restaurantId);

    // Appareils connectés
    const onlineDevices = db.prepare(
      'SELECT COUNT(*) as count FROM restaurant_connected_devices WHERE restaurant_id = ? AND is_online = 1'
    ).get(restaurantId);

    res.json({
      success: true,
      data: {
        today: {
          orders: todayOrders.count,
          revenue: todayOrders.revenue,
          billSessions: todayBillSessions.count,
          billSessionsRevenue: todayBillSessions.revenue
        },
        total: totalStats || {},
        alerts: {
          unread: unreadAlerts.count,
          lowStock: lowStockAlerts.count
        },
        devices: {
          online: onlineDevices.count
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Sales History / Finance ---
router.get('/:restaurantId/sales-report', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end, groupBy = 'day' } = req.query;

    if (!start || !end) {
      return res.status(400).json({ success: false, error: 'start et end requis' });
    }

    const startTs = parseInt(start);
    const endTs = parseInt(end);

    // Ventes par commandes
    const orders = db.prepare(
      `SELECT * FROM restaurant_orders
       WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ? AND status != 'cancelled'
       ORDER BY created_at ASC`
    ).all(restaurantId, startTs, endTs);

    // Paiements
    const orderPayments = db.prepare(
      `SELECT * FROM restaurant_order_payments
       WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?`
    ).all(restaurantId, startTs, endTs);

    const sessionPayments = db.prepare(
      `SELECT * FROM restaurant_bill_session_payments
       WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?`
    ).all(restaurantId, startTs, endTs);

    // Calculer les totaux
    const totalRevenue = orders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
    const totalOrders = orders.length;
    const totalTips = [...orderPayments, ...sessionPayments].reduce((sum, p) => sum + (p.tip_amount || 0), 0);

    // Grouper par jour/semaine/mois si nécessaire
    const salesByPeriod = {};
    orders.forEach(order => {
      const date = new Date(order.created_at);
      let key;
      if (groupBy === 'day') {
        key = date.toISOString().split('T')[0];
      } else if (groupBy === 'week') {
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay());
        key = weekStart.toISOString().split('T')[0];
      } else if (groupBy === 'month') {
        key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      }

      if (!salesByPeriod[key]) {
        salesByPeriod[key] = { orders: 0, revenue: 0 };
      }
      salesByPeriod[key].orders++;
      salesByPeriod[key].revenue += order.total_amount || 0;
    });

    res.json({
      success: true,
      data: {
        summary: {
          totalOrders,
          totalRevenue,
          totalTips,
          averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0
        },
        byPeriod: Object.entries(salesByPeriod).map(([period, data]) => ({
          period,
          ...data
        })),
        orders,
        payments: [...orderPayments, ...sessionPayments]
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Staff Performance ---
router.get('/:restaurantId/staff-performance', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end } = req.query;

    if (!start || !end) {
      return res.status(400).json({ success: false, error: 'start et end requis' });
    }

    const startTs = parseInt(start);
    const endTs = parseInt(end);

    // Récupérer les utilisateurs
    const users = db.prepare('SELECT * FROM restaurant_users WHERE restaurant_id = ?').all(restaurantId);

    // Récupérer les commandes par serveur
    const ordersByServer = db.prepare(
      `SELECT server_name, server_id, COUNT(*) as order_count, COALESCE(SUM(total_amount), 0) as total_sales
       FROM restaurant_orders
       WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ? AND status != 'cancelled'
       GROUP BY server_id, server_name`
    ).all(restaurantId, startTs, endTs);

    // Récupérer les pourboires par serveur
    const tipsByServer = db.prepare(
      `SELECT user_id, COALESCE(SUM(amount), 0) as total_tips
       FROM restaurant_tips
       WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
       GROUP BY user_id`
    ).all(restaurantId, startTs, endTs);

    // Combiner les données
    const performance = users.map(user => {
      const serverOrders = ordersByServer.find(o => o.server_id === user.id) || { order_count: 0, total_sales: 0 };
      const serverTips = tipsByServer.find(t => t.user_id === user.id) || { total_tips: 0 };

      return {
        id: user.id,
        name: user.full_name,
        role: user.role,
        orderCount: serverOrders.order_count,
        totalSales: serverOrders.total_sales,
        totalTips: serverTips.total_tips,
        averageOrderValue: serverOrders.order_count > 0 ? serverOrders.total_sales / serverOrders.order_count : 0
      };
    });

    res.json({
      success: true,
      data: performance.filter(p => p.orderCount > 0 || p.totalTips > 0)
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// ROUTES STATS MANQUANTES POUR LE DASHBOARD
// =====================================================

// --- Stats Daily ---
router.get('/:restaurantId/stats/daily', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = today.getTime();

    // Commandes du jour
    const todayOrders = db.prepare(`
      SELECT
        COUNT(*) as total_orders,
        COUNT(CASE WHEN status IN ('served', 'completed') THEN 1 END) as served_orders,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders,
        COALESCE(SUM(CASE WHEN status IN ('served', 'completed') THEN total_amount ELSE 0 END), 0) as served_revenue,
        COALESCE(SUM(total_amount), 0) as total_revenue
      FROM restaurant_orders
      WHERE restaurant_id = ? AND created_at >= ?
    `).get(restaurantId, todayTimestamp);

    // Articles menu
    const menuCount = db.prepare('SELECT COUNT(*) as count FROM restaurant_menu_items WHERE restaurant_id = ?').get(restaurantId);

    // Utilisateurs
    const userCount = db.prepare('SELECT COUNT(*) as count FROM restaurant_users WHERE restaurant_id = ?').get(restaurantId);

    // Tables
    const tableCount = db.prepare('SELECT COUNT(*) as count FROM restaurant_tables WHERE restaurant_id = ?').get(restaurantId);

    res.json({
      success: true,
      data: {
        today_orders: todayOrders?.total_orders || 0,
        today_served_orders: todayOrders?.served_orders || 0,
        today_cancelled_orders: todayOrders?.cancelled_orders || 0,
        today_revenue: todayOrders?.served_revenue || 0,
        total_menu_items: menuCount?.count || 0,
        total_users: userCount?.count || 0,
        total_tables: tableCount?.count || 0
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Stats Dashboard (complet) - aligné avec cloudSync ---
router.get('/:restaurantId/stats/dashboard', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;

    const now = Date.now();
    const todayStart = new Date().setHours(0, 0, 0, 0);
    // Même calcul que cloudSync: 7 derniers jours
    const weekStart = now - (7 * 24 * 60 * 60 * 1000);
    // Même calcul que cloudSync: 30 derniers jours
    const monthStart = now - (30 * 24 * 60 * 60 * 1000);

    // Helper pour les stats (comme cloudSync)
    const getOrderStats = (startTime, endTime = now) => {
      try {
        const stats = db.prepare(`
          SELECT
            COUNT(*) as orders,
            COALESCE(SUM(CASE WHEN status IN ('served', 'completed', 'paid') THEN total_amount ELSE 0 END), 0) as served_revenue,
            COUNT(CASE WHEN status IN ('served', 'completed', 'paid') THEN 1 END) as served_orders,
            COUNT(CASE WHEN status = 'new' THEN 1 END) as new_orders,
            COUNT(CASE WHEN status IN ('pending', 'preparing') THEN 1 END) as preparing_orders,
            COUNT(CASE WHEN status = 'ready' THEN 1 END) as ready_orders,
            COUNT(CASE WHEN status IN ('pending', 'preparing', 'ready', 'new') THEN 1 END) as active_orders,
            COUNT(CASE WHEN status NOT IN ('new', 'cancelled') THEN 1 END) as confirmed_orders,
            COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders,
            COALESCE(SUM(total_amount), 0) as revenue
          FROM restaurant_orders
          WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
        `).get(restaurantId, startTime, endTime);

        const avgOrder = stats.served_orders > 0 ? Math.round(stats.served_revenue / stats.served_orders) : 0;
        return { ...stats, average_order: avgOrder };
      } catch (e) {
        return { orders: 0, served_revenue: 0, served_orders: 0, new_orders: 0, preparing_orders: 0, ready_orders: 0, active_orders: 0, confirmed_orders: 0, cancelled_orders: 0, revenue: 0, average_order: 0 };
      }
    };

    // Stats du jour
    const todayStats = getOrderStats(todayStart);
    // Stats de la semaine (7 derniers jours)
    const weekStats = getOrderStats(weekStart);
    // Stats du mois (30 derniers jours)
    const monthStats = getOrderStats(monthStart);

    // Appareils connectés
    let devicesStats = { online: 0, total: 0 };
    try {
      const devices = db.prepare(`
        SELECT
          COUNT(*) as total,
          COUNT(CASE WHEN is_online = 1 THEN 1 END) as online
        FROM restaurant_connected_devices
        WHERE restaurant_id = ?
      `).get(restaurantId);
      devicesStats = { online: devices?.online || 0, total: devices?.total || 0 };
    } catch (e) {}

    // Solde caisse (comme cloudSync)
    let cashBalance = 0;
    try {
      const lastMovement = db.prepare(
        'SELECT balance FROM restaurant_cash_movements WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1'
      ).get(restaurantId);
      cashBalance = lastMovement?.balance || 0;
    } catch (e) {}

    // Tables
    let tablesStats = { total: 0, occupied: 0 };
    try {
      const tables = db.prepare(`
        SELECT COUNT(*) as total,
          COUNT(CASE WHEN status = 'occupied' THEN 1 END) as occupied
        FROM restaurant_tables WHERE restaurant_id = ?
      `).get(restaurantId);
      tablesStats = { total: tables?.total || 0, occupied: tables?.occupied || 0 };
    } catch (e) {}

    res.json({
      success: true,
      data: {
        today: {
          orders: todayStats.orders,
          revenue: todayStats.revenue,
          served_revenue: todayStats.served_revenue,
          served_orders: todayStats.served_orders,
          new_orders: todayStats.new_orders,
          preparing_orders: todayStats.preparing_orders,
          ready_orders: todayStats.ready_orders,
          active_orders: todayStats.active_orders,
          confirmed_orders: todayStats.confirmed_orders,
          cancelled_orders: todayStats.cancelled_orders,
          average_order: todayStats.average_order
        },
        week: {
          orders: weekStats.orders,
          revenue: weekStats.revenue,
          served_revenue: weekStats.served_revenue,
          served_orders: weekStats.served_orders,
          confirmed_orders: weekStats.confirmed_orders,
          cancelled_orders: weekStats.cancelled_orders
        },
        month: {
          orders: monthStats.orders,
          revenue: monthStats.revenue,
          served_revenue: monthStats.served_revenue,
          served_orders: monthStats.served_orders,
          confirmed_orders: monthStats.confirmed_orders,
          cancelled_orders: monthStats.cancelled_orders
        },
        tables: {
          total: tablesStats.total,
          occupied: tablesStats.occupied,
          free: tablesStats.total - tablesStats.occupied
        },
        cash: { balance: cashBalance },
        devices: {
          total: devicesStats.total,
          online: devicesStats.online
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Stats Filtered (par période) - aligné avec cloudSync ---
router.get('/:restaurantId/stats/filtered', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end } = req.query;
    const startTime = parseInt(start) || 0;
    const endTime = parseInt(end) || Date.now();

    let orderStats = {
      count: 0, revenue: 0, avgTicket: 0,
      served_orders: 0, served_revenue: 0,
      confirmed_orders: 0, cancelled_orders: 0,
      new_orders: 0, preparing_orders: 0, ready_orders: 0
    };

    try {
      const stats = db.prepare(`
        SELECT
          COUNT(*) as count,
          COALESCE(SUM(total_amount), 0) as revenue,
          COALESCE(SUM(CASE WHEN status IN ('served', 'completed', 'paid') THEN total_amount ELSE 0 END), 0) as served_revenue,
          COUNT(CASE WHEN status IN ('served', 'completed', 'paid') THEN 1 END) as served_orders,
          COUNT(CASE WHEN status = 'new' THEN 1 END) as new_orders,
          COUNT(CASE WHEN status IN ('pending', 'preparing') THEN 1 END) as preparing_orders,
          COUNT(CASE WHEN status = 'ready' THEN 1 END) as ready_orders,
          COUNT(CASE WHEN status NOT IN ('new', 'cancelled') THEN 1 END) as confirmed_orders,
          COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders
        FROM restaurant_orders
        WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
      `).get(restaurantId, startTime, endTime);

      orderStats = {
        count: stats?.count || 0,
        revenue: stats?.revenue || 0,
        avgTicket: stats?.served_orders > 0 ? Math.round(stats.served_revenue / stats.served_orders) : 0,
        served_orders: stats?.served_orders || 0,
        served_revenue: stats?.served_revenue || 0,
        new_orders: stats?.new_orders || 0,
        preparing_orders: stats?.preparing_orders || 0,
        ready_orders: stats?.ready_orders || 0,
        confirmed_orders: stats?.confirmed_orders || 0,
        cancelled_orders: stats?.cancelled_orders || 0
      };
    } catch (e) {
      console.error('[RestaurantAdmin] Erreur stats/filtered:', e.message);
    }

    // Tables occupées
    let tablesOccupied = 0, tablesTotal = 0;
    try {
      const tables = db.prepare(`
        SELECT COUNT(*) as total,
          COUNT(CASE WHEN status = 'occupied' THEN 1 END) as occupied
        FROM restaurant_tables WHERE restaurant_id = ?
      `).get(restaurantId);
      tablesOccupied = tables?.occupied || 0;
      tablesTotal = tables?.total || 0;
    } catch (e) {}

    // Format attendu par le Dashboard
    res.json({
      success: true,
      data: {
        sales: {
          total_sales: orderStats.revenue,
          total_orders: orderStats.count,
          served_orders: orderStats.served_orders,
          served_revenue: orderStats.served_revenue,
          average_order: orderStats.avgTicket,
          active_orders: orderStats.new_orders + orderStats.preparing_orders + orderStats.ready_orders,
          cancelled_orders: orderStats.cancelled_orders,
          new_orders: orderStats.new_orders,
          preparing_orders: orderStats.preparing_orders,
          ready_orders: orderStats.ready_orders,
          confirmed_orders: orderStats.confirmed_orders
        },
        tables: {
          occupied: tablesOccupied,
          total: tablesTotal
        },
        daily: [],
        expenses: { items: [], total: 0 },
        profit: orderStats.served_revenue
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Payment Stats ---
router.get('/:restaurantId/stats/payment-stats', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end } = req.query;

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [restaurantId];

    if (start) {
      whereClause += ' AND created_at >= ?';
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ' AND created_at <= ?';
      params.push(parseInt(end));
    }

    // Stats des paiements par méthode
    const paymentStats = db.prepare(`
      SELECT
        COALESCE(payment_method_name, 'Autre') as payment_method,
        COUNT(*) as count,
        COALESCE(SUM(amount), 0) as total
      FROM restaurant_order_payments
      ${whereClause}
      GROUP BY payment_method_name
      ORDER BY total DESC
    `).all(...params);

    // Aussi récupérer les paiements de sessions de facturation
    const sessionPaymentStats = db.prepare(`
      SELECT
        COALESCE(payment_method_name, 'Autre') as payment_method,
        COUNT(*) as count,
        COALESCE(SUM(amount), 0) as total
      FROM restaurant_bill_session_payments
      ${whereClause}
      GROUP BY payment_method_name
      ORDER BY total DESC
    `).all(...params);

    // Combiner les résultats
    const combined = {};
    [...paymentStats, ...sessionPaymentStats].forEach(stat => {
      const method = stat.payment_method || 'Autre';
      if (!combined[method]) {
        combined[method] = { payment_method: method, count: 0, total: 0 };
      }
      combined[method].count += stat.count;
      combined[method].total += stat.total;
    });

    res.json({
      success: true,
      data: Object.values(combined).sort((a, b) => b.total - a.total)
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Order Type Stats ---
router.get('/:restaurantId/stats/order-type-stats', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end } = req.query;

    let whereClause = 'WHERE restaurant_id = ? AND status IN (\'served\', \'completed\')';
    const params = [restaurantId];

    if (start) {
      whereClause += ' AND created_at >= ?';
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ' AND created_at <= ?';
      params.push(parseInt(end));
    }

    const orderTypeStats = db.prepare(`
      SELECT
        COALESCE(order_type, 'dine_in') as order_type,
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as total
      FROM restaurant_orders
      ${whereClause}
      GROUP BY order_type
      ORDER BY total DESC
    `).all(...params);

    res.json({
      success: true,
      data: orderTypeStats
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// ROUTES CASH MANQUANTES
// =====================================================

// --- Cash Movements ---
router.get('/:restaurantId/cash/movements', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end, type, limit = 100, offset = 0 } = req.query;

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [restaurantId];

    if (start) {
      whereClause += ' AND created_at >= ?';
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ' AND created_at <= ?';
      params.push(parseInt(end));
    }
    if (type) {
      whereClause += ' AND type = ?';
      params.push(type);
    }

    const movements = db.prepare(`
      SELECT * FROM restaurant_cash_movements
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), parseInt(offset));

    res.json({ success: true, data: movements });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /cash/movements - Créer un mouvement de caisse
router.post('/:restaurantId/cash/movements', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const id = uuidv4();
    const now = Date.now();
    const { type, amount, description, reference, user_id, user_name } = req.body;

    const validTypes = ['in', 'out', 'open', 'close', 'deposit', 'withdrawal', 'opening', 'closing', 'sale', 'expense', 'payment', 'income', 'revenue'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ success: false, error: `Type invalide. Valides: ${validTypes.join(', ')}` });
    }

    if (!amount || amount <= 0) {
      return res.status(400).json({ success: false, error: 'Montant requis et doit être positif' });
    }

    db.prepare(`
      INSERT INTO restaurant_cash_movements (id, restaurant_id, type, amount, description, reference, user_id, user_name, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, restaurantId, type, amount, description || '', reference || '', user_id || null, user_name || '', now);

    const movement = db.prepare('SELECT * FROM restaurant_cash_movements WHERE id = ? AND restaurant_id = ?').get(id, restaurantId);

    recordCloudChange(db, restaurantId, 'cash_movement', id, 'create', movement);

    res.json({ success: true, data: movement });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Cash Balance ---
router.get('/:restaurantId/cash/balance', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;

    // Calculer le solde depuis les mouvements
    const balanceResult = db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type IN ('in', 'open', 'deposit', 'opening', 'sale', 'income', 'revenue') THEN amount ELSE 0 END), 0) as total_in,
        COALESCE(SUM(CASE WHEN type IN ('out', 'close', 'withdrawal', 'closing', 'expense', 'payment') THEN amount ELSE 0 END), 0) as total_out
      FROM restaurant_cash_movements
      WHERE restaurant_id = ?
    `).get(restaurantId);

    const balance = (balanceResult?.total_in || 0) - (balanceResult?.total_out || 0);

    res.json({
      success: true,
      data: {
        balance,
        total_in: balanceResult?.total_in || 0,
        total_out: balanceResult?.total_out || 0
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// ROUTE ORDER-PAYMENTS MANQUANTE
// =====================================================

router.get('/:restaurantId/order-payments', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end, limit = 500, offset = 0 } = req.query;

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [restaurantId];

    if (start) {
      whereClause += ' AND created_at >= ?';
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ' AND created_at <= ?';
      params.push(parseInt(end));
    }

    const payments = db.prepare(`
      SELECT * FROM restaurant_order_payments
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), parseInt(offset));

    res.json({ success: true, data: payments });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// ROUTE LICENSE/STATUS MANQUANTE
// =====================================================

router.get('/:restaurantId/license/status', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;

    // Récupérer les infos de licence
    const license = db.prepare(`
      SELECT id, license_key, status, plan, max_devices, activation_date, expiration_date, last_sync
      FROM licenses
      WHERE restaurant_id = ? AND status = 'active'
      LIMIT 1
    `).get(restaurantId);

    // Récupérer l'état de synchronisation
    const syncState = db.prepare('SELECT * FROM sync_state WHERE restaurant_id = ?').get(restaurantId);

    // Compter les changements en attente
    let pendingChanges = 0;
    try {
      const pending = db.prepare(`
        SELECT COUNT(*) as count FROM sync_changelog
        WHERE restaurant_id = ? AND source = 'cloud' AND applied_to_local = 0
      `).get(restaurantId);
      pendingChanges = pending?.count || 0;
    } catch (e) {}

    res.json({
      success: true,
      data: {
        licenseStatus: license?.status || 'unknown',
        plan: license?.plan || 'basic',
        maxDevices: license?.max_devices || 5,
        expirationDate: license?.expiration_date,
        lastLicenseSync: license?.last_sync,
        syncState: syncState || { last_local_version: 0, last_cloud_version: 0 },
        pendingCloudChanges: pendingChanges
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// ROUTES STATS ADDITIONNELLES
// =====================================================

// --- Finance Report ---
router.get('/:restaurantId/stats/finance/report', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end } = req.query;

    if (!start || !end) {
      return res.status(400).json({ success: false, error: 'start et end requis' });
    }

    const startTs = parseInt(start);
    const endTs = parseInt(end);

    // Revenus des commandes
    const orderRevenue = db.prepare(`
      SELECT
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as total,
        COALESCE(SUM(CASE WHEN status IN ('served', 'completed') THEN total_amount ELSE 0 END), 0) as confirmed
      FROM restaurant_orders
      WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
    `).get(restaurantId, startTs, endTs);

    // Paiements
    const payments = db.prepare(`
      SELECT
        payment_method,
        COUNT(*) as count,
        COALESCE(SUM(amount), 0) as total
      FROM restaurant_order_payments
      WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
      GROUP BY payment_method
    `).all(restaurantId, startTs, endTs);

    // Dépenses
    const expenses = db.prepare(`
      SELECT
        COALESCE(category, 'Autre') as category,
        COUNT(*) as count,
        COALESCE(SUM(amount), 0) as total
      FROM restaurant_expenses
      WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
      GROUP BY category
    `).all(restaurantId, startTs, endTs);

    const totalExpenses = expenses.reduce((sum, e) => sum + e.total, 0);
    const totalPayments = payments.reduce((sum, p) => sum + p.total, 0);

    res.json({
      success: true,
      data: {
        period: { start: startTs, end: endTs },
        revenue: {
          total: orderRevenue?.total || 0,
          confirmed: orderRevenue?.confirmed || 0,
          orderCount: orderRevenue?.count || 0
        },
        payments: {
          total: totalPayments,
          byMethod: payments
        },
        expenses: {
          total: totalExpenses,
          byCategory: expenses
        },
        profit: (orderRevenue?.confirmed || 0) - totalExpenses
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Stats Staff Performance avec dates optionnelles ---
router.get('/:restaurantId/stats/staff-performance', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end } = req.query;

    let whereClause = 'WHERE restaurant_id = ? AND status != \'cancelled\'';
    const params = [restaurantId];

    if (start) {
      whereClause += ' AND created_at >= ?';
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ' AND created_at <= ?';
      params.push(parseInt(end));
    }

    const performance = db.prepare(`
      SELECT
        server_name,
        server_id,
        COUNT(*) as order_count,
        COALESCE(SUM(total_amount), 0) as total_sales,
        COALESCE(AVG(total_amount), 0) as average_order
      FROM restaurant_orders
      ${whereClause}
      GROUP BY server_id, server_name
      ORDER BY total_sales DESC
    `).all(...params);

    res.json({ success: true, data: performance });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Top Items ---
router.get('/:restaurantId/stats/top-items', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.params.restaurantId;
    const { start, end, limit = 10 } = req.query;

    let whereClause = 'WHERE oi.restaurant_id = ?';
    const params = [restaurantId];

    if (start) {
      whereClause += ' AND o.created_at >= ?';
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ' AND o.created_at <= ?';
      params.push(parseInt(end));
    }

    const topItems = db.prepare(`
      SELECT
        oi.name,
        oi.menu_item_id,
        SUM(oi.quantity) as total_quantity,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as total_revenue
      FROM restaurant_order_items oi
      JOIN restaurant_orders o ON oi.order_id = o.id AND oi.restaurant_id = o.restaurant_id
      ${whereClause} AND o.status IN ('served', 'completed')
      GROUP BY oi.menu_item_id, oi.name
      ORDER BY total_quantity DESC
      LIMIT ?
    `).all(...params, parseInt(limit));

    res.json({ success: true, data: topItems });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
