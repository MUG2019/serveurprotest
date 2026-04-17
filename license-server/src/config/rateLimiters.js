/**
 * Configuration des Rate Limiters pour le License Server
 * Protection contre les attaques par force brute et DoS
 *
 * IMPORTANT: Le login limiter ne bloque QUE les tentatives échouées,
 * pas les connexions réussies. Cela permet à plusieurs utilisateurs
 * d'un même restaurant (même IP) de se connecter sans problème.
 */

const rateLimit = require('express-rate-limit');

// Store des tentatives de login ÉCHOUÉES par IP+username
const failedLoginAttempts = new Map();

// Nettoyer les anciennes entrées toutes les heures
setInterval(() => {
  const oneHourAgo = Date.now() - 3600000;
  for (const [key, data] of failedLoginAttempts.entries()) {
    if (data.lastAttempt < oneHourAgo) {
      failedLoginAttempts.delete(key);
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
 * 500 requêtes par minute par IP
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
    if (process.env.NODE_ENV !== 'production') return true;
    if (req.path === '/health') return true;
    if (req.path.startsWith('/api/sync') || req.path.startsWith('/api/pull') || req.path.startsWith('/api/push')) return true;
    return false;
  }
});

/**
 * Configuration des limites d'échecs de connexion
 */
const LOGIN_LIMITS = {
  maxFailedAttempts: 10,        // Nombre max d'échecs avant blocage
  blockDuration: 15 * 60 * 1000, // Durée du blocage: 15 minutes
  escalation: {
    20: 60 * 60 * 1000,          // Après 20 échecs: blocage 1h
    50: 24 * 60 * 60 * 1000      // Après 50 échecs: blocage 24h
  }
};

/**
 * Middleware pour vérifier si l'utilisateur est bloqué AVANT le login
 * Vérifie uniquement - ne compte pas comme tentative
 */
const checkLoginBlock = (req, res, next) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || req.body?.email || 'unknown';
  const key = `${clientId}:${username}`;

  const attempts = failedLoginAttempts.get(key);

  if (attempts && attempts.blockedUntil > Date.now()) {
    const remainingMs = attempts.blockedUntil - Date.now();
    const remainingMin = Math.ceil(remainingMs / 60000);

    console.log(`[RateLimit] Utilisateur bloqué: ${username} depuis ${clientId}, ${remainingMin} min restantes`);

    return res.status(429).json({
      success: false,
      error: `Trop de tentatives échouées. Réessayez dans ${remainingMin} minutes.`,
      code: 'LOGIN_BLOCKED',
      retryAfter: Math.ceil(remainingMs / 1000)
    });
  }

  next();
};

/**
 * Enregistrer une tentative de login ÉCHOUÉE
 * Appelé UNIQUEMENT quand le mot de passe est incorrect
 */
const recordFailedLogin = (req) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || req.body?.email || 'unknown';
  const key = `${clientId}:${username}`;

  const attempts = failedLoginAttempts.get(key) || {
    count: 0,
    blockedUntil: 0,
    lastAttempt: 0
  };

  attempts.count++;
  attempts.lastAttempt = Date.now();

  // Déterminer la durée du blocage selon le nombre d'échecs
  if (attempts.count >= LOGIN_LIMITS.maxFailedAttempts) {
    let blockDuration = LOGIN_LIMITS.blockDuration;

    // Escalade progressive
    for (const [threshold, duration] of Object.entries(LOGIN_LIMITS.escalation)) {
      if (attempts.count >= parseInt(threshold)) {
        blockDuration = duration;
      }
    }

    attempts.blockedUntil = Date.now() + blockDuration;

    const blockMinutes = Math.ceil(blockDuration / 60000);
    console.warn(`[RateLimit] ${username} bloqué ${blockMinutes} min après ${attempts.count} échecs depuis ${clientId}`);
  }

  failedLoginAttempts.set(key, attempts);

  return {
    attemptsLeft: Math.max(0, LOGIN_LIMITS.maxFailedAttempts - attempts.count),
    isBlocked: attempts.blockedUntil > Date.now()
  };
};

/**
 * Réinitialiser les tentatives après login RÉUSSI
 * Appelé quand le mot de passe est correct
 */
const resetLoginAttempts = (req) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || req.body?.email || 'unknown';
  const key = `${clientId}:${username}`;

  if (failedLoginAttempts.has(key)) {
    console.log(`[RateLimit] Reset des tentatives pour ${username} depuis ${clientId}`);
    failedLoginAttempts.delete(key);
  }
};

/**
 * Obtenir le nombre de tentatives restantes
 */
const getRemainingAttempts = (req) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || req.body?.email || 'unknown';
  const key = `${clientId}:${username}`;

  const attempts = failedLoginAttempts.get(key);
  if (!attempts) return LOGIN_LIMITS.maxFailedAttempts;

  return Math.max(0, LOGIN_LIMITS.maxFailedAttempts - attempts.count);
};

/**
 * Rate limiter "léger" pour login - permet beaucoup plus de requêtes
 * Car le vrai blocage se fait via checkLoginBlock + recordFailedLogin
 * Ceci protège juste contre le flood massif
 */
const loginLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV !== 'production' ? 1000 : 200, // 200 requêtes/min par IP
  message: {
    success: false,
    error: 'Trop de requêtes. Veuillez patienter.',
    code: 'REQUEST_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getClientIdentifier
});

/**
 * Rate limiter pour la validation de licences
 */
const licenseLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 50,
  message: {
    success: false,
    error: 'Trop de validations de licence. Réessayez dans une minute.',
    code: 'LICENSE_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.headers['x-license-key'] || getClientIdentifier(req);
  }
});

/**
 * Rate limiter pour la synchronisation
 * 200 requêtes par minute par restaurant
 */
const syncLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  message: {
    success: false,
    error: 'Trop de synchronisations. Réessayez dans une minute.',
    code: 'SYNC_RATE_LIMIT'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.headers['x-restaurant-id'] || req.headers['x-license-key'] || getClientIdentifier(req);
  }
});

/**
 * Rate limiter strict pour les opérations sensibles
 */
const sensitiveLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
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
 */
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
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
  recordFailedLogin,
  resetLoginAttempts,
  getRemainingAttempts,
  licenseLimiter,
  syncLimiter,
  sensitiveLimiter,
  webhookLimiter,
  getClientIdentifier,
  LOGIN_LIMITS
};
