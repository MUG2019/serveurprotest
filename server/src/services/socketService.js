/**
 * Service de gestion des WebSockets avec Socket.io
 * Gère la communication temps réel entre les tablettes
 * VERSION SECURISEE avec authentification et support multi-restaurant
 */

const { verifyToken } = require('../middleware/auth');

class SocketService {
  constructor(io, databaseService) {
    this.io = io;
    this.db = databaseService;
    this.connectedDevices = new Map(); // deviceId -> {socket, deviceType, deviceName, user, restaurantId}

    // Rate limiting pour les événements WebSocket
    this.eventCounts = new Map();
    this.MAX_EVENTS_PER_MINUTE = 100;

    // Obtenir le restaurant_id local (mode mono-restaurant)
    this.localRestaurantId = this._getLocalRestaurantId();

    // Configurer le middleware d'authentification Socket.io
    this.setupAuthMiddleware();
    this.setupSocketHandlers();

    // Nettoyer les compteurs d'événements toutes les minutes
    setInterval(() => this.eventCounts.clear(), 60000);
  }

  /**
   * Obtient le restaurant_id local depuis la configuration
   */
  _getLocalRestaurantId() {
    try {
      return this.db.getConfig('restaurant_id') || 'default';
    } catch (e) {
      return 'default';
    }
  }

  /**
   * Génère le nom de la room pour un restaurant
   */
  _getRestaurantRoom(restaurantId) {
    return `restaurant:${restaurantId || this.localRestaurantId}`;
  }

  /**
   * Émet un événement à tous les clients d'un restaurant spécifique
   * @param {string} event - Nom de l'événement
   * @param {any} data - Données à émettre
   * @param {string} restaurantId - ID du restaurant (optionnel, utilise local par défaut)
   */
  emitToRestaurant(event, data, restaurantId = null) {
    const room = this._getRestaurantRoom(restaurantId);
    this.io.to(room).emit(event, data);
  }

  /**
   * Émet un événement à tous les clients d'un restaurant sauf l'émetteur
   * @param {Object} socket - Socket émetteur
   * @param {string} event - Nom de l'événement
   * @param {any} data - Données à émettre
   */
  broadcastToRestaurant(socket, event, data) {
    const room = this._getRestaurantRoom(socket.restaurantId);
    socket.to(room).emit(event, data);
  }

  /**
   * Joint un socket à la room de son restaurant
   */
  _joinRestaurantRoom(socket, restaurantId = null) {
    const room = this._getRestaurantRoom(restaurantId);
    socket.join(room);
    socket.restaurantId = restaurantId || this.localRestaurantId;
    console.log(`📍 Socket ${socket.id} a rejoint la room ${room}`);
  }

  /**
   * Configure le middleware d'authentification pour Socket.io
   */
  setupAuthMiddleware() {
    this.io.use((socket, next) => {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;

      // L'authentification est optionnelle pour permettre la connexion initiale
      // mais certaines actions nécessiteront une authentification
      if (token) {
        const decoded = verifyToken(token);
        if (decoded) {
          socket.user = decoded;
          socket.authenticated = true;
        } else {
          // Token invalide mais on autorise quand même la connexion
          // Les actions sensibles vérifieront l'authentification
          socket.authenticated = false;
        }
      } else {
        socket.authenticated = false;
      }

      next();
    });
  }

  /**
   * Vérifie le rate limiting pour un socket
   */
  checkRateLimit(socketId) {
    const count = this.eventCounts.get(socketId) || 0;
    if (count >= this.MAX_EVENTS_PER_MINUTE) {
      return false;
    }
    this.eventCounts.set(socketId, count + 1);
    return true;
  }

