/**
 * Serveur Pro - Serveur Central de Licences
 * Gère les licences, restaurants, et statistiques
 * Inclut Socket.io pour connexion directe des mobiles (fallback)
 */

require('dotenv').config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Server } = require('socket.io');

// Fonction pour obtenir l'adresse IP locale
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}
const { initDatabase, getDatabase } = require('./services/database');
const CloudSocketService = require('./services/cloudSocketService');

// Rate Limiters
const {
  generalLimiter,
  loginLimiter,
  checkLoginBlock,
  licenseLimiter,
  syncLimiter,
  webhookLimiter
} = require('./config/rateLimiters');

// Routes
const licenseRoutes = require('./routes/licenses');
const restaurantRoutes = require('./routes/restaurants');
const adminRoutes = require('./routes/admin');
const statsRoutes = require('./routes/stats');
const updateRoutes = require('./routes/updates');
const syncRoutes = require('./routes/sync');
const { router: portalAuthRoutes } = require('./routes/portalAuth');
const restaurantAdminRoutes = require('./routes/restaurantAdmin');
const mobileApiRoutes = require('./routes/mobileApi');
const deployRoutes = require('./routes/deploy');
const cloudAuthRoutes = require('./routes/cloudAuth');
const cloudSyncRoutes = require('./routes/cloudSync');
const cloudStaffAdminRoutes = require('./routes/cloudStaffAdmin');
const cloudAdminDashboardRoutes = require('./routes/cloudAdminDashboard');
const cloudKitchenServerRoutes = require('./routes/cloudKitchenServer');
const cloudStockRoutes = require('./routes/cloudStock');
const cloudAlertsShiftsRoutes = require('./routes/cloudAlertsShifts');
const cloudCashRoutes = require('./routes/cloudCash');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 4000;

// Configuration CORS pour Socket.io
const getSocketCorsOrigins = () => {
  if (process.env.NODE_ENV !== 'production') {
    // En développement, accepter localhost
    return ['http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:3000'];
  }

  // En production, utiliser la liste des origines autorisées
  const origins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
    : [];

  if (origins.length === 0) {
    console.warn('⚠️ ALLOWED_ORIGINS non défini pour Socket.io en production');
  }

  return origins;
};

// Initialiser Socket.io pour connexion directe des mobiles
const io = new Server(server, {
  cors: {
    origin: getSocketCorsOrigins(),
    methods: ['GET', 'POST'],
    credentials: true
  },
  transports: ['websocket', 'polling'],
  path: '/socket.io',
  pingTimeout: 60000,
  pingInterval: 25000
});

