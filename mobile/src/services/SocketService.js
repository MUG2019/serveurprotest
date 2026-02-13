/**
 * Service de gestion de la connexion WebSocket avec Socket.io
 * Gère la communication temps réel avec le serveur
 * Supporte le basculement automatique local/cloud
 */

import { io } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, DEFAULT_SERVER_CONFIG, CONNECTION_MODE } from '../utils/constants';
import DatabaseService from './DatabaseService';
import ConnectionManager from './ConnectionManager';

class SocketService {
  constructor() {
    this.socket = null;
    this.connected = false;
    this.deviceInfo = null;
    this.serverConfig = null;
    this.listeners = new Map();
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = Infinity;
    this.isCloudMode = false;
    this.licenseKey = null;
    this.restaurantId = null;
  }

  /**
   * Initialise la connexion WebSocket
   */
  async init() {
    try {
      // Initialiser le ConnectionManager
      await ConnectionManager.init();

      // Charger la configuration du serveur
      const configStr = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG);
      this.serverConfig = configStr ? JSON.parse(configStr) : DEFAULT_SERVER_CONFIG;

      // Si l'IP stockée est ancienne, utiliser la config par défaut
      if (this.serverConfig.host === '172.16.9.146' || this.serverConfig.host === '192.168.1.100' || this.serverConfig.host === '172.20.10.6') {
        this.serverConfig = DEFAULT_SERVER_CONFIG;
        await AsyncStorage.setItem(STORAGE_KEYS.SERVER_CONFIG, JSON.stringify(this.serverConfig));
        console.log('🔄 Configuration serveur mise à jour vers:', this.serverConfig.host);
      }

      // Charger les informations de l'appareil
      const deviceStr = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_INFO);
      if (!deviceStr) {
        console.log('⚠️ Aucune information d\'appareil trouvée');
        return false;
      }

      this.deviceInfo = JSON.parse(deviceStr);

      // Charger les infos cloud
      this.licenseKey = await AsyncStorage.getItem(STORAGE_KEYS.LICENSE_KEY);
      this.restaurantId = await AsyncStorage.getItem(STORAGE_KEYS.RESTAURANT_ID);

      // Écouter les changements de mode connexion
      ConnectionManager.addListener((event, data) => {
        if (event === 'mode_changed') {
          console.log(`📡 Mode connexion changé: ${data.mode}`);
          this.handleConnectionModeChange(data.mode);
        }
      });

      // Se connecter via ConnectionManager
      await ConnectionManager.connectToPreferredServer();
      await this.connect();

      // Démarrer le health check
      ConnectionManager.startHealthCheck();

