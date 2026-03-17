/**
 * Routes API pour les statistiques
 */

const express = require('express');
const router = express.Router();
const { getDatabase } = require('../services/database');
const licenseService = require('../services/licenseService');
const { authenticateAdmin } = require('../middleware/auth');

// Statistiques globales
router.get('/global', authenticateAdmin, (req, res) => {
  try {
    const stats = licenseService.getGlobalStats();
    res.json(stats);
  } catch (error) {
    console.error('Erreur stats globales:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Dashboard stats
router.get('/dashboard', authenticateAdmin, (req, res) => {
  try {
    const db = getDatabase();
    const now = Date.now();
    const oneMonthAgo = now - 30 * 24 * 60 * 60 * 1000;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayStartISO = todayStart.toISOString().replace('T', ' ').substring(0, 19);

    // Stats générales
    const totalRestaurants = db.prepare('SELECT COUNT(*) as count FROM restaurants').get().count;
    const activeRestaurants = db.prepare('SELECT COUNT(*) as count FROM restaurants WHERE is_active = 1').get().count;

    // Compter les appareils connectés
    let activeDevices = 0;
    let activeToday = 0;
    try {
      activeDevices = db.prepare('SELECT COUNT(*) as count FROM active_cloud_devices WHERE is_online = 1').get().count;
      // Restaurants actifs aujourd'hui (qui ont eu une connexion device)
      activeToday = db.prepare(`
        SELECT COUNT(DISTINCT restaurant_id) as count FROM active_cloud_devices
        WHERE last_ping > ?
      `).get(todayStartISO).count;
    } catch (e) {
      // Table peut ne pas exister
      console.error('Erreur active_cloud_devices:', e.message);
    }

    // Revenus
    const monthlyRevenue = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total FROM payments
      WHERE status = 'completed' AND completed_at > ?
    `).get(oneMonthAgo).total;

    const totalRevenue = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total FROM payments
      WHERE status = 'completed'
    `).get().total;

    // Nouveaux clients ce mois
    const newRestaurantsThisMonth = db.prepare(`
      SELECT COUNT(*) as count FROM restaurants WHERE created_at > ?
    `).get(oneMonthAgo).count;

    // Restaurants par type d'établissement
    const restaurantsByType = db.prepare(`
      SELECT establishment_type as type, COUNT(*) as count FROM restaurants
      WHERE establishment_type IS NOT NULL AND establishment_type != ''
      GROUP BY establishment_type
      ORDER BY count DESC
    `).all();

    // Restaurants par pays
    const restaurantsByCountry = db.prepare(`
      SELECT country, COUNT(*) as count FROM restaurants
      WHERE country IS NOT NULL AND country != ''
      GROUP BY country
      ORDER BY count DESC
      LIMIT 10
    `).all();

    // Activité récente
    let recentActivity = [];
    try {
      recentActivity = db.prepare(`
        SELECT * FROM activity_logs
        ORDER BY created_at DESC
        LIMIT 10
      `).all();
    } catch (e) {
      // Table peut ne pas exister
    }

    // Derniers restaurants créés
    const recentRestaurants = db.prepare(`
      SELECT id, name, owner_name, email, country, city, establishment_type, created_at
      FROM restaurants
      ORDER BY created_at DESC
      LIMIT 10
    `).all();

    // Stats agrégées des restaurants (de la sync)
    let aggregatedStats = { totalOrders: 0, totalRevenue: 0, totalUsers: 0 };
    try {
      aggregatedStats = db.prepare(`
        SELECT
          COALESCE(SUM(total_orders), 0) as totalOrders,
          COALESCE(SUM(total_revenue), 0) as totalRevenue,
          COALESCE(SUM(total_users), 0) as totalUsers
        FROM (
          SELECT restaurant_id, MAX(last_sync) as max_sync
          FROM restaurant_stats
          GROUP BY restaurant_id
        ) latest
        JOIN restaurant_stats rs ON rs.restaurant_id = latest.restaurant_id AND rs.last_sync = latest.max_sync
      `).get() || aggregatedStats;
    } catch (e) {
      // Table peut ne pas exister
    }

    res.json({
      overview: {
        totalRestaurants,
        activeRestaurants,
        activeDevices,
        activeToday,
        newRestaurantsThisMonth
      },
      revenue: {
        monthly: monthlyRevenue,
        total: totalRevenue
      },
      aggregatedStats,
      restaurantsByType,
      restaurantsByCountry,
      recentActivity,
      recentRestaurants
    });
  } catch (error) {
    console.error('Erreur dashboard stats:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Revenue par mois
router.get('/revenue', authenticateAdmin, (req, res) => {
  try {
    const { months = 12 } = req.query;
    const db = getDatabase();

    const data = db.prepare(`
      SELECT
        strftime('%Y-%m', datetime(completed_at/1000, 'unixepoch')) as month,
        SUM(amount) as total,
        COUNT(*) as count
      FROM payments
      WHERE status = 'completed'
      GROUP BY month
      ORDER BY month DESC
      LIMIT ?
    `).all(parseInt(months));

    res.json(data.reverse());
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Croissance des restaurants
router.get('/growth', authenticateAdmin, (req, res) => {
  try {
    const { months = 12 } = req.query;
    const db = getDatabase();

    const data = db.prepare(`
      SELECT
        strftime('%Y-%m', datetime(created_at/1000, 'unixepoch')) as month,
        COUNT(*) as count
      FROM restaurants
      GROUP BY month
      ORDER BY month DESC
      LIMIT ?
    `).all(parseInt(months));

    res.json(data.reverse());
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
