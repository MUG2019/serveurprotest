/**
 * Serveur Node.js pour le système de commandes restaurant
 * Gère les connexions WebSocket et l'API REST
 */

require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const path = require('path');

// Services
const DatabaseService = require('./src/services/databaseService');
const SyncService = require('./src/services/syncService');
const SocketService = require('./src/services/socketService');

// Middleware et configuration
const authMiddleware = require('./src/middleware/auth');
const rateLimiters = require('./src/config/rateLimiters');
const swaggerSpec = require('./src/config/swagger');
const swaggerUi = require('swagger-ui-express');

// Routes
const setupRoutes = require('./src/routes/index');

// Configuration
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DB_PATH = process.env.DB_PATH || './database.sqlite';

// Initialisation Express
const app = express();
const server = http.createServer(app);

// Initialisation Socket.io
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
  connectTimeout: 45000,
});

// Initialisation de la base de données
const db = new DatabaseService(DB_PATH);

// Initialisation du service de synchronisation (si licence configurée)
const syncService = new SyncService(db);
const licenseKey = db.getConfig('license_key');
if (licenseKey) {
  syncService.start();
}

// Middleware globaux
app.use(cors());
app.use(compression());
app.use(express.json());
app.use(morgan('dev'));

// Servir les fichiers statiques
app.use(express.static(path.join(__dirname, 'public')));

// Documentation API
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Restaurant Orders API'
}));

app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Route de santé
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    uptime: process.uptime()
  });
});

// Configuration des routes API
setupRoutes(app, db, io, {
  auth: authMiddleware,
  rateLimiters
}, {
  syncService
});

// WebSocket - Initialisation du SocketService
const socketService = new SocketService(io, db);
socketService.setupSocketHandlers();
console.log('✅ SocketService initialisé');

// Gestion des erreurs 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route non trouvée',
    path: req.path
  });
});

// Gestion des erreurs globales
app.use((err, req, res, next) => {
  console.error('Erreur serveur:', err);
  res.status(500).json({
    success: false,
    error: 'Erreur serveur interne'
  });
});

// Démarrage du serveur
server.listen(PORT, HOST, () => {
  console.log('');
  console.log('🍽️  ========================================');
  console.log('   SERVEUR RESTAURANT ORDERS');
  console.log('   ========================================');
  console.log('');
  console.log(`   🌐 Serveur HTTP:  http://${HOST}:${PORT}`);
  console.log(`   🔌 WebSocket:     ws://${HOST}:${PORT}`);
  console.log(`   💾 Base données:  ${DB_PATH}`);
  console.log(`   📚 API Docs:      http://localhost:${PORT}/api-docs`);
  console.log('');

  if (licenseKey) {
    const restaurantName = db.getConfig('restaurant_name') || 'Non configuré';
    const plan = db.getConfig('plan') || 'basic';
    console.log('   📋 Licence activée:');
    console.log(`      - Restaurant: ${restaurantName}`);
    console.log(`      - Plan: ${plan}`);
    console.log('      - Sync: Activée');
  } else {
    console.log('   ⚠️  Serveur non activé');
    console.log('      Utilisez POST /api/license/activate pour activer');
    console.log('');
    console.log('   🔑 Identifiants par défaut (mode démo):');
    console.log('      - Username: admin');
    console.log('      - Password: admin123');
  }
  console.log('');
});

// Gestion de l'arrêt gracieux
const shutdown = () => {
  console.log('🛑 Arrêt en cours...');
  syncService.stop();
  server.close(() => {
    db.close();
    console.log('✅ Serveur arrêté proprement');
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = { app, server, io, db, syncService };
