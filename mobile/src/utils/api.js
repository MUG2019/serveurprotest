/**
 * Utilitaires pour les appels API avec authentification JWT
 * Supporte le mode local et cloud
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, DEFAULT_SERVER_CONFIG } from './constants';
import ConnectionManager from '../services/ConnectionManager';

/**
 * Récupère l'URL du serveur depuis ConnectionManager
 * Retourne automatiquement l'URL locale ou cloud selon le mode actuel
 */
export const getServerUrl = async () => {
  try {
    // Si ConnectionManager est initialisé, l'utiliser
    if (ConnectionManager.isInitialized) {
      const url = ConnectionManager.getCurrentServerUrl();
      if (url) return url;
    }

    // Fallback: utiliser la config AsyncStorage
    const configStr = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG);
    let config = configStr ? JSON.parse(configStr) : DEFAULT_SERVER_CONFIG;

    // Si l'IP stockée est ancienne, utiliser la config par défaut
    if (config.host === '172.16.9.146' || config.host === '192.168.1.100' || config.host === '172.20.10.6') {
      config = DEFAULT_SERVER_CONFIG;
      // Mettre à jour le cache avec la nouvelle config
      await AsyncStorage.setItem(STORAGE_KEYS.SERVER_CONFIG, JSON.stringify(config));
    }

    const protocol = config.protocol || 'http';
    const host = config.host || DEFAULT_SERVER_CONFIG.host;
    const port = config.port || '3000';

    // En mode distant (HTTPS sur port 443), pas besoin d'ajouter le port
    if (protocol === 'https' && (port === '443' || config.mode === 'remote')) {
      return `${protocol}://${host}`;
    }

    return `${protocol}://${host}:${port}`;
  } catch (error) {
    console.error('Erreur lors de la récupération de l\'URL du serveur:', error);
    return `http://${DEFAULT_SERVER_CONFIG.host}:3000`;
  }
};

/**
 * Vérifie si on est en mode distant
 */
export const isRemoteMode = async () => {
  try {
    const configStr = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG);
    if (!configStr) return false;
    const config = JSON.parse(configStr);
    return config.mode === 'remote' || config.protocol === 'https';
  } catch (error) {
    return false;
  }
};

/**
 * Récupère le token JWT stocké
 */
export const getAuthToken = async () => {
  try {
    return await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
  } catch (error) {
    console.error('Erreur lors de la récupération du token:', error);
    return null;
  }
};

/**
 * Stocke le token JWT et sa date d'expiration
 */
export const setAuthToken = async (token, expiresIn = '7d') => {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token);

    // Calculer la date d'expiration
    const now = Date.now();
    let expiresAt = now;
    if (expiresIn.endsWith('d')) {
      expiresAt = now + parseInt(expiresIn) * 24 * 60 * 60 * 1000;
    } else if (expiresIn.endsWith('h')) {
      expiresAt = now + parseInt(expiresIn) * 60 * 60 * 1000;
    }
    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN_EXPIRES_AT, expiresAt.toString());
  } catch (error) {
    console.error('Erreur lors du stockage du token:', error);
  }
};

/**
 * Supprime le token JWT (déconnexion)
 */
export const clearAuthToken = async () => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    await AsyncStorage.removeItem(STORAGE_KEYS.TOKEN_EXPIRES_AT);
  } catch (error) {
    console.error('Erreur lors de la suppression du token:', error);
  }
};

/**
 * Vérifie si le token est expiré
 */
export const isTokenExpired = async () => {
  try {
    const expiresAtStr = await AsyncStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRES_AT);
    if (!expiresAtStr) return true;

    const expiresAt = parseInt(expiresAtStr);
    // Considérer comme expiré 5 minutes avant l'expiration réelle
    return Date.now() > (expiresAt - 5 * 60 * 1000);
  } catch (error) {
    return true;
  }
};

/**
 * Effectue une requête HTTP vers le serveur avec authentification JWT
 * En mode cloud, utilise l'endpoint /api/mobile/ et ajoute les headers de licence
 */
export const fetchFromServer = async (endpoint, options = {}) => {
  let baseUrl = await getServerUrl();
  const isCloudMode = ConnectionManager.isCloudMode();

  // En mode cloud, préfixer l'endpoint avec /api/mobile si pas déjà fait
  let finalEndpoint = endpoint;
  if (isCloudMode && !endpoint.startsWith('/api/mobile') && !endpoint.startsWith('/health')) {
    // Remplacer /api/ par /api/mobile/ pour les endpoints cloud
    if (endpoint.startsWith('/api/')) {
      finalEndpoint = endpoint.replace('/api/', '/api/mobile/');
    } else {
      finalEndpoint = `/api/mobile${endpoint}`;
    }
  }

  const url = `${baseUrl}${finalEndpoint}`;

  try {
    // Récupérer le token JWT
    const token = await getAuthToken();

    // Construire les headers avec le token si disponible
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // En mode cloud, ajouter les headers de licence
    if (isCloudMode) {
      const licenseKey = ConnectionManager.getLicenseKey();
      const deviceId = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_INFO);
      let parsedDeviceId = null;

      try {
        const deviceInfo = deviceId ? JSON.parse(deviceId) : null;
        parsedDeviceId = deviceInfo?.deviceId;
      } catch (e) {
        // Ignorer erreur de parsing
      }

      if (licenseKey) {
        headers['X-License-Key'] = licenseKey;
      }
      if (parsedDeviceId) {
        headers['X-Device-Id'] = parsedDeviceId;
      }
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Si le token est invalide/expiré, on peut gérer ça ici
    if (response.status === 401) {
      // Token expiré ou invalide - on pourrait déclencher une déconnexion
      console.warn('Token invalide ou expiré');
    }

    return response;
  } catch (error) {
    console.error(`Erreur lors de la requête ${endpoint}:`, error);
    throw error;
  }
};

/**
 * Vérifie si on est en mode cloud
 */
export const isCloudMode = () => {
  return ConnectionManager.isCloudMode();
};
