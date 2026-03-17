/**
 * Routes Cloud Alerts & Shifts Management
 * Système d'alertes temps réel et gestion des shifts du personnel
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { cloudAuth, requirePermission, requireManager } = require('../middleware/cloudRoles');

// ============================================
// CONFIGURATION DES TABLES
// ============================================

function ensureAlertsTable(db) {
  try {
    db.prepare(`
      CREATE TABLE IF NOT EXISTS cloud_alerts (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        type TEXT NOT NULL,
        severity TEXT DEFAULT 'info',
        title TEXT NOT NULL,
        message TEXT,
        data TEXT,
        target_device_type TEXT,
        target_user_id TEXT,
        is_read INTEGER DEFAULT 0,
        is_acknowledged INTEGER DEFAULT 0,
        acknowledged_by TEXT,
        acknowledged_at INTEGER,
        auto_resolve INTEGER DEFAULT 0,
        resolved_at INTEGER,
        expires_at INTEGER,
        created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      )
    `).run();

    db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_alerts_restaurant ON cloud_alerts(restaurant_id, created_at DESC)
    `).run();

    db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_alerts_unread ON cloud_alerts(restaurant_id, is_read, is_acknowledged)
    `).run();
  } catch (e) {
    // Ignorer si déjà existe
  }
}

function ensureShiftsTable(db) {
  try {
    db.prepare(`
      CREATE TABLE IF NOT EXISTS cloud_shifts (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT,
        role TEXT,
        device_id TEXT,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        break_minutes INTEGER DEFAULT 0,
        notes TEXT,
        status TEXT DEFAULT 'active',
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      )
    `).run();

    db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_shifts_restaurant ON cloud_shifts(restaurant_id, started_at DESC)
    `).run();

    db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_shifts_active ON cloud_shifts(restaurant_id, status, user_id)
    `).run();
  } catch (e) {
    // Ignorer si déjà existe
  }
}

// ============================================
// SYSTÈME D'ALERTES
// ============================================

/**
 * GET /api/cloud/alerts
 * Récupère les alertes (filtrables par statut, type, etc.)
 */
