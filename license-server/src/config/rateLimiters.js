/**
 * Configuration des Rate Limiters pour le License Server
 * Protection contre les attaques par force brute et DoS
 */

const rateLimit = require('express-rate-limit');

// Store des tentatives de login par IP/username
const loginAttempts = new Map();

// Nettoyer les anciennes entrées toutes les heures
setInterval(() => {
  const oneHourAgo = Date.now() - 3600000;
  for (const [key, data] of loginAttempts.entries()) {
    if (data.lastAttempt < oneHourAgo) {
      loginAttempts.delete(key);
    }
  }
}, 3600000);

/**
 * Fonction personnalisée pour identifier le client
 * Utilise X-Forwarded-For si derrière un proxy
 */
const getClientIdentifier = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
         req.ip ||
         req.socket?.remoteAddress ||
         'unknown';
};

/**
 * Rate limiter général
 * 500 requêtes par minute par IP (désactivé en développement)
 * Augmenté pour supporter les apps mobiles qui font beaucoup de sync
 */
const generalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV !== 'production' ? 1000 : 500,
  message: {
    success: false,
    error: 'Trop de requêtes. Veuillez réessayer dans une minute.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getClientIdentifier,
  skip: (req) => {
    // Ignorer les health checks et en mode développement
    if (process.env.NODE_ENV !== 'production') return true;
    if (req.path === '/health') return true;
    // Ignorer les routes de sync pour laisser le syncLimiter gérer
    if (req.path.startsWith('/api/sync') || req.path.startsWith('/api/pull') || req.path.startsWith('/api/push')) return true;
    return false;
  }
});

/**
 * Rate limiter pour l'authentification admin
 * 5 tentatives par 15 minutes par IP (100 en dev)
 * Avec escalade: blocage plus long après plusieurs échecs
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV !== 'production' ? 100 : 5,
  message: {
    success: false,
    error: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.',
    code: 'LOGIN_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getClientIdentifier,
  handler: (req, res, next, options) => {
    const clientId = getClientIdentifier(req);
    const username = req.body?.username || 'unknown';
    const key = `${clientId}:${username}`;

    // Tracker les tentatives
    const attempts = loginAttempts.get(key) || { count: 0, blockedUntil: 0 };
    attempts.count++;
    attempts.lastAttempt = Date.now();

    // Escalade: blocage plus long après plusieurs échecs
    if (attempts.count >= 20) {
      // Après 20 tentatives: blocage 24h
      attempts.blockedUntil = Date.now() + 24 * 3600000;
      console.warn(`🚨 ALERTE SÉCURITÉ: ${clientId} bloqué 24h après ${attempts.count} tentatives`);
    } else if (attempts.count >= 10) {
      // Après 10 tentatives: blocage 1h
      attempts.blockedUntil = Date.now() + 3600000;
      console.warn(`⚠️ ${clientId} bloqué 1h après ${attempts.count} tentatives`);
    }

    loginAttempts.set(key, attempts);

    res.status(429).json(options.message);
  }
});

/**
 * Middleware pour vérifier le blocage prolongé
 */
const checkLoginBlock = (req, res, next) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || 'unknown';
  const key = `${clientId}:${username}`;

  const attempts = loginAttempts.get(key);
  if (attempts && attempts.blockedUntil > Date.now()) {
    const remainingMs = attempts.blockedUntil - Date.now();
    const remainingMin = Math.ceil(remainingMs / 60000);

    return res.status(429).json({
      success: false,
      error: `Compte temporairement bloqué. Réessayez dans ${remainingMin} minutes.`,
      code: 'ACCOUNT_BLOCKED',
      retryAfter: Math.ceil(remainingMs / 1000)
    });
  }

  next();
};

/**
 * Réinitialiser les tentatives après login réussi
 */
const resetLoginAttempts = (req) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || 'unknown';
  const key = `${clientId}:${username}`;
  loginAttempts.delete(key);
};

/**
 * Rate limiter pour la validation de licences
 * 20 requêtes par minute par clé de licence
 */
const licenseLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  message: {
    success: false,
    error: 'Trop de validations de licence. Réessayez dans une minute.',
    code: 'LICENSE_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Utiliser la clé de licence comme identifiant si disponible
    return req.headers['x-license-key'] || getClientIdentifier(req);
  }
});

/**
 * Rate limiter pour la synchronisation
 * 120 requêtes par minute par restaurant
 * Augmenté pour supporter les syncs fréquents des apps mobiles
 */
const syncLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120,
  message: {
    success: false,
    error: 'Trop de synchronisations. Réessayez dans une minute.',
    code: 'SYNC_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Utiliser restaurant ID ou license key comme identifiant
    return req.headers['x-restaurant-id'] || req.headers['x-license-key'] || getClientIdentifier(req);
  }
});

/**
 * Rate limiter strict pour les opérations sensibles
 * 10 requêtes par minute
 */
const sensitiveLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: {
    success: false,
    error: 'Trop de requêtes sur cette ressource sensible.',
    code: 'SENSITIVE_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getClientIdentifier
});

/**
 * Rate limiter pour les webhooks
 * 10 requêtes par minute (protection contre replay attacks)
 */
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: {
    success: false,
    error: 'Trop de webhooks reçus.',
    code: 'WEBHOOK_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getClientIdentifier
});

module.exports = {
  generalLimiter,
  loginLimiter,
  checkLoginBlock,
  resetLoginAttempts,
  licenseLimiter,
  syncLimiter,
  sensitiveLimiter,
  webhookLimiter,
  getClientIdentifier
};
