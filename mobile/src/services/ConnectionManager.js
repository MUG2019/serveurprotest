/**
 * ConnectionManager - Gestion de connexion avec fallback cloud
 * Gère automatiquement le basculement entre serveur local et cloud
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, DEFAULT_SERVER_CONFIG, DEFAULT_CLOUD_CONFIG, CONNECTION_MODE } from '../utils/constants';

class ConnectionManager {
  constructor() {
    this.currentMode = CONNECTION_MODE.LOCAL;
    this.forcedMode = null; // null = auto, 'local', 'cloud'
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
      const [localConfigStr, cloudConfigStr, licenseKey, restaurantId, forcedMode] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG),
        AsyncStorage.getItem(STORAGE_KEYS.CLOUD_SERVER_URL),
        AsyncStorage.getItem(STORAGE_KEYS.LICENSE_KEY),
        AsyncStorage.getItem(STORAGE_KEYS.RESTAURANT_ID),
        AsyncStorage.getItem(STORAGE_KEYS.FORCED_CONNECTION_MODE),
      ]);

      this.localConfig = localConfigStr ? JSON.parse(localConfigStr) : DEFAULT_SERVER_CONFIG;

      // Toujours mettre à jour avec la config par défaut si elle est définie
      if (DEFAULT_SERVER_CONFIG.host) {
        this.localConfig = { ...this.localConfig, ...DEFAULT_SERVER_CONFIG };
      }

      // Cloud config - toujours utiliser DEFAULT_CLOUD_CONFIG si host est défini
      if (DEFAULT_CLOUD_CONFIG.host) {
        this.cloudConfig = { ...DEFAULT_CLOUD_CONFIG };
        // Sauvegarder la nouvelle config dans AsyncStorage
        AsyncStorage.setItem(STORAGE_KEYS.CLOUD_SERVER_URL, JSON.stringify(this.cloudConfig));
      } else if (cloudConfigStr) {
        this.cloudConfig = JSON.parse(cloudConfigStr);
        // Migration: s'assurer que le protocole est correct pour les IP locales
        if (this.cloudConfig.host && this.cloudConfig.host.includes('192.168.')) {
          this.cloudConfig.protocol = 'http'; // Les serveurs locaux utilisent http
        }
      } else {
        this.cloudConfig = { ...DEFAULT_CLOUD_CONFIG };
      }

      this.licenseKey = licenseKey;
      this.restaurantId = restaurantId;
      this.forcedMode = forcedMode; // null, 'local', ou 'cloud'
      this.isInitialized = true;

      console.log('📡 ConnectionManager initialisé');
      console.log(`   Local: ${this.getLocalUrl()}`);
      console.log(`   Cloud: ${this.getCloudUrl()}`);
      console.log(`   License: ${this.licenseKey ? 'Configurée' : 'Non configurée'}`);
      console.log(`   Mode forcé: ${this.forcedMode || 'Auto'}`);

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
    // Si le mode est forcé, ne pas basculer automatiquement
    if (this.forcedMode) {
      console.log(`📡 Mode forcé (${this.forcedMode}), pas de basculement auto`);
      return;
    }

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

    // Si mode cloud forcé, aller directement au cloud
    if (this.forcedMode === CONNECTION_MODE.CLOUD) {
      console.log('📡 Mode cloud forcé');
      if (this.canUseCloud()) {
        await this.switchToCloud();
        return;
      } else {
        console.log('📡 Cloud forcé mais non configuré');
        this.notifyListeners('cloud_unavailable');
        return;
      }
    }

    // Si mode local forcé, aller au local uniquement
    if (this.forcedMode === CONNECTION_MODE.LOCAL) {
      console.log('📡 Mode local forcé');
      if (await this.isLocalServerAvailable()) {
        await this.switchToLocal();
      } else {
        console.log('📡 Local forcé mais indisponible');
        this.notifyListeners('local_unavailable');
      }
      return;
    }

    // Mode auto: essayer le serveur local d'abord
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
    // Accepter soit licenseKey (ancien système) soit restaurantId (nouveau système)
    return !!(this.cloudConfig && this.cloudConfig.host && (this.licenseKey || this.restaurantId));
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
      // Parser l'URL pour extraire protocole et host
      const isHttps = cloudUrl.startsWith('https://');
      const host = cloudUrl.replace(/^https?:\/\//, ''); // Enlever le protocole

      this.cloudConfig = {
        ...DEFAULT_CLOUD_CONFIG,
        protocol: isHttps ? 'https' : 'http',
        host: host,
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
      forcedMode: this.forcedMode,
      isCloudMode: this.isCloudMode(),
      localUrl: this.getLocalUrl(),
      cloudUrl: this.getCloudUrl(),
      canUseCloud: this.canUseCloud(),
      licenseKey: this.licenseKey ? '***' : null,
      restaurantId: this.restaurantId,
      isInitialized: this.isInitialized,
    };
  }

  // ==================== MÉTHODES POUR FORCER LE MODE ====================

  /**
   * Force le mode cloud (pour travailler à distance)
   * L'app ne basculera pas automatiquement vers le local
   */
  async forceCloudMode() {
    if (!this.canUseCloud()) {
      console.log('📡 Impossible de forcer le mode cloud: non configuré');
      return false;
    }

    this.forcedMode = CONNECTION_MODE.CLOUD;
    await AsyncStorage.setItem(STORAGE_KEYS.FORCED_CONNECTION_MODE, CONNECTION_MODE.CLOUD);
    console.log('📡 Mode cloud FORCÉ');

    // Basculer immédiatement vers le cloud
    await this.switchToCloud();
    this.notifyListeners('mode_forced', { mode: CONNECTION_MODE.CLOUD });

    return true;
  }

  /**
   * Force le mode local (pour travailler au restaurant)
   * L'app ne basculera pas automatiquement vers le cloud
   */
  async forceLocalMode() {
    this.forcedMode = CONNECTION_MODE.LOCAL;
    await AsyncStorage.setItem(STORAGE_KEYS.FORCED_CONNECTION_MODE, CONNECTION_MODE.LOCAL);
    console.log('📡 Mode local FORCÉ');

    // Essayer de basculer vers le local
    if (await this.isLocalServerAvailable()) {
      await this.switchToLocal();
    }
    this.notifyListeners('mode_forced', { mode: CONNECTION_MODE.LOCAL });

    return true;
  }

  /**
   * Désactive le mode forcé et revient au mode automatique
   */
  async setAutoMode() {
    this.forcedMode = null;
    await AsyncStorage.removeItem(STORAGE_KEYS.FORCED_CONNECTION_MODE);
    console.log('📡 Mode AUTO activé');

    // Reconnecter au serveur préféré
    await this.connectToPreferredServer();
    this.notifyListeners('mode_forced', { mode: 'auto' });

    return true;
  }

  /**
   * Retourne si un mode est forcé
   */
  isModeForced() {
    return this.forcedMode !== null;
  }

  /**
   * Retourne le mode forcé actuel
   */
  getForcedMode() {
    return this.forcedMode;
  }
}

// Singleton
const connectionManager = new ConnectionManager();
export default connectionManager;
