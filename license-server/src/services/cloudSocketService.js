/**
 * CloudSocketService - Service WebSocket pour connexion directe des mobiles
 * Permet aux appareils mobiles de fonctionner quand le serveur local est indisponible
 */

const { v4: uuidv4 } = require('uuid');

class CloudSocketService {
  constructor(io, db) {
    this.io = io;
    this.db = db;
    this.connectedDevices = new Map(); // deviceId -> {socket, restaurantId, deviceType, ...}
    this.restaurantRooms = new Map();  // restaurantId -> Set of socketIds
    this.setupSocketHandlers();
    console.log('☁️ CloudSocketService initialisé');
  }

  /**
   * Configure tous les gestionnaires d'événements Socket.io
   */
  setupSocketHandlers() {
    this.io.on('connection', (socket) => {
      console.log(`☁️ Nouveau client cloud connecté: ${socket.id}`);

      // L'appareil doit s'enregistrer avec sa clé de licence
      socket.on('register_device', (data) => this.handleRegisterDevice(socket, data));

      // Commandes
      socket.on('create_order', (data) => this.handleCreateOrder(socket, data));
      socket.on('update_order_status', (data) => this.handleUpdateOrderStatus(socket, data));

      // Sessions de facturation
      socket.on('get_bill_session', (data) => this.handleGetBillSession(socket, data));
      socket.on('create_bill_session', (data) => this.handleCreateBillSession(socket, data));
      socket.on('close_bill_session', (data) => this.handleCloseBillSession(socket, data));
      socket.on('pay_bill_session', (data) => this.handlePayBillSession(socket, data));
      socket.on('add_bill_payment', (data) => this.handleAddBillPayment(socket, data));

      // Tables
      socket.on('update_table_status', (data) => this.handleUpdateTableStatus(socket, data));

      // Menu
      socket.on('update_menu_item', (data) => this.handleUpdateMenuItem(socket, data));
      socket.on('create_menu_item', (data) => this.handleCreateMenuItem(socket, data));
      socket.on('delete_menu_item', (data) => this.handleDeleteMenuItem(socket, data));

      // Sync
      socket.on('request_sync', () => this.handleRequestSync(socket));

      // Stock
      socket.on('stock_change', (data) => this.handleStockChange(socket, data));

      // Déconnexion
      socket.on('disconnect', () => this.handleDisconnect(socket));
    });
  }

  /**
   * Valide la clé de licence et retourne les infos du restaurant
   */
  validateLicenseKey(licenseKey) {
    try {
      const license = this.db.prepare(`
        SELECT l.*, r.id as restaurant_id, r.name as restaurant_name, r.is_active as restaurant_active
        FROM licenses l
        JOIN restaurants r ON l.restaurant_id = r.id
        WHERE l.license_key = ?
      `).get(licenseKey);

      if (!license) {
        return { valid: false, error: 'Clé de licence invalide' };
      }

      if (license.status !== 'active') {
        return { valid: false, error: `Licence ${license.status}` };
      }

      if (!license.restaurant_active) {
        return { valid: false, error: 'Restaurant désactivé' };
      }

      if (license.expiration_date && license.expiration_date < Date.now()) {
        return { valid: false, error: 'Licence expirée' };
      }

      return {
        valid: true,
        restaurantId: license.restaurant_id,
        restaurantName: license.restaurant_name,
        licenseId: license.id,
        plan: license.plan,
        maxUsers: license.max_users,
        maxTables: license.max_tables
      };
    } catch (error) {
      console.error('❌ Erreur validation licence:', error);
      return { valid: false, error: 'Erreur de validation' };
    }
  }

