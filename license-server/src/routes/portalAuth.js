/**
 * Routes d'authentification pour le portail web admin
 * Gère la connexion des propriétaires de restaurants et des super admins
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../services/database');

const PORTAL_JWT_SECRET = process.env.PORTAL_JWT_SECRET || process.env.JWT_SECRET || 'portal-secret-change-in-production';
const PORTAL_TOKEN_EXPIRY = '7d';

// Avertissement si ni PORTAL_JWT_SECRET ni JWT_SECRET n'est défini dans l'environnement
if (!process.env.PORTAL_JWT_SECRET && !process.env.JWT_SECRET) {
  console.warn('  ATTENTION: PORTAL_JWT_SECRET non défini! Utilisez une clé secrète en production.');
}

// Middleware d'authentification portail
function authenticatePortal(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: 'Token manquant' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, PORTAL_JWT_SECRET);
    req.portalUser = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token invalide ou expiré' });
  }
}

// Middleware d'autorisation restaurant
function authorizeRestaurant(req, res, next) {
  const requestedId = req.params.restaurantId;
  if (req.portalUser.role === 'super_admin' || req.portalUser.role === 'admin') {
    return next();
  }
  if (req.portalUser.restaurantId !== requestedId) {
    return res.status(403).json({ error: 'Accès refusé à ce restaurant' });
  }
  next();
}

/**
 * POST /api/portal/login
 * Connexion au portail (restaurant owner ou super admin)
 */
router.post('/login', (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Nom d\'utilisateur et mot de passe requis' });
    }

    const db = getDatabase();

    // 1. Vérifier si c'est un super admin du license server
    const admin = db.prepare('SELECT * FROM admins WHERE username = ? AND is_active = 1').get(username);
    if (admin && bcrypt.compareSync(password, admin.password_hash)) {
      const token = jwt.sign(
        { id: admin.id, username: admin.username, role: admin.role, fullName: admin.full_name },
        PORTAL_JWT_SECRET,
        { expiresIn: PORTAL_TOKEN_EXPIRY }
      );

      db.prepare('UPDATE admins SET last_login = ? WHERE id = ?').run(Date.now(), admin.id);

      return res.json({
        success: true,
        token,
        user: {
          id: admin.id,
          username: admin.username,
          fullName: admin.full_name,
          role: admin.role,
          restaurantId: null // Super admin = accès à tous
        }
      });
    }

    // 2. Vérifier si c'est un utilisateur portail (propriétaire restaurant)
    const portalUser = db.prepare('SELECT * FROM restaurant_portal_users WHERE username = ? AND is_active = 1').get(username);
    if (portalUser && bcrypt.compareSync(password, portalUser.password_hash)) {
      // Vérifier que le restaurant est actif
      const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ? AND is_active = 1').get(portalUser.restaurant_id);
      if (!restaurant) {
        return res.status(403).json({ error: 'Restaurant inactif ou supprimé' });
      }

      const token = jwt.sign(
        {
          id: portalUser.id,
          username: portalUser.username,
          role: 'restaurant_owner',
          restaurantId: portalUser.restaurant_id,
          fullName: portalUser.full_name
        },
        PORTAL_JWT_SECRET,
        { expiresIn: PORTAL_TOKEN_EXPIRY }
      );

      db.prepare('UPDATE restaurant_portal_users SET last_login = ? WHERE id = ?').run(Date.now(), portalUser.id);

      return res.json({
        success: true,
        token,
        user: {
          id: portalUser.id,
          username: portalUser.username,
          fullName: portalUser.full_name,
          role: 'restaurant_owner',
          restaurantId: portalUser.restaurant_id,
          restaurantName: restaurant.name
        }
      });
    }

    return res.status(401).json({ error: 'Identifiants incorrects' });
  } catch (error) {
    console.error('Erreur login portail:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

/**
 * GET /api/portal/me
 * Informations de l'utilisateur connecté
 */
router.get('/me', authenticatePortal, (req, res) => {
  try {
    const db = getDatabase();
    const user = req.portalUser;

    let restaurants = [];
    if (user.role === 'super_admin' || user.role === 'admin') {
      restaurants = db.prepare('SELECT id, name, establishment_type, is_active FROM restaurants WHERE is_active = 1').all();
    } else if (user.restaurantId) {
      const r = db.prepare('SELECT id, name, establishment_type, is_active FROM restaurants WHERE id = ?').get(user.restaurantId);
      if (r) restaurants = [r];
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        restaurantId: user.restaurantId || null
      },
      restaurants
    });
  } catch (error) {
    console.error('Erreur /me portail:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

/**
 * POST /api/portal/register
 * Créer un compte portail pour un restaurant (super admin uniquement)
 */
router.post('/register', authenticatePortal, (req, res) => {
  try {
    if (req.portalUser.role !== 'super_admin' && req.portalUser.role !== 'admin') {
      return res.status(403).json({ error: 'Accès refusé' });
    }

    const { restaurantId, username, password, fullName } = req.body;
    if (!restaurantId || !username || !password) {
      return res.status(400).json({ error: 'restaurantId, username et password requis' });
    }

    const db = getDatabase();

    // Vérifier que le restaurant existe
    const restaurant = db.prepare('SELECT id FROM restaurants WHERE id = ?').get(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant non trouvé' });
    }

    // Vérifier unicité du username
    const existing = db.prepare('SELECT id FROM restaurant_portal_users WHERE username = ?').get(username);
    if (existing) {
      return res.status(409).json({ error: 'Nom d\'utilisateur déjà pris' });
    }

    const id = uuidv4();
    const passwordHash = bcrypt.hashSync(password, 10);

    db.prepare(
      `INSERT INTO restaurant_portal_users (id, restaurant_id, username, password_hash, full_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, restaurantId, username, passwordHash, fullName || username, Date.now());

    res.json({
      success: true,
      user: { id, restaurantId, username, fullName: fullName || username }
    });
  } catch (error) {
    console.error('Erreur register portail:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = {
  router,
  authenticatePortal,
  authorizeRestaurant
};
