/**
 * Configuration des Rate Limiters avec support Redis
 * - En production: Redis pour la persistance et le scaling multi-instance
 * - En développement: fallback mémoire
 */

const rateLimit = require('express-rate-limit');
const { logger } = require('./logger');

// Variables pour Redis (lazy loading)
let RedisStore;
let redisClient;
let useRedis = false;

/**
 * Initialise la connexion Redis si disponible
 */
const initRedis = async () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const redisUrl = process.env.REDIS_URL;

  if (!redisUrl) {
    if (isProduction) {
      logger.warn('REDIS_URL non configuré - Rate limiting en mémoire (non recommandé en production)');
    } else {
      logger.info('Rate limiting en mémoire (mode développement)');
    }
    return false;
  }

  try {
    // Import dynamique pour éviter les erreurs si non installé
    const { createClient } = require('redis');
    const { RedisStore: RateLimitRedisStore } = require('rate-limit-redis');

    redisClient = createClient({ url: redisUrl });

    redisClient.on('error', (err) => {
      logger.error('Erreur Redis:', { error: err.message });
    });

    redisClient.on('connect', () => {
      logger.info('Connecté à Redis pour le rate limiting');
    });

    await redisClient.connect();

    RedisStore = RateLimitRedisStore;
    useRedis = true;

    return true;
  } catch (error) {
    logger.warn(`Redis non disponible: ${error.message} - Utilisation du store mémoire`);
    return false;
  }
};

/**
 * Crée un store Redis ou mémoire selon la disponibilité
 */
const createStore = (prefix) => {
  if (useRedis && RedisStore && redisClient) {
    return new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
      prefix: `rl:${prefix}:`
    });
  }
  return undefined; // Utilise le store mémoire par défaut
};

// Store en mémoire pour le tracking des tentatives de login (backup)
const loginAttempts = new Map();

// Nettoyer les anciennes entrées toutes les heures
setInterval(() => {
  const now = Date.now();
  for (const [key, data] of loginAttempts.entries()) {
    if (now - data.lastAttempt > 3600000) {
      loginAttempts.delete(key);
    }
  }
}, 3600000);

/**
 * Obtient l'identifiant unique du client (IP)
 */
const getClientIdentifier = (req) => {
  // Priorité: X-Forwarded-For (derrière proxy), puis IP directe
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
};

// Configuration commune
const commonConfig = {
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getClientIdentifier
};

/**
 * Rate limiter général - 60 requêtes par minute par IP
 */
const createGeneralLimiter = () => rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 60,
  store: createStore('general'),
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
 * Rate limiter strict pour le login - Protection anti-brute force
 */
const createLoginLimiter = () => rateLimit({
  ...commonConfig,
  windowMs: 15 * 60 * 1000,
  max: 5,
  store: createStore('login'),
  message: {
    success: false,
    error: 'Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.',
    code: 'LOGIN_RATE_LIMIT',
    retryAfter: 900
  },
  skipSuccessfulRequests: false,
  handler: (req, res, next, options) => {
    const clientId = getClientIdentifier(req);
    const username = req.body?.username || 'unknown';
    const key = `${clientId}:${username}`;

    const attempts = loginAttempts.get(key) || { count: 0, lastAttempt: 0, blocked: false };
    attempts.count++;
    attempts.lastAttempt = Date.now();

    let blockDuration = 15 * 60 * 1000;
    if (attempts.count > 10) {
      blockDuration = 60 * 60 * 1000;
      logger.security('LOGIN_BLOCK_1H', { clientId, username, attempts: attempts.count });
    }
    if (attempts.count > 20) {
      blockDuration = 24 * 60 * 60 * 1000;
      logger.security('LOGIN_BLOCK_24H', { clientId, username, attempts: attempts.count });
    }

    loginAttempts.set(key, attempts);

    logger.security('LOGIN_RATE_LIMIT', { clientId, username, attempts: attempts.count });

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
const createSensitiveLimiter = () => rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 20,
  store: createStore('sensitive'),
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
const createPublicApiLimiter = () => rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 100,
  store: createStore('public'),
  message: {
    success: false,
    error: 'Trop de requêtes. Veuillez patienter.',
    code: 'PUBLIC_RATE_LIMIT'
  }
});

/**
 * Rate limiter pour les endpoints d'administration
 */
const createAdminLimiter = () => rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 30,
  store: createStore('admin'),
  message: {
    success: false,
    error: 'Trop de requêtes administratives.',
    code: 'ADMIN_RATE_LIMIT'
  }
});

