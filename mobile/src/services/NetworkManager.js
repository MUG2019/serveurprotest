/**
 * NetworkManager - Gère l'état de la connexion réseau
 * Détecte automatiquement les changements de connectivité
 */

import NetInfo from '@react-native-community/netinfo';

/**
 * Simple EventEmitter compatible React Native
 */
class SimpleEventEmitter {
  constructor() {
    this._listeners = {};
  }

  on(event, callback) {
    if (!this._listeners[event]) {
      this._listeners[event] = [];
    }
    this._listeners[event].push(callback);
    return this;
  }

  off(event, callback) {
    if (!this._listeners[event]) return this;
    this._listeners[event] = this._listeners[event].filter(cb => cb !== callback);
    return this;
  }

  emit(event, ...args) {
    if (!this._listeners[event]) return false;
    this._listeners[event].forEach(callback => callback(...args));
    return true;
  }

  removeAllListeners(event) {
    if (event) {
      delete this._listeners[event];
    } else {
      this._listeners = {};
    }
    return this;
  }
}

class NetworkManager extends SimpleEventEmitter {
  constructor() {
    super();
    this.isConnected = true;
    this.connectionType = 'unknown';
    this.serverReachable = false;
    this.cloudServerUrl = null;
    this.unsubscribe = null;
    this.checkInterval = null;
  }

  /**
   * Initialise le monitoring réseau
   */
  async init(cloudServerUrl) {
    this.cloudServerUrl = cloudServerUrl;

    // Écouter les changements de réseau
    this.unsubscribe = NetInfo.addEventListener(state => {
      this.handleNetworkChange(state);
    });

    // Vérification initiale
    const state = await NetInfo.fetch();
    await this.handleNetworkChange(state);

    // Vérification périodique du serveur (toutes les 30s)
    this.checkInterval = setInterval(() => {
      this.checkServerReachability();
    }, 30000);

    console.log('[NetworkManager] Initialisé');
    return this.getStatus();
  }

  /**
   * Gère les changements de connectivité
   */
  async handleNetworkChange(state) {
    const wasConnected = this.isConnected;

    this.isConnected = state.isConnected && state.isInternetReachable;
    this.connectionType = state.type;

    // Vérifier si le serveur est accessible
    if (this.isConnected) {
      await this.checkServerReachability();
    } else {
      this.serverReachable = false;
    }

    // Émettre un événement si le statut a changé
    if (wasConnected !== this.isConnected || this.serverReachable !== wasConnected) {
      const status = this.getStatus();
      console.log('[NetworkManager] Statut changé:', status);
      this.emit('statusChange', status);

      if (this.serverReachable && !wasConnected) {
        this.emit('backOnline');
      } else if (!this.serverReachable && wasConnected) {
        this.emit('offline');
      }
    }
  }

  /**
   * Vérifie si le serveur cloud est accessible
   */
  async checkServerReachability() {
    if (!this.cloudServerUrl || !this.isConnected) {
      this.serverReachable = false;
      return false;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(`${this.cloudServerUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      this.serverReachable = response.ok;
    } catch (error) {
      console.log('[NetworkManager] Serveur non accessible:', error.message);
      this.serverReachable = false;
    }

    return this.serverReachable;
  }

  /**
   * Retourne le statut actuel
   */
  getStatus() {
    return {
      isConnected: this.isConnected,
      isOnline: this.isConnected && this.serverReachable,
      isOffline: !this.isConnected || !this.serverReachable,
      connectionType: this.connectionType,
      serverReachable: this.serverReachable,
      mode: this.serverReachable ? 'cloud' : 'offline',
    };
  }

  /**
   * Vérifie si on peut travailler en mode cloud
   */
  canUseCloud() {
    return this.isConnected && this.serverReachable;
  }

  /**
   * Nettoie les listeners
   */
  destroy() {
    if (this.unsubscribe) {
      this.unsubscribe();
    }
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }
    this.removeAllListeners();
  }
}

// Singleton
export default new NetworkManager();
