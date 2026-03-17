/**
 * Configuration de sécurité pour la production
 * Ce fichier centralise toutes les configurations de sécurité
 */

const crypto = require('crypto');

// Générer un secret JWT sécurisé si non défini
const generateSecureSecret = () => {
  return crypto.randomBytes(64).toString('hex');
};

// Configuration CORS
const corsConfig = {
  // Origines autorisées (configurable via env)
  getAllowedOrigins: () => {
    const origins = process.env.ALLOWED_ORIGINS;
    if (origins) {
      return origins.split(',').map(o => o.trim());
    }
    // En développement, autoriser localhost
    if (process.env.NODE_ENV !== 'production') {
      return ['http://localhost:3000', 'http://localhost:8080', 'http://localhost:5173', 'http://127.0.0.1:3000'];
    }
    // En production, rejeter si non configuré
    return [];
  },

  // Configuration CORS complète
  getCorsOptions: () => ({
    origin: (origin, callback) => {
      const allowedOrigins = corsConfig.getAllowedOrigins();

      // Autoriser les requêtes sans origine (applications mobiles, Postman, etc.)
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.length === 0) {
        // En production sans config, bloquer les requêtes cross-origin
        console.warn(`⚠️ CORS: Origine bloquée (non configurée): ${origin}`);
        return callback(new Error('CORS non autorisé'), false);
      }

      if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }

      console.warn(`⚠️ CORS: Origine bloquée: ${origin}`);
      return callback(new Error('CORS non autorisé'), false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token'],
    exposedHeaders: ['X-Total-Count', 'X-Page-Count'],
    credentials: true,
    maxAge: 86400, // 24 heures
    optionsSuccessStatus: 200
  })
};

// Configuration Socket.io sécurisée
const socketConfig = {
  getSocketOptions: () => ({
    cors: {
      origin: corsConfig.getAllowedOrigins().length > 0
        ? corsConfig.getAllowedOrigins()
        : (process.env.NODE_ENV !== 'production' ? '*' : false),
      methods: ['GET', 'POST'],
      credentials: true
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000,
    connectTimeout: 45000,
    // Limiter la taille des messages
    maxHttpBufferSize: 1e6, // 1MB max
  })
};

// Configuration JWT
const jwtConfig = {
  getSecret: () => {
    const secret = process.env.JWT_SECRET;

    // En production, exiger un secret configuré
    if (process.env.NODE_ENV === 'production') {
      if (!secret || secret === 'CHANGE_THIS_TO_A_SECURE_RANDOM_STRING_IN_PRODUCTION') {
        console.error('❌ ERREUR CRITIQUE: JWT_SECRET non configuré en production!');
        console.error('   Générez un secret avec: node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
        process.exit(1);
      }
    }

    return secret || 'dev-secret-not-for-production';
  },

  getOptions: () => ({
    expiresIn: process.env.JWT_EXPIRES_IN || '24h', // Réduit de 7j à 24h
    algorithm: 'HS256'
  }),

  getRefreshOptions: () => ({
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    algorithm: 'HS256'
  })
};

// Configuration des headers de sécurité
const securityHeaders = {
  getHelmetConfig: () => ({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"], // Pour Swagger UI
        scriptSrc: ["'self'", "'unsafe-inline'"], // Pour Swagger UI
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'wss:', 'ws:'],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false, // Désactiver pour Socket.io
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: {
      maxAge: 31536000, // 1 an
      includeSubDomains: true,
      preload: true
    },
    noSniff: true,
    xssFilter: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  })
};

// Configuration des mots de passe
const passwordConfig = {
  minLength: 8,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: false, // Optionnel
  saltRounds: 12, // Augmenté de 10 à 12

  validate: (password) => {
    const errors = [];

    if (!password || typeof password !== 'string') {
      errors.push('Le mot de passe est requis');
      return { valid: false, errors };
    }

    if (password.length < passwordConfig.minLength) {
      errors.push(`Le mot de passe doit contenir au moins ${passwordConfig.minLength} caractères`);
    }

    if (password.length > passwordConfig.maxLength) {
      errors.push(`Le mot de passe ne peut pas dépasser ${passwordConfig.maxLength} caractères`);
    }

    if (passwordConfig.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Le mot de passe doit contenir au moins une majuscule');
    }

    if (passwordConfig.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Le mot de passe doit contenir au moins une minuscule');
    }

    if (passwordConfig.requireNumbers && !/[0-9]/.test(password)) {
      errors.push('Le mot de passe doit contenir au moins un chiffre');
    }

    if (passwordConfig.requireSpecialChars && !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      errors.push('Le mot de passe doit contenir au moins un caractère spécial');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
};

// Configuration des limites de payload
const payloadLimits = {
  json: '1mb', // Limite JSON à 1MB (réduit de 50MB)
  urlencoded: '1mb',
  raw: '5mb' // Pour les fichiers
};

// Configuration de l'environnement
const environment = {
  isProduction: () => process.env.NODE_ENV === 'production',
  isDevelopment: () => process.env.NODE_ENV !== 'production',

  validateProductionConfig: () => {
    const errors = [];

    if (process.env.NODE_ENV === 'production') {
      // Vérifier JWT_SECRET
      if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'CHANGE_THIS_TO_A_SECURE_RANDOM_STRING_IN_PRODUCTION') {
        errors.push('JWT_SECRET doit être configuré en production');
      }

      // Vérifier ALLOWED_ORIGINS
      if (!process.env.ALLOWED_ORIGINS) {
        console.warn('⚠️ ALLOWED_ORIGINS non configuré - CORS restrictif activé');
      }

      // Vérifier la connexion HTTPS au license server
      if (process.env.LICENSE_SERVER_URL && process.env.LICENSE_SERVER_URL.startsWith('http://')) {
        console.warn('⚠️ LICENSE_SERVER_URL utilise HTTP - HTTPS recommandé en production');
      }
    }

    return errors;
  }
};

module.exports = {
  corsConfig,
  socketConfig,
  jwtConfig,
  securityHeaders,
  passwordConfig,
  payloadLimits,
  environment,
  generateSecureSecret
};
