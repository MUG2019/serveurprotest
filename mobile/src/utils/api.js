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
      if (url) {
        console.log('[API] URL from ConnectionManager:', url);
        return url;
      }
    }

    console.log('[API] ConnectionManager not ready, using fallback');

    // Vérifier d'abord si on est en mode cloud
    const cloudConfigStr = await AsyncStorage.getItem(STORAGE_KEYS.CLOUD_SERVER_URL);
    const connectionMode = await AsyncStorage.getItem(STORAGE_KEYS.CONNECTION_MODE);
    const forcedMode = await AsyncStorage.getItem(STORAGE_KEYS.FORCED_CONNECTION_MODE);

    // En mode cloud, utiliser la config cloud
    if (forcedMode === 'cloud' || connectionMode === 'cloud') {
      if (cloudConfigStr) {
        const cloudConfig = JSON.parse(cloudConfigStr);
        if (cloudConfig.host) {
          const protocol = cloudConfig.protocol || 'https';
          // Le host peut déjà contenir le port (ex: 192.168.1.147:4000)
          const url = `${protocol}://${cloudConfig.host}`;
          console.log('[API] Fallback cloud URL:', url);
          return url;
        }
      }
    }

    // Fallback: utiliser la config locale AsyncStorage
    const configStr = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG);
    let config = configStr ? JSON.parse(configStr) : DEFAULT_SERVER_CONFIG;

    // Vérifier que le host n'est pas vide
    if (!config.host) {
      console.warn('[API] No server configured');
      return null;
    }

    const protocol = config.protocol || 'http';
    const host = config.host;
    const port = config.port || '3000';

    // En mode distant (HTTPS sur port 443), pas besoin d'ajouter le port
    if (protocol === 'https' && (port === '443' || config.mode === 'remote')) {
      return `${protocol}://${host}`;
    }

    return `${protocol}://${host}:${port}`;
  } catch (error) {
    console.error('Erreur lors de la récupération de l\'URL du serveur:', error);
    return null;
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
 * Vérifie d'abord le token cloud, puis le token local
 */
export const getAuthToken = async () => {
  try {
    // Vérifier si on est en mode cloud (via ConnectionManager ou AsyncStorage)
    let isCloud = ConnectionManager.isCloudMode();

    // Si ConnectionManager n'est pas initialisé, vérifier AsyncStorage
    if (!ConnectionManager.isInitialized) {
      const connectionMode = await AsyncStorage.getItem(STORAGE_KEYS.CONNECTION_MODE);
      const forcedMode = await AsyncStorage.getItem(STORAGE_KEYS.FORCED_CONNECTION_MODE);
      isCloud = forcedMode === 'cloud' || connectionMode === 'cloud';
    }

    // En mode cloud, utiliser le token cloud
    if (isCloud) {
      const cloudToken = await AsyncStorage.getItem('@cloud_auth_token');
      if (cloudToken) {
        console.log('[API] Using cloud token');
        return cloudToken;
      }
    }
    // Sinon, utiliser le token local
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

  // Vérifier que l'URL est disponible
  if (!baseUrl) {
    console.error('[API] No server URL available');
    throw new Error('Serveur non configuré');
  }

  const isCloudMode = ConnectionManager.isCloudMode();

  // En mode cloud, les routes sont directement sur /api/ (cloudSync.js)
  // Plus besoin de transformer en /api/mobile/
  let finalEndpoint = endpoint;

  const url = `${baseUrl}${finalEndpoint}`;
  console.log(`[API] ${options.method || 'GET'} ${url}`);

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