      return true;
    } catch (error) {
      console.error('❌ Erreur lors de l\'initialisation du socket:', error);
      return false;
    }
  }

  /**
   * Gère le changement de mode de connexion
   */
  async handleConnectionModeChange(newMode) {
    const wasCloudMode = this.isCloudMode;
    this.isCloudMode = newMode === CONNECTION_MODE.CLOUD;

    if (wasCloudMode !== this.isCloudMode) {
      // Déconnecter et reconnecter avec le nouveau serveur
      if (this.socket) {
        this.socket.disconnect();
      }
      await this.connect();
    }

    // Notifier les listeners
    this.emit('connection_mode_changed', { mode: newMode, isCloud: this.isCloudMode });
  }

  /**
   * Se connecte au serveur WebSocket
   * Supporte le mode local (HTTP/WS) et cloud (HTTPS/WSS)
   */
  async connect() {
    if (this.socket && this.socket.connected) {
      console.log('⚠️ Déjà connecté au serveur');
      return;
    }

    // Obtenir l'URL et le mode depuis ConnectionManager
    this.isCloudMode = ConnectionManager.isCloudMode();
    const serverUrl = ConnectionManager.getCurrentServerUrl();
    const socketPath = ConnectionManager.getSocketPath();

    if (!serverUrl) {
      console.log('⚠️ Aucun serveur configuré');
      return;
    }

    console.log(`🔌 Connexion à ${serverUrl}...`);
    console.log(`📡 Mode: ${this.isCloudMode ? 'CLOUD' : 'LOCAL'}`);

    const socketOptions = {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
      reconnectionAttempts: this.maxReconnectAttempts,
      timeout: 45000,
      pingTimeout: 60000,
      pingInterval: 25000,
      secure: this.isCloudMode || serverUrl.startsWith('https'),
    };

    // En mode cloud, utiliser le path spécifique
    if (this.isCloudMode) {
      socketOptions.path = socketPath;
    }

    this.socket = io(serverUrl, socketOptions);

    this.setupEventHandlers();
  }

  /**
   * Configure les gestionnaires d'événements Socket.io
   */
  setupEventHandlers() {
    // Connexion établie
    this.socket.on('connect', () => {
      console.log('✅ Connecté au serveur WebSocket');
      this.connected = true;
      this.reconnectAttempts = 0;

      // S'enregistrer auprès du serveur
      this.registerDevice();

      // Traiter la file de synchronisation
      this.processSyncQueue();

      // Notifier les listeners
      this.emit('connected', { timestamp: Date.now() });
    });

    // Déconnexion
    this.socket.on('disconnect', (reason) => {
      console.log(`🔌 Déconnecté du serveur: ${reason}`);
      this.connected = false;

      // Notifier les listeners
      this.emit('disconnected', { reason, timestamp: Date.now() });
    });

    // Erreur de connexion
    this.socket.on('connect_error', (error) => {
      console.error('❌ Erreur de connexion:', error.message);
      this.reconnectAttempts++;

      // Notifier les listeners
      this.emit('connection_error', {
        error: error.message,
        attempts: this.reconnectAttempts,
        timestamp: Date.now()
      });
    });

    // Enregistrement confirmé
    this.socket.on('device_registered', (data) => {
      console.log('✅ Appareil enregistré:', data);
      this.emit('device_registered', data);
    });

    // Synchronisation complète
    this.socket.on('sync_data', async (data) => {
      console.log('🔄 Synchronisation complète reçue - menuItems:', data?.menuItems?.length || 0, ', categories:', data?.categories?.length || 0);
      try {
        await DatabaseService.syncFromServer(data);
        console.log('✅ syncFromServer terminé');

        // Si le serveur local envoie les infos cloud, les sauvegarder
        if (data.cloudInfo) {
          await ConnectionManager.updateCloudInfo({
            cloudUrl: data.cloudInfo.cloudUrl,
            licenseKey: data.cloudInfo.licenseKey,
            restaurantId: data.cloudInfo.restaurantId,
          });
          this.licenseKey = data.cloudInfo.licenseKey;
          this.restaurantId = data.cloudInfo.restaurantId;
          console.log('☁️ Infos cloud mises à jour depuis le serveur local');
        }

        this.emit('sync_completed', data);
      } catch (error) {
        console.error('❌ Erreur lors de la synchronisation:', error);
        this.emit('sync_error', { error: error.message });
      }
    });

    // Nouvelle commande créée
    this.socket.on('order_created', async (order) => {
      console.log('📝 Nouvelle commande reçue:', order.id);
      try {
        await DatabaseService.createOrder({ ...order, synced: 1 });
        this.emit('order_created', order);
      } catch (error) {
        console.error('❌ Erreur lors de la sauvegarde de la commande:', error);
      }
    });

    // Commande mise à jour
    this.socket.on('order_updated', async (order) => {
      console.log('🔄 Commande mise à jour:', order.id);
      try {
        await DatabaseService.updateOrderStatus(order.id, order.status);
        this.emit('order_updated', order);
      } catch (error) {
        console.error('❌ Erreur lors de la mise à jour de la commande:', error);
      }
    });

    // Menu mis à jour
    this.socket.on('menu_updated', async (item) => {
      console.log('🍽️ Menu mis à jour:', item.id);
      try {
        await DatabaseService.updateMenuItem(item.id, item);
        this.emit('menu_updated', item);
      } catch (error) {
        console.error('❌ Erreur lors de la mise à jour du menu:', error);
      }
    });

    // Article de menu créé
    this.socket.on('menu_item_created', async (item) => {
      console.log('🍽️ Article de menu créé:', item.id);
      try {
        await DatabaseService.createMenuItem(item);
        this.emit('menu_item_created', item);
      } catch (error) {
        console.error('❌ Erreur lors de la création de l\'article:', error);
      }
    });

    // Article de menu supprimé
    this.socket.on('menu_item_deleted', async ({ itemId }) => {
      console.log('🗑️ Article de menu supprimé:', itemId);
      try {
        await DatabaseService.deleteMenuItem(itemId);
        this.emit('menu_item_deleted', { itemId });
      } catch (error) {
        console.error('❌ Erreur lors de la suppression de l\'article:', error);
      }
    });

    // Table mise à jour
    this.socket.on('table_updated', async (table) => {
      console.log('🪑 Table mise à jour:', table.table_name || table.id);
      try {
        await DatabaseService.updateTableStatus(table.id || table.table_name, table.status);
        this.emit('table_updated', table);
      } catch (error) {
        console.error('❌ Erreur lors de la mise à jour de la table:', error);
      }
    });

    // Toutes les tables réinitialisées
    this.socket.on('tables_reset', async ({ tables }) => {
      console.log('🔄 Toutes les tables réinitialisées');
      this.emit('tables_reset', { tables });
    });

    // Zone créée
    this.socket.on('zone_created', async (zone) => {
      console.log('🗺️ Zone créée:', zone.name);
      this.emit('zone_created', zone);
    });

    // Zone mise à jour
    this.socket.on('zone_updated', async (zone) => {
      console.log('🗺️ Zone mise à jour:', zone.name);
      this.emit('zone_updated', zone);
    });

    // Zone supprimée
    this.socket.on('zone_deleted', async ({ id }) => {
      console.log('🗑️ Zone supprimée:', id);
      this.emit('zone_deleted', { id });
    });

    // === Sessions de facturation ===

    // Session créée
    this.socket.on('bill_session_created', async (session) => {
      console.log('🧾 Session créée:', session.id);
      try {
        await DatabaseService.upsertBillSession(session);
        this.emit('bill_session_created', session);
      } catch (error) {
        console.error('❌ Erreur lors de la sauvegarde de la session:', error);
      }
    });

    // Session mise à jour
    this.socket.on('bill_session_updated', async (session) => {
      console.log('🧾 Session mise à jour:', session.id);
      try {
        await DatabaseService.upsertBillSession(session);
        this.emit('bill_session_updated', session);
      } catch (error) {
        console.error('❌ Erreur lors de la mise à jour de la session:', error);
      }
    });

    // Session fermée
    this.socket.on('bill_session_closed', async (session) => {
      console.log('🧾 Session fermée:', session.id);
      try {
        await DatabaseService.upsertBillSession(session);
        this.emit('bill_session_closed', session);
      } catch (error) {
        console.error('❌ Erreur lors de la fermeture de la session:', error);
      }
    });

    // Session payée
    this.socket.on('bill_session_paid', async (session) => {
      console.log('💰 Session payée:', session.id);
      try {
        await DatabaseService.upsertBillSession(session);
        this.emit('bill_session_paid', session);
      } catch (error) {
        console.error('❌ Erreur lors du paiement de la session:', error);
      }
    });

    // Réponse à la demande de session
    this.socket.on('bill_session_data', (data) => {
      this.emit('bill_session_data', data);
    });

    // Confirmation de création de session
    this.socket.on('bill_session_created_confirmation', (data) => {
      this.emit('bill_session_created_confirmation', data);
    });

    // === Gestion du stock ===

    // Stock mis à jour
    this.socket.on('stock_updated', (data) => {
      console.log('📦 Stock mis à jour:', data.type);
      this.emit('stock_updated', data);
    });

    // === Gestion des appareils ===

    // Type d'appareil modifié par l'admin
    this.socket.on('device_type_updated', (data) => {
      console.log('📱 Type d\'appareil modifié:', data.newType);
      this.emit('device_type_updated', data);
    });

    // Liste des appareils mise à jour
    this.socket.on('device_list_updated', (data) => {
      console.log('📱 Liste des appareils mise à jour');
      this.emit('device_list_updated', data);
    });

    // Erreur
    this.socket.on('error', (error) => {
      console.error('❌ Erreur du serveur:', error);
      this.emit('error', error);
    });
  }

  /**
   * Enregistre l'appareil auprès du serveur
   */
  registerDevice() {
    if (!this.deviceInfo) {
      console.error('❌ Aucune information d\'appareil disponible');
      return;
    }

    // Envoyer les informations complètes incluant le deviceType
    const registrationData = {
      deviceId: this.deviceInfo.deviceId,
      deviceName: this.deviceInfo.deviceName,
      deviceType: this.deviceInfo.deviceType || 'server',
    };

    // En mode cloud, ajouter la clé de licence pour l'authentification
    if (this.isCloudMode) {
      registrationData.licenseKey = this.licenseKey;
      registrationData.restaurantId = this.restaurantId;
    }

    console.log('📱 Enregistrement de l\'appareil:', JSON.stringify(registrationData));
    console.log(`   Mode: ${this.isCloudMode ? 'CLOUD' : 'LOCAL'}`);
    this.socket.emit('register_device', registrationData);
  }

  /**
   * Demande une synchronisation complète
   */
  requestSync() {
    if (!this.connected) {
      console.log('⚠️ Non connecté, impossible de synchroniser');
      return;
    }

    console.log('🔄 Demande de synchronisation complète...');
    this.socket.emit('request_sync');
  }

  /**
   * Crée une commande
   */
  async createOrder(order) {
    try {
      // Sauvegarder localement d'abord
      await DatabaseService.createOrder({ ...order, synced: 0 });

      if (this.connected) {
        // Envoyer au serveur
        this.socket.emit('create_order', { order });
        // Marquer comme synchronisé
        await DatabaseService.updateOrderStatus(order.id, order.status);
      } else {
        // Ajouter à la file de synchronisation
        await DatabaseService.addToSyncQueue('create_order', { order });
        console.log('📤 Commande ajoutée à la file de synchronisation');
      }
    } catch (error) {
      console.error('❌ Erreur lors de la création de la commande:', error);
      throw error;
    }
  }

  /**
   * Met à jour le statut d'une commande
   */
  async updateOrderStatus(orderId, status, timestamp = null) {
    try {
      // Mettre à jour localement
      await DatabaseService.updateOrderStatus(orderId, status, timestamp);

      if (this.connected) {
        // Envoyer au serveur
        this.socket.emit('update_order_status', { orderId, status, timestamp });
      } else {
        // Ajouter à la file de synchronisation
        await DatabaseService.addToSyncQueue('update_order_status', { orderId, status, timestamp });
      }
    } catch (error) {
      console.error('❌ Erreur lors de la mise à jour du statut:', error);
      throw error;
    }
  }

  /**
   * Met à jour un article de menu
   */
  async updateMenuItem(itemId, updates) {
    try {
      // Mettre à jour localement
      await DatabaseService.updateMenuItem(itemId, updates);

      if (this.connected) {
        // Envoyer au serveur
        this.socket.emit('update_menu_item', { itemId, updates });
      } else {
        // Ajouter à la file de synchronisation
        await DatabaseService.addToSyncQueue('update_menu_item', { itemId, updates });
      }
    } catch (error) {
      console.error('❌ Erreur lors de la mise à jour du menu:', error);
      throw error;
    }
  }

  /**
   * Récupère la session ouverte pour une table
   */
  getBillSessionByTable(tableName) {
    if (this.connected) {
      this.socket.emit('get_bill_session', { tableName });
    }
  }

  /**
   * Crée une nouvelle session de facturation
   */
  createBillSession(tableName, serverName, customersCount = 1) {
    if (this.connected) {
      this.socket.emit('create_bill_session', { tableName, serverName, customersCount });
    }
  }

  /**
   * Ferme une session (passage en attente de paiement)
   */
  closeBillSession(sessionId) {
    if (this.connected) {
      this.socket.emit('close_bill_session', { sessionId });
    }
  }

  /**
   * Paye une session complètement
   */
  payBillSession(sessionId, paidAmount = null) {
    if (this.connected) {
      this.socket.emit('pay_bill_session', { sessionId, paidAmount });
    }
  }

  /**
   * Ajoute un paiement partiel à une session
   */
  addBillPayment(sessionId, amount, paymentMethodId, createdBy = null) {
    if (this.connected) {
      this.socket.emit('add_bill_payment', { sessionId, amount, paymentMethodId, createdBy });
    }
  }

  /**
   * Traite la file de synchronisation
   */
  async processSyncQueue() {
    if (!this.connected) return;

    try {
      const queue = await DatabaseService.getSyncQueue();

      console.log(`📤 Traitement de ${queue.length} éléments dans la file de synchronisation`);

      for (const item of queue) {
        const payload = JSON.parse(item.payload);

        // Envoyer l'action au serveur
        this.socket.emit(item.action_type, payload);

        // Supprimer de la file
        await DatabaseService.removeFromSyncQueue(item.id);
      }

      console.log('✅ File de synchronisation traitée');
    } catch (error) {
      console.error('❌ Erreur lors du traitement de la file:', error);
    }
  }

  /**
   * Ajoute un listener pour un événement
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
  }

  /**
   * Supprime un listener
   */
  off(event, callback) {
    if (!this.listeners.has(event)) return;

    const callbacks = this.listeners.get(event);
    const index = callbacks.indexOf(callback);
    if (index > -1) {
      callbacks.splice(index, 1);
    }
  }

  /**
   * Émet un événement aux listeners
   */
  emit(event, data) {
    if (!this.listeners.has(event)) return;

    this.listeners.get(event).forEach(callback => {
      try {
        callback(data);
      } catch (error) {
        console.error(`❌ Erreur dans le listener ${event}:`, error);
      }
    });
  }

  /**
   * Déconnecte du serveur
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
    }
  }

  /**
   * Vérifie si le socket est connecté
   */
  isConnected() {
    return this.connected && this.socket && this.socket.connected;
  }

  /**
   * Vérifie si on est en mode cloud
   */
  isInCloudMode() {
    return this.isCloudMode;
  }

  /**
   * Retourne l'état de connexion complet
   */
  getConnectionState() {
    return {
      connected: this.isConnected(),
      mode: this.isCloudMode ? CONNECTION_MODE.CLOUD : CONNECTION_MODE.LOCAL,
      isCloud: this.isCloudMode,
      serverUrl: ConnectionManager.getCurrentServerUrl(),
      hasCloudFallback: ConnectionManager.canUseCloud(),
    };
  }

  /**
   * S'abonne aux changements de connexion
   * @param {Function} callback - Fonction appelée avec (isConnected)
   * @returns {Function} Fonction de désabonnement
   */
  onConnectionChange(callback) {
    const handleConnect = () => callback(true);
    const handleDisconnect = () => callback(false);

    this.on('connected', handleConnect);
    this.on('disconnected', handleDisconnect);

    // Appeler immédiatement avec l'état actuel
    callback(this.isConnected());

    // Retourner la fonction de désabonnement
    return () => {
      this.off('connected', handleConnect);
      this.off('disconnected', handleDisconnect);
    };
  }
}

// Export singleton
export default new SocketService();
