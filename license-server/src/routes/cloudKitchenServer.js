/**
 * Routes Cloud Kitchen-Server Communication
 * Gère la communication ciblée entre la cuisine et les serveurs
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { cloudAuth, requirePermission } = require('../middleware/cloudRoles');

// ============================================
// COMMUNICATION CUISINE → SERVEUR
// ============================================

/**
 * PUT /api/orders/:orderId/ready-for-pickup
 * La cuisine marque une commande comme prête à être ramassée
 * Envoie une notification ciblée au serveur assigné
 */
router.put('/orders/:orderId/ready-for-pickup', cloudAuth, requirePermission('orders:status:ready'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { orderId } = req.params;
    const { notes, urgentPickup = false } = req.body;
    const now = Date.now();

    // Vérifier que la commande existe et est en préparation
    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Commande non trouvée'
      });
    }

    if (order.status !== 'preparing') {
      return res.status(400).json({
        success: false,
        message: `La commande doit être en préparation pour être marquée prête. Statut actuel: ${order.status}`
      });
    }

    // Mettre à jour le statut
    db.prepare(`
      UPDATE restaurant_orders
      SET status = 'ready', ready_at = ?, updated_at = ?, pickup_notes = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, now, notes || null, orderId, restaurantId);

    // Récupérer la commande mise à jour avec ses items
    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    updatedOrder.items = db.prepare(`
      SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
    `).all(orderId, restaurantId);

    // Enregistrer la notification pour le serveur
    const notificationId = uuidv4();
    try {
      // Créer la table si elle n'existe pas
      db.prepare(`
        CREATE TABLE IF NOT EXISTS cloud_notifications (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          type TEXT NOT NULL,
          target_device_type TEXT,
          target_user_id TEXT,
          title TEXT,
          message TEXT,
          data TEXT,
          is_read INTEGER DEFAULT 0,
          acknowledged_at INTEGER,
          acknowledged_by TEXT,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          expires_at INTEGER,
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
        )
      `).run();

      db.prepare(`
        INSERT INTO cloud_notifications (id, restaurant_id, type, target_device_type, target_user_id, title, message, data, created_at)
        VALUES (?, ?, 'order_ready_pickup', 'server', ?, ?, ?, ?, ?)
      `).run(
        notificationId,
        restaurantId,
        'order_ready_pickup',
        null, // Tous les serveurs
        `Commande prête - Table ${order.table_name}`,
        notes || `La commande pour la table ${order.table_name} est prête à être ramassée`,
        JSON.stringify({
          orderId,
          tableName: order.table_name,
          urgentPickup,
          itemCount: updatedOrder.items.length
        }),
        now
      );
    } catch (e) {
      console.error('[CloudKitchen] Erreur création notification:', e.message);
    }

    // Émettre l'événement socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      const roomName = `restaurant:${restaurantId}`;

      // Événement pour la cuisine (confirmation du changement de statut)
      cloudSocketService.emitToDeviceType(restaurantId, 'kitchen', 'order_updated', updatedOrder);

      // Événement ciblé pour le serveur initiateur UNIQUEMENT
      const notification = {
        id: notificationId,
        type: 'order_ready_pickup',
        orderId,
        tableName: order.table_name,
        serverName: order.server_name,
        itemCount: updatedOrder.items.length,
        items: updatedOrder.items.map(i => ({ name: i.name, quantity: i.quantity })),
        notes,
        urgentPickup,
        preparedBy: req.user.name || 'Cuisine',
        timestamp: now
      };

      // Envoyer UNIQUEMENT au serveur qui a initié la commande
      const sent = cloudSocketService.emitToOrderInitiator(restaurantId, order, 'order_ready_for_pickup', notification);
      if (sent) {
        // Envoyer aussi l'ordre mis à jour au serveur initiateur
        cloudSocketService.emitToOrderInitiator(restaurantId, order, 'order_updated', updatedOrder);
      } else {
        console.log(`⚠️ Commande ${orderId}: serveur initiateur non connecté, notification stockée pour consultation ultérieure`);
      }

      // Envoyer aux admins (monitoring)
      cloudSocketService.emitToDeviceType(restaurantId, 'admin', 'order_updated', updatedOrder);

      // Si urgentPickup, envoyer aussi une alerte aux admins
      if (urgentPickup) {
        cloudSocketService.emitToDeviceType(restaurantId, 'admin', 'urgent_pickup_alert', notification);
      }

      console.log(`☁️ Commande ${orderId} prête, notification envoyée au serveur initiateur (device_id: ${order.device_id}, server_id: ${order.server_id})`);
    }

    res.json({
      success: true,
      data: updatedOrder,
      notification: {
        id: notificationId,
        sent: true
      }
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur ready-for-pickup:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/orders/:orderId/start-preparation
 * La cuisine commence la préparation d'une commande
 */
router.put('/orders/:orderId/start-preparation', cloudAuth, requirePermission('orders:status:preparing'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { orderId } = req.params;
    const { estimatedTime } = req.body; // Temps estimé en minutes
    const now = Date.now();

    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Commande non trouvée'
      });
    }

    if (order.status !== 'new') {
      return res.status(400).json({
        success: false,
        message: `La commande doit être nouvelle pour démarrer la préparation. Statut actuel: ${order.status}`
      });
    }

    // Calculer l'heure estimée
    const estimatedReadyAt = estimatedTime ? now + (estimatedTime * 60 * 1000) : null;

    db.prepare(`
      UPDATE restaurant_orders
      SET status = 'preparing', preparation_started_at = ?, updated_at = ?, estimated_ready_at = ?, prepared_by = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, now, estimatedReadyAt, req.user.userId, orderId, restaurantId);

    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    updatedOrder.items = db.prepare(`
      SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
    `).all(orderId, restaurantId);

    // Émettre l'événement socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      const roomName = `restaurant:${restaurantId}`;

      cloudSocketService.io.to(roomName).emit('order_updated', updatedOrder);

      // Notifier le serveur que sa commande est prise en charge
      cloudSocketService.emitToDeviceType(restaurantId, 'server', 'order_preparation_started', {
        orderId,
        tableName: order.table_name,
        serverName: order.server_name,
        estimatedTime,
        estimatedReadyAt,
        preparedBy: req.user.name || 'Cuisine',
        timestamp: now
      });
    }

    res.json({
      success: true,
      data: updatedOrder
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur start-preparation:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/orders/:orderId/acknowledge-pickup
 * Le serveur confirme qu'il a vu la notification de commande prête
 */
router.post('/orders/:orderId/acknowledge-pickup', cloudAuth, requirePermission('orders:status:served'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { orderId } = req.params;
    const now = Date.now();

    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Commande non trouvée'
      });
    }

    // Marquer les notifications comme lues
    try {
      db.prepare(`
        UPDATE cloud_notifications
        SET is_read = 1, acknowledged_at = ?, acknowledged_by = ?
        WHERE restaurant_id = ? AND type = 'order_ready_pickup' AND data LIKE ?
      `).run(now, req.user.userId, restaurantId, `%"orderId":"${orderId}"%`);
    } catch (e) {
      // Ignorer si la table n'existe pas
    }

    // Notifier la cuisine que le serveur a pris en compte
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.emitToDeviceType(restaurantId, 'kitchen', 'pickup_acknowledged', {
        orderId,
        tableName: order.table_name,
        acknowledgedBy: req.user.name || 'Serveur',
        timestamp: now
      });
    }

    res.json({
      success: true,
      message: 'Accusé de réception envoyé'
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur acknowledge-pickup:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/orders/:orderId/served
 * Le serveur marque la commande comme servie
 */
router.put('/orders/:orderId/served', cloudAuth, requirePermission('orders:status:served'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { orderId } = req.params;
    const now = Date.now();

    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Commande non trouvée'
      });
    }

    if (order.status !== 'ready') {
      return res.status(400).json({
        success: false,
        message: `La commande doit être prête pour être marquée servie. Statut actuel: ${order.status}`
      });
    }

    db.prepare(`
      UPDATE restaurant_orders
      SET status = 'served', served_at = ?, updated_at = ?, served_by = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, now, req.user.userId, orderId, restaurantId);

    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    updatedOrder.items = db.prepare(`
      SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
    `).all(orderId, restaurantId);

    // Émettre l'événement socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      const roomName = `restaurant:${restaurantId}`;
      cloudSocketService.io.to(roomName).emit('order_updated', updatedOrder);
      cloudSocketService.io.to(roomName).emit('order_served', {
        orderId,
        tableName: order.table_name,
        servedBy: req.user.name || 'Serveur',
        timestamp: now
      });
    }

    res.json({
      success: true,
      data: updatedOrder
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur served:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// COMMUNICATION SERVEUR → CUISINE
// ============================================

/**
 * POST /api/orders/:orderId/kitchen-message
 * Le serveur envoie un message à la cuisine concernant une commande
 */
router.post('/orders/:orderId/kitchen-message', cloudAuth, requirePermission('orders:update'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { orderId } = req.params;
    const { message, type = 'info' } = req.body; // type: info, urgent, modification
    const now = Date.now();

    if (!message) {
      return res.status(400).json({
        success: false,
        message: 'Message requis'
      });
    }

    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Commande non trouvée'
      });
    }

    // Enregistrer le message
    const messageId = uuidv4();
    try {
      db.prepare(`
        CREATE TABLE IF NOT EXISTS cloud_order_messages (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          order_id TEXT NOT NULL,
          sender_id TEXT,
          sender_name TEXT,
          sender_type TEXT,
          message TEXT NOT NULL,
          message_type TEXT DEFAULT 'info',
          is_read INTEGER DEFAULT 0,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
        )
      `).run();

      db.prepare(`
        INSERT INTO cloud_order_messages (id, restaurant_id, order_id, sender_id, sender_name, sender_type, message, message_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(messageId, restaurantId, orderId, req.user.userId, req.user.name || 'Serveur', 'server', message, type, now);
    } catch (e) {
      console.error('[CloudKitchen] Erreur sauvegarde message:', e.message);
    }

    // Notifier la cuisine
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.emitToDeviceType(restaurantId, 'kitchen', 'kitchen_message', {
        id: messageId,
        orderId,
        tableName: order.table_name,
        senderName: req.user.name || 'Serveur',
        message,
        type,
        timestamp: now
      });
    }

    res.json({
      success: true,
      messageId
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur kitchen-message:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * POST /api/orders/:orderId/item-unavailable
 * La cuisine notifie qu'un item n'est plus disponible
 */
router.post('/orders/:orderId/item-unavailable', cloudAuth, requirePermission('menu:availability'), async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { orderId } = req.params;
    const { itemId, itemName, reason, suggestedAlternative } = req.body;
    const now = Date.now();

    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Commande non trouvée'
      });
    }

    // Notifier le serveur
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      const notification = {
        type: 'item_unavailable',
        orderId,
        tableName: order.table_name,
        serverName: order.server_name,
        itemId,
        itemName,
        reason,
        suggestedAlternative,
        notifiedBy: req.user.name || 'Cuisine',
        timestamp: now
      };

      // Notifier le serveur spécifique si possible
      cloudSocketService.emitToDeviceType(restaurantId, 'server', 'item_unavailable', notification);

      // Aussi notifier les admins
      cloudSocketService.emitToDeviceType(restaurantId, 'admin', 'item_unavailable', notification);
    }

    // Optionnellement marquer l'item du menu comme indisponible
    if (itemId) {
      try {
        db.prepare(`
          UPDATE restaurant_menu_items SET available = 0, updated_at = ?
          WHERE id = ? AND restaurant_id = ?
        `).run(now, itemId, restaurantId);

        // Notifier tous les appareils du changement de menu
        if (cloudSocketService) {
          const menuItem = db.prepare(`
            SELECT * FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?
          `).get(itemId, restaurantId);
          if (menuItem) {
            cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('menu_updated', menuItem);
          }
        }
      } catch (e) {
        console.error('[CloudKitchen] Erreur mise à jour disponibilité:', e.message);
      }
    }

    res.json({
      success: true,
      message: 'Notification envoyée au serveur'
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur item-unavailable:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

// ============================================
// RÉCUPÉRATION DES NOTIFICATIONS
// ============================================

/**
 * GET /api/notifications
 * Récupère les notifications non lues pour l'utilisateur actuel
 */
router.get('/notifications', cloudAuth, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const userRole = req.user.role;
    const { status = 'unread', limit = 50 } = req.query;

    // Déterminer le type d'appareil basé sur le rôle
    const deviceType = getDeviceTypeFromRole(userRole);

    // Construire la requête
    let whereClause = 'restaurant_id = ?';
    const params = [restaurantId];

    // Filtrer par statut
    if (status === 'unread') {
      whereClause += ' AND is_read = 0';
    }

    // Filtrer par type d'appareil cible
    if (deviceType) {
      whereClause += ` AND (target_device_type IS NULL OR target_device_type = ?)`;
      params.push(deviceType);
    }

    params.push(parseInt(limit));

    let notifications = [];
    try {
      notifications = db.prepare(`
        SELECT * FROM cloud_notifications
        WHERE ${whereClause}
        ORDER BY created_at DESC
        LIMIT ?
      `).all(...params);
    } catch (e) {
      // Table peut ne pas exister
    }

    res.json({
      success: true,
      data: notifications.map(n => ({
        ...n,
        data: n.data ? JSON.parse(n.data) : null
      }))
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur get notifications:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
});

/**
 * PUT /api/notifications/:notificationId/read
 * Marquer une notification comme lue
 */
router.put('/notifications/:notificationId/read', cloudAuth, async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { notificationId } = req.params;
    const now = Date.now();

    try {
      db.prepare(`
        UPDATE cloud_notifications
        SET is_read = 1, acknowledged_at = ?, acknowledged_by = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(now, req.user.userId, notificationId, restaurantId);
    } catch (e) {
      // Ignorer
    }

    res.json({
      success: true
    });

  } catch (error) {
    console.error('[CloudKitchen] Erreur mark read:', error);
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

module.exports = router;
