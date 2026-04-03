/**
 * Configuration avancée des rate limiters pour la production
 */

const rateLimit = require('express-rate-limit');

// Store en mémoire pour le tracking des tentatives de login échouées
const loginAttempts = new Map();

// Nettoyer les anciennes entrées toutes les heures
setInterval(() => {
  const now = Date.now();
  for (const [key, data] of loginAttempts.entries()) {
    if (now - data.lastAttempt > 3600000) { // 1 heure
      loginAttempts.delete(key);
    }
  }
}, 3600000);

/**
 * Obtient l'identifiant unique du client (IP)
 * Pour usage interne (login tracking), pas pour rate-limit
 */
const getClientIdentifier = (req) => {
  return req.ip || 'unknown';
};

// Configuration commune
const commonConfig = {
  standardHeaders: true,
  legacyHeaders: false,
};

/**
 * Rate limiter général - 60 requêtes par minute par IP
 */
const generalLimiter = rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 60,
  message: {
    success: false,
    error: 'Trop de requêtes. Veuillez patienter.',
    code: 'RATE_LIMIT_EXCEEDED',
    retryAfter: 60
  },
  skip: (req) => {
    return req.path === '/health' || req.path === '/api/health';
  }
});

/**
 * Rate limiter pour le login - Protection anti-brute force
 * Permet plusieurs utilisateurs du même restaurant (même IP) de se connecter
 */
const loginLimiter = rateLimit({
  ...commonConfig,
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: {
    success: false,
    error: 'Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.',
    code: 'LOGIN_RATE_LIMIT',
    retryAfter: 900
  },
  skipSuccessfulRequests: true,
  handler: (req, res, next, options) => {
    const clientId = getClientIdentifier(req);

    const attempts = loginAttempts.get(clientId) || { count: 0, lastAttempt: 0, blocked: false };
    attempts.count++;
    attempts.lastAttempt = Date.now();

    let blockDuration = 15 * 60 * 1000;
    if (attempts.count > 10) {
      blockDuration = 60 * 60 * 1000;
    }
    if (attempts.count > 20) {
      blockDuration = 24 * 60 * 60 * 1000;
    }

    loginAttempts.set(clientId, attempts);

    console.warn(`⚠️ Rate limit login atteint pour ${clientId} (tentatives: ${attempts.count})`);

    res.status(429).json({
      success: false,
      error: `Trop de tentatives de connexion. Compte temporairement bloqué.`,
      code: 'LOGIN_RATE_LIMIT',
      retryAfter: Math.ceil(blockDuration / 1000),
      attempts: attempts.count
    });
  }
});

/**
 * Rate limiter pour les opérations sensibles
 */
const sensitiveLimiter = rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 20,
  message: {
    success: false,
    error: 'Trop d\'opérations sensibles. Veuillez patienter.',
    code: 'SENSITIVE_RATE_LIMIT',
    retryAfter: 60
  }
});

/**
 * Rate limiter pour les API publiques
 */
const publicApiLimiter = rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 100,
  message: {
    success: false,
    error: 'Trop de requêtes. Veuillez patienter.',
    code: 'PUBLIC_RATE_LIMIT'
  }
});

/**
 * Rate limiter pour les endpoints d'administration
 */
const adminLimiter = rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 30,
  message: {
    success: false,
    error: 'Trop de requêtes administratives.',
    code: 'ADMIN_RATE_LIMIT'
  }
});

/**
 * Rate limiter pour les webhooks
 */
const webhookLimiter = rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 10,
  message: {
    success: false,
    error: 'Trop de webhooks.',
    code: 'WEBHOOK_RATE_LIMIT'
  }
});

/**
 * Rate limiter pour les exports de données
 */
const exportLimiter = rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 5,
  message: {
    success: false,
    error: 'Trop de demandes d\'export. Veuillez patienter.',
    code: 'EXPORT_RATE_LIMIT'
  }
});

/**
 * Réinitialise les tentatives de login pour un utilisateur
 */
const resetLoginAttempts = (req) => {
  const clientId = getClientIdentifier(req);
  loginAttempts.delete(clientId);
};

/**
 * Vérifie si un client est bloqué
 */
const isClientBlocked = (req) => {
  const clientId = getClientIdentifier(req);
  const attempts = loginAttempts.get(clientId);

  if (!attempts) return false;

  const now = Date.now();
  let blockDuration = 15 * 60 * 1000;

  if (attempts.count > 10) blockDuration = 60 * 60 * 1000;
  if (attempts.count > 20) blockDuration = 24 * 60 * 60 * 1000;

  return (now - attempts.lastAttempt) < blockDuration;
};

module.exports = {
  generalLimiter,
  loginLimiter,
  sensitiveLimiter,
  publicApiLimiter,
  adminLimiter,
  webhookLimiter,
  exportLimiter,
  resetLoginAttempts,
  isClientBlocked,
  getClientIdentifier
};
