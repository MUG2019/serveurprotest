/**
 * Routes API pour les appareils mobiles (fallback cloud)
 * Authentification via clé de licence
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { getDatabase } = require('../services/database');
const { authenticateMobile } = require('../middleware/mobileAuth');

// Toutes les routes nécessitent l'authentification mobile
router.use(authenticateMobile);

// --- Helper: enregistrer un changement dans sync_changelog ---
function recordChange(db, restaurantId, entityType, entityId, action, data) {
  const syncState = db.prepare('SELECT last_cloud_version FROM sync_state WHERE restaurant_id = ?').get(restaurantId);
  const newVersion = (syncState ? syncState.last_cloud_version : 0) + 1;

  db.prepare(
    `INSERT OR REPLACE INTO sync_state (restaurant_id, last_local_version, last_cloud_version)
     VALUES (?, COALESCE((SELECT last_local_version FROM sync_state WHERE restaurant_id = ?), 0), ?)`
  ).run(restaurantId, restaurantId, newVersion);

  db.prepare(
    `INSERT INTO sync_changelog (restaurant_id, entity_type, entity_id, action, data, source, sync_version, created_at)
     VALUES (?, ?, ?, ?, ?, 'cloud', ?, ?)`
  ).run(restaurantId, entityType, entityId, action, data ? JSON.stringify(data) : null, newVersion, Date.now());

  return newVersion;
}

// --- Auth: Vérifier les credentials utilisateur ---
router.post('/auth/login', (req, res) => {
  try {
    const db = getDatabase();
    const { username, password } = req.body;
    const restaurantId = req.restaurantId;

    const user = db.prepare(`
      SELECT * FROM restaurant_users
      WHERE restaurant_id = ? AND username = ? AND is_active = 1
    `).get(restaurantId, username);

    if (!user) {
      return res.status(401).json({ success: false, error: 'Utilisateur non trouvé' });
    }

    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ success: false, error: 'Mot de passe incorrect' });
    }

    // Mettre à jour last_login
    db.prepare(`
      UPDATE restaurant_users SET last_login = ? WHERE id = ? AND restaurant_id = ?
    `).run(Date.now(), user.id, restaurantId);

    // Retourner les infos utilisateur (sans le hash)
    const { password_hash, ...userInfo } = user;

    res.json({
      success: true,
      data: {
        user: userInfo,
        restaurantId,
        restaurantName: req.restaurantName
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Sync: Obtenir toutes les données pour synchronisation ---
router.get('/sync', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;

    const menuItems = db.prepare('SELECT * FROM restaurant_menu_items WHERE restaurant_id = ?').all(restaurantId);
    const categories = db.prepare('SELECT * FROM restaurant_categories WHERE restaurant_id = ?').all(restaurantId);
    const tables = db.prepare('SELECT * FROM restaurant_tables WHERE restaurant_id = ?').all(restaurantId);
    const zones = db.prepare('SELECT * FROM restaurant_zones WHERE restaurant_id = ?').all(restaurantId);
    const paymentMethods = db.prepare('SELECT * FROM restaurant_payment_methods WHERE restaurant_id = ? AND is_active = 1').all(restaurantId);
    const modifierGroups = db.prepare('SELECT * FROM restaurant_modifier_groups WHERE restaurant_id = ?').all(restaurantId);
    const modifiers = db.prepare('SELECT * FROM restaurant_modifiers WHERE restaurant_id = ?').all(restaurantId);

    // Commandes actives
    const activeOrders = db.prepare(`
      SELECT * FROM restaurant_orders
      WHERE restaurant_id = ? AND status NOT IN ('served', 'cancelled')
      ORDER BY created_at DESC
    `).all(restaurantId);

    // Items des commandes actives
    const orderIds = activeOrders.map(o => o.id);
    let orderItems = [];
    if (orderIds.length > 0) {
      const placeholders = orderIds.map(() => '?').join(',');
      orderItems = db.prepare(`
        SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes
        FROM restaurant_order_items
        WHERE restaurant_id = ? AND order_id IN (${placeholders})
      `).all(restaurantId, ...orderIds);
    }

    // Attacher les items aux commandes
    const ordersWithItems = activeOrders.map(order => ({
      ...order,
      items: orderItems.filter(item => item.order_id === order.id)
    }));

    // Sessions ouvertes
    const openSessions = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE restaurant_id = ? AND status = 'open'
    `).all(restaurantId);

    res.json({
      success: true,
      data: {
        menuItems,
        categories,
        tables,
        zones,
        paymentMethods,
        modifierGroups,
        modifiers,
        orders: ordersWithItems,
        billSessions: openSessions,
        timestamp: Date.now()
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Orders: Créer une commande ---
router.post('/orders', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const order = req.body;
    const now = Date.now();

    const orderId = order.id || uuidv4();

    // Gérer la session de facturation
    let billSessionId = order.bill_session_id;
    if (!billSessionId) {
      const existingSession = db.prepare(`
        SELECT id FROM restaurant_bill_sessions
        WHERE restaurant_id = ? AND table_name = ? AND status = 'open'
      `).get(restaurantId, order.table_name);

      if (existingSession) {
        billSessionId = existingSession.id;
      } else {
        billSessionId = uuidv4();
        db.prepare(`
          INSERT INTO restaurant_bill_sessions (id, restaurant_id, table_name, status, total_amount, server_name, created_at, updated_at)
          VALUES (?, ?, ?, 'open', 0, ?, ?, ?)
        `).run(billSessionId, restaurantId, order.table_name, order.server_name || '', now, now);
      }
    }

    // Créer la commande
    db.prepare(`
      INSERT INTO restaurant_orders (id, restaurant_id, table_name, bill_session_id, total_amount, status, server_name, device_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'new', ?, ?, ?, ?)
    `).run(orderId, restaurantId, order.table_name, billSessionId, order.total_amount || 0, order.server_name || '', req.deviceId, now, now);

    // Créer les items
    if (order.items && order.items.length > 0) {
      const insertItem = db.prepare(`
        INSERT INTO restaurant_order_items (id, restaurant_id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of order.items) {
        insertItem.run(
          item.id || uuidv4(),
          restaurantId,
          orderId,
          item.menu_item_id || null,
          item.name,
          item.category || '',
          item.quantity || 1,
          item.unit_price || item.price || 0,
          item.total_price || (item.quantity || 1) * (item.unit_price || item.price || 0),
          item.notes || ''
        );
      }
    }

    // Mettre à jour le total de la session
    db.prepare(`
      UPDATE restaurant_bill_sessions SET total_amount = total_amount + ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(order.total_amount || 0, now, billSessionId, restaurantId);

    // Mettre à jour la table
    db.prepare(`
      UPDATE restaurant_tables SET status = 'occupied', last_updated = ?
      WHERE restaurant_id = ? AND table_name = ?
    `).run(now, restaurantId, order.table_name);

    // Récupérer la commande créée
    const createdOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    createdOrder.items = db.prepare(`
      SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
    `).all(orderId, restaurantId);

    const billSession = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(billSessionId, restaurantId);

    recordChange(db, restaurantId, 'order', orderId, 'create', createdOrder);

    // Broadcast via CloudSocketService si disponible
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('order_created', createdOrder);
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('bill_session_updated', billSession);
    }

    res.json({ success: true, data: { order: createdOrder, billSession } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Orders: Modifier le statut ---
router.put('/orders/:id/status', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const orderId = req.params.id;
    const { status } = req.body;
    const now = Date.now();

    const updateFields = { status, updated_at: now };
    if (status === 'preparing') updateFields.preparation_started_at = now;
    if (status === 'ready') updateFields.ready_at = now;
    if (status === 'served') updateFields.served_at = now;

    const setClauses = Object.keys(updateFields).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updateFields), orderId, restaurantId];

    db.prepare(`
      UPDATE restaurant_orders SET ${setClauses}
      WHERE id = ? AND restaurant_id = ?
    `).run(...values);

    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (updatedOrder) {
      updatedOrder.items = db.prepare(`
        SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
      `).all(orderId, restaurantId);

      recordChange(db, restaurantId, 'order', orderId, 'update', { status });

      const cloudSocketService = req.app.get('cloudSocketService');
      if (cloudSocketService) {
        cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('order_updated', updatedOrder);
      }
    }

    res.json({ success: true, data: updatedOrder });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Orders: Liste des commandes actives ---
router.get('/orders/active', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;

    const orders = db.prepare(`
      SELECT * FROM restaurant_orders
      WHERE restaurant_id = ? AND status NOT IN ('served', 'cancelled')
      ORDER BY created_at DESC
    `).all(restaurantId);

    // Récupérer les items
    for (const order of orders) {
      order.items = db.prepare(`
        SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
      `).all(order.id, restaurantId);
    }

    res.json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Bill Sessions ---
router.post('/bill-sessions', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const { tableName, serverName, customersCount } = req.body;
    const now = Date.now();

    const sessionId = uuidv4();

    db.prepare(`
      INSERT INTO restaurant_bill_sessions (id, restaurant_id, table_name, status, total_amount, server_name, customers_count, created_at, updated_at)
      VALUES (?, ?, ?, 'open', 0, ?, ?, ?, ?)
    `).run(sessionId, restaurantId, tableName, serverName || '', customersCount || 1, now, now);

    // Mettre à jour la table
    db.prepare(`
      UPDATE restaurant_tables SET status = 'occupied', last_updated = ?
      WHERE restaurant_id = ? AND table_name = ?
    `).run(now, restaurantId, tableName);

    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, restaurantId);

    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('bill_session_created', session);
    }

    res.json({ success: true, data: session });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/bill-sessions/:id/close', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const sessionId = req.params.id;
    const now = Date.now();

    db.prepare(`
      UPDATE restaurant_bill_sessions SET status = 'closed', closed_at = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, now, sessionId, restaurantId);

    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, restaurantId);

    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('bill_session_closed', session);
    }

    res.json({ success: true, data: session });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/bill-sessions/:id/pay', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const sessionId = req.params.id;
    const { paidAmount } = req.body;
    const now = Date.now();

    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, restaurantId);

    if (!session) {
      return res.status(404).json({ success: false, error: 'Session non trouvée' });
    }

    const amount = paidAmount || session.total_amount;

    db.prepare(`
      UPDATE restaurant_bill_sessions SET status = 'paid', paid_amount = ?, paid_at = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(amount, now, now, sessionId, restaurantId);

    // Libérer la table
    db.prepare(`
      UPDATE restaurant_tables SET status = 'free', last_updated = ?
      WHERE restaurant_id = ? AND table_name = ?
    `).run(now, restaurantId, session.table_name);

    const updatedSession = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, restaurantId);

    const table = db.prepare(`
      SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
    `).get(restaurantId, session.table_name);

    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('bill_session_paid', updatedSession);
      if (table) {
        cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('table_updated', table);
      }
    }

    res.json({ success: true, data: updatedSession });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/bill-sessions/:id/payments', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const sessionId = req.params.id;
    const { amount, paymentMethodId } = req.body;
    const now = Date.now();

    const paymentId = uuidv4();

    // Récupérer le nom de la méthode de paiement
    let paymentMethodName = 'Espèces';
    if (paymentMethodId) {
      const pm = db.prepare(`
        SELECT name FROM restaurant_payment_methods WHERE id = ? AND restaurant_id = ?
      `).get(paymentMethodId, restaurantId);
      if (pm) paymentMethodName = pm.name;
    }

    // Créer le paiement
    db.prepare(`
      INSERT INTO restaurant_bill_session_payments (id, restaurant_id, bill_session_id, payment_method_id, payment_method_name, amount, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(paymentId, restaurantId, sessionId, paymentMethodId, paymentMethodName, amount, now);

    // Mettre à jour la session
    db.prepare(`
      UPDATE restaurant_bill_sessions SET paid_amount = paid_amount + ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(amount, now, sessionId, restaurantId);

    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, restaurantId);

    // Vérifier si entièrement payé
    if (session && session.paid_amount >= session.total_amount) {
      db.prepare(`
        UPDATE restaurant_bill_sessions SET status = 'paid', paid_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(now, sessionId, restaurantId);

      // Libérer la table
      db.prepare(`
        UPDATE restaurant_tables SET status = 'free', last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(now, restaurantId, session.table_name);
    }

    const updatedSession = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, restaurantId);

    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('bill_session_updated', updatedSession);

      if (updatedSession.status === 'paid') {
        cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('bill_session_paid', updatedSession);
        const table = db.prepare(`
          SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
        `).get(restaurantId, session.table_name);
        if (table) {
          cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('table_updated', table);
        }
      }
    }

    res.json({ success: true, data: updatedSession });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Tables: Mettre à jour le statut ---
router.put('/tables/:tableName/status', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const tableName = req.params.tableName;
    const { status } = req.body;
    const now = Date.now();

    db.prepare(`
      UPDATE restaurant_tables SET status = ?, last_updated = ?
      WHERE restaurant_id = ? AND table_name = ?
    `).run(status, now, restaurantId, tableName);

    const table = db.prepare(`
      SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
    `).get(restaurantId, tableName);

    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && table) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('table_updated', table);
    }

    res.json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Menu: Modifier disponibilité ---
router.put('/menu/:id/availability', (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.restaurantId;
    const itemId = req.params.id;
    const { available } = req.body;

    db.prepare(`
      UPDATE restaurant_menu_items SET available = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(available ? 1 : 0, Date.now(), itemId, restaurantId);

    const item = db.prepare(`
      SELECT * FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?
    `).get(itemId, restaurantId);

    recordChange(db, restaurantId, 'menu_item', itemId, 'update', { available });

    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && item) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('menu_updated', item);
    }

    res.json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
