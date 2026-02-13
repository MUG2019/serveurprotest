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
    order.items = db.prepare('SELECT * FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?')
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
    let query = 'SELECT * FROM restaurant_order_items WHERE restaurant_id = ?';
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

module.exports = router;
