/**
 * Index des routes - Combine toutes les routes de l'API
 */

const authRoutes = require('./auth');
const ordersRoutes = require('./orders');
const menuRoutes = require('./menu');
const tablesRoutes = require('./tables');
const zonesRoutes = require('./zones');
const usersRoutes = require('./users');
const categoriesRoutes = require('./categories');
const billSessionsRoutes = require('./billSessions');
const stockRoutes = require('./stock');
const cashRoutes = require('./cash');
const paymentMethodsRoutes = require('./paymentMethods');
const statsRoutes = require('./stats');
const restaurantRoutes = require('./restaurant');
const auditRoutes = require('./audit');
const activityLogsRoutes = require('./activityLogs');
const expensesRoutes = require('./expenses');
const expenseCategoriesRoutes = require('./expenseCategories');
const alertsRoutes = require('./alerts');
const backupsRoutes = require('./backups');
const devicesRoutes = require('./devices');
const reservationsRoutes = require('./reservations');
const takeawayRoutes = require('./takeaway');
const orderPaymentsRoutes = require('./orderPayments');
const licenseRoutes = require('./license');

/**
 * Configure toutes les routes sur l'application Express
 * @param {Express} app - Instance Express
 * @param {DatabaseService} db - Service de base de données
 * @param {SocketIO.Server} io - Serveur Socket.io
 * @param {Object} middleware - Middlewares (authenticate, authorize, rateLimiters)
 * @param {Object} services - Services additionnels (syncService)
 */
function setupRoutes(app, db, io, middleware, services = {}) {
  const {
    authenticate,
    authorize,
    generateToken,
    generateTokenPair,
    authenticateRefresh,
    revokeToken
  } = middleware.auth;
  const { generalLimiter, loginLimiter, sensitiveLimiter } = middleware.rateLimiters;

  // Appliquer le rate limiter général à toutes les routes /api
  app.use('/api', generalLimiter);

  // Routes d'authentification
  app.use('/api/auth', authRoutes(db, {
    generateToken,
    generateTokenPair,
    authenticate,
    authenticateRefresh,
    revokeToken,
    loginLimiter
  }));

  // Routes de gestion des commandes
  app.use('/api/orders', ordersRoutes(db, io, { authenticate }));

  // Routes du menu
  app.use('/api/menu', menuRoutes(db, io, { authenticate, authorize }));

  // Routes des tables
  app.use('/api/tables', tablesRoutes(db, io, { authenticate, authorize }));

  // Routes des zones
  app.use('/api/zones', zonesRoutes(db, io, { authenticate, authorize }));

  // Routes des utilisateurs
  app.use('/api/users', usersRoutes(db, { authenticate, authorize, sensitiveLimiter }));

  // Routes des catégories
  app.use('/api/categories', categoriesRoutes(db, io, { authenticate, authorize }));

  // Routes des sessions de facturation (avec authentification)
  app.use('/api/bill-sessions', billSessionsRoutes(db, io, { authenticate, authorize }));

  // Routes du stock
  app.use('/api/stock', stockRoutes(db, io, { authenticate, authorize }));

  // Routes de la caisse
  app.use('/api/cash', cashRoutes(db, { authenticate, authorize, sensitiveLimiter }));

  // Routes des modes de paiement
  app.use('/api/payment-methods', paymentMethodsRoutes(db, { authenticate, authorize }));

  // Routes des statistiques
  app.use('/api/stats', statsRoutes(db, { authenticate, authorize }));

  // Routes du restaurant
  app.use('/api/restaurant', restaurantRoutes(db, { authenticate, authorize }));

  // Routes des logs d'audit
  app.use('/api/audit-logs', auditRoutes(db, { authenticate, authorize }));

  // Routes des logs d'activité
  app.use('/api/activity-logs', activityLogsRoutes(db, { authenticate, authorize }));

  // Routes des dépenses
  app.use('/api/expenses', expensesRoutes(db, { authenticate, authorize }));

  // Routes des catégories de dépenses
  app.use('/api/expense-categories', expenseCategoriesRoutes(db, { authenticate, authorize }));

  // Routes des alertes
  app.use('/api/alerts', alertsRoutes(db, { authenticate, authorize }));

  // Routes des sauvegardes
  app.use('/api/backups', backupsRoutes(db, { authenticate, authorize }));

  // Routes des appareils connectés
  app.use('/api/connected-devices', devicesRoutes(db, { authenticate, authorize }));

  // Routes des réservations
  app.use('/api/reservations', reservationsRoutes(db, { authenticate, authorize }));

  // Routes des commandes à emporter
  app.use('/api/takeaway-orders', takeawayRoutes(db, io, { authenticate }));

  // Routes des paiements de commandes
  app.use('/api/order-payments', orderPaymentsRoutes(db, { authenticate }));

  // Routes de licence (activation du serveur)
  app.use('/api/license', licenseRoutes(db, { syncService: services.syncService }));

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ success: true, status: 'ok', timestamp: Date.now() });
  });

  console.log('✅ Routes API configurées');
}

module.exports = setupRoutes;