  /**
   * Enregistre un appareil avec authentification par licence
   */
  handleRegisterDevice(socket, { deviceId, deviceType, deviceName, licenseKey, restaurantId }) {
    try {
      console.log(`☁️ Tentative d'enregistrement: ${deviceName} (${deviceType})`);

      // Valider la licence
      const validation = this.validateLicenseKey(licenseKey);
      if (!validation.valid) {
        console.log(`❌ Enregistrement refusé: ${validation.error}`);
        socket.emit('device_registered', {
          success: false,
          error: validation.error
        });
        return;
      }

      const validTypes = ['server', 'kitchen', 'admin', 'stock_manager'];
      const type = validTypes.includes(deviceType) ? deviceType : 'server';
      const name = deviceName || `Device-${deviceId?.slice(0, 8) || 'unknown'}`;
      const restId = validation.restaurantId;

      console.log(`☁️ Enregistrement appareil cloud: ${name} (${type}) pour restaurant ${validation.restaurantName}`);

      // Stocker l'appareil
      this.connectedDevices.set(deviceId, {
        socket,
        deviceType: type,
        deviceName: name,
        restaurantId: restId,
        connectedAt: Date.now()
      });

      socket.deviceId = deviceId;
      socket.deviceType = type;
      socket.deviceName = name;
      socket.restaurantId = restId;

      // Rejoindre la room du restaurant
      socket.join(`restaurant:${restId}`);

      // Tracker la room
      if (!this.restaurantRooms.has(restId)) {
        this.restaurantRooms.set(restId, new Set());
      }
      this.restaurantRooms.get(restId).add(socket.id);

      // Enregistrer l'appareil dans la base de données
      this.upsertConnectedDevice(restId, {
        device_id: deviceId,
        device_name: name,
        device_type: type,
        ip_address: socket.handshake?.address || null,
        is_online: 1,
        connected_at: Date.now()
      });

      // Confirmer l'enregistrement
      socket.emit('device_registered', {
        success: true,
        deviceId,
        restaurantId: restId,
        restaurantName: validation.restaurantName,
        message: `Appareil ${name} connecté au cloud pour ${validation.restaurantName}`
      });

      // Envoyer la synchronisation complète
      this.sendFullSync(socket, restId);

      // Notifier les autres appareils du même restaurant
      socket.to(`restaurant:${restId}`).emit('device_connected', {
        deviceId,
        deviceType: type,
        deviceName: name,
        timestamp: Date.now()
      });

    } catch (error) {
      console.error('❌ Erreur lors de l\'enregistrement cloud:', error);
      socket.emit('error', {
        message: 'Erreur lors de l\'enregistrement',
        error: error.message
      });
    }
  }

  /**
   * Vérifie que le socket est authentifié
   */
  requireAuth(socket) {
    if (!socket.restaurantId) {
      socket.emit('error', { message: 'Non authentifié. Veuillez vous enregistrer avec votre clé de licence.' });
      return false;
    }
    return true;
  }