router.get('/alerts', cloudAuth, requirePermission('alerts:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const userRole = req.user.role;
    const { status = 'unread', type, severity, limit = 50, offset = 0 } = req.query;

    ensureAlertsTable(db);

    // Déterminer le type d'appareil basé sur le rôle
    const deviceType = getDeviceTypeFromRole(userRole);

    let query = `
      SELECT * FROM cloud_alerts
      WHERE restaurant_id = ?
        AND (target_device_type IS NULL OR target_device_type = ?)
        AND (expires_at IS NULL OR expires_at > ?)
    `;
    const params = [restaurantId, deviceType, Date.now()];

    if (status === 'unread') {
      query += ` AND is_read = 0`;
    } else if (status === 'unacknowledged') {
      query += ` AND is_acknowledged = 0`;
    }

    if (type) {
      query += ` AND type = ?`;
      params.push(type);
    }

    if (severity) {
      query += ` AND severity = ?`;
      params.push(severity);
    }

    query += ` ORDER BY
      CASE severity
        WHEN 'critical' THEN 1
        WHEN 'warning' THEN 2
        WHEN 'info' THEN 3
      END,
      created_at DESC
      LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const alerts = db.prepare(query).all(...params);

    // Stats des alertes
    const stats = db.prepare(`
      SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN is_read = 0 THEN 1 END) as unread,
        COUNT(CASE WHEN severity = 'critical' AND is_acknowledged = 0 THEN 1 END) as critical_unacknowledged,
        COUNT(CASE WHEN severity = 'warning' AND is_acknowledged = 0 THEN 1 END) as warning_unacknowledged
      FROM cloud_alerts
      WHERE restaurant_id = ?
        AND (target_device_type IS NULL OR target_device_type = ?)
        AND (expires_at IS NULL OR expires_at > ?)
    `).get(restaurantId, deviceType, Date.now());

    res.json({
      success: true,
      data: alerts.map(a => ({
        ...a,
        data: a.data ? JSON.parse(a.data) : null
      })),
      stats
    });

  } catch (error) {
    console.error('[CloudAlerts] Erreur get alerts:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/alerts
 * Créer une nouvelle alerte (admin/système)
 */
router.post('/alerts', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { type, severity = 'info', title, message, data, target_device_type, target_user_id, expires_in_minutes } = req.body;
    const now = Date.now();

    ensureAlertsTable(db);

    if (!type || !title) {
      return res.status(400).json({
        success: false,
        message: 'type et title requis'
      });
    }

    const validSeverities = ['info', 'warning', 'critical'];
    if (!validSeverities.includes(severity)) {
      return res.status(400).json({
        success: false,
        message: `severity invalide. Valeurs acceptées: ${validSeverities.join(', ')}`
      });
    }

    const alertId = uuidv4();
    const expiresAt = expires_in_minutes ? now + (expires_in_minutes * 60 * 1000) : null;

    db.prepare(`
      INSERT INTO cloud_alerts (id, restaurant_id, type, severity, title, message, data, target_device_type, target_user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(alertId, restaurantId, type, severity, title, message, data ? JSON.stringify(data) : null, target_device_type, target_user_id, expiresAt, now);

    const alert = {
      id: alertId,
      restaurant_id: restaurantId,
      type,
      severity,
      title,
      message,
      data,
      target_device_type,
      target_user_id,
      expires_at: expiresAt,
      created_at: now
    };

    // Émettre via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      if (target_device_type) {
        cloudSocketService.emitToDeviceType(restaurantId, target_device_type, 'new_alert', alert);
      } else {
        cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('new_alert', alert);
      }
    }

    res.status(201).json({
      success: true,
      data: alert
    });

  } catch (error) {
    console.error('[CloudAlerts] Erreur create alert:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/cloud/alerts/:alertId/acknowledge
 * Acquitter une alerte
 */
router.put('/alerts/:alertId/acknowledge', cloudAuth, requirePermission('alerts:acknowledge'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { alertId } = req.params;
    const now = Date.now();

    ensureAlertsTable(db);

    db.prepare(`
      UPDATE cloud_alerts
      SET is_acknowledged = 1, is_read = 1, acknowledged_by = ?, acknowledged_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(req.user.userId, now, alertId, restaurantId);

    // Notifier que l'alerte a été acquittée
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('alert_acknowledged', {
        alertId,
        acknowledgedBy: req.user.name || req.user.userId,
        timestamp: now
      });
    }

    res.json({
      success: true
    });

  } catch (error) {
    console.error('[CloudAlerts] Erreur acknowledge alert:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/cloud/alerts/:alertId/read
 * Marquer une alerte comme lue
 */
router.put('/alerts/:alertId/read', cloudAuth, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { alertId } = req.params;

    ensureAlertsTable(db);

    db.prepare(`
      UPDATE cloud_alerts SET is_read = 1
      WHERE id = ? AND restaurant_id = ?
    `).run(alertId, restaurantId);

    res.json({
      success: true
    });

  } catch (error) {
    console.error('[CloudAlerts] Erreur read alert:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/alerts/mark-all-read
 * Marquer toutes les alertes comme lues
 */
router.post('/alerts/mark-all-read', cloudAuth, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    ensureAlertsTable(db);

    db.prepare(`
      UPDATE cloud_alerts SET is_read = 1
      WHERE restaurant_id = ? AND is_read = 0
    `).run(restaurantId);

    res.json({
      success: true
    });

  } catch (error) {
    console.error('[CloudAlerts] Erreur mark-all-read:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// ALERTES AUTOMATIQUES (pour le système)
// ============================================

/**
 * Fonction helper pour créer des alertes automatiques
 * (utilisable par d'autres modules)
 */
function createSystemAlert(db, cloudSocketService, restaurantId, { type, severity, title, message, data, target_device_type, auto_resolve = false, expires_in_minutes }) {
  try {
    ensureAlertsTable(db);

    const alertId = uuidv4();
    const now = Date.now();
    const expiresAt = expires_in_minutes ? now + (expires_in_minutes * 60 * 1000) : null;

    db.prepare(`
      INSERT INTO cloud_alerts (id, restaurant_id, type, severity, title, message, data, target_device_type, auto_resolve, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(alertId, restaurantId, type, severity, title, message, data ? JSON.stringify(data) : null, target_device_type, auto_resolve ? 1 : 0, expiresAt, now);

    const alert = {
      id: alertId,
      type,
      severity,
      title,
      message,
      data,
      target_device_type,
      created_at: now
    };

    if (cloudSocketService) {
      if (target_device_type) {
        cloudSocketService.emitToDeviceType(restaurantId, target_device_type, 'new_alert', alert);
      } else {
        cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('new_alert', alert);
      }
    }

    return alertId;
  } catch (error) {
    console.error('[CloudAlerts] Erreur createSystemAlert:', error);
    return null;
  }
}

// ============================================
// GESTION DES SHIFTS
// ============================================

/**
 * POST /api/cloud/shifts/start
 * Démarrer un shift (pointage d'entrée)
 */
router.post('/shifts/start', cloudAuth, requirePermission('shifts:self'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { device_id, notes } = req.body;
    const now = Date.now();

    ensureShiftsTable(db);

    // Vérifier qu'il n'y a pas déjà un shift actif pour cet utilisateur
    const activeShift = db.prepare(`
      SELECT * FROM cloud_shifts
      WHERE restaurant_id = ? AND user_id = ? AND status = 'active'
    `).get(restaurantId, req.user.userId);

    if (activeShift) {
      return res.status(400).json({
        success: false,
        message: 'Vous avez déjà un shift actif',
        activeShift
      });
    }

    const shiftId = uuidv4();

    db.prepare(`
      INSERT INTO cloud_shifts (id, restaurant_id, user_id, user_name, role, device_id, started_at, notes, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(shiftId, restaurantId, req.user.userId, req.user.name, req.user.role, device_id, now, notes);

    const shift = db.prepare(`
      SELECT * FROM cloud_shifts WHERE id = ?
    `).get(shiftId);

    // Notifier les managers
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.emitToDeviceType(restaurantId, 'admin', 'shift_started', {
        shift,
        userName: req.user.name,
        role: req.user.role,
        timestamp: now
      });
    }

    res.status(201).json({
      success: true,
      data: shift
    });

  } catch (error) {
    console.error('[CloudShifts] Erreur start shift:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/cloud/shifts/end
 * Terminer un shift (pointage de sortie)
 */
router.post('/shifts/end', cloudAuth, requirePermission('shifts:self'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { notes, break_minutes = 0 } = req.body;
    const now = Date.now();

    ensureShiftsTable(db);

    // Trouver le shift actif
    const activeShift = db.prepare(`
      SELECT * FROM cloud_shifts
      WHERE restaurant_id = ? AND user_id = ? AND status = 'active'
    `).get(restaurantId, req.user.userId);

    if (!activeShift) {
      return res.status(400).json({
        success: false,
        message: 'Aucun shift actif trouvé'
      });
    }

    // Terminer le shift
    db.prepare(`
      UPDATE cloud_shifts
      SET ended_at = ?, status = 'completed', notes = COALESCE(?, notes), break_minutes = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, notes, break_minutes, activeShift.id, restaurantId);

    const shift = db.prepare(`
      SELECT * FROM cloud_shifts WHERE id = ?
    `).get(activeShift.id);

    // Calculer la durée
    const durationMs = shift.ended_at - shift.started_at;
    const durationHours = Math.round((durationMs / 3600000) * 100) / 100;
    const netHours = Math.round((durationHours - (break_minutes / 60)) * 100) / 100;

    // Notifier les managers
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.emitToDeviceType(restaurantId, 'admin', 'shift_ended', {
        shift,
        userName: req.user.name,
        role: req.user.role,
        durationHours,
        netHours,
        timestamp: now
      });
    }

    res.json({
      success: true,
      data: {
        ...shift,
        durationHours,
        netHours
      }
    });

  } catch (error) {
    console.error('[CloudShifts] Erreur end shift:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * GET /api/cloud/shifts/active
 * Liste des shifts actifs (qui travaille maintenant)
 */
router.get('/shifts/active', cloudAuth, requirePermission('shifts:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();

    ensureShiftsTable(db);

    const activeShifts = db.prepare(`
      SELECT s.*,
        (? - s.started_at) / 3600000.0 as hours_worked
      FROM cloud_shifts s
      WHERE s.restaurant_id = ? AND s.status = 'active'
      ORDER BY s.started_at ASC
    `).all(now, restaurantId);

    // Grouper par rôle
    const byRole = activeShifts.reduce((acc, shift) => {
      const role = shift.role || 'other';
      if (!acc[role]) acc[role] = [];
      acc[role].push(shift);
      return acc;
    }, {});

    res.json({
      success: true,
      data: activeShifts,
      byRole,
      summary: {
        total: activeShifts.length,
        byRole: Object.fromEntries(
          Object.entries(byRole).map(([role, shifts]) => [role, shifts.length])
        )
      }
    });

  } catch (error) {
    console.error('[CloudShifts] Erreur get active shifts:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * GET /api/cloud/shifts/my-status
 * Statut du shift de l'utilisateur actuel
 */
router.get('/shifts/my-status', cloudAuth, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();

    ensureShiftsTable(db);

    const activeShift = db.prepare(`
      SELECT *,
        (? - started_at) / 3600000.0 as hours_worked
      FROM cloud_shifts
      WHERE restaurant_id = ? AND user_id = ? AND status = 'active'
    `).get(now, restaurantId, req.user.userId);

    // Historique récent (7 derniers jours)
    const recentShifts = db.prepare(`
      SELECT *,
        (ended_at - started_at) / 3600000.0 as total_hours,
        ((ended_at - started_at) / 3600000.0) - (break_minutes / 60.0) as net_hours
      FROM cloud_shifts
      WHERE restaurant_id = ? AND user_id = ? AND status = 'completed' AND started_at >= ?
      ORDER BY started_at DESC
      LIMIT 10
    `).all(restaurantId, req.user.userId, now - 7 * 24 * 60 * 60 * 1000);

    // Stats de la semaine
    const weekStats = db.prepare(`
      SELECT
        COUNT(*) as shift_count,
        COALESCE(SUM((ended_at - started_at) / 3600000.0), 0) as total_hours,
        COALESCE(SUM(((ended_at - started_at) / 3600000.0) - (break_minutes / 60.0)), 0) as net_hours
      FROM cloud_shifts
      WHERE restaurant_id = ? AND user_id = ? AND status = 'completed' AND started_at >= ?
    `).get(restaurantId, req.user.userId, now - 7 * 24 * 60 * 60 * 1000);

    res.json({
      success: true,
      data: {
        isWorking: !!activeShift,
        activeShift,
        recentShifts,
        weekStats: {
          shiftCount: weekStats?.shift_count || 0,
          totalHours: Math.round((weekStats?.total_hours || 0) * 100) / 100,
          netHours: Math.round((weekStats?.net_hours || 0) * 100) / 100
        }
      }
    });

  } catch (error) {
    console.error('[CloudShifts] Erreur get my-status:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * GET /api/cloud/shifts/history
 * Historique des shifts (admin/manager)
 */
router.get('/shifts/history', cloudAuth, requirePermission('shifts:view'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { user_id, from, to, status, limit = 50, offset = 0 } = req.query;

    ensureShiftsTable(db);

    let query = `
      SELECT s.*,
        CASE WHEN s.ended_at IS NOT NULL
          THEN (s.ended_at - s.started_at) / 3600000.0
          ELSE NULL
        END as total_hours
      FROM cloud_shifts s
      WHERE s.restaurant_id = ?
    `;
    const params = [restaurantId];

    if (user_id) {
      query += ` AND s.user_id = ?`;
      params.push(user_id);
    }

    if (status) {
      query += ` AND s.status = ?`;
      params.push(status);
    }

    if (from) {
      query += ` AND s.started_at >= ?`;
      params.push(parseInt(from));
    }

    if (to) {
      query += ` AND s.started_at <= ?`;
      params.push(parseInt(to));
    }

    query += ` ORDER BY s.started_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const shifts = db.prepare(query).all(...params);

    res.json({
      success: true,
      data: shifts
    });

  } catch (error) {
    console.error('[CloudShifts] Erreur get shifts history:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/cloud/shifts/:shiftId/adjust
 * Ajuster un shift (admin uniquement)
 */
router.put('/shifts/:shiftId/adjust', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { shiftId } = req.params;
    const { started_at, ended_at, break_minutes, notes } = req.body;

    ensureShiftsTable(db);

    const shift = db.prepare(`
      SELECT * FROM cloud_shifts WHERE id = ? AND restaurant_id = ?
    `).get(shiftId, restaurantId);

    if (!shift) {
      return res.status(404).json({
        success: false,
        message: 'Shift non trouvé'
      });
    }

    const updates = [];
    const values = [];

    if (started_at !== undefined) {
      updates.push('started_at = ?');
      values.push(started_at);
    }

    if (ended_at !== undefined) {
      updates.push('ended_at = ?');
      values.push(ended_at);
      if (ended_at) {
        updates.push("status = 'completed'");
      }
    }

    if (break_minutes !== undefined) {
      updates.push('break_minutes = ?');
      values.push(break_minutes);
    }

    if (notes !== undefined) {
      updates.push('notes = ?');
      values.push(notes);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Aucun champ à mettre à jour'
      });
    }

    values.push(shiftId, restaurantId);

    db.prepare(`
      UPDATE cloud_shifts SET ${updates.join(', ')}
      WHERE id = ? AND restaurant_id = ?
    `).run(...values);

    const updatedShift = db.prepare(`
      SELECT * FROM cloud_shifts WHERE id = ?
    `).get(shiftId);

    res.json({
      success: true,
      data: updatedShift
    });

  } catch (error) {
    console.error('[CloudShifts] Erreur adjust shift:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// ESCALADE AUTOMATIQUE
// ============================================

/**
 * GET /api/cloud/alerts/check-escalations
 * Vérifie les commandes à escalader (> 20min sans action)
 * À appeler périodiquement
 */
router.get('/alerts/check-escalations', cloudAuth, requireManager, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();
    const cloudSocketService = req.app.get('cloudSocketService');

    ensureAlertsTable(db);

    // Commandes en attente depuis plus de 10 min
    const delayedNewOrders = db.prepare(`
      SELECT * FROM restaurant_orders
      WHERE restaurant_id = ? AND status = 'new' AND created_at < ?
    `).all(restaurantId, now - 10 * 60 * 1000);

    // Commandes en préparation depuis plus de 20 min
    const delayedPreparingOrders = db.prepare(`
      SELECT * FROM restaurant_orders
      WHERE restaurant_id = ? AND status = 'preparing' AND preparation_started_at < ?
    `).all(restaurantId, now - 20 * 60 * 1000);

    const createdAlerts = [];

    // Créer des alertes pour les commandes retardées
    for (const order of delayedNewOrders) {
      // Vérifier qu'on n'a pas déjà une alerte pour cette commande
      const existingAlert = db.prepare(`
        SELECT id FROM cloud_alerts
        WHERE restaurant_id = ? AND type = 'order_delayed_new' AND data LIKE ? AND is_acknowledged = 0
      `).get(restaurantId, `%"orderId":"${order.id}"%`);

      if (!existingAlert) {
        const alertId = createSystemAlert(db, cloudSocketService, restaurantId, {
          type: 'order_delayed_new',
          severity: 'warning',
          title: `Commande en attente - Table ${order.table_name}`,
          message: `La commande est en attente depuis plus de 10 minutes`,
          data: { orderId: order.id, tableName: order.table_name, waitingMinutes: Math.round((now - order.created_at) / 60000) },
          target_device_type: 'kitchen',
          auto_resolve: true,
          expires_in_minutes: 30
        });
        if (alertId) createdAlerts.push(alertId);
      }
    }

    for (const order of delayedPreparingOrders) {
      const existingAlert = db.prepare(`
        SELECT id FROM cloud_alerts
        WHERE restaurant_id = ? AND type = 'order_delayed_preparing' AND data LIKE ? AND is_acknowledged = 0
      `).get(restaurantId, `%"orderId":"${order.id}"%`);

      if (!existingAlert) {
        const alertId = createSystemAlert(db, cloudSocketService, restaurantId, {
          type: 'order_delayed_preparing',
          severity: 'critical',
          title: `Commande en retard - Table ${order.table_name}`,
          message: `La commande est en préparation depuis plus de 20 minutes`,
          data: { orderId: order.id, tableName: order.table_name, preparingMinutes: Math.round((now - order.preparation_started_at) / 60000) },
          target_device_type: 'admin',
          auto_resolve: true,
          expires_in_minutes: 60
        });
        if (alertId) createdAlerts.push(alertId);
      }
    }

    res.json({
      success: true,
      data: {
        delayedNewOrders: delayedNewOrders.length,
        delayedPreparingOrders: delayedPreparingOrders.length,
        alertsCreated: createdAlerts.length
      }
    });

  } catch (error) {
    console.error('[CloudAlerts] Erreur check-escalations:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// HELPERS
// ============================================

function getDeviceTypeFromRole(role) {
  const mapping = {
    'admin': 'admin',
    'manager': 'admin',
    'serveur': 'server',
    'server': 'server',
    'cuisine': 'kitchen',
    'kitchen': 'kitchen',
    'stock': 'stock_manager',
    'stock_manager': 'stock_manager',
    'caisse': 'server',
    'cashier': 'server'
  };
  return mapping[role] || 'server';
}

// Exporter les fonctions utilitaires
router.createSystemAlert = createSystemAlert;

module.exports = router;
