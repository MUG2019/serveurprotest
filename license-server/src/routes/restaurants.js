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

// Créer un restaurant
router.post('/', authenticateAdmin, (req, res) => {
  try {
    const { name, ownerName, email, phone, address, country, city, notes, adminUsername, adminPassword } = req.body;

    if (!name || !ownerName) {
      return res.status(400).json({ error: 'Nom et propriétaire requis' });
    }

    if (!adminUsername || !adminPassword) {
      return res.status(400).json({ error: 'Identifiants admin (adminUsername et adminPassword) requis' });
    }

    if (adminPassword.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe admin doit contenir au moins 6 caractères' });
    }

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

// Ajouter une licence à un restaurant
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

module.exports = router;
