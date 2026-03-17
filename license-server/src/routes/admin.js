/**
 * Routes API pour l'administration
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../services/database');
const { authenticateAdmin, generateAdminToken } = require('../middleware/auth');
const { loginLimiter, checkLoginBlock, resetLoginAttempts } = require('../config/rateLimiters');

/**
 * POST /api/admin/login
 * Login admin avec rate limiting
 */
router.post('/login', checkLoginBlock, loginLimiter, (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username et password requis' });
    }

    const db = getDatabase();
    const admin = db.prepare('SELECT * FROM admins WHERE username = ? AND is_active = 1').get(username);

    if (!admin) {
      console.warn(`⚠️ Tentative de login admin échouée: ${username} (utilisateur non trouvé)`);
      return res.status(401).json({ error: 'Identifiants invalides' });
    }

    const validPassword = bcrypt.compareSync(password, admin.password_hash);

    if (!validPassword) {
      console.warn(`⚠️ Tentative de login admin échouée: ${username} (mot de passe incorrect)`);
      return res.status(401).json({ error: 'Identifiants invalides' });
    }

    // Reset les tentatives après succès
    resetLoginAttempts(req);

    // Mettre à jour last_login
    db.prepare('UPDATE admins SET last_login = ? WHERE id = ?').run(Date.now(), admin.id);

    const token = generateAdminToken(admin);

    console.log(`✅ Login admin réussi: ${username}`);

    res.json({
      token,
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        fullName: admin.full_name,
        role: admin.role
      }
    });
  } catch (error) {
    console.error('Erreur login:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Vérifier le token
router.get('/verify', authenticateAdmin, (req, res) => {
  res.json({
    valid: true,
    admin: {
      id: req.admin.id,
      username: req.admin.username,
      email: req.admin.email,
      fullName: req.admin.full_name,
      role: req.admin.role
    }
  });
});

// Changer le mot de passe
router.post('/change-password', authenticateAdmin, (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Mots de passe requis' });
    }

    const validPassword = bcrypt.compareSync(currentPassword, req.admin.password_hash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    }

    const db = getDatabase();
    const hashedPassword = bcrypt.hashSync(newPassword, 10);

    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?')
      .run(hashedPassword, req.admin.id);

    res.json({ success: true, message: 'Mot de passe modifié' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Modifier son propre profil (username, email, nom complet, mot de passe)
router.put('/profile', authenticateAdmin, (req, res) => {
  try {
    const { username, email, fullName, currentPassword, newPassword } = req.body;
    const db = getDatabase();
    const updates = [];
    const values = [];

    // Vérifier si le username est déjà pris par un autre utilisateur
    if (username && username !== req.admin.username) {
      const existing = db.prepare('SELECT id FROM admins WHERE username = ? AND id != ?')
        .get(username, req.admin.id);

      if (existing) {
        return res.status(400).json({ error: 'Ce nom d\'utilisateur est déjà pris' });
      }

      updates.push('username = ?');
      values.push(username);
    }

    // Mettre à jour l'email
    if (email !== undefined) {
      updates.push('email = ?');
      values.push(email);
    }

    // Mettre à jour le nom complet
    if (fullName !== undefined) {
      updates.push('full_name = ?');
      values.push(fullName);
    }

    // Mettre à jour le mot de passe si fourni
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ error: 'Le mot de passe actuel est requis pour changer le mot de passe' });
      }

      const validPassword = bcrypt.compareSync(currentPassword, req.admin.password_hash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères' });
      }

      updates.push('password_hash = ?');
      values.push(bcrypt.hashSync(newPassword, 10));
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Aucune modification à effectuer' });
    }

    values.push(req.admin.id);

    db.prepare(`UPDATE admins SET ${updates.join(', ')} WHERE id = ?`).run(...values);

    // Récupérer le profil mis à jour
    const updatedAdmin = db.prepare('SELECT id, username, email, full_name, role FROM admins WHERE id = ?')
      .get(req.admin.id);

    res.json({
      success: true,
      message: 'Profil mis à jour',
      admin: {
        id: updatedAdmin.id,
        username: updatedAdmin.username,
        email: updatedAdmin.email,
        fullName: updatedAdmin.full_name,
        role: updatedAdmin.role
      }
    });
  } catch (error) {
    console.error('Erreur mise à jour profil:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir tous les admins (super_admin seulement)
router.get('/users', authenticateAdmin, (req, res) => {
  if (req.admin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Non autorisé' });
  }

  try {
    const db = getDatabase();
    const admins = db.prepare(`
      SELECT id, username, email, full_name, role, is_active, created_at, last_login
      FROM admins
      ORDER BY created_at DESC
    `).all();

    res.json(admins);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Créer un admin (super_admin seulement)
router.post('/users', authenticateAdmin, (req, res) => {
  if (req.admin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Non autorisé' });
  }

  try {
    const { username, password, email, fullName, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username et password requis' });
    }

    const db = getDatabase();
    const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);

    if (existing) {
      return res.status(400).json({ error: 'Ce username existe déjà' });
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    const id = uuidv4();

    db.prepare(`
      INSERT INTO admins (id, username, password_hash, email, full_name, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, username, hashedPassword, email, fullName, role || 'admin', Date.now());

    res.status(201).json({
      id,
      username,
      email,
      fullName,
      role: role || 'admin'
    });
  } catch (error) {
    console.error('Erreur création admin:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Supprimer un admin (super_admin seulement)
router.delete('/users/:id', authenticateAdmin, (req, res) => {
  if (req.admin.role !== 'super_admin') {
    return res.status(403).json({ error: 'Non autorisé' });
  }

  if (req.params.id === req.admin.id) {
    return res.status(400).json({ error: 'Vous ne pouvez pas vous supprimer' });
  }

  try {
    const db = getDatabase();
    db.prepare('DELETE FROM admins WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// =====================================================
// DASHBOARD SUPER ADMIN
// =====================================================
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
      activeToday = db.prepare(`
        SELECT COUNT(DISTINCT restaurant_id) as count FROM active_cloud_devices
        WHERE last_ping > ?
      `).get(todayStartISO).count;
    } catch (e) {
      console.error('Erreur active_cloud_devices:', e.message);
    }

    // Revenus
    let monthlyRevenue = 0;
    let totalRevenue = 0;
    try {
      monthlyRevenue = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) as total FROM payments
        WHERE status = 'completed' AND completed_at > ?
      `).get(oneMonthAgo).total;

      totalRevenue = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) as total FROM payments
        WHERE status = 'completed'
      `).get().total;
    } catch (e) {
      console.error('Erreur payments:', e.message);
    }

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

    // Derniers restaurants créés
    const recentRestaurants = db.prepare(`
      SELECT id, name, owner_name, email, country, city, establishment_type, created_at
      FROM restaurants
      ORDER BY created_at DESC
      LIMIT 10
    `).all();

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
      restaurantsByType,
      restaurantsByCountry,
      recentRestaurants
    });
  } catch (error) {
    console.error('Erreur dashboard stats:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir les logs d'activité
router.get('/activity-logs', authenticateAdmin, (req, res) => {
  try {
    const { limit = 50, entityType } = req.query;
    const db = getDatabase();

    let query = 'SELECT * FROM activity_logs';
    const params = [];

    if (entityType) {
      query += ' WHERE entity_type = ?';
      params.push(entityType);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const logs = db.prepare(query).all(...params);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// =====================================================
// PAIEMENTS (abonnements des restaurants)
// =====================================================

// Obtenir tous les paiements avec statut d'abonnement
router.get('/payments', authenticateAdmin, (req, res) => {
  try {
    const { limit = 50, status, restaurantId, subscriptionStatus } = req.query;
    const db = getDatabase();
    const now = Date.now();

    let query = `
      SELECT p.*,
        r.name as restaurant_name,
        r.owner_name,
        CASE
          WHEN p.subscription_end IS NULL THEN 'unknown'
          WHEN p.subscription_end < ? THEN 'expired'
          WHEN p.subscription_end < ? + (7 * 24 * 60 * 60 * 1000) THEN 'expiring_soon'
          ELSE 'active'
        END as subscription_status,
        CASE
          WHEN p.subscription_end IS NOT NULL THEN
            CAST((p.subscription_end - ?) / (24 * 60 * 60 * 1000) AS INTEGER)
          ELSE NULL
        END as days_remaining
      FROM payments p
      LEFT JOIN restaurants r ON p.restaurant_id = r.id
    `;
    const conditions = [];
    const params = [now, now, now];

    if (status) {
      conditions.push('p.status = ?');
      params.push(status);
    }

    if (restaurantId) {
      conditions.push('p.restaurant_id = ?');
      params.push(restaurantId);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY p.created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const payments = db.prepare(query).all(...params);
    res.json(payments);
  } catch (error) {
    console.error('Erreur récupération paiements:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Créer un paiement avec abonnement
router.post('/payments', authenticateAdmin, (req, res) => {
  try {
    const {
      restaurantId,
      amount,
      currency,
      paymentMethod,
      paymentReference,
      notes,
      status,
      subscriptionType // 'monthly', 'semi_annual', 'annual'
    } = req.body;

    if (!restaurantId || !amount) {
      return res.status(400).json({ error: 'Restaurant et montant requis' });
    }

    if (!subscriptionType || !['monthly', 'semi_annual', 'annual'].includes(subscriptionType)) {
      return res.status(400).json({ error: 'Type d\'abonnement requis (monthly, semi_annual, annual)' });
    }

    const db = getDatabase();

    // Vérifier que le restaurant existe
    const restaurant = db.prepare('SELECT id, name FROM restaurants WHERE id = ?').get(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant non trouvé' });
    }

    const id = uuidv4();
    const now = Date.now();
    const paymentStatus = status || 'completed';

    // Calculer les dates d'abonnement
    let subscriptionStart = now;
    let subscriptionEnd = now;

    // Vérifier s'il y a un abonnement actif pour prolonger
    const currentSubscription = db.prepare(`
      SELECT subscription_end FROM payments
      WHERE restaurant_id = ? AND status = 'completed' AND subscription_end > ?
      ORDER BY subscription_end DESC LIMIT 1
    `).get(restaurantId, now);

    if (currentSubscription && currentSubscription.subscription_end > now) {
      // Prolonger à partir de la fin de l'abonnement actuel
      subscriptionStart = currentSubscription.subscription_end;
    }

    // Calculer la date de fin selon le type d'abonnement
    const durations = {
      'monthly': 30 * 24 * 60 * 60 * 1000,      // 30 jours
      'semi_annual': 180 * 24 * 60 * 60 * 1000, // 180 jours (6 mois)
      'annual': 365 * 24 * 60 * 60 * 1000       // 365 jours (1 an)
    };
    subscriptionEnd = subscriptionStart + durations[subscriptionType];

    db.prepare(`
      INSERT INTO payments (
        id, restaurant_id, license_id, amount, currency, payment_method,
        payment_reference, notes, status, created_at, completed_at,
        subscription_type, subscription_start, subscription_end
      )
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      restaurantId,
      parseFloat(amount),
      currency || 'EUR',
      paymentMethod || 'cash',
      paymentReference || '',
      notes || '',
      paymentStatus,
      now,
      paymentStatus === 'completed' ? now : null,
      subscriptionType,
      subscriptionStart,
      subscriptionEnd
    );

    // Log d'activité
    try {
      db.prepare(`
        INSERT INTO activity_logs (id, entity_type, entity_id, action, details, created_at)
        VALUES (?, 'payment', ?, 'create', ?, ?)
      `).run(uuidv4(), id, JSON.stringify({
        restaurantId,
        amount,
        paymentMethod,
        subscriptionType,
        subscriptionEnd
      }), now);
    } catch (e) { /* ignore */ }

    res.status(201).json({
      success: true,
      payment: {
        id,
        restaurantId,
        restaurantName: restaurant.name,
        amount: parseFloat(amount),
        currency: currency || 'EUR',
        paymentMethod: paymentMethod || 'cash',
        status: paymentStatus,
        subscriptionType,
        subscriptionStart,
        subscriptionEnd,
        createdAt: now
      }
    });
  } catch (error) {
    console.error('Erreur création paiement:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Mettre à jour le statut d'un paiement
router.patch('/payments/:id', authenticateAdmin, (req, res) => {
  try {
    const { status, notes } = req.body;
    const db = getDatabase();

    const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
    if (!payment) {
      return res.status(404).json({ error: 'Paiement non trouvé' });
    }

    const updates = [];
    const values = [];

    if (status) {
      updates.push('status = ?');
      values.push(status);
      if (status === 'completed' && !payment.completed_at) {
        updates.push('completed_at = ?');
        values.push(Date.now());
      }
    }

    if (notes !== undefined) {
      updates.push('notes = ?');
      values.push(notes);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Aucune modification' });
    }

    values.push(req.params.id);
    db.prepare(`UPDATE payments SET ${updates.join(', ')} WHERE id = ?`).run(...values);

    res.json({ success: true });
  } catch (error) {
    console.error('Erreur mise à jour paiement:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Supprimer un paiement
router.delete('/payments/:id', authenticateAdmin, (req, res) => {
  try {
    const db = getDatabase();
    db.prepare('DELETE FROM payments WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (error) {
    console.error('Erreur suppression paiement:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// =====================================================
// GESTION DES ABONNEMENTS
// =====================================================

// Obtenir les statistiques d'abonnement globales
router.get('/subscription-stats', authenticateAdmin, (req, res) => {
  try {
    const db = getDatabase();
    const now = Date.now();
    const sevenDaysFromNow = now + (7 * 24 * 60 * 60 * 1000);

    // Compter les restaurants par statut d'abonnement
    const stats = {
      total: 0,
      active: 0,
      expiringSoon: 0,
      expired: 0,
      neverPaid: 0
    };

    // Total des restaurants
    stats.total = db.prepare('SELECT COUNT(*) as count FROM restaurants').get().count;

    // Restaurants avec abonnement actif
    stats.active = db.prepare(`
      SELECT COUNT(DISTINCT r.id) as count
      FROM restaurants r
      INNER JOIN payments p ON r.id = p.restaurant_id
      WHERE p.status = 'completed'
        AND p.subscription_end > ?
        AND p.subscription_end >= ?
    `).get(sevenDaysFromNow, now).count;

    // Restaurants avec abonnement expirant bientôt (7 jours)
    stats.expiringSoon = db.prepare(`
      SELECT COUNT(DISTINCT r.id) as count
      FROM restaurants r
      INNER JOIN payments p ON r.id = p.restaurant_id
      WHERE p.status = 'completed'
        AND p.subscription_end > ?
        AND p.subscription_end <= ?
        AND p.subscription_end = (
          SELECT MAX(p2.subscription_end) FROM payments p2
          WHERE p2.restaurant_id = r.id AND p2.status = 'completed'
        )
    `).get(now, sevenDaysFromNow).count;

    // Restaurants avec abonnement expiré
    stats.expired = db.prepare(`
      SELECT COUNT(DISTINCT r.id) as count
      FROM restaurants r
      WHERE EXISTS (
        SELECT 1 FROM payments p WHERE p.restaurant_id = r.id AND p.status = 'completed'
      )
      AND NOT EXISTS (
        SELECT 1 FROM payments p WHERE p.restaurant_id = r.id
        AND p.status = 'completed' AND p.subscription_end > ?
      )
    `).get(now).count;

    // Restaurants sans aucun paiement
    stats.neverPaid = db.prepare(`
      SELECT COUNT(*) as count
      FROM restaurants r
      WHERE NOT EXISTS (
        SELECT 1 FROM payments p WHERE p.restaurant_id = r.id AND p.status = 'completed'
      )
    `).get().count;

    res.json(stats);
  } catch (error) {
    console.error('Erreur stats abonnements:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir les restaurants avec leur statut d'abonnement
router.get('/restaurants-subscriptions', authenticateAdmin, (req, res) => {
  try {
    const { subscriptionStatus, search, limit = 100 } = req.query;
    const db = getDatabase();
    const now = Date.now();
    const sevenDaysFromNow = now + (7 * 24 * 60 * 60 * 1000);

    let query = `
      SELECT
        r.id,
        r.name,
        r.owner_name,
        r.email,
        r.phone,
        r.country,
        r.city,
        r.establishment_type,
        r.is_active,
        r.created_at,
        p.id as last_payment_id,
        p.amount as last_payment_amount,
        p.currency as last_payment_currency,
        p.subscription_type,
        p.subscription_start,
        p.subscription_end,
        p.created_at as last_payment_date,
        CASE
          WHEN p.subscription_end IS NULL THEN 'never_paid'
          WHEN p.subscription_end < ? THEN 'expired'
          WHEN p.subscription_end <= ? THEN 'expiring_soon'
          ELSE 'active'
        END as subscription_status,
        CASE
          WHEN p.subscription_end IS NOT NULL THEN
            CAST((p.subscription_end - ?) / (24 * 60 * 60 * 1000) AS INTEGER)
          ELSE NULL
        END as days_remaining
      FROM restaurants r
      LEFT JOIN (
        SELECT p1.*
        FROM payments p1
        WHERE p1.status = 'completed'
          AND p1.subscription_end = (
            SELECT MAX(p2.subscription_end)
            FROM payments p2
            WHERE p2.restaurant_id = p1.restaurant_id AND p2.status = 'completed'
          )
      ) p ON r.id = p.restaurant_id
    `;

    const params = [now, sevenDaysFromNow, now];
    const conditions = [];

    // Filtre par statut d'abonnement
    if (subscriptionStatus) {
      switch (subscriptionStatus) {
        case 'active':
          conditions.push('p.subscription_end > ?');
          params.push(sevenDaysFromNow);
          break;
        case 'expiring_soon':
          conditions.push('p.subscription_end > ? AND p.subscription_end <= ?');
          params.push(now, sevenDaysFromNow);
          break;
        case 'expired':
          conditions.push('p.subscription_end IS NOT NULL AND p.subscription_end < ?');
          params.push(now);
          break;
        case 'never_paid':
          conditions.push('p.subscription_end IS NULL');
          break;
      }
    }

    // Recherche par nom
    if (search) {
      conditions.push('(r.name LIKE ? OR r.owner_name LIKE ? OR r.email LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY r.created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const restaurants = db.prepare(query).all(...params);
    res.json(restaurants);
  } catch (error) {
    console.error('Erreur restaurants abonnements:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir l'historique des paiements d'un restaurant
router.get('/restaurants/:id/payments', authenticateAdmin, (req, res) => {
  try {
    const db = getDatabase();
    const now = Date.now();

    const payments = db.prepare(`
      SELECT
        p.*,
        CASE
          WHEN p.subscription_end IS NULL THEN 'unknown'
          WHEN p.subscription_end < ? THEN 'expired'
          WHEN p.subscription_end < ? + (7 * 24 * 60 * 60 * 1000) THEN 'expiring_soon'
          ELSE 'active'
        END as subscription_status,
        CASE
          WHEN p.subscription_end IS NOT NULL THEN
            CAST((p.subscription_end - ?) / (24 * 60 * 60 * 1000) AS INTEGER)
          ELSE NULL
        END as days_remaining
      FROM payments p
      WHERE p.restaurant_id = ?
      ORDER BY p.created_at DESC
    `).all(now, now, now, req.params.id);

    res.json(payments);
  } catch (error) {
    console.error('Erreur historique paiements:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
