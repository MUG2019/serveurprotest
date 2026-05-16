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
      console.log(`☁️🔥 NOUVEAU CLIENT SOCKET CONNECTÉ: ${socket.id}`);
      console.log(`☁️🔥 Handshake:`, socket.handshake.address, socket.handshake.headers['user-agent']);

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

      // Annulation de commande
      socket.on('cancel_order', (data) => this.handleCancelOrder(socket, data));

      // Tables CRUD
      socket.on('create_table', (data) => this.handleCreateTable(socket, data));
      socket.on('delete_table', (data) => this.handleDeleteTable(socket, data));

      // Réservations
      socket.on('create_reservation', (data) => this.handleCreateReservation(socket, data));
      socket.on('update_reservation', (data) => this.handleUpdateReservation(socket, data));
      socket.on('cancel_reservation', (data) => this.handleCancelReservation(socket, data));

      // Fournisseurs
      socket.on('create_supplier', (data) => this.handleCreateSupplier(socket, data));
      socket.on('update_supplier', (data) => this.handleUpdateSupplier(socket, data));
      socket.on('delete_supplier', (data) => this.handleDeleteSupplier(socket, data));

      // Pertes/gaspillage
      socket.on('create_waste', (data) => this.handleCreateWaste(socket, data));

      // Liste des appareils
      socket.on('request_device_list', () => this.handleRequestDeviceList(socket));

      // Déconnexion
      socket.on('disconnect', () => this.handleDisconnect(socket));
    });
  }

  /**
   * Valide l'accès au restaurant par restaurantId
   */
  validateAccess(licenseKey, restaurantId) {
    try {
      // Validation par restaurantId (mode cloud sans licence)
      if (restaurantId) {
        const restaurant = this.db.prepare(`
          SELECT id, name, is_active FROM restaurants WHERE id = ?
        `).get(restaurantId);

        if (restaurant) {
          if (!restaurant.is_active) {
            return { valid: false, error: 'Restaurant désactivé' };
          }

          return {
            valid: true,
            restaurantId: restaurant.id,
            restaurantName: restaurant.name,
            plan: 'pro',
            maxUsers: 50,
            maxTables: 100
          };
        }
      }

      return { valid: false, error: 'Restaurant invalide' };
    } catch (error) {
      console.error('❌ Erreur validation accès:', error);
      return { valid: false, error: 'Erreur de validation' };
    }
  }

  /**
   * Enregistre un appareil avec authentification par restaurantId
   */
  handleRegisterDevice(socket, { deviceId, deviceType, deviceName, licenseKey, restaurantId, userId, userName, serverId, serverName }) {
    try {
      console.log(`☁️ Tentative d'enregistrement: ${deviceName} (${deviceType}) pour restaurant ${restaurantId}`);

      // Valider l'accès (par restaurantId ou licenseKey)
      const validation = this.validateAccess(licenseKey, restaurantId);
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
      // Capturer l'identité du serveur/utilisateur
      const userIdValue = userId || serverId || null;
      const userNameValue = userName || serverName || null;

      console.log(`☁️ Enregistrement appareil cloud: ${name} (${type}) pour restaurant ${validation.restaurantName}, userId: ${userIdValue}`);

      // Stocker l'appareil avec l'identité de l'utilisateur
      this.connectedDevices.set(deviceId, {
        socket,
        deviceType: type,
        deviceName: name,
        restaurantId: restId,
        userId: userIdValue,
        userName: userNameValue,
        connectedAt: Date.now()
      });

      socket.deviceId = deviceId;
      socket.deviceType = type;
      socket.deviceName = name;
      socket.restaurantId = restId;
      socket.userId = userIdValue;
      socket.userName = userNameValue;

      // Rejoindre la room du restaurant
      const roomName = `restaurant:${restId}`;
      socket.join(roomName);

      // Log de debug
      const room = this.io.sockets.adapter.rooms.get(roomName);
      console.log(`☁️ DEBUG: ${name} (${type}) a rejoint la room ${roomName}`);
      console.log(`☁️ DEBUG: La room contient maintenant ${room ? room.size : 0} appareils`);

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

      // Filtrer les commandes et sessions par serveur pour les appareils de type 'server'
      let activeOrders;
      let openBillSessions;

      if (socket.deviceType === 'server' && (socket.deviceId || socket.userId)) {
        // Pour les serveurs: ne montrer que leurs propres commandes et sessions
        activeOrders = this.db.prepare(`
          SELECT * FROM restaurant_orders
          WHERE restaurant_id = ? AND status NOT IN ('served', 'cancelled')
          AND (device_id = ? OR server_id = ? OR (device_id IS NULL AND server_id IS NULL))
          ORDER BY created_at DESC
        `).all(restaurantId, socket.deviceId, socket.userId);

        openBillSessions = this.db.prepare(`
          SELECT * FROM restaurant_bill_sessions
          WHERE restaurant_id = ? AND status = 'open'
          AND (device_id = ? OR server_id = ? OR (device_id IS NULL AND server_id IS NULL))
        `).all(restaurantId, socket.deviceId, socket.userId);

        console.log(`☁️ Filtrage pour serveur ${socket.deviceName}: ${activeOrders.length} commandes, ${openBillSessions.length} sessions`);
      } else {
        // Pour kitchen/admin/stock_manager: montrer toutes les commandes et sessions
        activeOrders = this.db.prepare(`
          SELECT * FROM restaurant_orders
          WHERE restaurant_id = ? AND status NOT IN ('served', 'cancelled')
          ORDER BY created_at DESC
        `).all(restaurantId);

        openBillSessions = this.db.prepare(`
          SELECT * FROM restaurant_bill_sessions
          WHERE restaurant_id = ? AND status = 'open'
        `).all(restaurantId);
      }

      const paymentMethods = this.db.prepare(
        'SELECT * FROM restaurant_payment_methods WHERE restaurant_id = ? AND is_active = 1'
      ).all(restaurantId);

      // Données de stock
      const ingredients = this.db.prepare(
        'SELECT * FROM restaurant_ingredients WHERE restaurant_id = ? AND is_active = 1'
      ).all(restaurantId);

      const suppliers = this.db.prepare(
        'SELECT * FROM restaurant_suppliers WHERE restaurant_id = ? AND is_active = 1'
      ).all(restaurantId);

      const ingredientCategories = this.db.prepare(
        'SELECT * FROM restaurant_ingredient_categories WHERE restaurant_id = ? AND is_active = 1'
      ).all(restaurantId);

      // Réservations du jour
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const todayReservations = this.db.prepare(`
        SELECT * FROM restaurant_reservations
        WHERE restaurant_id = ? AND reservation_date >= ? AND reservation_date < ?
        AND status NOT IN ('cancelled', 'no_show')
        ORDER BY reservation_time ASC
      `).all(restaurantId, today.getTime(), tomorrow.getTime());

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

      // Ajouter des informations sur la propriété des tables pour les serveurs
      let tableOwnership = {};
      if (socket.deviceType === 'server') {
        // Récupérer toutes les sessions ouvertes pour déterminer la propriété des tables
        const allOpenSessions = this.db.prepare(`
          SELECT table_name, device_id, server_id, server_name FROM restaurant_bill_sessions
          WHERE restaurant_id = ? AND status = 'open'
        `).all(restaurantId);

        allOpenSessions.forEach(session => {
          const isOwner = (session.device_id && session.device_id === socket.deviceId) ||
                          (session.server_id && session.server_id === socket.userId);
          tableOwnership[session.table_name] = {
            isOwner,
            serverName: session.server_name || 'Autre serveur',
            occupiedByOther: !isOwner
          };
        });
      }

      const syncData = {
        orders: ordersWithItems,
        menuItems,
        categories,
        tables,
        zones,
        billSessions: openBillSessions,
        paymentMethods,
        ingredients,
        suppliers,
        ingredientCategories,
        reservations: todayReservations,
        tableOwnership, // Info sur la propriété des tables
        timestamp: Date.now()
      };

      socket.emit('sync_data', syncData);
      console.log(`☁️ Sync envoyée à ${socket.deviceName}: ${menuItems.length} items, ${ordersWithItems.length} commandes, ${ingredients.length} ingrédients, ${suppliers.length} fournisseurs`);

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
          SELECT * FROM restaurant_bill_sessions
          WHERE restaurant_id = ? AND table_name = ? AND status = 'open'
        `).get(restaurantId, order.table_name);

        if (existingSession) {
          // Vérifier que le serveur actuel est bien l'initiateur de la session (sauf admins)
          // Note: Si la session n'a pas de device_id/server_id (ancienne session), permettre l'action
          if (socket.deviceType === 'server' && (existingSession.device_id || existingSession.server_id)) {
            const isOwner = (existingSession.device_id && existingSession.device_id === socket.deviceId) ||
                            (existingSession.server_id && existingSession.server_id === socket.userId);
            if (!isOwner) {
              console.log(`⚠️ Commande refusée: table ${order.table_name} appartient à un autre serveur`);
              socket.emit('order_created_confirmation', {
                success: false,
                error: 'Cette table est déjà occupée par un autre serveur'
              });
              return;
            }
          }
          billSessionId = existingSession.id;
        } else {
          billSessionId = uuidv4();
          // Capturer l'identité du serveur depuis le socket ou la commande
          const sessionServerId = socket.userId || order.server_id || order.serverId || null;
          const sessionServerName = socket.userName || order.server_name || '';
          this.db.prepare(`
            INSERT INTO restaurant_bill_sessions (id, restaurant_id, table_name, status, total_amount, server_name, server_id, device_id, created_at, updated_at)
            VALUES (?, ?, ?, 'open', 0, ?, ?, ?, ?, ?)
          `).run(billSessionId, restaurantId, order.table_name, sessionServerName, sessionServerId, socket.deviceId, now, now);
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

      // Capturer l'identité du serveur depuis le socket ou la commande
      const serverId = socket.userId || order.server_id || order.serverId || null;
      const serverName = socket.userName || order.server_name || '';

      // Créer la commande (avec notes générales, order_type et server_id)
      this.db.prepare(`
        INSERT INTO restaurant_orders (id, restaurant_id, table_name, table_number, bill_session_id, total_amount, status, order_type, server_name, server_id, device_id, general_notes, customer_name, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        restaurantId,
        order.table_name,
        order.table_number || null,
        billSessionId,
        order.total_amount || 0,
        order.order_type || 'dine_in',
        serverName,
        serverId,
        socket.deviceId,
        order.notes || order.general_notes || '',
        order.customer_name || null,
        now,
        now
      );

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

      // Broadcast ciblé (pas à tous les serveurs)
      const roomName = `restaurant:${restaurantId}`;
      const room = this.io.sockets.adapter.rooms.get(roomName);
      const roomSize = room ? room.size : 0;

      console.log(`☁️ DEBUG: Room ${roomName} a ${roomSize} appareils connectés`);
      console.log(`☁️ DEBUG: Socket émetteur: ${socket.id} (${socket.deviceName}, serverId: ${serverId})`);

      // Envoyer à la cuisine (nouvelle commande à préparer)
      this.emitToDeviceType(restaurantId, 'kitchen', 'order_created', createdOrder);

      // Envoyer aux admins (monitoring)
      this.emitToDeviceType(restaurantId, 'admin', 'order_created', createdOrder);

      // Envoyer la mise à jour de session au serveur initiateur seulement
      socket.emit('bill_session_updated', billSession);

      // NE PAS envoyer aux autres serveurs - ils ne doivent pas voir les commandes des autres

      console.log(`☁️ Commande ${orderId} créée et diffusée à la cuisine et aux admins (serveur initiateur: ${serverId || socket.deviceId})`);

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

        // Confirmer à l'émetteur
        socket.emit('order_updated_confirmation', { success: true, order: updatedOrder });

        // Déterminer qui doit recevoir la notification
        if (socket.deviceType === 'kitchen') {
          // Si c'est la cuisine qui met à jour (commande prête), notifier uniquement le serveur initiateur
          this.emitToOrderInitiator(restaurantId, updatedOrder, 'order_updated', updatedOrder);
          // Et les admins pour monitoring
          this.emitToDeviceType(restaurantId, 'admin', 'order_updated', updatedOrder);
        } else if (socket.deviceType === 'server') {
          // Si c'est un serveur qui met à jour (commande servie), notifier la cuisine et les admins
          this.emitToDeviceType(restaurantId, 'kitchen', 'order_updated', updatedOrder);
          this.emitToDeviceType(restaurantId, 'admin', 'order_updated', updatedOrder);
        } else {
          // Autres cas (admin): notifier cuisine, admins, et uniquement le serveur initiateur
          this.emitToDeviceType(restaurantId, 'kitchen', 'order_updated', updatedOrder);
          this.emitToDeviceType(restaurantId, 'admin', 'order_updated', updatedOrder);
          this.emitToOrderInitiator(restaurantId, updatedOrder, 'order_updated', updatedOrder);
        }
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
      // Vérifier si une session est déjà ouverte sur cette table
      const existingSession = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions
        WHERE restaurant_id = ? AND table_name = ? AND status = 'open'
      `).get(restaurantId, tableName);

      if (existingSession) {
        // Vérifier si c'est le même serveur (sauf admins)
        // Note: Si la session n'a pas de device_id/server_id (ancienne session), permettre l'action
        if (socket.deviceType === 'server' && (existingSession.device_id || existingSession.server_id)) {
          const isOwner = (existingSession.device_id && existingSession.device_id === socket.deviceId) ||
                          (existingSession.server_id && existingSession.server_id === socket.userId);
          if (!isOwner) {
            console.log(`⚠️ Création session refusée: table ${tableName} déjà occupée par un autre serveur`);
            socket.emit('error', { message: 'Cette table est déjà occupée par un autre serveur' });
            return;
          }
        }
        // Si c'est le même serveur ou session legacy, retourner la session existante
        socket.emit('bill_session_created_confirmation', { success: true, session: existingSession, existing: true });
        return;
      }

      const sessionId = uuidv4();
      const now = Date.now();
      const sessionServerId = socket.userId || null;
      const sessionServerName = socket.userName || serverName || '';

      this.db.prepare(`
        INSERT INTO restaurant_bill_sessions (id, restaurant_id, table_name, status, total_amount, server_name, server_id, device_id, customers_count, created_at, updated_at)
        VALUES (?, ?, ?, 'open', 0, ?, ?, ?, ?, ?, ?)
      `).run(sessionId, restaurantId, tableName, sessionServerName, sessionServerId, socket.deviceId, customersCount || 1, now, now);

      const session = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      // Mettre à jour la table
      this.db.prepare(`
        UPDATE restaurant_tables SET status = 'occupied', last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(now, restaurantId, tableName);

      socket.emit('bill_session_created_confirmation', { success: true, session });

      // Ne notifier que les admins et la cuisine (pas les autres serveurs)
      this.emitToDeviceType(restaurantId, 'admin', 'bill_session_created', session);
      this.emitToDeviceType(restaurantId, 'kitchen', 'bill_session_created', session);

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

      // Récupérer la session pour vérifier la propriété
      const session = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      if (!session) {
        socket.emit('error', { message: 'Session introuvable' });
        return;
      }

      // Vérifier que le serveur est bien l'initiateur de la session (sauf admins)
      // Note: Si la session n'a pas de device_id/server_id (ancienne session), permettre l'action
      if (socket.deviceType === 'server' && (session.device_id || session.server_id)) {
        const isOwner = (session.device_id && session.device_id === socket.deviceId) ||
                        (session.server_id && session.server_id === socket.userId);
        if (!isOwner) {
          console.log(`⚠️ Fermeture session refusée: serveur ${socket.deviceId} n'est pas l'initiateur`);
          socket.emit('error', { message: 'Vous ne pouvez pas fermer cette session - seul le serveur qui l\'a initiée peut le faire' });
          return;
        }
      }

      this.db.prepare(`
        UPDATE restaurant_bill_sessions SET status = 'closed', closed_at = ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(now, now, sessionId, restaurantId);

      const updatedSession = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      if (updatedSession) {
        // Notifier tout le monde (la table est libérée)
        this.io.to(`restaurant:${restaurantId}`).emit('bill_session_closed', updatedSession);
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

      // Vérifier que le serveur est bien l'initiateur de la session (sauf admins)
      // Note: Si la session n'a pas de device_id/server_id (ancienne session), permettre l'action
      if (socket.deviceType === 'server' && (session.device_id || session.server_id)) {
        const isOwner = (session.device_id && session.device_id === socket.deviceId) ||
                        (session.server_id && session.server_id === socket.userId);
        if (!isOwner) {
          console.log(`⚠️ Paiement refusé: serveur ${socket.deviceId} (userId: ${socket.userId}) n'est pas l'initiateur de la session ${sessionId} (device_id: ${session.device_id}, server_id: ${session.server_id})`);
          socket.emit('error', { message: 'Vous ne pouvez pas payer cette session - seul le serveur qui l\'a initiée peut le faire' });
          return;
        }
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

      // Récupérer la session pour vérifier la propriété
      const sessionCheck = this.db.prepare(`
        SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
      `).get(sessionId, restaurantId);

      if (!sessionCheck) {
        socket.emit('error', { message: 'Session introuvable' });
        return;
      }

      // Vérifier que le serveur est bien l'initiateur de la session (sauf admins)
      // Note: Si la session n'a pas de device_id/server_id (ancienne session), permettre l'action
      if (socket.deviceType === 'server' && (sessionCheck.device_id || sessionCheck.server_id)) {
        const isOwner = (sessionCheck.device_id && sessionCheck.device_id === socket.deviceId) ||
                        (sessionCheck.server_id && sessionCheck.server_id === socket.userId);
        if (!isOwner) {
          console.log(`⚠️ Paiement partiel refusé: serveur ${socket.deviceId} n'est pas l'initiateur`);
          socket.emit('error', { message: 'Vous ne pouvez pas ajouter un paiement à cette session - seul le serveur qui l\'a initiée peut le faire' });
          return;
        }
      }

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

  // ==================== ANNULATION COMMANDE ====================

  handleCancelOrder(socket, { orderId, reason }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();

      // Récupérer la commande avant annulation
      const order = this.db.prepare(`
        SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
      `).get(orderId, restaurantId);

      if (!order) {
        socket.emit('error', { message: 'Commande introuvable' });
        return;
      }

      // Vérifier que le serveur est bien l'initiateur de la commande (sauf admins et cuisine)
      // Note: Si la commande n'a pas de device_id/server_id (ancienne commande), permettre l'action
      if (socket.deviceType === 'server' && (order.device_id || order.server_id)) {
        const isOwner = (order.device_id && order.device_id === socket.deviceId) ||
                        (order.server_id && order.server_id === socket.userId);
        if (!isOwner) {
          console.log(`⚠️ Annulation refusée: serveur ${socket.deviceId} n'est pas l'initiateur de la commande ${orderId}`);
          socket.emit('error', { message: 'Vous ne pouvez pas annuler cette commande - seul le serveur qui l\'a initiée peut le faire' });
          return;
        }
      }

      // Mettre à jour le statut
      this.db.prepare(`
        UPDATE restaurant_orders
        SET status = 'cancelled', notes = COALESCE(notes, '') || ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(reason ? ` [Annulée: ${reason}]` : ' [Annulée]', now, orderId, restaurantId);

      // Soustraire du total de la session si applicable
      if (order.bill_session_id) {
        this.db.prepare(`
          UPDATE restaurant_bill_sessions
          SET total_amount = total_amount - ?, updated_at = ?
          WHERE id = ? AND restaurant_id = ?
        `).run(order.total_amount || 0, now, order.bill_session_id, restaurantId);
      }

      // Vérifier s'il reste des commandes actives sur cette table
      const activeOrdersOnTable = this.db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_orders
        WHERE restaurant_id = ? AND table_name = ? AND status NOT IN ('served', 'cancelled')
      `).get(restaurantId, order.table_name);

      let tableUpdated = null;

      // Si aucune commande active, libérer la table
      if (activeOrdersOnTable.count === 0) {
        this.db.prepare(`
          UPDATE restaurant_tables SET status = 'free', last_updated = ?
          WHERE restaurant_id = ? AND table_name = ?
        `).run(now, restaurantId, order.table_name);

        tableUpdated = this.db.prepare(`
          SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
        `).get(restaurantId, order.table_name);

        console.log(`☁️ Table ${order.table_name} libérée (plus de commandes actives)`);
      }

      const cancelledOrder = this.db.prepare(`
        SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
      `).get(orderId, restaurantId);

      cancelledOrder.items = this.db.prepare(`
        SELECT * FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
      `).all(orderId, restaurantId);

      // Confirmer et broadcast
      socket.emit('order_cancelled_confirmation', { success: true, order: cancelledOrder, tableFreed: activeOrdersOnTable.count === 0 });
      this.io.to(`restaurant:${restaurantId}`).emit('order_cancelled', cancelledOrder);
      this.io.to(`restaurant:${restaurantId}`).emit('order_updated', cancelledOrder);

      // Notifier la mise à jour de la table si elle a été libérée
      if (tableUpdated) {
        this.io.to(`restaurant:${restaurantId}`).emit('table_updated', tableUpdated);
      }

      // Notifier la mise à jour de la session
      if (order.bill_session_id) {
        const updatedSession = this.db.prepare(`
          SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
        `).get(order.bill_session_id, restaurantId);
        if (updatedSession) {
          this.io.to(`restaurant:${restaurantId}`).emit('bill_session_updated', updatedSession);
        }
      }

      console.log(`☁️ Commande ${orderId} annulée`);

    } catch (error) {
      console.error('❌ Erreur annulation commande:', error);
      socket.emit('error', { message: 'Erreur annulation commande', error: error.message });
    }
  }

  // ==================== TABLES CRUD ====================

  handleCreateTable(socket, { table }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const tableId = table.id || uuidv4();
      const now = Date.now();

      this.db.prepare(`
        INSERT INTO restaurant_tables (id, restaurant_id, table_name, zone_id, capacity, status, last_updated)
        VALUES (?, ?, ?, ?, ?, 'free', ?)
      `).run(tableId, restaurantId, table.table_name || table.name, table.zone_id || null, table.capacity || 4, now);

      const created = this.db.prepare(`
        SELECT * FROM restaurant_tables WHERE id = ? AND restaurant_id = ?
      `).get(tableId, restaurantId);

      socket.emit('table_created_confirmation', { success: true, table: created });
      this.io.to(`restaurant:${restaurantId}`).emit('table_created', created);

    } catch (error) {
      console.error('❌ Erreur création table:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleDeleteTable(socket, { tableId }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      // Vérifier qu'il n'y a pas de session ouverte
      const openSession = this.db.prepare(`
        SELECT id FROM restaurant_bill_sessions
        WHERE restaurant_id = ? AND status = 'open'
        AND table_name = (SELECT table_name FROM restaurant_tables WHERE id = ? AND restaurant_id = ?)
      `).get(restaurantId, tableId, restaurantId);

      if (openSession) {
        socket.emit('error', { message: 'Impossible de supprimer: session ouverte sur cette table' });
        return;
      }

      this.db.prepare(`
        DELETE FROM restaurant_tables WHERE id = ? AND restaurant_id = ?
      `).run(tableId, restaurantId);

      socket.emit('table_deleted_confirmation', { success: true, tableId });
      this.io.to(`restaurant:${restaurantId}`).emit('table_deleted', { tableId });

    } catch (error) {
      console.error('❌ Erreur suppression table:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== RÉSERVATIONS ====================

  handleCreateReservation(socket, { reservation }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const reservationId = reservation.id || uuidv4();
      const now = Date.now();

      this.db.prepare(`
        INSERT INTO restaurant_reservations
        (id, restaurant_id, customer_name, customer_phone, customer_email, party_size, table_id,
         reservation_date, reservation_time, duration_minutes, status, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
      `).run(
        reservationId, restaurantId,
        reservation.customer_name, reservation.customer_phone || null, reservation.customer_email || null,
        reservation.party_size || 2, reservation.table_id || null,
        reservation.reservation_date, reservation.reservation_time, reservation.duration_minutes || 120,
        reservation.notes || null, now, now
      );

      const created = this.db.prepare(`
        SELECT * FROM restaurant_reservations WHERE id = ? AND restaurant_id = ?
      `).get(reservationId, restaurantId);

      socket.emit('reservation_created_confirmation', { success: true, reservation: created });
      this.io.to(`restaurant:${restaurantId}`).emit('reservation_created', created);

    } catch (error) {
      console.error('❌ Erreur création réservation:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleUpdateReservation(socket, { reservationId, updates }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();
      const allowedFields = ['customer_name', 'customer_phone', 'customer_email', 'party_size', 'table_id',
                             'reservation_date', 'reservation_time', 'duration_minutes', 'status', 'notes'];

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
        values.push(now);

        if (updates.status === 'confirmed') {
          setClauses.push('confirmed_at = ?');
          values.push(now);
        }

        values.push(reservationId, restaurantId);

        this.db.prepare(`
          UPDATE restaurant_reservations SET ${setClauses.join(', ')}
          WHERE id = ? AND restaurant_id = ?
        `).run(...values);
      }

      const updated = this.db.prepare(`
        SELECT * FROM restaurant_reservations WHERE id = ? AND restaurant_id = ?
      `).get(reservationId, restaurantId);

      if (updated) {
        socket.emit('reservation_updated_confirmation', { success: true, reservation: updated });
        this.io.to(`restaurant:${restaurantId}`).emit('reservation_updated', updated);
      }

    } catch (error) {
      console.error('❌ Erreur mise à jour réservation:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleCancelReservation(socket, { reservationId, reason }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();

      this.db.prepare(`
        UPDATE restaurant_reservations
        SET status = 'cancelled', notes = COALESCE(notes, '') || ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(reason ? ` [Annulée: ${reason}]` : ' [Annulée]', now, reservationId, restaurantId);

      const cancelled = this.db.prepare(`
        SELECT * FROM restaurant_reservations WHERE id = ? AND restaurant_id = ?
      `).get(reservationId, restaurantId);

      socket.emit('reservation_cancelled_confirmation', { success: true, reservation: cancelled });
      this.io.to(`restaurant:${restaurantId}`).emit('reservation_cancelled', cancelled);

    } catch (error) {
      console.error('❌ Erreur annulation réservation:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== FOURNISSEURS ====================

  handleCreateSupplier(socket, { supplier }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const supplierId = supplier.id || uuidv4();
      const now = Date.now();

      this.db.prepare(`
        INSERT INTO restaurant_suppliers
        (id, restaurant_id, name, contact_name, phone, email, address, payment_terms, delivery_days, lead_time_days, notes, is_active, created_at, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        supplierId, restaurantId, supplier.name,
        supplier.contact_name || null, supplier.phone || null, supplier.email || null,
        supplier.address || null, supplier.payment_terms || null, supplier.delivery_days || null,
        supplier.lead_time_days || 1, supplier.notes || null, now, socket.deviceId
      );

      const created = this.db.prepare(`
        SELECT * FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?
      `).get(supplierId, restaurantId);

      socket.emit('supplier_created_confirmation', { success: true, supplier: created });
      this.io.to(`restaurant:${restaurantId}`).emit('supplier_created', created);

    } catch (error) {
      console.error('❌ Erreur création fournisseur:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleUpdateSupplier(socket, { supplierId, updates }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const now = Date.now();
      const allowedFields = ['name', 'contact_name', 'phone', 'email', 'address', 'payment_terms',
                             'delivery_days', 'lead_time_days', 'notes', 'is_active'];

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
        values.push(now);
        values.push(supplierId, restaurantId);

        this.db.prepare(`
          UPDATE restaurant_suppliers SET ${setClauses.join(', ')}
          WHERE id = ? AND restaurant_id = ?
        `).run(...values);
      }

      const updated = this.db.prepare(`
        SELECT * FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?
      `).get(supplierId, restaurantId);

      if (updated) {
        socket.emit('supplier_updated_confirmation', { success: true, supplier: updated });
        this.io.to(`restaurant:${restaurantId}`).emit('supplier_updated', updated);
      }

    } catch (error) {
      console.error('❌ Erreur mise à jour fournisseur:', error);
      socket.emit('error', { message: error.message });
    }
  }

  handleDeleteSupplier(socket, { supplierId }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      this.db.prepare(`
        UPDATE restaurant_suppliers SET is_active = 0, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(Date.now(), supplierId, restaurantId);

      socket.emit('supplier_deleted_confirmation', { success: true, supplierId });
      this.io.to(`restaurant:${restaurantId}`).emit('supplier_deleted', { supplierId });

    } catch (error) {
      console.error('❌ Erreur suppression fournisseur:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== PERTES/GASPILLAGE ====================

  handleCreateWaste(socket, { waste }) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const wasteId = waste.id || uuidv4();
      const now = Date.now();

      // Récupérer l'ingrédient pour le coût
      const ingredient = this.db.prepare(`
        SELECT name, cost_per_unit, current_stock FROM restaurant_ingredients
        WHERE id = ? AND restaurant_id = ?
      `).get(waste.ingredient_id, restaurantId);

      if (!ingredient) {
        socket.emit('error', { message: 'Ingrédient introuvable' });
        return;
      }

      const costPerUnit = waste.cost_per_unit || ingredient.cost_per_unit || 0;
      const totalCost = costPerUnit * (waste.quantity || 0);

      // Créer l'enregistrement de perte
      this.db.prepare(`
        INSERT INTO restaurant_stock_waste
        (id, restaurant_id, ingredient_id, ingredient_name, quantity, unit, reason, notes, cost_per_unit, total_cost, waste_date, created_at, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        wasteId, restaurantId, waste.ingredient_id, ingredient.name,
        waste.quantity, waste.unit || null, waste.reason || 'other', waste.notes || null,
        costPerUnit, totalCost, waste.waste_date || now, now, socket.deviceId
      );

      // Mettre à jour le stock
      const newStock = Math.max(0, (ingredient.current_stock || 0) - waste.quantity);
      this.db.prepare(`
        UPDATE restaurant_ingredients SET current_stock = ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(newStock, now, waste.ingredient_id, restaurantId);

      // Créer un mouvement de stock
      this.db.prepare(`
        INSERT INTO restaurant_stock_movements
        (id, restaurant_id, ingredient_id, type, quantity, quantity_before, quantity_after, reason, notes, reference_id, created_at, created_by)
        VALUES (?, ?, ?, 'waste', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(), restaurantId, waste.ingredient_id, -waste.quantity,
        ingredient.current_stock, newStock, waste.reason, waste.notes,
        wasteId, now, socket.deviceId
      );

      const created = this.db.prepare(`
        SELECT * FROM restaurant_stock_waste WHERE id = ? AND restaurant_id = ?
      `).get(wasteId, restaurantId);

      socket.emit('waste_created_confirmation', { success: true, waste: created });
      this.io.to(`restaurant:${restaurantId}`).emit('waste_created', created);
      this.io.to(`restaurant:${restaurantId}`).emit('stock_updated', {
        type: 'waste',
        ingredientId: waste.ingredient_id,
        newStock,
        timestamp: now
      });

    } catch (error) {
      console.error('❌ Erreur création perte:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== LISTE DES APPAREILS ====================

  handleRequestDeviceList(socket) {
    if (!this.requireAuth(socket)) return;
    const restaurantId = socket.restaurantId;

    try {
      const devices = this.getConnectedDevicesByType(restaurantId);
      socket.emit('device_list_updated', { devices, timestamp: Date.now() });
    } catch (error) {
      console.error('❌ Erreur liste appareils:', error);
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
   * Émet un événement uniquement aux appareils d'un type spécifique
   * @param {string} restaurantId - ID du restaurant
   * @param {string} deviceType - Type d'appareil cible ('server', 'kitchen', 'admin', 'stock_manager')
   * @param {string} event - Nom de l'événement
   * @param {object} data - Données à envoyer
   */
  emitToDeviceType(restaurantId, deviceType, event, data) {
    try {
      const roomName = `restaurant:${restaurantId}`;
      const room = this.io.sockets.adapter.rooms.get(roomName);

      if (!room) {
        console.log(`☁️ [emitToDeviceType] Aucun appareil dans la room ${roomName}`);
        return 0;
      }

      let sentCount = 0;

      // Parcourir tous les sockets de la room
      for (const socketId of room) {
        const socket = this.io.sockets.sockets.get(socketId);
        if (socket && socket.deviceType === deviceType) {
          socket.emit(event, data);
          sentCount++;
          console.log(`☁️ [emitToDeviceType] Envoyé "${event}" à ${socket.deviceName} (${deviceType})`);
        }
      }

      console.log(`☁️ [emitToDeviceType] "${event}" envoyé à ${sentCount} appareil(s) de type "${deviceType}"`);
      return sentCount;
    } catch (error) {
      console.error(`❌ [emitToDeviceType] Erreur:`, error);
      return 0;
    }
  }

  /**
   * Émet un événement à tous les types d'appareils sauf un
   * @param {string} restaurantId - ID du restaurant
   * @param {string} excludeType - Type d'appareil à exclure
   * @param {string} event - Nom de l'événement
   * @param {object} data - Données à envoyer
   */
  emitExcludeDeviceType(restaurantId, excludeType, event, data) {
    try {
      const roomName = `restaurant:${restaurantId}`;
      const room = this.io.sockets.adapter.rooms.get(roomName);

      if (!room) return 0;

      let sentCount = 0;

      for (const socketId of room) {
        const socket = this.io.sockets.sockets.get(socketId);
        if (socket && socket.deviceType !== excludeType) {
          socket.emit(event, data);
          sentCount++;
        }
      }

      return sentCount;
    } catch (error) {
      console.error(`❌ [emitExcludeDeviceType] Erreur:`, error);
      return 0;
    }
  }

  /**
   * Émet un événement uniquement à un appareil spécifique
   * @param {string} deviceId - ID de l'appareil cible
   * @param {string} event - Nom de l'événement
   * @param {object} data - Données à envoyer
   */
  emitToSpecificDevice(deviceId, event, data) {
    try {
      const device = this.connectedDevices.get(deviceId);
      if (device && device.socket) {
        device.socket.emit(event, data);
        console.log(`☁️ [emitToSpecificDevice] "${event}" envoyé à ${device.deviceName} (${deviceId})`);
        return true;
      }
      console.log(`☁️ [emitToSpecificDevice] Appareil ${deviceId} non trouvé`);
      return false;
    } catch (error) {
      console.error(`❌ [emitToSpecificDevice] Erreur:`, error);
      return false;
    }
  }

  /**
   * Émet un événement uniquement aux appareils d'un utilisateur spécifique
   * @param {string} restaurantId - ID du restaurant
   * @param {string} userId - ID de l'utilisateur cible
   * @param {string} event - Nom de l'événement
   * @param {object} data - Données à envoyer
   */
  emitToUserDevices(restaurantId, userId, event, data) {
    try {
      if (!userId) {
        console.log(`☁️ [emitToUserDevices] userId non défini, envoi annulé`);
        return 0;
      }

      let sentCount = 0;

      this.connectedDevices.forEach((device, deviceId) => {
        if (device.restaurantId === restaurantId && device.userId === userId) {
          if (device.socket) {
            device.socket.emit(event, data);
            sentCount++;
            console.log(`☁️ [emitToUserDevices] "${event}" envoyé à ${device.deviceName} (userId: ${userId})`);
          }
        }
      });

      if (sentCount === 0) {
        console.log(`☁️ [emitToUserDevices] Aucun appareil trouvé pour userId: ${userId}`);
      }

      return sentCount;
    } catch (error) {
      console.error(`❌ [emitToUserDevices] Erreur:`, error);
      return 0;
    }
  }

  /**
   * Émet un événement au serveur initiateur de la commande (par device_id ou server_id)
   * @param {string} restaurantId - ID du restaurant
   * @param {object} order - Commande avec device_id et/ou server_id
   * @param {string} event - Nom de l'événement
   * @param {object} data - Données à envoyer
   */
  emitToOrderInitiator(restaurantId, order, event, data) {
    try {
      let sent = false;

      // Essayer d'abord par device_id (plus direct)
      if (order.device_id) {
        sent = this.emitToSpecificDevice(order.device_id, event, data);
      }

      // Si échec, essayer par server_id (plusieurs appareils possibles pour un utilisateur)
      if (!sent && order.server_id) {
        const count = this.emitToUserDevices(restaurantId, order.server_id, event, data);
        sent = count > 0;
      }

      if (!sent) {
        console.log(`☁️ [emitToOrderInitiator] Impossible d'envoyer à l'initiateur de la commande ${order.id}`);
      }

      return sent;
    } catch (error) {
      console.error(`❌ [emitToOrderInitiator] Erreur:`, error);
      return false;
    }
  }

  /**
   * Récupère les appareils connectés par type
   * @param {string} restaurantId - ID du restaurant
   * @param {string} deviceType - Type d'appareil (optionnel)
   */
  getConnectedDevicesByType(restaurantId, deviceType = null) {
    const devices = [];

    this.connectedDevices.forEach((device, deviceId) => {
      if (device.restaurantId === restaurantId) {
        if (!deviceType || device.deviceType === deviceType) {
          devices.push({
            deviceId,
            deviceType: device.deviceType,
            deviceName: device.deviceName,
            connectedAt: device.connectedAt
          });
        }
      }
    });

    return devices;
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
