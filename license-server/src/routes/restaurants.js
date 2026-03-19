/**
 * Routes API pour les restaurants
 */

const express = require('express');
const router = express.Router();
const restaurantService = require('../services/restaurantService');
const licenseService = require('../services/licenseService');
const { authenticateAdmin } = require('../middleware/auth');

// Obtenir tous les restaurants
router.get('/', authenticateAdmin, (req, res) => {
  try {
    const { search, country, includeInactive } = req.query;
    const restaurants = restaurantService.getAllRestaurants({
      search,
      country,
      includeInactive: includeInactive === 'true'
    });
    res.json(restaurants);
  } catch (error) {
    console.error('Erreur:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir les pays
router.get('/countries', authenticateAdmin, (req, res) => {
  try {
    const countries = restaurantService.getCountries();
    res.json(countries);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Créer un restaurant (système simplifié sans licence)
router.post('/', authenticateAdmin, (req, res) => {
  try {
    const {
      name,
      ownerName,
      email,
      phone,
      address,
      country,
      city,
      notes,
      adminUsername,
      adminPassword,
      adminEmail,     // Email pour connexion cloud mobile
      maxDevices,     // Nombre max d'appareils/tablettes (legacy)
      maxUsers,       // Nombre max d'utilisateurs (min 4)
      establishmentType,
      currency
    } = req.body;

    if (!name || !ownerName) {
      return res.status(400).json({ error: 'Nom et propriétaire requis' });
    }

    if (!adminPassword) {
      return res.status(400).json({ error: 'Mot de passe admin requis' });
    }

    if (adminPassword.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe admin doit contenir au moins 6 caractères' });
    }

    // Email ou username requis pour l'identification
    if (!adminEmail && !email && !adminUsername) {
      return res.status(400).json({ error: 'Email ou nom d\'utilisateur admin requis' });
    }

    const restaurant = restaurantService.createRestaurant({
      name,
      ownerName,
      establishmentType,
      email,
      phone,
      address,
      country,
      city,
      currency,
      notes,
      adminUsername: adminUsername || null,
      adminPassword,
      adminEmail: adminEmail || email, // Utiliser adminEmail ou email du restaurant
      maxDevices: parseInt(maxDevices) || 5,
      maxUsers: parseInt(maxUsers) || 4  // Minimum 4 utilisateurs
    });

    res.status(201).json(restaurant);
  } catch (error) {
    console.error('Erreur création restaurant:', error);
    if (error.message && error.message.includes('nom d\'utilisateur')) {
      res.status(409).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  }
});

// Créer un restaurant avec licence
router.post('/with-license', authenticateAdmin, (req, res) => {
  try {
    const {
      name,
      ownerName,
      email,
      phone,
      address,
      country,
      city,
      notes,
      adminUsername,
      adminPassword,
      plan,
      durationMonths,
      maxUsers,
      maxTables
    } = req.body;

    if (!name || !ownerName) {
      return res.status(400).json({ error: 'Nom et propriétaire requis' });
    }

    if (!adminUsername || !adminPassword) {
      return res.status(400).json({ error: 'Identifiants admin (adminUsername et adminPassword) requis' });
    }

    if (adminPassword.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe admin doit contenir au moins 6 caractères' });
    }

    // Créer le restaurant avec les identifiants admin
    const restaurant = restaurantService.createRestaurant({
      name,
      ownerName,
      email,
      phone,
      address,
      country,
      city,
      notes,
      adminUsername,
      adminPassword
    });

    // Créer la licence
    const license = licenseService.createLicense(restaurant.id, {
      plan: plan || 'basic',
      durationMonths: durationMonths || 12,
      maxUsers: maxUsers || 5,
      maxTables: maxTables || 20
    });

    res.status(201).json({
      restaurant,
      license
    });
  } catch (error) {
    console.error('Erreur création restaurant avec licence:', error);
    if (error.message && error.message.includes('nom d\'utilisateur')) {
      res.status(409).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  }
});

// Obtenir un restaurant par ID
router.get('/:id', authenticateAdmin, (req, res) => {
  try {
    const restaurant = restaurantService.getRestaurantById(req.params.id);

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant non trouvé' });
    }

    res.json(restaurant);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Mettre à jour un restaurant
router.put('/:id', authenticateAdmin, (req, res) => {
  try {
    const result = restaurantService.updateRestaurant(req.params.id, req.body);

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    res.json({ success: true, message: 'Restaurant mis à jour' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Bloquer un restaurant
router.post('/:id/block', authenticateAdmin, (req, res) => {
  try {
    const { reason } = req.body;
    restaurantService.blockRestaurant(req.params.id, reason);
    res.json({ success: true, message: 'Restaurant bloqué' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Débloquer un restaurant
router.post('/:id/unblock', authenticateAdmin, (req, res) => {
  try {
    restaurantService.unblockRestaurant(req.params.id);
    res.json({ success: true, message: 'Restaurant débloqué' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Supprimer un restaurant et toutes ses données
router.delete('/:id', authenticateAdmin, (req, res) => {
  try {
    const result = restaurantService.deleteRestaurant(req.params.id);

    if (!result.success) {
      return res.status(404).json({ error: result.error });
    }

    res.json({
      success: true,
      message: `Restaurant "${result.deletedRestaurant}" et toutes ses données ont été supprimés`
    });
  } catch (error) {
    console.error('Erreur suppression restaurant:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir les statistiques d'un restaurant
router.get('/:id/stats', authenticateAdmin, (req, res) => {
  try {
    const stats = restaurantService.getRestaurantStats(req.params.id);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Ajouter une licence à un restaurant (legacy, gardé pour compatibilité)
router.post('/:id/licenses', authenticateAdmin, (req, res) => {
  try {
    const { plan, durationMonths, maxUsers, maxTables, features } = req.body;

    const license = licenseService.createLicense(req.params.id, {
      plan,
      durationMonths,
      maxUsers,
      maxTables,
      features
    });

    res.status(201).json(license);
  } catch (error) {
    console.error('Erreur création licence:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Mettre à jour le nombre max d'appareils
router.patch('/:id/max-devices', authenticateAdmin, (req, res) => {
  try {
    const { maxDevices } = req.body;
    const { getDatabase } = require('../services/database');
    const db = getDatabase();

    if (!maxDevices || maxDevices < 1) {
      return res.status(400).json({ error: 'maxDevices doit être au moins 1' });
    }

    db.prepare('UPDATE restaurants SET max_devices = ?, updated_at = ? WHERE id = ?')
      .run(parseInt(maxDevices), Date.now(), req.params.id);

    res.json({ success: true, maxDevices: parseInt(maxDevices) });
  } catch (error) {
    console.error('Erreur mise à jour max_devices:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Mettre à jour le nombre max d'utilisateurs
router.patch('/:id/max-users', authenticateAdmin, (req, res) => {
  try {
    const { maxUsers } = req.body;
    const { getDatabase } = require('../services/database');
    const db = getDatabase();

    if (!maxUsers || maxUsers < 4) {
      return res.status(400).json({ error: 'maxUsers doit être au moins 4' });
    }

    // Ajouter la colonne si elle n'existe pas
    try { db.exec(`ALTER TABLE restaurants ADD COLUMN max_users INTEGER DEFAULT 4`); } catch (e) {}

    db.prepare('UPDATE restaurants SET max_users = ?, updated_at = ? WHERE id = ?')
      .run(parseInt(maxUsers), Date.now(), req.params.id);

    res.json({ success: true, maxUsers: parseInt(maxUsers) });
  } catch (error) {
    console.error('Erreur mise à jour max_users:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir le nombre d'utilisateurs d'un restaurant
router.get('/:id/users-count', authenticateAdmin, (req, res) => {
  try {
    const { getDatabase } = require('../services/database');
    const db = getDatabase();
    const restaurantId = req.params.id;

    // Récupérer max_users du restaurant
    const restaurant = db.prepare(`
      SELECT max_users FROM restaurants WHERE id = ?
    `).get(restaurantId);

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant non trouvé' });
    }

    const maxUsers = restaurant.max_users || 4;

    // Compter les utilisateurs dans restaurant_users (utilisateurs créés via l'app)
    let restaurantUsersCount = 0;
    try {
      const result = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_users WHERE restaurant_id = ?
      `).get(restaurantId);
      restaurantUsersCount = result?.count || 0;
    } catch (e) {
      console.log('Table restaurant_users non disponible');
    }

    // Compter les utilisateurs cloud (si licence existe)
    let cloudUsersCount = 0;
    try {
      const license = db.prepare(`
        SELECT id FROM licenses WHERE restaurant_id = ? AND status = 'active' LIMIT 1
      `).get(restaurantId);

      if (license) {
        const result = db.prepare(`
          SELECT COUNT(*) as count FROM cloud_users WHERE license_id = ?
        `).get(license.id);
        cloudUsersCount = result?.count || 0;
      }
    } catch (e) {
      console.log('Erreur comptage cloud_users:', e.message);
    }

    // L'admin compte comme 1, plus les utilisateurs créés
    // Note: Si restaurant_users existe, l'admin est déjà dedans
    const currentUsers = restaurantUsersCount > 0 ? restaurantUsersCount : (cloudUsersCount + 1);

    res.json({
      currentUsers,
      maxUsers,
      restaurantUsersCount,
      cloudUsersCount,
      canCreateMore: currentUsers < maxUsers
    });
  } catch (error) {
    console.error('Erreur comptage utilisateurs:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir les appareils connectés d'un restaurant
router.get('/:id/devices', authenticateAdmin, (req, res) => {
  try {
    const { getDatabase } = require('../services/database');
    const db = getDatabase();

    // Récupérer les infos du restaurant
    const restaurant = db.prepare(`
      SELECT id, name, max_devices, is_active
      FROM restaurants WHERE id = ?
    `).get(req.params.id);

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant non trouvé' });
    }

    // Récupérer les appareils connectés
    let devices = [];
    try {
      devices = db.prepare(`
        SELECT id, device_id, device_name, device_type, user_name, ip_address,
               connected_at, last_ping, is_online
        FROM active_cloud_devices
        WHERE restaurant_id = ?
        ORDER BY last_ping DESC
      `).all(req.params.id);
    } catch (e) {
      // Table peut ne pas exister
      console.log('Table active_cloud_devices non disponible:', e.message);
    }

    const activeCount = devices.filter(d => d.is_online).length;

    res.json({
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        maxDevices: restaurant.max_devices || 5,
        isActive: restaurant.is_active === 1
      },
      activeDevices: activeCount,
      devices
    });
  } catch (error) {
    console.error('Erreur récupération appareils:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Déconnecter un appareil d'un restaurant
router.delete('/:id/devices/:deviceId', authenticateAdmin, (req, res) => {
  try {
    const { getDatabase } = require('../services/database');
    const db = getDatabase();

    db.prepare(`
      DELETE FROM active_cloud_devices
      WHERE restaurant_id = ? AND device_id = ?
    `).run(req.params.id, req.params.deviceId);

    res.json({ success: true });
  } catch (error) {
    console.error('Erreur déconnexion appareil:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Déconnecter tous les appareils d'un restaurant
router.delete('/:id/devices', authenticateAdmin, (req, res) => {
  try {
    const { getDatabase } = require('../services/database');
    const db = getDatabase();

    db.prepare('DELETE FROM active_cloud_devices WHERE restaurant_id = ?').run(req.params.id);
    db.prepare('DELETE FROM cloud_refresh_tokens WHERE restaurant_id = ?').run(req.params.id);

    res.json({ success: true, message: 'Tous les appareils ont été déconnectés' });
  } catch (error) {
    console.error('Erreur déconnexion appareils:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
