/**
 * Fonctions utilitaires
 */

import { formatDistanceToNow, format } from 'date-fns';
import { fr } from 'date-fns/locale';

/**
 * Formate un prix avec la devise specifiee
 * @param {number} price - Le prix a formater
 * @param {string} currency - La devise (defaut: GNF)
 */
export const formatPrice = (price, currency = 'GNF') => {
  return new Intl.NumberFormat('fr-FR').format(price || 0) + ' ' + currency;
};

/**
 * Formate une date relative (Il y a X minutes)
 */
export const formatRelativeTime = (timestamp) => {
  try {
    return formatDistanceToNow(new Date(timestamp), {
      addSuffix: true,
      locale: fr,
    });
  } catch (error) {
    return 'Date invalide';
  }
};

/**
 * Formate une date complète
 */
export const formatFullDate = (timestamp) => {
  try {
    return format(new Date(timestamp), 'dd/MM/yyyy HH:mm', { locale: fr });
  } catch (error) {
    return 'Date invalide';
  }
};

/**
 * Formate une heure
 */
export const formatTime = (timestamp) => {
  try {
    return format(new Date(timestamp), 'HH:mm', { locale: fr });
  } catch (error) {
    return '--:--';
  }
};

/**
 * Calcule le total d'une commande
 */
export const calculateOrderTotal = (items) => {
  return items.reduce((total, item) => total + item.total_price, 0);
};

/**
 * Génère un ID unique
 */
export const generateId = () => {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Valide une adresse IP
 */
export const isValidIP = (ip) => {
  const ipRegex = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (!ipRegex.test(ip)) return false;

  const parts = ip.split('.');
  return parts.every(part => {
    const num = parseInt(part, 10);
    return num >= 0 && num <= 255;
  });
};

/**
 * Valide un nom de domaine
 */
export const isValidDomain = (domain) => {
  // Regex pour valider un nom de domaine
  const domainRegex = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
  return domainRegex.test(domain);
};

/**
 * Valide un host (IP ou domaine)
 */
export const isValidHost = (host) => {
  if (!host || typeof host !== 'string') return false;
  return isValidIP(host) || isValidDomain(host);
};

/**
 * Valide un port
 */
export const isValidPort = (port) => {
  const portNum = parseInt(port, 10);
  return !isNaN(portNum) && portNum > 0 && portNum <= 65535;
};

/**
 * Obtient la couleur en fonction du statut de la commande
 */
export const getOrderStatusColor = (status) => {
  const colors = {
    new: '#EF4444',
    preparing: '#F59E0B',
    ready: '#10B981',
    served: '#6B7280',
  };
  return colors[status] || '#6B7280';
};

/**
 * Obtient la couleur en fonction du statut de la table
 */
export const getTableStatusColor = (status) => {
  const colors = {
    free: '#10B981',
    occupied: '#F59E0B',
    waiting_payment: '#EF4444',
  };
  return colors[status] || '#6B7280';
};

/**
 * Calcule le temps écoulé en minutes
 */
export const getElapsedMinutes = (timestamp) => {
  const now = Date.now();
  const diff = now - timestamp;
  return Math.floor(diff / (1000 * 60));
};

/**
 * Détermine si une commande est prioritaire (> 15 minutes)
 */
export const isOrderPriority = (timestamp) => {
  return getElapsedMinutes(timestamp) > 15;
};

/**
 * Groupe les articles par catégorie
 */
export const groupByCategory = (items) => {
  return items.reduce((groups, item) => {
    const category = item.category || 'Autre';
    if (!groups[category]) {
      groups[category] = [];
    }
    groups[category].push(item);
    return groups;
  }, {});
};

/**
 * Filtre les articles par recherche
 */
export const filterItems = (items, searchQuery) => {
  if (!searchQuery) return items;

  const query = searchQuery.toLowerCase();
  return items.filter(item =>
    item.name.toLowerCase().includes(query) ||
    (item.description && item.description.toLowerCase().includes(query))
  );
};

export default {
  formatPrice,
  formatRelativeTime,
  formatFullDate,
  formatTime,
  calculateOrderTotal,
  generateId,
  isValidIP,
  isValidDomain,
  isValidHost,
  isValidPort,
  getOrderStatusColor,
  getTableStatusColor,
  getElapsedMinutes,
  isOrderPriority,
  groupByCategory,
  filterItems,
};
