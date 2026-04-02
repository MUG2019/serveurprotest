/**
 * Serveur Node.js pour le système de commandes restaurant
 * Version sécurisée pour la production
 */

require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const path = require('path');

// Configuration de sécurité
const { corsConfig, socketConfig, payloadLimits, environment } = require('./src/config/security');
const { validateAllSecrets, secrets } = require('./src/config/secrets');
const { logger, httpLogger } = require('./src/config/logger');

// Services
const DatabaseService = require('./src/services/databaseService');
const SyncService = require('./src/services/syncService');
const SocketService = require('./src/services/socketService');
const BackupService = require('./src/services/backupService');
const HealthService = require('./src/services/healthService');

// Middleware et configuration
const authMiddleware = require('./src/middleware/auth');
const rateLimiters = require('./src/config/rateLimiters');
const swaggerSpec = require('./src/config/swagger');
const swaggerUi = require('swagger-ui-express');

// Routes
const setupRoutes = require('./src/routes/index');
const { createMultiRestaurantMiddleware } = require('./src/middleware/multiRestaurant');

// Configuration
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DB_PATH = process.env.DB_PATH || './database.sqlite';
const isProduction = process.env.NODE_ENV === 'production';

// Validation de la configuration de sécurité
validateAllSecrets();

// Validation supplémentaire en production
if (isProduction) {
  const configErrors = environment.validateProductionConfig();
  if (configErrors.length > 0) {
    logger.error('Erreurs de configuration production', { errors: configErrors });
    process.exit(1);
  }
}

// Initialisation Express
const app = express();
const server = http.createServer(app);

// Initialisation Socket.io avec configuration sécurisée
const io = new Server(server, socketConfig.getSocketOptions());

// Initialisation de la base de données
const db = new DatabaseService(DB_PATH);
db.initializeTables();
logger.info('Base de données initialisée');

// Initialisation du service de révocation de tokens (persistant)
const { initTokenRevocation } = require('./src/middleware/auth');
initTokenRevocation(db.db);
logger.info('Service de révocation de tokens initialisé');

// Initialisation du service de synchronisation (si licence configurée)
const syncService = new SyncService(db);
const licenseKey = db.getConfig('license_key');
if (licenseKey) {
  syncService.start();
}

// Initialisation du service de backup automatique
const backupService = new BackupService(db, {
  backupDir: process.env.BACKUP_DIR || './backups',
  maxBackups: parseInt(process.env.BACKUP_MAX_FILES) || 7,
  autoBackupInterval: parseInt(process.env.BACKUP_INTERVAL) || 6 * 60 * 60 * 1000,
  enableAutoBackup: process.env.BACKUP_ENABLED !== 'false'
});
backupService.startAutoBackup();

// Initialisation du service de monitoring
const healthService = new HealthService(db);

// ===========================================
// MIDDLEWARE DE SECURITE
// ===========================================

// Trust proxy pour récupérer la vraie IP derrière un reverse proxy
if (isProduction) {
  app.set('trust proxy', 1);
}

// Headers de sécurité personnalisés
app.use((req, res, next) => {
  // Empêcher le MIME sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Protection XSS
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Empêcher le clickjacking
  res.setHeader('X-Frame-Options', 'DENY');

  // Politique de référent stricte
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Permissions policy
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  // HSTS en production
  if (isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
});

// CORS sécurisé
app.use(cors(corsConfig.getCorsOptions()));

// Compression
app.use(compression());

// Parser JSON avec limite de taille
app.use(express.json({ limit: payloadLimits.json }));
app.use(express.urlencoded({ extended: true, limit: payloadLimits.urlencoded }));

// Cookie parser pour les refresh tokens httpOnly
app.use(cookieParser(secrets.cookieSecret));

// Logging HTTP
app.use(httpLogger());

// Middleware de tracking des métriques
app.use(healthService.requestTracker());

// Servir les fichiers statiques
app.use(express.static(path.join(__dirname, 'public')));

// ===========================================
// DOCUMENTATION API (désactivée en production si souhaité)
// ===========================================
if (!isProduction || process.env.ENABLE_API_DOCS === 'true') {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'Restaurant Orders API'
  }));

  app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });
}

// ===========================================
// ROUTES
// ===========================================

// Routes de santé et monitoring
healthService.setupRoutes(app);