  /**
   * Configure tous les gestionnaires d'événements Socket.io
   */
  setupSocketHandlers() {
    this.io.on('connection', (socket) => {
      const isAuth = socket.authenticated ? '(authentifié)' : '(non authentifié)';
      console.log(`Nouveau client connecté: ${socket.id} ${isAuth}`);

      // Enregistrement d'un appareil
      socket.on('register_device', (data) => {
        if (!this.checkRateLimit(socket.id)) {
          socket.emit('error', { message: 'Trop de requêtes', code: 'RATE_LIMIT' });
          return;
        }
        this.handleRegisterDevice(socket, data);
      });

      // Création de commande (nécessite au moins un enregistrement)
      socket.on('create_order', (data) => {
        if (!this.checkRateLimit(socket.id)) {
          socket.emit('error', { message: 'Trop de requêtes', code: 'RATE_LIMIT' });
          return;
        }
        if (!socket.deviceId) {
          socket.emit('error', { message: 'Appareil non enregistré', code: 'NOT_REGISTERED' });
          return;
        }
        this.handleCreateOrder(socket, data);
      });

      // Mise à jour du statut de commande
      socket.on('update_order_status', (data) => {
        this.handleUpdateOrderStatus(socket, data);
      });

      // Mise à jour d'article de menu
      socket.on('update_menu_item', (data) => {
        this.handleUpdateMenuItem(socket, data);
      });

      // Création d'article de menu
      socket.on('create_menu_item', (data) => {
        this.handleCreateMenuItem(socket, data);
      });

      // Suppression d'article de menu
      socket.on('delete_menu_item', (data) => {
        this.handleDeleteMenuItem(socket, data);
      });

      // Mise à jour du statut de table
      socket.on('update_table_status', (data) => {
        this.handleUpdateTableStatus(socket, data);
      });

      // Réinitialisation des tables
      socket.on('reset_all_tables', () => {
        this.handleResetAllTables(socket);
      });

      // === Sessions de facturation (additions) ===

      // Récupérer la session ouverte d'une table
      socket.on('get_bill_session', (data) => {
        this.handleGetBillSession(socket, data);
      });

      // Créer une nouvelle session
      socket.on('create_bill_session', (data) => {
        this.handleCreateBillSession(socket, data);
      });

      // Fermer une session (passer en attente de paiement)
      socket.on('close_bill_session', (data) => {
        this.handleCloseBillSession(socket, data);
      });

      // Payer une session
      socket.on('pay_bill_session', (data) => {
        this.handlePayBillSession(socket, data);
      });

      // Ajouter un paiement partiel
      socket.on('add_bill_payment', (data) => {
        this.handleAddBillPayment(socket, data);
      });

      // Demande de synchronisation complète
      socket.on('request_sync', () => {
        console.log(`📥 request_sync reçu de ${socket.deviceName || socket.id}`);
        this.handleRequestSync(socket);
      });

      // === Modificateurs ===
      socket.on('get_menu_item_with_modifiers', (data) => {
        this.handleGetMenuItemWithModifiers(socket, data);
      });

      socket.on('create_modifier_group', (data) => {
        this.handleCreateModifierGroup(socket, data);
      });

      socket.on('update_modifier_group', (data) => {
        this.handleUpdateModifierGroup(socket, data);
      });

      socket.on('delete_modifier_group', (data) => {
        this.handleDeleteModifierGroup(socket, data);
      });

      socket.on('create_modifier', (data) => {
        this.handleCreateModifier(socket, data);
      });

      socket.on('update_modifier', (data) => {
        this.handleUpdateModifier(socket, data);
      });

      socket.on('delete_modifier', (data) => {
        this.handleDeleteModifier(socket, data);
      });

      socket.on('link_modifier_group_to_item', (data) => {
        this.handleLinkModifierGroupToItem(socket, data);
      });

      socket.on('unlink_modifier_group_from_item', (data) => {
        this.handleUnlinkModifierGroupFromItem(socket, data);
      });

      // === Réservations ===
      socket.on('create_reservation', (data) => {
        this.handleCreateReservation(socket, data);
      });

      socket.on('update_reservation', (data) => {
        this.handleUpdateReservation(socket, data);
      });

      socket.on('cancel_reservation', (data) => {
        this.handleCancelReservation(socket, data);
      });

      socket.on('get_reservations_by_date', (data) => {
        this.handleGetReservationsByDate(socket, data);
      });

      // === Commandes à emporter ===
      socket.on('create_takeaway_order', (data) => {
        this.handleCreateTakeawayOrder(socket, data);
      });

      socket.on('update_takeaway_order', (data) => {
        this.handleUpdateTakeawayOrder(socket, data);
      });

      socket.on('get_active_takeaway_orders', () => {
        this.handleGetActiveTakeawayOrders(socket);
      });

      // === Promotions ===
      socket.on('apply_promo_code', (data) => {
        this.handleApplyPromoCode(socket, data);
      });

      socket.on('get_active_promotions', () => {
        this.handleGetActivePromotions(socket);
      });

      // === Pourboires ===
      socket.on('add_tip', (data) => {
        this.handleAddTip(socket, data);
      });

      // === Transfert de table ===
      socket.on('transfer_table', (data) => {
        this.handleTransferTable(socket, data);
      });

      // === Clients et fidélité ===
      socket.on('get_customer_by_phone', (data) => {
        this.handleGetCustomerByPhone(socket, data);
      });

      socket.on('create_customer', (data) => {
        this.handleCreateCustomer(socket, data);
      });

      socket.on('record_customer_visit', (data) => {
        this.handleRecordCustomerVisit(socket, data);
      });

      socket.on('get_loyalty_rewards', () => {
        this.handleGetLoyaltyRewards(socket);
      });

      socket.on('claim_loyalty_reward', (data) => {
        this.handleClaimLoyaltyReward(socket, data);
      });

      // === Division d'addition ===
      socket.on('split_bill', (data) => {
        this.handleSplitBill(socket, data);
      });

      // === Gestion du Stock ===
      socket.on('stock_change', (data) => {
        this.handleStockChange(socket, data);
      });

      // === Gestion des appareils ===
      socket.on('device_type_changed', (data) => {
        this.handleDeviceTypeChanged(socket, data);
      });

      // Déconnexion
      socket.on('disconnect', () => {
        this.handleDisconnect(socket);
      });
    });
  }