// Configuration CORS sécurisée
const corsOptions = {
  origin: (origin, callback) => {
    // En développement, autoriser les requêtes sans origin (Postman, curl, etc.)
    if (process.env.NODE_ENV !== 'production' && !origin) {
      return callback(null, true);
    }

    // Liste des origines autorisées depuis les variables d'environnement
    const allowedOrigins = process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
      : [];

    // En développement, autoriser localhost
    if (process.env.NODE_ENV !== 'production') {
      allowedOrigins.push(
        'http://localhost:3000',
        'http://localhost:4000',
        'http://localhost:5173',
        'http://localhost:80',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:4000',
        'http://127.0.0.1:5173'
      );
    }

    // Vérifier si l'origine est autorisée
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`⚠️ CORS: Origine non autorisée: ${origin}`);
      callback(new Error('Non autorisé par CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-License-Key', 'X-Hardware-Id', 'X-Requested-With'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  maxAge: 86400 // Cache preflight pour 24h
};

// Middleware
// Compression gzip pour réduire la taille des réponses de 50-70%
app.use(compression({
  level: 6, // Niveau de compression optimal (1-9)
  threshold: 1024, // Compresser uniquement les réponses > 1KB
  filter: (req, res) => {
    // Ne pas compresser les réponses pour les requêtes SSE ou WebSocket
    if (req.headers['accept'] === 'text/event-stream') {
      return false;
    }
    return compression.filter(req, res);
  }
}));
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' })); // Réduit de 50mb à 10mb pour éviter DoS

// Rate limiting global (doit être avant les routes)
app.use(generalLimiter);

// Headers de sécurité
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve admin dashboard
app.use('/admin', express.static(path.join(__dirname, '../admin-dashboard/public')));

// Serve icons for download page
app.use('/icons', express.static(path.join(__dirname, '../admin-dashboard/public/icons')));

// Page de téléchargement publique
app.get('/download', (req, res) => {
  res.sendFile(path.join(__dirname, '../admin-dashboard/public/download.html'));
});

// ============================================
// MODE CLOUD - Connexion directe mobile (prioritaire)
// ============================================
// Authentification cloud (admin + staff)
app.use('/auth/cloud', loginLimiter, cloudAuthRoutes);

// API Cloud avec synchronisation (DOIT être avant les autres routes /api pour la priorité)
app.use('/api', cloudSyncRoutes);

// API Routes avec rate limiting approprié
app.use('/api/licenses', licenseLimiter, licenseRoutes);
app.use('/api/restaurants', restaurantRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/updates', updateRoutes);

// Portail Web Admin - Routes avec rate limiting
app.use('/api/sync', syncLimiter, syncRoutes);
app.use('/api/portal', portalAuthRoutes); // Login limiter appliqué dans la route
app.use('/api/r', restaurantAdminRoutes);

// API Mobile (connexion directe cloud)
app.use('/api/mobile', licenseLimiter, mobileApiRoutes);

// Gestion du personnel cloud (via portail web-admin)
app.use('/api/cloud-staff', cloudStaffAdminRoutes);

// Dashboard Admin Cloud (stats temps réel, vue globale)
app.use('/api/cloud-admin', cloudAdminDashboardRoutes);

// Communication Cuisine-Serveur Cloud (notifications ciblées, workflow commandes)
app.use('/api/cloud', cloudKitchenServerRoutes);

// Gestion du stock Cloud (ingrédients, mouvements, achats, pertes)
app.use('/api/cloud', cloudStockRoutes);

// Alertes et Shifts Cloud (système d'alertes temps réel, pointage personnel)
app.use('/api/cloud', cloudAlertsShiftsRoutes);

// Gestion de la caisse Cloud (soldes, mouvements, transferts)
app.use('/api/cloud', cloudCashRoutes);

// Déploiement automatique via GitHub Webhook
app.use('/api/deploy', webhookLimiter, deployRoutes);

// Servir le portail web admin (SPA React)
// Support both Docker (/app/web-admin/dist) and local dev (../../web-admin/dist)
let portalDistPath = path.join(__dirname, '../web-admin/dist'); // Docker path
if (!fs.existsSync(portalDistPath)) {
  portalDistPath = path.join(__dirname, '../../web-admin/dist'); // Local dev path
}
console.log('Portal dist path:', portalDistPath, '- exists:', fs.existsSync(portalDistPath));

app.use('/portal', express.static(portalDistPath));
app.get('/portal/*', (req, res) => {
  const indexPath = path.join(portalDistPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send('Portal not found. Please build web-admin first.');
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Database diagnostic endpoint (public)
app.get('/db-diagnostic', (req, res) => {
  try {
    const db = getDatabase();
    const results = {
      timestamp: Date.now(),
      status: 'ok',
      tables: {},
      migrations: []
    };

    // Check all restaurant_* tables
    const tables = [
      'restaurants',
      'restaurant_zones',
      'restaurant_tables',
      'restaurant_categories',
      'restaurant_menu_items',
      'restaurant_orders',
      'restaurant_order_items',
      'restaurant_payment_methods',
      'restaurant_expense_categories',
      'restaurant_expenses',
      'restaurant_users',
      'restaurant_ingredients',
      'restaurant_bill_sessions',
      'migrations'
    ];

    for (const table of tables) {
      try {
        const columns = db.prepare(`PRAGMA table_info(${table})`).all();
        const count = db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get();
        results.tables[table] = {
          exists: true,
          rowCount: count?.count || 0,
          columns: columns.map(c => c.name)
        };
      } catch (e) {
        results.tables[table] = {
          exists: false,
          error: e.message
        };
      }
    }

    // Get executed migrations
    try {
      const migrations = db.prepare('SELECT * FROM migrations ORDER BY executed_at DESC').all();
      results.migrations = migrations;
    } catch (e) {
      results.migrations = { error: e.message };
    }

    // Test basic operations
    results.tests = {};
    const testId = 'db-test-' + Date.now();

    // Test zones table
    try {
      db.prepare(`SELECT * FROM restaurant_zones LIMIT 1`).get();
      results.tests.zones_read = 'OK';
    } catch (e) {
      results.tests.zones_read = 'FAILED: ' + e.message;
    }

    // Test tables table
    try {
      db.prepare(`SELECT * FROM restaurant_tables LIMIT 1`).get();
      results.tests.tables_read = 'OK';
    } catch (e) {
      results.tests.tables_read = 'FAILED: ' + e.message;
    }

    // Test categories table
    try {
      db.prepare(`SELECT * FROM restaurant_categories LIMIT 1`).get();
      results.tests.categories_read = 'OK';
    } catch (e) {
      results.tests.categories_read = 'FAILED: ' + e.message;
    }

    res.json(results);
  } catch (error) {
    console.error('[DB Diagnostic] Erreur:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// Initialize database and start server
initDatabase();

// Initialiser le service WebSocket pour les mobiles
const db = getDatabase();
const cloudSocketService = new CloudSocketService(io, db);

// Exposer la base de données pour les routes
app.locals.db = db;

// Exposer cloudSocketService pour les routes si nécessaire
app.set('cloudSocketService', cloudSocketService);

// Endpoint de debug pour voir les appareils connectés
app.get('/debug/connected-devices', (req, res) => {
  const stats = cloudSocketService.getConnectedDevicesStats();
  res.json({
    success: true,
    totalConnected: stats.total,
    byRestaurant: stats.byRestaurant,
    devices: stats.devices,
    rooms: Array.from(io.sockets.adapter.rooms.keys()).filter(r => r.startsWith('restaurant:'))
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const localIP = getLocalIP();
  console.log(`🔐 Serveur de Licences démarré sur le port ${PORT}`);
  console.log(`📊 Dashboard Admin: http://localhost:${PORT}/admin`);
  console.log(`📱 Socket.io Mobile: ws://localhost:${PORT}/cloud-socket`);
  console.log(`📱 Accessible sur le réseau: http://${localIP}:${PORT}`);
});