// ===========================================
// MIDDLEWARE MULTI-RESTAURANT
// Redirige /api/r/:restaurantId/* vers /api/*
// ===========================================
app.use((req, res, next) => {
  // Vérifier si l'URL commence par /api/r/:restaurantId
  const match = req.url.match(/^\/api\/r\/([^\/]+)(\/.*)?$/);
  if (match) {
    // Extraire le restaurantId et le reste du chemin
    req.restaurantId = match[1];
    const remainingPath = match[2] || '';

    // Réécrire l'URL vers /api/...
    req.url = '/api' + remainingPath;

    // Log pour debug (peut être retiré en production)
    if (!isProduction) {
      console.log(`Multi-restaurant: ${match[0]} -> ${req.url} (restaurant: ${req.restaurantId})`);
    }
  }
  next();
});

// Configuration des routes API
setupRoutes(app, db, io, {
  auth: authMiddleware,
  rateLimiters
}, {
  syncService
});

// ===========================================
// WEBSOCKET
// ===========================================

// WebSocket - Initialisation du SocketService
const socketService = new SocketService(io, db);
socketService.setupSocketHandlers();
logger.info('WebSocket service initialisé');

// ===========================================
// WEB ADMIN PORTAL (SPA)
// ===========================================

// Serve portal SPA for all /portal/* routes
app.get('/portal/*', (req, res) => {
  const portalIndexPath = path.join(__dirname, 'public', 'portal', 'index.html');
  res.sendFile(portalIndexPath);
});

app.get('/portal', (req, res) => {
  res.redirect('/portal/');
});

// ===========================================
// GESTION DES ERREURS
// ===========================================

// Gestion des erreurs 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route non trouvée',
    code: 'NOT_FOUND'
  });
});

// Gestion des erreurs globales
app.use((err, req, res, next) => {
  // Ne pas exposer les détails d'erreur en production
  const errorResponse = {
    success: false,
    error: isProduction ? 'Erreur serveur interne' : err.message,
    code: 'INTERNAL_ERROR'
  };

  // Log l'erreur complète côté serveur
  console.error('Erreur serveur:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    ip: req.ip,
    timestamp: new Date().toISOString()
  });

  res.status(err.status || 500).json(errorResponse);
});

// ===========================================
// DEMARRAGE DU SERVEUR
// ===========================================

server.listen(PORT, HOST, () => {
  logger.info('Serveur démarré', {
    mode: isProduction ? 'PRODUCTION' : 'DÉVELOPPEMENT',
    http: `http://${HOST}:${PORT}`,
    websocket: `ws://${HOST}:${PORT}`,
    database: DB_PATH
  });

  if (!isProduction) {
    console.log('');
    console.log('========================================');
    console.log('   SERVEUR RESTAURANT - DÉVELOPPEMENT');
    console.log('========================================');
    console.log(`   HTTP:      http://${HOST}:${PORT}`);
    console.log(`   WebSocket: ws://${HOST}:${PORT}`);
    console.log(`   Health:    http://localhost:${PORT}/health`);
    console.log(`   Metrics:   http://localhost:${PORT}/metrics`);
    if (process.env.ENABLE_API_DOCS !== 'false') {
      console.log(`   API Docs:  http://localhost:${PORT}/api-docs`);
    }
    console.log('========================================');
    console.log('');
  }

  if (licenseKey) {
    const restaurantName = db.getConfig('restaurant_name') || 'Non configuré';
    const plan = db.getConfig('plan') || 'basic';
    logger.info('Licence activée', { restaurant: restaurantName, plan });
  } else {
    logger.info('Serveur non activé - POST /api/license/activate pour activer');
  }
});

// ===========================================
// ARRET GRACIEUX
// ===========================================

const shutdown = (signal) => {
  logger.info(`Signal ${signal} reçu - Arrêt en cours...`);

  // Fermer les nouvelles connexions
  server.close(() => {
    logger.info('Serveur HTTP fermé');

    // Arrêter le backup automatique
    backupService.stopAutoBackup();
    logger.info('Service de backup arrêté');

    // Arrêter la synchronisation
    syncService.stop();
    logger.info('Service de synchronisation arrêté');

    // Fermer la base de données
    db.close();
    logger.info('Base de données fermée');

    logger.info('Arrêt terminé');
    process.exit(0);
  });

  // Forcer l'arrêt après 10 secondes
  setTimeout(() => {
    logger.error('Arrêt forcé après timeout');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Gestion des erreurs non catchées
process.on('uncaughtException', (err) => {
  logger.error('Exception non catchée', { error: err.message, stack: err.stack });
  if (isProduction) {
    shutdown('uncaughtException');
  }
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Promise non gérée', { reason: String(reason) });
});

module.exports = { app, server, io, db, syncService };