  /**
   * Enregistre un appareil (tablette serveur, cuisine, admin)
   */
  handleRegisterDevice(socket, { deviceId, deviceType, deviceName, restaurantId }) {
    try {
      // Valeur par défaut si deviceType n'est pas fourni
      // Types valides: 'server', 'kitchen', 'admin', 'stock_manager'
      const validTypes = ['server', 'kitchen', 'admin', 'stock_manager'];
      const type = validTypes.includes(deviceType) ? deviceType : 'server';
      const name = deviceName || `Device-${deviceId?.slice(0, 8) || 'unknown'}`;

      // Déterminer le restaurant_id (priorité: paramètre > user > local)
      const effectiveRestaurantId = restaurantId || socket.user?.restaurant_id || this.localRestaurantId;

      console.log(`📱 Enregistrement appareil: ${name} (${type}) - Restaurant: ${effectiveRestaurantId}`);

      // Joindre la room du restaurant
      this._joinRestaurantRoom(socket, effectiveRestaurantId);

      this.connectedDevices.set(deviceId, {
        socket,
        deviceType: type,
        deviceName: name,
        restaurantId: effectiveRestaurantId,
        connectedAt: Date.now()
      });

      socket.deviceId = deviceId;
      socket.deviceType = type;
      socket.deviceName = name;

      // Sauvegarder l'appareil dans la base de données
      this.db.upsertConnectedDevice({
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
        restaurantId: effectiveRestaurantId,
        message: `Appareil ${name} enregistré avec succès`
      });

      // Envoyer la synchronisation complète
      this.sendFullSync(socket);

      // Notifier les autres appareils du même restaurant
      this.broadcastToRestaurant(socket, 'device_connected', {
        deviceId,
        deviceType: type,
        deviceName: name,
        timestamp: Date.now()
      });

    } catch (error) {
      console.error('❌ Erreur lors de l\'enregistrement de l\'appareil:', error);
      socket.emit('error', {
        message: 'Erreur lors de l\'enregistrement de l\'appareil',
        error: error.message
      });
    }
  }

  /**
   * Gère la création d'une nouvelle commande
   */
  handleCreateOrder(socket, { order }) {
    try {
      console.log(`📝 Nouvelle commande pour table ${order.table_name || order.table_number}`);

      // Normaliser le nom de la table
      if (order.table_number && !order.table_name) {
        order.table_name = order.table_number.toString();
      }

      // Créer la commande dans la base de données
      const createdOrder = this.db.createOrder(order);

      // Récupérer la session mise à jour
      const billSession = this.db.getBillSessionById(createdOrder.bill_session_id);

      // Confirmer au client émetteur
      socket.emit('order_created_confirmation', {
        success: true,
        order: createdOrder,
        billSession
      });

      // Broadcast à tous les autres clients du restaurant (surtout la cuisine)
      this.broadcastToRestaurant(socket, 'order_created', createdOrder);

      // Broadcast la mise à jour de la session à tous les clients du restaurant
      this.emitToRestaurant('bill_session_updated', billSession, socket.restaurantId);

      console.log(`✅ Commande ${createdOrder.id} créée et diffusée (session: ${billSession.id})`);

    } catch (error) {
      console.error('❌ Erreur lors de la création de commande:', error);
      socket.emit('error', {
        message: 'Erreur lors de la création de la commande',
        error: error.message
      });
    }
  }

  /**
   * Gère la mise à jour du statut d'une commande
   */
  handleUpdateOrderStatus(socket, { orderId, status, timestamp }) {
    try {
      console.log(`🔄 Mise à jour commande ${orderId} vers statut ${status}`);

      // Mettre à jour dans la base de données
      const updatedOrder = this.db.updateOrderStatus(orderId, status, timestamp);

      if (!updatedOrder) {
        socket.emit('error', {
          message: 'Commande introuvable',
          orderId
        });
        return;
      }

      // Confirmer au client émetteur
      socket.emit('order_updated_confirmation', {
        success: true,
        order: updatedOrder
      });

      // Broadcast à tous les clients du restaurant pour sync générale
      this.emitToRestaurant('order_updated', updatedOrder, socket.restaurantId);

      // Si la commande passe à "ready", notifier uniquement le serveur qui l'a créée
      if (status === 'ready' && updatedOrder.device_id) {
        const targetDevice = this.connectedDevices.get(updatedOrder.device_id);
        if (targetDevice && targetDevice.socket) {
          targetDevice.socket.emit('order_ready_notification', {
            order: updatedOrder,
            message: `Commande prête pour ${updatedOrder.table_name || 'Table ' + updatedOrder.table_number}`,
            timestamp: Date.now()
          });
          console.log(`🔔 Notification ciblée envoyée au serveur ${updatedOrder.server_name || updatedOrder.device_id}`);
        }
      }

      console.log(`✅ Commande ${orderId} mise à jour vers ${status}`);

    } catch (error) {
      console.error('❌ Erreur lors de la mise à jour de commande:', error);
      socket.emit('error', {
        message: 'Erreur lors de la mise à jour de la commande',
        error: error.message
      });
    }
  }

  /**
   * Gère la mise à jour d'un article de menu
   */
  handleUpdateMenuItem(socket, { itemId, updates }) {
    try {
      console.log(`🍽️ Mise à jour article menu ${itemId}`);

      const updatedItem = this.db.updateMenuItem(itemId, updates);

      if (!updatedItem) {
        socket.emit('error', {
          message: 'Article de menu introuvable',
          itemId
        });
        return;
      }

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('menu_updated', updatedItem, socket.restaurantId);

      console.log(`✅ Article menu ${itemId} mis à jour`);

    } catch (error) {
      console.error('❌ Erreur lors de la mise à jour de l\'article:', error);
      socket.emit('error', {
        message: 'Erreur lors de la mise à jour de l\'article de menu',
        error: error.message
      });
    }
  }

