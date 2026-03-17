/**
 * CloudAPI - Client API pour le serveur cloud
 * Système simplifié sans licences
 * Identification par email admin du restaurant
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

// Clés de stockage
const CLOUD_TOKEN_KEY = '@cloud_auth_token';
const CLOUD_REFRESH_KEY = '@cloud_refresh_token';
const CLOUD_RESTAURANT_ID_KEY = '@cloud_restaurant_id';
const CLOUD_RESTAURANT_EMAIL_KEY = '@cloud_restaurant_email';
const DEVICE_ID_KEY = '@device_id';

class CloudAPI {
  constructor() {
    this.baseUrl = null;
    this.token = null;
    this.refreshToken = null;
    this.restaurantId = null;
    this.restaurantEmail = null;
    this.deviceId = null;
    this.deviceName = null;
  }

  /**
   * Configure l'URL du serveur cloud
   */
  setBaseUrl(url) {
    this.baseUrl = url.replace(/\/$/, '');
    console.log('[CloudAPI] URL configurée:', this.baseUrl);
  }

  /**
   * Génère ou récupère un ID d'appareil unique
   */
  async getDeviceId() {
    if (this.deviceId) return this.deviceId;

    try {
      // Essayer de récupérer un ID existant
      let deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);

      if (!deviceId) {
        // Générer un nouvel ID basé sur l'appareil selon la plateforme
        if (Platform.OS === 'android') {
          // Sur Android, utiliser androidId
          deviceId = Application.getAndroidId() || Application.androidId;
        } else if (Platform.OS === 'ios') {
          // Sur iOS, utiliser getIosIdForVendorAsync
          deviceId = await Application.getIosIdForVendorAsync();
        }

        // Fallback si aucun ID n'est disponible
        if (!deviceId) {
          deviceId = `device-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        }

        await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
      }

      this.deviceId = deviceId;
      this.deviceName = Device.deviceName || Device.modelName || 'Appareil Mobile';

      return deviceId;
    } catch (error) {
      console.error('[CloudAPI] Erreur get deviceId:', error);
      this.deviceId = `device-${Date.now()}`;
      return this.deviceId;
    }
  }

  /**
   * Charge les tokens sauvegardés
   */
  async loadTokens() {
    try {
      this.token = await AsyncStorage.getItem(CLOUD_TOKEN_KEY);
      this.refreshToken = await AsyncStorage.getItem(CLOUD_REFRESH_KEY);
      this.restaurantId = await AsyncStorage.getItem(CLOUD_RESTAURANT_ID_KEY);
      this.restaurantEmail = await AsyncStorage.getItem(CLOUD_RESTAURANT_EMAIL_KEY);
      await this.getDeviceId();
      return !!this.token;
    } catch (error) {
      console.error('[CloudAPI] Erreur chargement tokens:', error);
      return false;
    }
  }

  /**
   * Sauvegarde les tokens
   */
  async saveTokens(token, refreshToken, restaurantId, restaurantEmail = null) {
    this.token = token;
    this.refreshToken = refreshToken;
    this.restaurantId = restaurantId;
    if (restaurantEmail) this.restaurantEmail = restaurantEmail;

    const items = [
      [CLOUD_TOKEN_KEY, token],
      [CLOUD_REFRESH_KEY, refreshToken],
      [CLOUD_RESTAURANT_ID_KEY, restaurantId],
    ];

    if (restaurantEmail) {
      items.push([CLOUD_RESTAURANT_EMAIL_KEY, restaurantEmail]);
    }

    await AsyncStorage.multiSet(items);
  }

  /**
   * Efface les tokens (déconnexion)
   */
  async clearTokens() {
    this.token = null;
    this.refreshToken = null;
    this.restaurantId = null;
    this.restaurantEmail = null;

    await AsyncStorage.multiRemove([
      CLOUD_TOKEN_KEY,
      CLOUD_REFRESH_KEY,
      CLOUD_RESTAURANT_ID_KEY,
      CLOUD_RESTAURANT_EMAIL_KEY,
    ]);
  }

  /**
   * Connexion Admin avec email/password
   * Le serveur trouve automatiquement le restaurant via l'email
   */
  async loginAdmin(email, password) {
    await this.getDeviceId();

    const response = await this.request('POST', '/auth/cloud/login', {
      email,
      password,
      deviceId: this.deviceId,
      deviceName: this.deviceName,
    }, false);

    if (response.success) {
      await this.saveTokens(
        response.token,
        response.refreshToken,
        response.restaurantId,
        email
      );
    }

    return response;
  }

  /**
   * Connexion Staff avec email restaurant + PIN
   */
  async loginStaff(restaurantEmail, pin) {
    await this.getDeviceId();

    const response = await this.request('POST', '/auth/cloud/staff-login', {
      restaurantEmail,
      pin,
      deviceId: this.deviceId,
      deviceName: this.deviceName,
    }, false);

    if (response.success) {
      await this.saveTokens(
        response.token,
        response.refreshToken,
        response.restaurantId,
        restaurantEmail
      );
    }

    return response;
  }

  /**
   * Connexion Staff avec email restaurant + username + password
   */
  async loginStaffWithPassword(restaurantEmail, username, password) {
    await this.getDeviceId();

    const response = await this.request('POST', '/auth/cloud/staff-login-password', {
      restaurantEmail,
      username,
      password,
      deviceId: this.deviceId,
      deviceName: this.deviceName,
    }, false);

    if (response.success) {
      await this.saveTokens(
        response.token,
        response.refreshToken,
        response.restaurantId,
        restaurantEmail
      );
    }

    return response;
  }

  /**
   * Rafraîchir le token
   */
  async refreshAccessToken() {
    if (!this.refreshToken) {
      throw new Error('Pas de refresh token');
    }

    const response = await this.request('POST', '/auth/cloud/refresh', {
      refreshToken: this.refreshToken,
    }, false);

    if (response.success) {
      this.token = response.token;
      await AsyncStorage.setItem(CLOUD_TOKEN_KEY, response.token);
    }

    return response;
  }

  /**
   * Déconnexion
   */
  async logout() {
    try {
      await this.request('POST', '/auth/cloud/logout', {
        refreshToken: this.refreshToken,
        deviceId: this.deviceId,
      });
    } catch (error) {
      // Ignorer les erreurs de logout
    }
    await this.clearTokens();
  }

  /**
   * Envoie un heartbeat pour maintenir la connexion de l'appareil
   */
  async sendHeartbeat() {
    if (!this.token || !this.deviceId) return;

    try {
      await this.request('POST', '/auth/cloud/heartbeat', {
        deviceId: this.deviceId,
      });
    } catch (error) {
      console.warn('[CloudAPI] Heartbeat failed:', error.message);
    }
  }

  /**
   * Vérifie si l'utilisateur est authentifié
   */
  isAuthenticated() {
    return !!this.token;
  }

  /**
   * Récupère la liste du personnel pour le login
   */
  async getStaffList(restaurantEmail) {
    // Si on a un token admin, utiliser la route authentifiée
    if (this.token) {
      return this.request('GET', '/auth/cloud/staff');
    }

    // Sinon, utiliser la route publique avec l'email du restaurant
    return this.request('GET', `/auth/cloud/staff-list/${encodeURIComponent(restaurantEmail)}`, null, false);
  }

  /**
   * Récupère les appareils connectés (admin uniquement)
   */
  async getConnectedDevices() {
    return this.request('GET', '/auth/cloud/devices');
  }

  /**
   * Déconnecte un appareil (admin uniquement)
   */
  async disconnectDevice(deviceId) {
    return this.request('DELETE', `/auth/cloud/devices/${deviceId}`);
  }

  // ==========================================
  // MÉTHODES CRUD GÉNÉRIQUES
  // ==========================================

  async create(entity, data) {
    const response = await this.request('POST', `/api/${entity}`, data);
    return response.data?.id || response.id;
  }

  async update(entity, id, data) {
    return this.request('PUT', `/api/${entity}/${id}`, data);
  }

  async delete(entity, id) {
    return this.request('DELETE', `/api/${entity}/${id}`);
  }

  async get(entity, id) {
    return this.request('GET', `/api/${entity}/${id}`);
  }

  async getAll(entity, params = {}) {
    const queryString = new URLSearchParams(params).toString();
    const url = queryString ? `/api/${entity}?${queryString}` : `/api/${entity}`;
    return this.request('GET', url);
  }

  async getChangesSince(timestamp) {
    const response = await this.request('GET', `/api/sync/changes?since=${timestamp}`);
    return response.changes || [];
  }

  // ==========================================
  // MÉTHODES SPÉCIFIQUES
  // ==========================================

  async getMenu() {
    return this.request('GET', '/api/menu');
  }

  async getCategories() {
    return this.request('GET', '/api/categories');
  }

  async createOrder(orderData) {
    return this.request('POST', '/api/orders', orderData);
  }

  async updateOrderStatus(orderId, status) {
    return this.request('PATCH', `/api/orders/${orderId}/status`, { status });
  }

  async getOrders(params = {}) {
    return this.getAll('orders', params);
  }

  async getTables() {
    return this.request('GET', '/api/tables');
  }

  async getStats(params = {}) {
    const queryString = new URLSearchParams(params).toString();
    return this.request('GET', `/api/stats?${queryString}`);
  }

  async getStock() {
    return this.request('GET', '/api/stock');
  }

  async getUsers() {
    return this.request('GET', '/api/users');
  }

  // ==========================================
  // MÉTHODE DE BASE POUR LES REQUÊTES
  // ==========================================

  async request(method, endpoint, body = null, requireAuth = true) {
    if (!this.baseUrl) {
      throw new Error('URL du serveur cloud non configurée');
    }

    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
    };

    if (requireAuth && this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    if (this.restaurantId) {
      headers['X-Restaurant-ID'] = this.restaurantId;
    }

    const options = {
      method,
      headers,
    };

    if (body && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
      options.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url, options);

      // Token expiré - essayer de rafraîchir
      if (response.status === 401 && requireAuth && this.refreshToken) {
        console.log('[CloudAPI] Token expiré, rafraîchissement...');
        const refreshed = await this.refreshAccessToken();
        if (refreshed.success) {
          headers['Authorization'] = `Bearer ${this.token}`;
          const retryResponse = await fetch(url, { ...options, headers });
          return this.handleResponse(retryResponse);
        }
      }

      return this.handleResponse(response);

    } catch (error) {
      console.error('[CloudAPI] Erreur réseau:', error);
      throw new Error(`Erreur réseau: ${error.message}`);
    }
  }

  async handleResponse(response) {
    const contentType = response.headers.get('content-type');
    let data;

    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      const error = new Error(data?.message || data?.error || `Erreur HTTP ${response.status}`);
      error.code = data?.code;
      error.maxDevices = data?.maxDevices;
      error.activeDevices = data?.activeDevices;
      throw error;
    }

    return data;
  }
}

export default new CloudAPI();
