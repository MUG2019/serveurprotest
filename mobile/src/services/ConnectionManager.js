/**
 * ConnectionManager - Gestion de connexion avec fallback cloud
 * Gère automatiquement le basculement entre serveur local et cloud
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, DEFAULT_SERVER_CONFIG, DEFAULT_CLOUD_CONFIG, CONNECTION_MODE } from '../utils/constants';

class ConnectionManager {
  constructor() {
    this.currentMode = CONNECTION_MODE.LOCAL;
    this.localConfig = null;
    this.cloudConfig = null;
    this.licenseKey = null;
    this.restaurantId = null;
    this.healthCheckInterval = null;
    this.healthCheckPeriod = 30000; // 30 secondes
    this.localCheckPeriod = 60000; // 60 secondes quand en local
    this.connectionAttempts = 0;
    this.maxLocalAttempts = 3;
    this.isInitialized = false;
    this.listeners = new Set();
  }

  /**
   * Initialise le ConnectionManager
   */
  async init() {
    try {
      // Charger les configurations
      const [localConfigStr, cloudConfigStr, licenseKey, restaurantId] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG),
        AsyncStorage.getItem(STORAGE_KEYS.CLOUD_SERVER_URL),
        AsyncStorage.getItem(STORAGE_KEYS.LICENSE_KEY),
        AsyncStorage.getItem(STORAGE_KEYS.RESTAURANT_ID),
      ]);

      this.localConfig = localConfigStr ? JSON.parse(localConfigStr) : DEFAULT_SERVER_CONFIG;

      // Cloud config
      if (cloudConfigStr) {
        this.cloudConfig = JSON.parse(cloudConfigStr);
      } else {
        this.cloudConfig = { ...DEFAULT_CLOUD_CONFIG };
      }

      this.licenseKey = licenseKey;
      this.restaurantId = restaurantId;
      this.isInitialized = true;

      console.log('📡 ConnectionManager initialisé');
      console.log(`   Local: ${this.getLocalUrl()}`);
      console.log(`   Cloud: ${this.getCloudUrl()}`);
      console.log(`   License: ${this.licenseKey ? 'Configurée' : 'Non configurée'}`);

      return true;
    } catch (error) {
      console.error('❌ Erreur init ConnectionManager:', error);
      return false;
    }
  }

  /**
   * Démarre le health check périodique
   */
  startHealthCheck() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    const checkPeriod = this.currentMode === CONNECTION_MODE.CLOUD
      ? this.healthCheckPeriod
      : this.localCheckPeriod;

    this.healthCheckInterval = setInterval(async () => {
      await this.performHealthCheck();
    }, checkPeriod);

    console.log(`📡 Health check démarré (${checkPeriod / 1000}s)`);
  }

  /**
   * Arrête le health check
   */
  stopHealthCheck() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }

  /**
   * Effectue un health check et bascule si nécessaire
   */
  async performHealthCheck() {
    if (this.currentMode === CONNECTION_MODE.CLOUD) {
      // En mode cloud, vérifier si le local revient
      const localAvailable = await this.isLocalServerAvailable();
      if (localAvailable) {
        console.log('📡 Serveur local de retour, basculement...');
        this.connectionAttempts = 0;
        await this.switchToLocal();
      }
    } else {
      // En mode local, vérifier si toujours disponible
      const localAvailable = await this.isLocalServerAvailable();
      if (!localAvailable) {
        this.connectionAttempts++;
        console.log(`📡 Local indisponible (tentative ${this.connectionAttempts}/${this.maxLocalAttempts})`);

        if (this.connectionAttempts >= this.maxLocalAttempts) {
          console.log('📡 Basculement vers le cloud...');
          await this.switchToCloud();
        }
      } else {
        this.connectionAttempts = 0;
      }
    }
  }

  /**
   * Connecte au serveur préféré
   */
  async connectToPreferredServer() {
    if (!this.isInitialized) {
      await this.init();
    }

    // Essayer le serveur local d'abord
    if (await this.isLocalServerAvailable()) {
      await this.switchToLocal();
      return;
    }

    // Fallback vers le cloud si disponible
    if (this.canUseCloud()) {
      await this.switchToCloud();
      return;
    }

    console.log('📡 Aucun serveur disponible');
    this.notifyListeners('no_server');
  }

  /**
   * Vérifie si le serveur local est disponible
   */
  async isLocalServerAvailable() {
    if (!this.localConfig || !this.localConfig.host) {
      return false;
    }

    try {
      const url = this.getLocalUrl();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(`${url}/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      return response.ok;
    } catch (error) {
      return false;
    }
  }

  /**
   * Vérifie si on peut utiliser le cloud
   */
  canUseCloud() {
    return !!(this.cloudConfig && this.cloudConfig.host && this.licenseKey);
  }

  /**
   * Bascule vers le serveur local
   */
  async switchToLocal() {
    const previousMode = this.currentMode;
    this.currentMode = CONNECTION_MODE.LOCAL;
    this.connectionAttempts = 0;

    console.log('📡 Mode: LOCAL');

    // Sauvegarder le mode
    await AsyncStorage.setItem(STORAGE_KEYS.CONNECTION_MODE, CONNECTION_MODE.LOCAL);

    // Notifier les listeners
    if (previousMode !== this.currentMode) {
      this.notifyListeners('mode_changed', { mode: CONNECTION_MODE.LOCAL });
    }

    // Ajuster la période de health check
    if (this.healthCheckInterval) {
      this.startHealthCheck();
    }
  }

  /**
   * Bascule vers le serveur cloud
   */
  async switchToCloud() {
    if (!this.canUseCloud()) {
      console.log('📡 Cloud non configuré, impossible de basculer');
      this.notifyListeners('cloud_unavailable');
      return false;
    }

    const previousMode = this.currentMode;
    this.currentMode = CONNECTION_MODE.CLOUD;
    this.connectionAttempts = 0;

    console.log('📡 Mode: CLOUD');

    // Sauvegarder le mode
    await AsyncStorage.setItem(STORAGE_KEYS.CONNECTION_MODE, CONNECTION_MODE.CLOUD);

    // Notifier les listeners
    if (previousMode !== this.currentMode) {
      this.notifyListeners('mode_changed', { mode: CONNECTION_MODE.CLOUD });
    }

    // Ajuster la période de health check (plus fréquent en cloud)
    if (this.healthCheckInterval) {
      this.startHealthCheck();
    }

    return true;
  }

  /**
   * Retourne l'URL du serveur actuel
   */
  getCurrentServerUrl() {
    return this.currentMode === CONNECTION_MODE.CLOUD
      ? this.getCloudUrl()
      : this.getLocalUrl();
  }

  /**
   * Construit l'URL du serveur local
   */
  getLocalUrl() {
    if (!this.localConfig || !this.localConfig.host) {
      return null;
    }

    const { protocol = 'http', host, port, mode } = this.localConfig;

    if (protocol === 'https' || mode === 'remote') {
      return `https://${host}`;
    }

    return `${protocol}://${host}:${port}`;
  }

  /**
   * Construit l'URL du serveur cloud
   */
  getCloudUrl() {
    if (!this.cloudConfig || !this.cloudConfig.host) {
      return null;
    }

    const { protocol = 'https', host } = this.cloudConfig;
    return `${protocol}://${host}`;
  }

  /**
   * Retourne le path du socket (différent pour cloud)
   */
  getSocketPath() {
    return this.currentMode === CONNECTION_MODE.CLOUD
      ? this.cloudConfig?.socketPath || '/cloud-socket'
      : '/socket.io';
  }

  /**
   * Vérifie si on est en mode cloud
   */
  isCloudMode() {
    return this.currentMode === CONNECTION_MODE.CLOUD;
  }

  /**
   * Retourne la clé de licence
   */
  getLicenseKey() {
    return this.licenseKey;
  }

  /**
   * Retourne l'ID du restaurant
   */
  getRestaurantId() {
    return this.restaurantId;
  }

  /**
   * Met à jour les infos cloud (appelé lors du sync depuis le serveur local)
   */
  async updateCloudInfo({ cloudUrl, licenseKey, restaurantId }) {
    if (cloudUrl) {
      this.cloudConfig = {
        ...DEFAULT_CLOUD_CONFIG,
        host: cloudUrl.replace(/^https?:\/\//, ''), // Enlever le protocole
      };
      await AsyncStorage.setItem(STORAGE_KEYS.CLOUD_SERVER_URL, JSON.stringify(this.cloudConfig));
    }

    if (licenseKey) {
      this.licenseKey = licenseKey;
      await AsyncStorage.setItem(STORAGE_KEYS.LICENSE_KEY, licenseKey);
    }

    if (restaurantId) {
      this.restaurantId = restaurantId;
      await AsyncStorage.setItem(STORAGE_KEYS.RESTAURANT_ID, restaurantId);
    }

    console.log('📡 Infos cloud mises à jour');
  }

  /**
   * Ajoute un listener pour les changements de connexion
   */
  addListener(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  /**
   * Notifie tous les listeners
   */
  notifyListeners(event, data = {}) {
    this.listeners.forEach(callback => {
      try {
        callback(event, data);
      } catch (error) {
        console.error('Erreur listener ConnectionManager:', error);
      }
    });
  }

  /**
   * Retourne l'état actuel
   */
  getState() {
    return {
      currentMode: this.currentMode,
      isCloudMode: this.isCloudMode(),
      localUrl: this.getLocalUrl(),
      cloudUrl: this.getCloudUrl(),
      canUseCloud: this.canUseCloud(),
      licenseKey: this.licenseKey ? '***' : null,
      restaurantId: this.restaurantId,
      isInitialized: this.isInitialized,
    };
  }
}

// Singleton
const connectionManager = new ConnectionManager();
export default connectionManager;