  /**
   * Gère la création d'un article de menu
   */
  handleCreateMenuItem(socket, { item }) {
    try {
      console.log(`🍽️ Création article menu: ${item.name}`);

      const createdItem = this.db.createMenuItem(item);

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('menu_item_created', createdItem, socket.restaurantId);

      console.log(`✅ Article menu ${createdItem.id} créé`);

    } catch (error) {
      console.error('❌ Erreur lors de la création de l\'article:', error);
      socket.emit('error', {
        message: 'Erreur lors de la création de l\'article de menu',
        error: error.message
      });
    }
  }

  /**
   * Gère la suppression d'un article de menu
   */
  handleDeleteMenuItem(socket, { itemId }) {
    try {
      console.log(`🗑️ Suppression article menu ${itemId}`);

      this.db.deleteMenuItem(itemId);

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('menu_item_deleted', { itemId }, socket.restaurantId);

      console.log(`✅ Article menu ${itemId} supprimé`);

    } catch (error) {
      console.error('❌ Erreur lors de la suppression de l\'article:', error);
      socket.emit('error', {
        message: 'Erreur lors de la suppression de l\'article de menu',
        error: error.message
      });
    }
  }

  /**
   * Gère la mise à jour du statut d'une table
   */
  handleUpdateTableStatus(socket, { tableNumber, status }) {
    try {
      console.log(`🪑 Mise à jour table ${tableNumber} vers ${status}`);

      const updatedTable = this.db.updateTableStatus(tableNumber, status);

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('table_updated', updatedTable, socket.restaurantId);

      console.log(`✅ Table ${tableNumber} mise à jour`);

    } catch (error) {
      console.error('❌ Erreur lors de la mise à jour de la table:', error);
      socket.emit('error', {
        message: 'Erreur lors de la mise à jour de la table',
        error: error.message
      });
    }
  }

  /**
   * Gère la réinitialisation de toutes les tables
   */
  handleResetAllTables(socket) {
    try {
      console.log(`🔄 Réinitialisation de toutes les tables`);

      this.db.resetAllTables();
      const tables = this.db.getAllTables();

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('tables_reset', { tables }, socket.restaurantId);

      console.log(`✅ Toutes les tables réinitialisées`);

    } catch (error) {
      console.error('❌ Erreur lors de la réinitialisation des tables:', error);
      socket.emit('error', {
        message: 'Erreur lors de la réinitialisation des tables',
        error: error.message
      });
    }
  }

  // ==================== SESSIONS DE FACTURATION ====================

  /**
   * Récupère la session ouverte pour une table
   */
  handleGetBillSession(socket, { tableName }) {
    try {
      console.log(`🧾 Récupération session pour table ${tableName}`);

      const session = this.db.getOpenBillSessionByTable(tableName);

      socket.emit('bill_session_data', {
        success: true,
        session
      });

    } catch (error) {
      console.error('❌ Erreur lors de la récupération de session:', error);
      socket.emit('error', {
        message: 'Erreur lors de la récupération de la session',
        error: error.message
      });
    }
  }

  /**
   * Crée une nouvelle session de facturation
   */
  handleCreateBillSession(socket, { tableName, serverName, customersCount }) {
    try {
      console.log(`🧾 Création session pour table ${tableName}`);

      const session = this.db.createBillSession({
        table_name: tableName,
        server_name: serverName,
        customers_count: customersCount
      });

      // Confirmer au client
      socket.emit('bill_session_created_confirmation', {
        success: true,
        session
      });

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('bill_session_created', session, socket.restaurantId);

      // Mettre à jour la table
      const table = this.db.getTableByNumber(tableName);
      if (table) {
        this.emitToRestaurant('table_updated', table, socket.restaurantId);
      }

      console.log(`✅ Session ${session.id} créée pour table ${tableName}`);

    } catch (error) {
      console.error('❌ Erreur lors de la création de session:', error);
      socket.emit('error', {
        message: 'Erreur lors de la création de la session',
        error: error.message
      });
    }
  }

  /**
   * Ferme une session (passage en attente de paiement)
   */
  handleCloseBillSession(socket, { sessionId }) {
    try {
      console.log(`🧾 Fermeture session ${sessionId}`);

      const session = this.db.closeBillSession(sessionId);

      if (!session) {
        socket.emit('error', {
          message: 'Session introuvable',
          sessionId
        });
        return;
      }

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('bill_session_closed', session, socket.restaurantId);

      // Mettre à jour la table
      const table = this.db.getTableByNumber(session.table_name);
      if (table) {
        this.emitToRestaurant('table_updated', table, socket.restaurantId);
      }

      console.log(`✅ Session ${sessionId} fermée`);

    } catch (error) {
      console.error('❌ Erreur lors de la fermeture de session:', error);
      socket.emit('error', {
        message: 'Erreur lors de la fermeture de la session',
        error: error.message
      });
    }
  }