  /**
   * Envoie les données de synchronisation complète
   */
  sendFullSync(socket, restaurantId) {
    try {
      const menuItems = this.db.prepare(
        'SELECT * FROM restaurant_menu_items WHERE restaurant_id = ?'
      ).all(restaurantId);

      const categories = this.db.prepare(
        'SELECT * FROM restaurant_categories WHERE restaurant_id = ?'
      ).all(restaurantId);

      const tables = this.db.prepare(
        'SELECT * FROM restaurant_tables WHERE restaurant_id = ?'
      ).all(restaurantId);

      const zones = this.db.prepare(
        'SELECT * FROM restaurant_zones WHERE restaurant_id = ?'
      ).all(restaurantId);

      const activeOrders = this.db.prepare(`
        SELECT * FROM restaurant_orders
        WHERE restaurant_id = ? AND status NOT IN ('served', 'cancelled')
        ORDER BY created_at DESC
      `).all(restaurantId);

      const openBillSessions = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions
        WHERE restaurant_id = ? AND status = 'open'
      `).all(restaurantId);

      const paymentMethods = this.db.prepare(
        'SELECT * FROM restaurant_payment_methods WHERE restaurant_id = ? AND is_active = 1'
      ).all(restaurantId);

      // Récupérer les items pour les commandes actives
      const orderIds = activeOrders.map(o => o.id);
      let orderItems = [];
      if (orderIds.length > 0) {
        orderItems = this.db.prepare(`
          SELECT * FROM restaurant_order_items
          WHERE restaurant_id = ? AND order_id IN (${orderIds.map(() => '?').join(',')})
        `).all(restaurantId, ...orderIds);
      }

      // Attacher les items aux commandes
      const ordersWithItems = activeOrders.map(order => ({
        ...order,
        items: orderItems.filter(item => item.order_id === order.id)
      }));

      const syncData = {
        orders: ordersWithItems,
        menuItems,
        categories,
        tables,
        zones,
        billSessions: openBillSessions,
        paymentMethods,
        timestamp: Date.now()
      };

      socket.emit('sync_data', syncData);
      console.log(`☁️ Sync envoyée à ${socket.deviceName}: ${menuItems.length} items, ${ordersWithItems.length} commandes`);

    } catch (error) {
      console.error('❌ Erreur sync cloud:', error);
      socket.emit('error', { message: 'Erreur de synchronisation', error: error.message });
    }
  }

  /**
   * Gère la demande de synchronisation
   */
  handleRequestSync(socket) {
    if (!this.requireAuth(socket)) return;
    console.log(`☁️ request_sync de ${socket.deviceName}`);
    this.sendFullSync(socket, socket.restaurantId);
  }

  // ==================== COMMANDES ====================

  handleCreateOrder(socket, { order }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      console.log(`☁️ Nouvelle commande cloud pour table ${order.table_name}`);

      const orderId = order.id || uuidv4();
      const now = Date.now();

      // Gérer la session de facturation
      let billSessionId = order.bill_session_id;
      if (!billSessionId) {
        // Chercher ou créer une session ouverte pour cette table
        const existingSession = this.db.prepare(`
          SELECT id FROM restaurant_bill_sessions
          WHERE restaurant_id = ? AND table_name = ? AND status = 'open'
        `).get(restaurantId, order.table_name);

        if (existingSession) {
          billSessionId = existingSession.id;
        } else {
          billSessionId = uuidv4();
          this.db.prepare(`
            INSERT INTO restaurant_bill_sessions (id, restaurant_id, table_name, status, total_amount, server_name, created_at, updated_at)
            VALUES (?, ?, ?, 'open', 0, ?, ?, ?)
          `).run(billSessionId, restaurantId, order.table_name, order.server_name || '', now, now);
        }
      }

      // Vérifier si la commande existe déjà (évite les doublons lors de la sync)
      const existingOrder = this.db.prepare(
        'SELECT id FROM restaurant_orders WHERE id = ? AND restaurant_id = ?'
      ).get(orderId, restaurantId);

      if (existingOrder) {
        console.log(`☁️ Commande ${orderId} existe déjà, ignorée`);
        socket.emit('order_created_confirmation', { success: true, order: existingOrder, alreadyExists: true });
        return;
      }

      // Créer la commande
      this.db.prepare(`
        INSERT INTO restaurant_orders (id, restaurant_id, table_name, bill_session_id, total_amount, status, server_name, device_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'new', ?, ?, ?, ?)
      `).run(orderId, restaurantId, order.table_name, billSessionId, order.total_amount || 0, order.server_name || '', socket.deviceId, now, now);

      // Créer les items
      if (order.items && order.items.length > 0) {
        const insertItem = this.db.prepare(`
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
      this.db.prepare(`
        UPDATE restaurant_bill_sessions
        SET total_amount = total_amount + ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(order.total_amount || 0, now, billSessionId, restaurantId);

      // Mettre à jour le statut de la table
      this.db.prepare(`
        UPDATE restaurant_tables SET status = 'occupied', last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(now, restaurantId, order.table_name);

      // Récupérer la commande complète
      const createdOrder = this.db.prepare(`
        SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
      `).get(orderId, restaurantId);

      createdOrder.items = this.db.prepare(`
        SELECT * FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
      `).all(orderId, restaurantId);

      const billSession = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(billSessionId, restaurantId);

      // Confirmer au client
      socket.emit('order_created_confirmation', {
        success: true,
        order: createdOrder,
        billSession
      });

      // Broadcast à tous les appareils du restaurant
      socket.to(`restaurant:${restaurantId}`).emit('order_created', createdOrder);
      this.io.to(`restaurant:${restaurantId}`).emit('bill_session_updated', billSession);

      console.log(`☁️ Commande ${orderId} créée et diffusée`);

    } catch (error) {
      console.error('❌ Erreur création commande cloud:', error);
      socket.emit('error', { message: 'Erreur création commande', error: error.message });
    }
  }

  handleUpdateOrderStatus(socket, { orderId, status, timestamp }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      console.log(`☁️ Mise à jour commande ${orderId} -> ${status}`);

      const now = timestamp || Date.now();
      const updateFields = { status, updated_at: now };

      if (status === 'preparing') updateFields.preparation_started_at = now;
      if (status === 'ready') updateFields.ready_at = now;
      if (status === 'served') updateFields.served_at = now;

      const setClauses = Object.keys(updateFields).map(k => `${k} = ?`).join(', ');
      const values = [...Object.values(updateFields), orderId, restaurantId];

      this.db.prepare(`
        UPDATE restaurant_orders SET ${setClauses}
        WHERE id = ? AND restaurant_id = ?
      `).run(...values);

      const updatedOrder = this.db.prepare(`
        SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
      `).get(orderId, restaurantId);

      if (updatedOrder) {
        updatedOrder.items = this.db.prepare(`
          SELECT * FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
        `).all(orderId, restaurantId);

        socket.emit('order_updated_confirmation', { success: true, order: updatedOrder });
        this.io.to(`restaurant:${restaurantId}`).emit('order_updated', updatedOrder);
      }

    } catch (error) {
      console.error('❌ Erreur mise à jour commande cloud:', error);
      socket.emit('error', { message: 'Erreur mise à jour commande', error: error.message });
    }
  }

