/**
 * Serveur Pro - Serveur Central de Licences
 * Gère les licences, restaurants, et statistiques
 * Inclut Socket.io pour connexion directe des mobiles (fallback)
 */

require('dotenv').config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const { Server } = require('socket.io');
const { initDatabase, getDatabase } = require('./services/database');
const CloudSocketService = require('./services/cloudSocketService');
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

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 4000;

// Initialiser Socket.io pour connexion directe des mobiles
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling'],
  path: '/cloud-socket',
  pingTimeout: 60000,
  pingInterval: 25000
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Serve admin dashboard
app.use('/admin', express.static(path.join(__dirname, '../admin-dashboard/public')));

// Serve icons for download page
app.use('/icons', express.static(path.join(__dirname, '../admin-dashboard/public/icons')));

// Page de téléchargement publique
app.get('/download', (req, res) => {
  res.sendFile(path.join(__dirname, '../admin-dashboard/public/download.html'));
});

// API Routes
app.use('/api/licenses', licenseRoutes);
app.use('/api/restaurants', restaurantRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/updates', updateRoutes);

// Portail Web Admin - Routes
app.use('/api/sync', syncRoutes);
app.use('/api/portal', portalAuthRoutes);
app.use('/api/r', restaurantAdminRoutes);

// API Mobile (connexion directe cloud)
app.use('/api/mobile', mobileApiRoutes);

// Déploiement automatique via GitHub Webhook
app.use('/api/deploy', deployRoutes);

// Servir le portail web admin (SPA React)
app.use('/portal', express.static(path.join(__dirname, '../../web-admin/dist')));
app.get('/portal/*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../web-admin/dist/index.html'));
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Initialize database and start server
initDatabase();

// Initialiser le service WebSocket pour les mobiles
const db = getDatabase();
const cloudSocketService = new CloudSocketService(io, db);

// Exposer cloudSocketService pour les routes si nécessaire
app.set('cloudSocketService', cloudSocketService);

server.listen(PORT, () => {
  console.log(`🔐 Serveur de Licences démarré sur le port ${PORT}`);
  console.log(`📊 Dashboard Admin: http://localhost:${PORT}/admin`);
  console.log(`📱 Socket.io Mobile: ws://localhost:${PORT}/cloud-socket`);
});