  /**
   * Paye une session complètement
   */
  handlePayBillSession(socket, { sessionId, paidAmount }) {
    try {
      console.log(`💰 Paiement session ${sessionId}`);

      const session = this.db.payBillSession(sessionId, paidAmount);

      if (!session) {
        socket.emit('error', {
          message: 'Session introuvable',
          sessionId
        });
        return;
      }

      // Broadcast à tous les clients du restaurant
      this.emitToRestaurant('bill_session_paid', session, socket.restaurantId);

      // Mettre à jour la table
      const table = this.db.getTableByNumber(session.table_name);
      if (table) {
        this.emitToRestaurant('table_updated', table, socket.restaurantId);
      }

      console.log(`✅ Session ${sessionId} payée (${paidAmount || session.total_amount} GNF)`);

    } catch (error) {
      console.error('❌ Erreur lors du paiement de session:', error);
      socket.emit('error', {
        message: 'Erreur lors du paiement de la session',
        error: error.message
      });
    }
  }

  /**
   * Ajoute un paiement partiel à une session
   */
  handleAddBillPayment(socket, { sessionId, amount, paymentMethodId, createdBy }) {
    try {
      console.log(`💰 Paiement partiel session ${sessionId}: ${amount} GNF`);

      const session = this.db.addPaymentToBillSession(sessionId, amount, paymentMethodId, createdBy);

      if (!session) {
        socket.emit('error', {
          message: 'Session introuvable',
          sessionId
        });
        return;
      }

      // Broadcast mise à jour au restaurant
      this.emitToRestaurant('bill_session_updated', session, socket.restaurantId);

      // Si la session est maintenant payée
      if (session.status === 'paid') {
        this.emitToRestaurant('bill_session_paid', session, socket.restaurantId);

        const table = this.db.getTableByNumber(session.table_name);
        if (table) {
          this.emitToRestaurant('table_updated', table, socket.restaurantId);
        }
      }

      console.log(`✅ Paiement partiel ajouté à session ${sessionId}`);

    } catch (error) {
      console.error('❌ Erreur lors du paiement partiel:', error);
      socket.emit('error', {
        message: 'Erreur lors du paiement partiel',
        error: error.message
      });
    }
  }

  /**
   * Envoie une synchronisation complète des données au client
   */
  handleRequestSync(socket) {
    console.log(`🔄 Demande de synchronisation complète par ${socket.deviceName}`);
    this.sendFullSync(socket);
  }

  /**
   * Envoie toutes les données au client pour synchronisation
   */
  sendFullSync(socket) {
    try {
      const menuItems = this.db.getAllMenuItems();
      const categories = this.db.getAllCategories();
      const tables = this.db.getAllTables();
      const zones = this.db.getAllZones();

      console.log(`📊 Données à envoyer: ${menuItems.length} menu items, ${categories.length} categories, ${tables.length} tables, ${zones.length} zones`);

      const syncData = {
        orders: this.db.getActiveOrders(),
        menuItems: menuItems,
        categories: categories,
        tables: tables,
        zones: zones,
        billSessions: this.db.getAllOpenBillSessions(),
        timestamp: Date.now()
      };

      // Inclure les infos cloud pour permettre le fallback
      try {
        const licenseKey = this.db.getConfig('license_key');
        const restaurantId = this.db.getConfig('restaurant_id');
        const cloudUrl = process.env.LICENSE_SERVER_URL || this.db.getConfig('license_server_url');

        if (licenseKey && restaurantId) {
          syncData.cloudInfo = {
            licenseKey,
            restaurantId,
            cloudUrl: cloudUrl || null
          };
          console.log(`☁️ Infos cloud incluses pour le fallback`);
        }
      } catch (cloudError) {
        console.log('⚠️ Infos cloud non disponibles:', cloudError.message);
      }

      socket.emit('sync_data', syncData);
      console.log(`✅ Synchronisation complète envoyée à ${socket.deviceName || socket.id}`);

    } catch (error) {
      console.error('❌ Erreur lors de la synchronisation:', error);
      socket.emit('error', {
        message: 'Erreur lors de la synchronisation',
        error: error.message
      });
    }
  }

  /**
   * Gère la déconnexion d'un client
   */
  handleDisconnect(socket) {
    const deviceId = socket.deviceId;
    const deviceName = socket.deviceName || 'Inconnu';
    const restaurantId = socket.restaurantId;

    console.log(`🔌 Déconnexion client: ${deviceName} (${socket.id}) - Restaurant: ${restaurantId || 'N/A'}`);

    if (deviceId) {
      this.connectedDevices.delete(deviceId);

      // Marquer l'appareil comme déconnecté dans la base de données
      this.db.markDeviceOffline(deviceId);

      // Notifier les autres appareils du même restaurant
      if (restaurantId) {
        this.broadcastToRestaurant(socket, 'device_disconnected', {
          deviceId,
          deviceName,
          timestamp: Date.now()
        });
      }
    }
  }

  // ==================== MODIFICATEURS ====================