/**
 * Rate limiter pour les webhooks
 */
const createWebhookLimiter = () => rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 10,
  store: createStore('webhook'),
  message: {
    success: false,
    error: 'Trop de webhooks.',
    code: 'WEBHOOK_RATE_LIMIT'
  }
});

/**
 * Rate limiter pour les exports de données
 */
const createExportLimiter = () => rateLimit({
  ...commonConfig,
  windowMs: 60 * 1000,
  max: 5,
  store: createStore('export'),
  message: {
    success: false,
    error: 'Trop de demandes d\'export. Veuillez patienter.',
    code: 'EXPORT_RATE_LIMIT'
  }
});

/**
 * Réinitialise les tentatives de login pour un utilisateur (après succès)
 */
const resetLoginAttempts = (req) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || 'unknown';
  const key = `${clientId}:${username}`;
  loginAttempts.delete(key);

  logger.debug('Login attempts reset', { clientId, username });
};

/**
 * Vérifie si un client est bloqué
 */
const isClientBlocked = (req) => {
  const clientId = getClientIdentifier(req);
  const username = req.body?.username || 'unknown';
  const key = `${clientId}:${username}`;
  const attempts = loginAttempts.get(key);

  if (!attempts) return false;

  const now = Date.now();
  let blockDuration = 15 * 60 * 1000;

  if (attempts.count > 10) blockDuration = 60 * 60 * 1000;
  if (attempts.count > 20) blockDuration = 24 * 60 * 60 * 1000;

  return (now - attempts.lastAttempt) < blockDuration;
};

// Cache des limiters (créés à l'initialisation)
let limiters = null;

/**
 * Initialise tous les rate limiters
 */
const initRateLimiters = async () => {
  await initRedis();

  limiters = {
    generalLimiter: createGeneralLimiter(),
    loginLimiter: createLoginLimiter(),
    sensitiveLimiter: createSensitiveLimiter(),
    publicApiLimiter: createPublicApiLimiter(),
    adminLimiter: createAdminLimiter(),
    webhookLimiter: createWebhookLimiter(),
    exportLimiter: createExportLimiter()
  };

  logger.info(`Rate limiters initialisés (store: ${useRedis ? 'Redis' : 'mémoire'})`);

  return limiters;
};

/**
 * Récupère les limiters (crée si nécessaire)
 */
const getRateLimiters = () => {
  if (!limiters) {
    // Fallback synchrone si non initialisé
    limiters = {
      generalLimiter: createGeneralLimiter(),
      loginLimiter: createLoginLimiter(),
      sensitiveLimiter: createSensitiveLimiter(),
      publicApiLimiter: createPublicApiLimiter(),
      adminLimiter: createAdminLimiter(),
      webhookLimiter: createWebhookLimiter(),
      exportLimiter: createExportLimiter()
    };
  }
  return limiters;
};

module.exports = {
  initRateLimiters,
  getRateLimiters,
  resetLoginAttempts,
  isClientBlocked,
  getClientIdentifier,
  // Export direct pour compatibilité
  get generalLimiter() { return getRateLimiters().generalLimiter; },
  get loginLimiter() { return getRateLimiters().loginLimiter; },
  get sensitiveLimiter() { return getRateLimiters().sensitiveLimiter; },
  get publicApiLimiter() { return getRateLimiters().publicApiLimiter; },
  get adminLimiter() { return getRateLimiters().adminLimiter; },
  get webhookLimiter() { return getRateLimiters().webhookLimiter; },
  get exportLimiter() { return getRateLimiters().exportLimiter; }
};
