/**
 * Constantes de l'application
 */

// Configuration par défaut du serveur local
export const DEFAULT_SERVER_CONFIG = {
  host: '172.20.10.2',
  port: '3000',
  protocol: 'http',
};

// Configuration du serveur cloud
// __DEV__ est true en développement (Expo/Metro), false en production
const CLOUD_CONFIG_PRODUCTION = {
  host: 'leserveurpro.com',
  protocol: 'https',
  socketPath: '/socket.io',
};

const CLOUD_CONFIG_DEV = {
  host: '172.20.10.2:4000',
  protocol: 'http',
  socketPath: '/socket.io',
};

export const DEFAULT_CLOUD_CONFIG = __DEV__ ? CLOUD_CONFIG_DEV : CLOUD_CONFIG_PRODUCTION;

// Modes de connexion
export const CONNECTION_MODE = {
  LOCAL: 'local',
  CLOUD: 'cloud',
  AUTO: 'auto', // Préfère local, bascule vers cloud si indisponible
};

// Statuts des commandes
export const ORDER_STATUS = {
  NEW: 'new',
  PREPARING: 'preparing',
  READY: 'ready',
  SERVED: 'served',
};

// Libellés des statuts
export const ORDER_STATUS_LABELS = {
  [ORDER_STATUS.NEW]: 'Nouvelle',
  [ORDER_STATUS.PREPARING]: 'En préparation',
  [ORDER_STATUS.READY]: 'Prête',
  [ORDER_STATUS.SERVED]: 'Servie',
};

// Statuts des tables
export const TABLE_STATUS = {
  FREE: 'free',
  OCCUPIED: 'occupied',
  WAITING_PAYMENT: 'waiting_payment',
};

// Libellés des statuts de tables
export const TABLE_STATUS_LABELS = {
  [TABLE_STATUS.FREE]: 'Libre',
  [TABLE_STATUS.OCCUPIED]: 'Occupée',
  [TABLE_STATUS.WAITING_PAYMENT]: 'En attente paiement',
};

// Types d'appareils
export const DEVICE_TYPE = {
  SERVER: 'server',
  KITCHEN: 'kitchen',
  ADMIN: 'admin',
  STOCK_MANAGER: 'stock_manager',
};

// Catégories par défaut
export const CATEGORIES = [
  'Entrées',
  'Plats',
  'Accompagnements',
  'Boissons',
  'Desserts',
];

// Configuration des notifications
export const NOTIFICATION_CONFIG = {
  sound: true,
  vibration: true,
  badge: true,
};

// Clés AsyncStorage
export const STORAGE_KEYS = {
  SERVER_CONFIG: '@restaurant_orders:server_config',
  DEVICE_INFO: '@restaurant_orders:device_info',
  SETTINGS: '@restaurant_orders:settings',
  CURRENT_USER: '@restaurant_orders:current_user',
  AUTH_TOKEN: '@restaurant_orders:auth_token',
  TOKEN_EXPIRES_AT: '@restaurant_orders:token_expires_at',
  ESTABLISHMENT_INFO: '@restaurant_orders:establishment_info',
  // Nouvelles clés pour le mode cloud
  LICENSE_KEY: '@restaurant_orders:license_key',
  RESTAURANT_ID: '@restaurant_orders:restaurant_id',
  CLOUD_SERVER_URL: '@restaurant_orders:cloud_server_url',
  CONNECTION_MODE: '@restaurant_orders:connection_mode',
  FORCED_CONNECTION_MODE: '@restaurant_orders:forced_connection_mode',
};

export default {
  DEFAULT_SERVER_CONFIG,
  DEFAULT_CLOUD_CONFIG,
  CONNECTION_MODE,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  TABLE_STATUS,
  TABLE_STATUS_LABELS,
  DEVICE_TYPE,
  CATEGORIES,
  NOTIFICATION_CONFIG,
  STORAGE_KEYS,
};