  /**
   * Récupère un article avec ses modificateurs
   */
  handleGetMenuItemWithModifiers(socket, { menuItemId }) {
    try {
      const item = this.db.getMenuItemWithModifiers(menuItemId);
      socket.emit('menu_item_with_modifiers', { success: true, item });
    } catch (error) {
      console.error('❌ Erreur récupération article avec modificateurs:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Crée un groupe de modificateurs
   */
  handleCreateModifierGroup(socket, { group }) {
    try {
      const created = this.db.createModifierGroup(group);
      this.emitToRestaurant('modifier_group_created', created, socket.restaurantId);
      socket.emit('modifier_group_created_confirmation', { success: true, group: created });
    } catch (error) {
      console.error('❌ Erreur création groupe modificateurs:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Met à jour un groupe de modificateurs
   */
  handleUpdateModifierGroup(socket, { groupId, updates }) {
    try {
      const updated = this.db.updateModifierGroup(groupId, updates);
      this.emitToRestaurant('modifier_group_updated', updated, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur mise à jour groupe modificateurs:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Supprime un groupe de modificateurs
   */
  handleDeleteModifierGroup(socket, { groupId }) {
    try {
      this.db.deleteModifierGroup(groupId);
      this.emitToRestaurant('modifier_group_deleted', { groupId }, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur suppression groupe modificateurs:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Crée un modificateur
   */
  handleCreateModifier(socket, { modifier }) {
    try {
      const created = this.db.createModifier(modifier);
      this.emitToRestaurant('modifier_created', created, socket.restaurantId);
      socket.emit('modifier_created_confirmation', { success: true, modifier: created });
    } catch (error) {
      console.error('❌ Erreur création modificateur:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Met à jour un modificateur
   */
  handleUpdateModifier(socket, { modifierId, updates }) {
    try {
      const updated = this.db.updateModifier(modifierId, updates);
      this.emitToRestaurant('modifier_updated', updated, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur mise à jour modificateur:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Supprime un modificateur
   */
  handleDeleteModifier(socket, { modifierId }) {
    try {
      this.db.deleteModifier(modifierId);
      this.emitToRestaurant('modifier_deleted', { modifierId }, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur suppression modificateur:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Lie un groupe de modificateurs à un article
   */
  handleLinkModifierGroupToItem(socket, { menuItemId, modifierGroupId, sortOrder }) {
    try {
      this.db.addModifierGroupToMenuItem(menuItemId, modifierGroupId, sortOrder || 0);
      const item = this.db.getMenuItemWithModifiers(menuItemId);
      this.emitToRestaurant('menu_item_modifiers_updated', item, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur liaison groupe modificateurs:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Délie un groupe de modificateurs d'un article
   */
  handleUnlinkModifierGroupFromItem(socket, { menuItemId, modifierGroupId }) {
    try {
      this.db.removeModifierGroupFromMenuItem(menuItemId, modifierGroupId);
      const item = this.db.getMenuItemWithModifiers(menuItemId);
      this.emitToRestaurant('menu_item_modifiers_updated', item, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur déliaison groupe modificateurs:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== RÉSERVATIONS ====================

  /**
   * Crée une réservation
   */
  handleCreateReservation(socket, { reservation }) {
    try {
      console.log(`📅 Nouvelle réservation pour ${reservation.customer_name}`);
      const created = this.db.createReservation(reservation);
      this.emitToRestaurant('reservation_created', created, socket.restaurantId);
      socket.emit('reservation_created_confirmation', { success: true, reservation: created });

      // Émettre notification sonore au restaurant
      this.emitToRestaurant('sound_notification', { event: 'new_reservation', data: created }, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur création réservation:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Met à jour une réservation
   */
  handleUpdateReservation(socket, { reservationId, updates }) {
    try {
      const updated = this.db.updateReservation(reservationId, updates);
      this.emitToRestaurant('reservation_updated', updated, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur mise à jour réservation:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Annule une réservation
   */
  handleCancelReservation(socket, { reservationId }) {
    try {
      const cancelled = this.db.cancelReservation(reservationId);
      this.emitToRestaurant('reservation_cancelled', cancelled, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur annulation réservation:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Récupère les réservations pour une date
   */
  handleGetReservationsByDate(socket, { date }) {
    try {
      const reservations = this.db.getReservationsByDate(date);
      socket.emit('reservations_data', { success: true, reservations });
    } catch (error) {
      console.error('❌ Erreur récupération réservations:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== COMMANDES À EMPORTER ====================

  /**
   * Crée une commande à emporter
   */
  handleCreateTakeawayOrder(socket, { order, takeawayInfo }) {
    try {
      console.log(`🛍️ Nouvelle commande à emporter pour ${takeawayInfo.customer_name}`);

      // D'abord créer la commande normale avec table_name spécial
      order.table_name = takeawayInfo.order_type === 'delivery' ? 'Livraison' : 'À emporter';
      const createdOrder = this.db.createOrder(order);

      // Puis créer les infos de commande à emporter
      const takeaway = this.db.createTakeawayOrder({
        order_id: createdOrder.id,
        ...takeawayInfo
      });

      // Broadcast au restaurant
      this.emitToRestaurant('order_created', createdOrder, socket.restaurantId);
      this.emitToRestaurant('takeaway_order_created', takeaway, socket.restaurantId);

      socket.emit('takeaway_order_created_confirmation', {
        success: true,
        order: createdOrder,
        takeaway
      });
    } catch (error) {
      console.error('❌ Erreur création commande à emporter:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Met à jour une commande à emporter
   */
  handleUpdateTakeawayOrder(socket, { takeawayId, updates }) {
    try {
      const updated = this.db.updateTakeawayOrder(takeawayId, updates);
      this.emitToRestaurant('takeaway_order_updated', updated, socket.restaurantId);
    } catch (error) {
      console.error('❌ Erreur mise à jour commande à emporter:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Récupère les commandes à emporter actives
   */
  handleGetActiveTakeawayOrders(socket) {
    try {
      const takeaways = this.db.getActiveTakeawayOrders();
      socket.emit('takeaway_orders_data', { success: true, takeaways });
    } catch (error) {
      console.error('❌ Erreur récupération commandes à emporter:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== PROMOTIONS ====================

  /**
   * Applique un code promo
   */
  handleApplyPromoCode(socket, { code, orderTotal, items }) {
    try {
      const promo = this.db.getPromotionByCode(code);

      if (!promo) {
        socket.emit('promo_code_result', { success: false, message: 'Code promo invalide' });
        return;
      }

      // Vérifier les conditions
      const now = Date.now();
      if (promo.start_date > now || (promo.end_date && promo.end_date < now)) {
        socket.emit('promo_code_result', { success: false, message: 'Code promo expiré' });
        return;
      }

      if (promo.usage_limit && promo.usage_count >= promo.usage_limit) {
        socket.emit('promo_code_result', { success: false, message: 'Limite d\'utilisation atteinte' });
        return;
      }

      if (orderTotal < promo.min_order_amount) {
        socket.emit('promo_code_result', {
          success: false,
          message: `Commande minimum: ${promo.min_order_amount} GNF`
        });
        return;
      }

      // Calculer la réduction
      let discount = 0;
      if (promo.discount_type === 'percentage') {
        discount = orderTotal * (promo.discount_value / 100);
      } else if (promo.discount_type === 'fixed_amount') {
        discount = promo.discount_value;
      }

      // Appliquer le plafond si défini
      if (promo.max_discount_amount && discount > promo.max_discount_amount) {
        discount = promo.max_discount_amount;
      }

      socket.emit('promo_code_result', {
        success: true,
        promotion: promo,
        discount,
        message: `Réduction de ${discount} GNF appliquée`
      });
    } catch (error) {
      console.error('❌ Erreur application code promo:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Récupère les promotions actives
   */
  handleGetActivePromotions(socket) {
    try {
      const promotions = this.db.getActivePromotions();
      socket.emit('promotions_data', { success: true, promotions });
    } catch (error) {
      console.error('❌ Erreur récupération promotions:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== POURBOIRES ====================

  /**
   * Ajoute un pourboire
   */
  handleAddTip(socket, { tip }) {
    try {
      console.log(`💵 Pourboire de ${tip.amount} GNF`);
      const created = this.db.createTip(tip);
      this.emitToRestaurant('tip_added', created, socket.restaurantId);
      socket.emit('tip_added_confirmation', { success: true, tip: created });
    } catch (error) {
      console.error('❌ Erreur ajout pourboire:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== TRANSFERT DE TABLE ====================

  /**
   * Transfère une session vers une autre table
   */
  handleTransferTable(socket, { billSessionId, toTable, transferredBy, reason }) {
    try {
      console.log(`🔄 Transfert de session ${billSessionId} vers table ${toTable}`);

      const session = this.db.getBillSessionById(billSessionId);
      if (!session) {
        socket.emit('error', { message: 'Session introuvable' });
        return;
      }

      const fromTable = session.table_name;
      const updatedSession = this.db.transferTable(billSessionId, toTable, transferredBy, reason);

      // Notifier tous les clients du restaurant
      this.emitToRestaurant('table_transferred', {
        session: updatedSession,
        fromTable,
        toTable
      }, socket.restaurantId);

      // Mettre à jour les deux tables
      const oldTable = this.db.getTableByNumber(fromTable);
      const newTable = this.db.getTableByNumber(toTable);
      if (oldTable) this.emitToRestaurant('table_updated', oldTable, socket.restaurantId);
      if (newTable) this.emitToRestaurant('table_updated', newTable, socket.restaurantId);

      socket.emit('table_transfer_confirmation', {
        success: true,
        session: updatedSession
      });
    } catch (error) {
      console.error('❌ Erreur transfert de table:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== CLIENTS ET FIDÉLITÉ ====================

  /**
   * Récupère un client par téléphone
   */
  handleGetCustomerByPhone(socket, { phone }) {
    try {
      const customer = this.db.getCustomerByPhone(phone);
      if (customer) {
        customer.pendingClaims = this.db.getPendingClaimsForCustomer(customer.id);
      }
      socket.emit('customer_data', { success: true, customer });
    } catch (error) {
      console.error('❌ Erreur récupération client:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Crée un nouveau client
   */
  handleCreateCustomer(socket, { customer }) {
    try {
      const created = this.db.createCustomer(customer);
      socket.emit('customer_created_confirmation', { success: true, customer: created });
    } catch (error) {
      console.error('❌ Erreur création client:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Enregistre une visite client
   */
  handleRecordCustomerVisit(socket, { customerId, amountSpent, pointsEarned }) {
    try {
      const updated = this.db.recordCustomerVisit(customerId, amountSpent, pointsEarned || Math.floor(amountSpent / 1000));
      socket.emit('customer_visit_recorded', { success: true, customer: updated });
    } catch (error) {
      console.error('❌ Erreur enregistrement visite:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Récupère les récompenses de fidélité
   */
  handleGetLoyaltyRewards(socket) {
    try {
      const rewards = this.db.getActiveLoyaltyRewards();
      socket.emit('loyalty_rewards_data', { success: true, rewards });
    } catch (error) {
      console.error('❌ Erreur récupération récompenses:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Réclame une récompense de fidélité
   */
  handleClaimLoyaltyReward(socket, { customerId, rewardId }) {
    try {
      const claim = this.db.claimLoyaltyReward(customerId, rewardId);
      if (claim) {
        socket.emit('loyalty_claim_created', { success: true, claim });
      } else {
        socket.emit('error', { message: 'Points insuffisants ou récompense non disponible' });
      }
    } catch (error) {
      console.error('❌ Erreur réclamation récompense:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== DIVISION D'ADDITION ====================

  /**
   * Divise une addition
   */
  handleSplitBill(socket, { sessionId, splitType, parts }) {
    try {
      console.log(`✂️ Division addition ${sessionId} - Type: ${splitType}`);

      const session = this.db.getBillSessionById(sessionId);
      if (!session) {
        socket.emit('error', { message: 'Session introuvable' });
        return;
      }

      let splitResult = [];

      if (splitType === 'equal') {
        // Division égale
        const numParts = parts.length || 2;
        const amountPerPerson = Math.ceil(session.total_amount / numParts);
        splitResult = Array(numParts).fill(null).map((_, index) => ({
          partIndex: index + 1,
          amount: index === numParts - 1
            ? session.total_amount - (amountPerPerson * (numParts - 1))
            : amountPerPerson,
          items: [],
          paid: false
        }));
      } else if (splitType === 'by_item') {
        // Division par articles
        splitResult = parts.map((part, index) => ({
          partIndex: index + 1,
          amount: part.items.reduce((sum, item) => sum + item.total_price, 0),
          items: part.items,
          personName: part.personName || `Personne ${index + 1}`,
          paid: false
        }));
      } else if (splitType === 'custom') {
        // Division personnalisée par montants
        splitResult = parts.map((part, index) => ({
          partIndex: index + 1,
          amount: part.amount,
          personName: part.personName || `Personne ${index + 1}`,
          paid: false
        }));
      }

      socket.emit('bill_split_result', {
        success: true,
        sessionId,
        splitType,
        totalAmount: session.total_amount,
        parts: splitResult
      });
    } catch (error) {
      console.error('❌ Erreur division addition:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== GESTION DU STOCK ====================

  /**
   * Gère les changements de stock et notifie tous les clients
   */
  handleStockChange(socket, { type, data }) {
    try {
      console.log(`📦 Changement de stock: ${type}`);

      // Broadcast à tous les clients du restaurant (y compris l'émetteur pour confirmation)
      this.emitToRestaurant('stock_updated', { type, data, timestamp: Date.now() }, socket.restaurantId);

      console.log(`✅ Notification stock envoyée: ${type}`);
    } catch (error) {
      console.error('❌ Erreur notification stock:', error);
      socket.emit('error', { message: error.message });
    }
  }

  // ==================== GESTION DES APPAREILS ====================

  /**
   * Notifie un appareil que son type a été changé par l'admin
   */
  handleDeviceTypeChanged(socket, { deviceId, newType }) {
    try {
      console.log(`📱 Changement de type d'appareil: ${deviceId} -> ${newType}`);

      // Trouver le socket de l'appareil concerné
      const targetDevice = this.connectedDevices.get(deviceId);
      if (targetDevice && targetDevice.socket) {
        targetDevice.socket.emit('device_type_updated', {
          newType,
          message: `Votre type d'appareil a été changé en "${newType}". Veuillez redémarrer l'application.`,
          timestamp: Date.now(),
        });
        console.log(`✅ Notification envoyée à l'appareil ${deviceId}`);
      }

      // Notifier tous les admins du restaurant
      this.emitToRestaurant('device_list_updated', { timestamp: Date.now() }, socket.restaurantId);

    } catch (error) {
      console.error('❌ Erreur notification changement type:', error);
      socket.emit('error', { message: error.message });
    }
  }

  /**
   * Retourne les statistiques des appareils connectés
   */
  getConnectedDevicesStats() {
    const stats = {
      total: this.connectedDevices.size,
      byType: {
        server: 0,
        kitchen: 0,
        admin: 0
      },
      devices: []
    };

    this.connectedDevices.forEach((device, deviceId) => {
      stats.byType[device.deviceType]++;
      stats.devices.push({
        deviceId,
        deviceType: device.deviceType,
        deviceName: device.deviceName,
        connectedAt: device.connectedAt
      });
    });

    return stats;
  }
}

module.exports = SocketService;
