/**
 * Middleware Multi-Restaurant
 *
 * Gère l'isolation des données entre restaurants (multi-tenant).
 * Supporte deux modes:
 * 1. Mode mono-restaurant: Un serveur = un restaurant (mode actuel)
 * 2. Mode multi-tenant: Un serveur = plusieurs restaurants (futur)
 */

const express = require('express');
const { validateRestaurantAccess } = require('../utils/multiTenantHelper');

/**
 * Crée le middleware multi-restaurant
 * @param {Express.Application} app - Application Express
 * @param {DatabaseService} db - Service de base de données
 * @returns {Express.Router} Router configuré
 */
function createMultiRestaurantMiddleware(app, db) {
  const router = express.Router();

  // Obtenir le restaurant_id local (mode mono-restaurant)
  const getLocalRestaurantId = () => {
    try {
      return db.getConfig('restaurant_id') || 'default';
    } catch (e) {
      return 'default';
    }
  };

  /**
   * Middleware pour les routes avec préfixe /r/:restaurantId/
   * Extrait le restaurantId et le rend disponible dans req.restaurantId
   */
  router.use('/r/:restaurantId', (req, res, next) => {
    const requestedRestaurantId = req.params.restaurantId;
    const localRestaurantId = getLocalRestaurantId();

    // Stocker le restaurantId dans la requête
    req.restaurantId = requestedRestaurantId;
    req.localRestaurantId = localRestaurantId;

    // En mode mono-restaurant, vérifier que l'ID correspond
    // ou autoriser si c'est une requête de sync/admin
    const isAdminRequest = req.path.includes('/admin') || req.path.includes('/sync');
    const isMatchingRestaurant = requestedRestaurantId === localRestaurantId;

    if (!isMatchingRestaurant && !isAdminRequest) {
      // Vérifier si l'utilisateur a accès à ce restaurant
      if (req.user && !validateRestaurantAccess(req.user, requestedRestaurantId)) {
        return res.status(403).json({
          success: false,
          error: 'Accès non autorisé à ce restaurant',
          code: 'RESTAURANT_ACCESS_DENIED'
        });
      }

      // En mode mono-restaurant, on sert quand même les données locales
      // mais on log un avertissement
      console.warn(`⚠️ Requête pour restaurant ${requestedRestaurantId}, serveur local: ${localRestaurantId}`);
    }

    // Réécrire l'URL pour enlever le préfixe /r/:restaurantId
    const originalUrl = req.url;
    req.url = req.url.replace(`/r/${requestedRestaurantId}`, '');

    // Si l'URL est vide, la mettre à /
    if (req.url === '' || req.url === '/') {
      req.url = '/';
    }

    // Stocker l'URL originale pour le logging
    req.originalMultiTenantUrl = originalUrl;

    next();
  });

  return router;
}

/**
 * Middleware pour injecter automatiquement le restaurant_id
 * dans les requêtes API standard (sans préfixe /r/)
 */
function injectRestaurantId(db) {
  return (req, res, next) => {
    // Si restaurantId n'est pas déjà défini
    if (!req.restaurantId) {
      // Essayer de le récupérer de plusieurs sources
      req.restaurantId =
        req.headers['x-restaurant-id'] ||
        req.user?.restaurant_id ||
        db.getConfig('restaurant_id') ||
        'default';
    }

    next();
  };
}

/**
 * Middleware pour valider l'accès au restaurant
 * À utiliser sur les routes sensibles
 */
function requireRestaurantAccess(req, res, next) {
  if (!req.restaurantId) {
    return res.status(400).json({
      success: false,
      error: 'Restaurant ID requis',
      code: 'RESTAURANT_ID_REQUIRED'
    });
  }

  // Vérifier que l'utilisateur a accès à ce restaurant
  if (req.user && !validateRestaurantAccess(req.user, req.restaurantId)) {
    return res.status(403).json({
      success: false,
      error: 'Accès non autorisé à ce restaurant',
      code: 'RESTAURANT_ACCESS_DENIED'
    });
  }

  next();
}

/**
 * Helper pour obtenir le restaurant_id depuis la requête
 * avec fallback vers la configuration locale
 */
function getRestaurantId(req, db) {
  return req.restaurantId ||
         req.headers['x-restaurant-id'] ||
         req.user?.restaurant_id ||
         (db ? db.getConfig('restaurant_id') : null) ||
         'default';
}

module.exports = {
  createMultiRestaurantMiddleware,
  injectRestaurantId,
  requireRestaurantAccess,
  getRestaurantId
};