  // ==================== SESSIONS DE FACTURATION ====================

  handleGetBillSession(socket, { tableName }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const session = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions
        WHERE restaurant_id = ? AND table_name = ? AND status = 'open'
      `).get(restaurantId, tableName);

      socket.emit('bill_session_data', { success: true, session });
    } catch (error) {
      console.error('❌ Erreur récupération session:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleCreateBillSession(socket, { tableName, serverName, customersCount }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const sessionId = uuidv4();
      const now = Date.now();

      this.db.prepare(`
        INSERT INTO restaurant_bill_sessions (id, restaurant_id, table_name, status, total_amount, server_name, customers_count, created_at, updated_at)
        VALUES (?, ?, ?, 'open', 0, ?, ?, ?, ?)
      `).run(sessionId, restaurantId, tableName, serverName || '', customersCount || 1, now, now);

      const session = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      // Mettre à jour la table
      this.db.prepare(`
        UPDATE restaurant_tables SET status = 'occupied', last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(now, restaurantId, tableName);

      socket.emit('bill_session_created_confirmation', { success: true, session });
      this.io.to(`restaurant:${restaurantId}`).emit('bill_session_created', session);

    } catch (error) {
      console.error('❌ Erreur création session:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleCloseBillSession(socket, { sessionId }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();

      this.db.prepare(`
        UPDATE restaurant_bill_sessions SET status = 'closed', closed_at = ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(now, now, sessionId, restaurantId);

      const session = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      if (session) {
        this.io.to(`restaurant:${restaurantId}`).emit('bill_session_closed', session);
      }

    } catch (error) {
      console.error('❌ Erreur fermeture session:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handlePayBillSession(socket, { sessionId, paidAmount }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();
      const session = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      if (!session) {
        socket.emit('error', { message: 'Session introuvable' });
        return;
      }

      const amount = paidAmount || session.total_amount;

      this.db.prepare(`
        UPDATE restaurant_bill_sessions SET status = 'paid', paid_amount = ?, paid_at = ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(amount, now, now, sessionId, restaurantId);

      // Libérer la table
      this.db.prepare(`
        UPDATE restaurant_tables SET status = 'free', last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(now, restaurantId, session.table_name);

      const updatedSession = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      const table = this.db.prepare(`
        SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
      `).get(restaurantId, session.table_name);

      this.io.to(`restaurant:${restaurantId}`).emit('bill_session_paid', updatedSession);
      if (table) {
        this.io.to(`restaurant:${restaurantId}`).emit('table_updated', table);
      }

    } catch (error) {
      console.error('❌ Erreur paiement session:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleAddBillPayment(socket, { sessionId, amount, paymentMethodId, createdBy }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();
      const paymentId = uuidv4();

      // Récupérer le nom de la méthode de paiement
      let paymentMethodName = 'Espèces';
      if (paymentMethodId) {
        const pm = this.db.prepare(`
          SELECT name FROM restaurant_payment_methods WHERE id = ? AND restaurant_id = ?
        `).get(paymentMethodId, restaurantId);
        if (pm) paymentMethodName = pm.name;
      }

      // Créer le paiement
      this.db.prepare(`
        INSERT INTO restaurant_bill_session_payments (id, restaurant_id, bill_session_id, payment_method_id, payment_method_name, amount, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(paymentId, restaurantId, sessionId, paymentMethodId, paymentMethodName, amount, now);

      // Mettre à jour la session
      this.db.prepare(`
        UPDATE restaurant_bill_sessions SET paid_amount = paid_amount + ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(amount, now, sessionId, restaurantId);

      const session = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      // Vérifier si entièrement payé
      if (session && session.paid_amount >= session.total_amount) {
        this.db.prepare(`
          UPDATE restaurant_bill_sessions SET status = 'paid', paid_at = ?
          WHERE id = ? AND restaurant_id = ?
        `).run(now, sessionId, restaurantId);

        // Libérer la table
        this.db.prepare(`
          UPDATE restaurant_tables SET status = 'free', last_updated = ?
          WHERE restaurant_id = ? AND table_name = ?
        `).run(now, restaurantId, session.table_name);
      }

      const updatedSession = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      this.io.to(`restaurant:${restaurantId}`).emit('bill_session_updated', updatedSession);

      if (updatedSession.status === 'paid') {
        this.io.to(`restaurant:${restaurantId}`).emit('bill_session_paid', updatedSession);
        const table = this.db.prepare(`
          SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
        `).get(restaurantId, session.table_name);
        if (table) {
          this.io.to(`restaurant:${restaurantId}`).emit('table_updated', table);
        }
      }

    } catch (error) {
      console.error('❌ Erreur paiement partiel:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== TABLES ====================

  handleUpdateTableStatus(socket, { tableNumber, status }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();

      this.db.prepare(`
        UPDATE restaurant_tables SET status = ?, last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(status, now, restaurantId, tableNumber);

      const table = this.db.prepare(`
        SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
      `).get(restaurantId, tableNumber);

      if (table) {
        this.io.to(`restaurant:${restaurantId}`).emit('table_updated', table);
      }

    } catch (error) {
      console.error('❌ Erreur mise à jour table:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== MENU ====================

  handleUpdateMenuItem(socket, { itemId, updates }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const allowedFields = ['name', 'price', 'description', 'available', 'category', 'image_url', 'stock_quantity'];
      const setClauses = [];
      const values = [];

      for (const [key, value] of Object.entries(updates)) {
        if (allowedFields.includes(key)) {
          setClauses.push(`${key} = ?`);
          values.push(value);
        }
      }

      if (setClauses.length > 0) {
        setClauses.push('updated_at = ?');
        values.push(Date.now());
        values.push(itemId, restaurantId);

        this.db.prepare(`
          UPDATE restaurant_menu_items SET ${setClauses.join(', ')}
          WHERE id = ? AND restaurant_id = ?
        `).run(...values);
      }

      const item = this.db.prepare(`
        SELECT * FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?
      `).get(itemId, restaurantId);

      if (item) {
        this.io.to(`restaurant:${restaurantId}`).emit('menu_updated', item);
      }

    } catch (error) {
      console.error('❌ Erreur mise à jour menu:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleCreateMenuItem(socket, { item }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const itemId = item.id || uuidv4();
      const now = Date.now();

      this.db.prepare(`
        INSERT INTO restaurant_menu_items (id, restaurant_id, name, category, price, description, available, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(itemId, restaurantId, item.name, item.category, item.price, item.description || '', item.available ?? 1, now, now);

      const created = this.db.prepare(`
        SELECT * FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?
      `).get(itemId, restaurantId);

      this.io.to(`restaurant:${restaurantId}`).emit('menu_item_created', created);

    } catch (error) {
      console.error('❌ Erreur création menu item:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleDeleteMenuItem(socket, { itemId }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      this.db.prepare(`
        DELETE FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?
      `).run(itemId, restaurantId);

      this.io.to(`restaurant:${restaurantId}`).emit('menu_item_deleted', { itemId });

    } catch (error) {
      console.error('❌ Erreur suppression menu item:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== STOCK ====================

  handleStockChange(socket, { type, data }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      this.io.to(`restaurant:${restaurantId}`).emit('stock_updated', { type, data, timestamp: Date.now() });
    } catch (error) {
      console.error('❌ Erreur notification stock:', error);
    }
  }

  // ==================== APPAREILS ====================

  upsertConnectedDevice(restaurantId, device) {
    try {
      const existing = this.db.prepare(`
        SELECT id FROM restaurant_connected_devices
        WHERE restaurant_id = ? AND device_id = ?
      `).get(restaurantId, device.device_id);

      if (existing) {
        this.db.prepare(`
          UPDATE restaurant_connected_devices
          SET device_name = ?, device_type = ?, ip_address = ?, is_online = ?, last_seen = ?, last_seen_at = ?
          WHERE id = ? AND restaurant_id = ?
        `).run(device.device_name, device.device_type, device.ip_address, device.is_online, Date.now(), Date.now(), existing.id, restaurantId);
      } else {
        this.db.prepare(`
          INSERT INTO restaurant_connected_devices (id, restaurant_id, device_id, device_name, device_type, ip_address, is_online, connected_at, last_seen, last_seen_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(uuidv4(), restaurantId, device.device_id, device.device_name, device.device_type, device.ip_address, device.is_online, device.connected_at, Date.now(), Date.now());
      }
    } catch (error) {
      console.error('❌ Erreur upsert device:', error);
    }
  }

  handleDisconnect(socket) {
    const deviceId = socket.deviceId;
    const deviceName = socket.deviceName || 'Inconnu';
    const restaurantId = socket.restaurantId;

    console.log(`☁️ Déconnexion cloud: ${deviceName} (${socket.id})`);

    if (deviceId) {
      this.connectedDevices.delete(deviceId);

      // Marquer hors ligne
      if (restaurantId) {
        try {
          this.db.prepare(`
            UPDATE restaurant_connected_devices SET is_online = 0, last_seen_at = ?
            WHERE restaurant_id = ? AND device_id = ?
          `).run(Date.now(), restaurantId, deviceId);
        } catch (e) {
          console.error('Erreur marquage offline:', e);
        }

        // Retirer de la room
        if (this.restaurantRooms.has(restaurantId)) {
          this.restaurantRooms.get(restaurantId).delete(socket.id);
        }

        // Notifier les autres
        socket.to(`restaurant:${restaurantId}`).emit('device_disconnected', {
          deviceId,
          deviceName,
          timestamp: Date.now()
        });
      }
    }
  }

  /**
   * Stats des appareils connectés
   */
  getConnectedDevicesStats() {
    const stats = {
      total: this.connectedDevices.size,
      byRestaurant: {},
      devices: []
    };

    this.connectedDevices.forEach((device, deviceId) => {
      const restId = device.restaurantId;
      if (!stats.byRestaurant[restId]) {
        stats.byRestaurant[restId] = { total: 0, byType: {} };
      }
      stats.byRestaurant[restId].total++;
      stats.byRestaurant[restId].byType[device.deviceType] =
        (stats.byRestaurant[restId].byType[device.deviceType] || 0) + 1;

      stats.devices.push({
        deviceId,
        deviceType: device.deviceType,
        deviceName: device.deviceName,
        restaurantId: device.restaurantId,
        connectedAt: device.connectedAt
      });
    });

    return stats;
  }
}

module.exports = CloudSocketService;
