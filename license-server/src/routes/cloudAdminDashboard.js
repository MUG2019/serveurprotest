/**
 * Routes Admin Dashboard Cloud
 * Fournit les données temps réel pour le tableau de bord admin en mode cloud
 */

const express = require('express');
const router = express.Router();
const { cloudAuth, requireManager, requirePermission } = require('../middleware/cloudRoles');

// ============================================
// DASHBOARD PRINCIPAL
// ============================================

/**
 * GET /api/admin/dashboard
 * Récupère toutes les statistiques du dashboard en une seule requête
 */
router.get('/dashboard', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();
    const todayStart = new Date().setHours(0, 0, 0, 0);

    // Stats des commandes du jour
    const orderStats = db.prepare(`
      SELECT
        COUNT(*) as total_orders,
        COUNT(CASE WHEN status = 'new' THEN 1 END) as new_orders,
        COUNT(CASE WHEN status = 'preparing' THEN 1 END) as preparing_orders,
        COUNT(CASE WHEN status = 'ready' THEN 1 END) as ready_orders,
        COUNT(CASE WHEN status = 'served' THEN 1 END) as served_orders,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders,
        COALESCE(SUM(CASE WHEN status IN ('served', 'ready') THEN total_amount ELSE 0 END), 0) as revenue_today
      FROM restaurant_orders
      WHERE restaurant_id = ? AND created_at >= ?
    `).get(restaurantId, todayStart);

    // Temps moyen de préparation
    const avgPrepTime = db.prepare(`
      SELECT AVG(ready_at - preparation_started_at) as avg_prep_time
      FROM restaurant_orders
      WHERE restaurant_id = ?
        AND created_at >= ?
        AND ready_at IS NOT NULL
        AND preparation_started_at IS NOT NULL
    `).get(restaurantId, todayStart);

    // Stats des tables
    const tableStats = db.prepare(`
      SELECT
        COUNT(*) as total_tables,
        COUNT(CASE WHEN status = 'free' THEN 1 END) as free_tables,
        COUNT(CASE WHEN status = 'occupied' THEN 1 END) as occupied_tables,
        COUNT(CASE WHEN status = 'reserved' THEN 1 END) as reserved_tables
      FROM restaurant_tables
      WHERE restaurant_id = ?
    `).get(restaurantId);

    // Sessions de facturation ouvertes
    const billSessionStats = db.prepare(`
      SELECT
        COUNT(*) as open_sessions,
        COALESCE(SUM(total_amount), 0) as pending_revenue
      FROM restaurant_bill_sessions
      WHERE restaurant_id = ? AND status = 'open'
    `).get(restaurantId);

    // Commandes en attente depuis longtemps (> 15 min en new ou preparing)
    const delayedOrders = db.prepare(`
      SELECT COUNT(*) as count
      FROM restaurant_orders
      WHERE restaurant_id = ?
        AND status IN ('new', 'preparing')
        AND created_at < ?
    `).get(restaurantId, now - 15 * 60 * 1000);

    // Appareils connectés (via cloud)
    let connectedDevices = { total: 0, byType: {} };
    try {
      const devices = db.prepare(`
        SELECT device_type, COUNT(*) as count
        FROM active_cloud_devices
        WHERE restaurant_id = ? AND is_online = 1
        GROUP BY device_type
      `).all(restaurantId);

      connectedDevices.total = devices.reduce((acc, d) => acc + d.count, 0);
      connectedDevices.byType = devices.reduce((acc, d) => {
        acc[d.device_type] = d.count;
        return acc;
      }, {});
    } catch (e) {
      // Table peut ne pas exister
    }

    // Stats du personnel actif
    let activeStaff = 0;
    try {
      const staffCount = db.prepare(`
        SELECT COUNT(DISTINCT user_name) as count
        FROM active_cloud_devices
        WHERE restaurant_id = ? AND is_online = 1 AND user_name IS NOT NULL AND user_name != ''
      `).get(restaurantId);
      activeStaff = staffCount?.count || 0;
    } catch (e) {
      // Ignorer
    }

    res.json({
      success: true,
      data: {
        orders: {
          today: orderStats.total_orders || 0,
          new: orderStats.new_orders || 0,
          preparing: orderStats.preparing_orders || 0,
          ready: orderStats.ready_orders || 0,
          served: orderStats.served_orders || 0,
          cancelled: orderStats.cancelled_orders || 0,
          delayed: delayedOrders.count || 0
        },
        revenue: {
          today: orderStats.revenue_today || 0,
          pending: billSessionStats.pending_revenue || 0
        },
        tables: {
          total: tableStats.total_tables || 0,
          free: tableStats.free_tables || 0,
          occupied: tableStats.occupied_tables || 0,
          reserved: tableStats.reserved_tables || 0
        },
        billSessions: {
          open: billSessionStats.open_sessions || 0
        },
        performance: {
          avgPrepTimeMs: Math.round(avgPrepTime?.avg_prep_time || 0),
          avgPrepTimeMin: Math.round((avgPrepTime?.avg_prep_time || 0) / 60000)
        },
        devices: connectedDevices,
        activeStaff,
        timestamp: now
      }
    });

  } catch (error) {
    console.error('[CloudAdmin] Erreur dashboard:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// VUE DES COMMANDES ACTIVES
// ============================================

/**
 * GET /api/admin/active-orders-overview
 * Vue détaillée de toutes les commandes actives
 */
router.get('/active-orders-overview', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();

    // Récupérer les commandes actives
    const orders = db.prepare(`
      SELECT o.*,
        (? - o.created_at) / 60000 as minutes_since_created,
        CASE
          WHEN o.preparation_started_at IS NOT NULL
          THEN (? - o.preparation_started_at) / 60000
          ELSE NULL
        END as minutes_in_preparation
      FROM restaurant_orders o
      WHERE o.restaurant_id = ? AND o.status NOT IN ('served', 'cancelled')
      ORDER BY
        CASE o.status
          WHEN 'new' THEN 1
          WHEN 'preparing' THEN 2
          WHEN 'ready' THEN 3
        END,
        o.created_at ASC
    `).all(now, now, restaurantId);

    // Récupérer les items pour chaque commande
    const orderIds = orders.map(o => o.id);
    let orderItems = [];
    if (orderIds.length > 0) {
      orderItems = db.prepare(`
        SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes
        FROM restaurant_order_items
        WHERE restaurant_id = ? AND order_id IN (${orderIds.map(() => '?').join(',')})
      `).all(restaurantId, ...orderIds);
    }

    // Attacher les items et calculer les alertes
    const ordersWithDetails = orders.map(order => {
      const items = orderItems.filter(i => i.order_id === order.id);
      const alerts = [];

      // Alertes basées sur le temps
      if (order.status === 'new' && order.minutes_since_created > 5) {
        alerts.push({ type: 'warning', message: 'En attente depuis plus de 5 min' });
      }
      if (order.status === 'new' && order.minutes_since_created > 10) {
        alerts.push({ type: 'critical', message: 'En attente depuis plus de 10 min!' });
      }
      if (order.status === 'preparing' && order.minutes_in_preparation > 15) {
        alerts.push({ type: 'warning', message: 'En préparation depuis plus de 15 min' });
      }
      if (order.status === 'preparing' && order.minutes_in_preparation > 25) {
        alerts.push({ type: 'critical', message: 'En préparation depuis plus de 25 min!' });
      }
      if (order.status === 'ready' && order.minutes_since_created > 20) {
        alerts.push({ type: 'warning', message: 'Prêt mais non servi depuis longtemps' });
      }

      return {
        ...order,
        items,
        alerts,
        isDelayed: alerts.some(a => a.type === 'critical')
      };
    });

    // Grouper par statut
    const byStatus = {
      new: ordersWithDetails.filter(o => o.status === 'new'),
      preparing: ordersWithDetails.filter(o => o.status === 'preparing'),
      ready: ordersWithDetails.filter(o => o.status === 'ready')
    };

    res.json({
      success: true,
      data: {
        orders: ordersWithDetails,
        byStatus,
        summary: {
          total: orders.length,
          new: byStatus.new.length,
          preparing: byStatus.preparing.length,
          ready: byStatus.ready.length,
          delayed: ordersWithDetails.filter(o => o.isDelayed).length
        },
        timestamp: now
      }
    });

  } catch (error) {
    console.error('[CloudAdmin] Erreur active-orders-overview:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// VUE GLOBALE DES TABLES
// ============================================

/**
 * GET /api/admin/table-status
 * Vue globale du statut de toutes les tables avec détails
 */
router.get('/table-status', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();

    // Récupérer toutes les tables avec leurs zones
    const tables = db.prepare(`
      SELECT t.*, z.name as zone_name, z.color as zone_color
      FROM restaurant_tables t
      LEFT JOIN restaurant_zones z ON t.zone_id = z.id AND z.restaurant_id = t.restaurant_id
      WHERE t.restaurant_id = ?
      ORDER BY z.name, t.table_name
    `).all(restaurantId);

    // Pour chaque table occupée, récupérer les infos de la session active
    const occupiedTables = tables.filter(t => t.status === 'occupied').map(t => t.table_name);
    let billSessions = [];
    if (occupiedTables.length > 0) {
      billSessions = db.prepare(`
        SELECT bs.*,
          (SELECT COUNT(*) FROM restaurant_orders WHERE bill_session_id = bs.id AND status NOT IN ('served', 'cancelled')) as pending_orders
        FROM restaurant_bill_sessions bs
        WHERE bs.restaurant_id = ?
          AND bs.status = 'open'
          AND bs.table_name IN (${occupiedTables.map(() => '?').join(',')})
      `).all(restaurantId, ...occupiedTables);
    }

    // Créer une map des sessions par table
    const sessionsByTable = billSessions.reduce((acc, s) => {
      acc[s.table_name] = s;
      return acc;
    }, {});

    // Enrichir les tables avec les infos de session
    const tablesWithDetails = tables.map(table => {
      const session = sessionsByTable[table.table_name];
      return {
        ...table,
        currentSession: session ? {
          id: session.id,
          totalAmount: session.total_amount,
          paidAmount: session.paid_amount || 0,
          serverName: session.server_name,
          customersCount: session.customers_count,
          openedAt: session.created_at,
          pendingOrders: session.pending_orders
        } : null,
        occupiedDuration: table.status === 'occupied' && session
          ? Math.round((now - session.created_at) / 60000)
          : null
      };
    });

    // Grouper par zone
    const byZone = tablesWithDetails.reduce((acc, table) => {
      const zoneName = table.zone_name || 'Sans zone';
      if (!acc[zoneName]) {
        acc[zoneName] = {
          name: zoneName,
          color: table.zone_color,
          tables: []
        };
      }
      acc[zoneName].tables.push(table);
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        tables: tablesWithDetails,
        byZone: Object.values(byZone),
        summary: {
          total: tables.length,
          free: tables.filter(t => t.status === 'free').length,
          occupied: tables.filter(t => t.status === 'occupied').length,
          reserved: tables.filter(t => t.status === 'reserved').length
        },
        timestamp: now
      }
    });

  } catch (error) {
    console.error('[CloudAdmin] Erreur table-status:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// FORCER LE STATUT D'UNE COMMANDE
// ============================================

/**
 * PUT /api/admin/orders/:orderId/force-status
 * Permet à l'admin de forcer le statut d'une commande bloquée
 */
router.put('/orders/:orderId/force-status', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { orderId } = req.params;
    const { status, reason } = req.body;
    const now = Date.now();

    // Valider le statut
    const validStatuses = ['new', 'preparing', 'ready', 'served', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Statut invalide. Valeurs acceptées: ${validStatuses.join(', ')}`
      });
    }

    // Vérifier que la commande existe
    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Commande non trouvée'
      });
    }

    // Préparer les champs à mettre à jour
    const updateFields = {
      status,
      updated_at: now,
      forced_by: req.user.userId,
      forced_reason: reason || null
    };

    // Ajouter les timestamps selon le statut
    if (status === 'preparing' && !order.preparation_started_at) {
      updateFields.preparation_started_at = now;
    }
    if (status === 'ready' && !order.ready_at) {
      updateFields.ready_at = now;
    }
    if (status === 'served' && !order.served_at) {
      updateFields.served_at = now;
    }

    // Mettre à jour la commande
    const setClauses = Object.keys(updateFields).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updateFields), orderId, restaurantId];

    db.prepare(`
      UPDATE restaurant_orders SET ${setClauses}
      WHERE id = ? AND restaurant_id = ?
    `).run(...values);

    // Récupérer la commande mise à jour
    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    // Récupérer les items
    updatedOrder.items = db.prepare(`
      SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
    `).all(orderId, restaurantId);

    // Émettre l'événement socket à tous les appareils
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('order_updated', updatedOrder);
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('order_force_updated', {
        order: updatedOrder,
        forcedBy: req.user.name || req.user.userId,
        reason
      });
    }

    // Logger l'action
    console.log(`[CloudAdmin] Commande ${orderId} forcée à "${status}" par ${req.user.name || req.user.userId}`);

    res.json({
      success: true,
      data: updatedOrder,
      message: `Statut de la commande forcé à "${status}"`
    });

  } catch (error) {
    console.error('[CloudAdmin] Erreur force-status:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// STATS TEMPS RÉEL
// ============================================

/**
 * GET /api/admin/realtime-stats
 * Stats légères pour polling fréquent
 */
router.get('/realtime-stats', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();

    // Comptes rapides
    const counts = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM restaurant_orders WHERE restaurant_id = ? AND status = 'new') as new_orders,
        (SELECT COUNT(*) FROM restaurant_orders WHERE restaurant_id = ? AND status = 'preparing') as preparing_orders,
        (SELECT COUNT(*) FROM restaurant_orders WHERE restaurant_id = ? AND status = 'ready') as ready_orders,
        (SELECT COUNT(*) FROM restaurant_orders WHERE restaurant_id = ? AND status IN ('new', 'preparing') AND created_at < ?) as delayed_orders
    `).get(restaurantId, restaurantId, restaurantId, restaurantId, now - 15 * 60 * 1000);

    res.json({
      success: true,
      data: {
        newOrders: counts.new_orders || 0,
        preparingOrders: counts.preparing_orders || 0,
        readyOrders: counts.ready_orders || 0,
        delayedOrders: counts.delayed_orders || 0,
        timestamp: now
      }
    });

  } catch (error) {
    console.error('[CloudAdmin] Erreur realtime-stats:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// HISTORIQUE DES ACTIONS ADMIN
// ============================================

/**
 * GET /api/admin/audit-log
 * Récupère les dernières actions admin
 */
router.get('/audit-log', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { limit = 50, offset = 0 } = req.query;

    // Vérifier si la table existe, sinon la créer
    try {
      db.prepare(`
        CREATE TABLE IF NOT EXISTS cloud_admin_audit_log (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          user_id TEXT,
          user_name TEXT,
          action TEXT NOT NULL,
          entity_type TEXT,
          entity_id TEXT,
          details TEXT,
          ip_address TEXT,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
        )
      `).run();

      db.prepare(`
        CREATE INDEX IF NOT EXISTS idx_audit_log_restaurant ON cloud_admin_audit_log(restaurant_id, created_at DESC)
      `).run();
    } catch (e) {
      // Ignorer si déjà existe
    }

    const logs = db.prepare(`
      SELECT * FROM cloud_admin_audit_log
      WHERE restaurant_id = ?
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(restaurantId, parseInt(limit), parseInt(offset));

    const total = db.prepare(`
      SELECT COUNT(*) as count FROM cloud_admin_audit_log WHERE restaurant_id = ?
    `).get(restaurantId);

    res.json({
      success: true,
      data: logs,
      pagination: {
        total: total?.count || 0,
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });

  } catch (error) {
    console.error('[CloudAdmin] Erreur audit-log:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

module.exports = router;
