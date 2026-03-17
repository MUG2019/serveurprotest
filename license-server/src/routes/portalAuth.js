/**
 * Routes d'authentification pour le portail web admin
 * Gère la connexion des propriétaires de restaurants et des super admins
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../services/database');

// Configuration du token portail
const PORTAL_TOKEN_EXPIRY = '7d';
const JWT_ALGORITHM = 'HS256';

/**
 * Récupère le secret JWT du portail de manière sécurisée
 */
const getPortalJwtSecret = () => {
  const portalSecret = process.env.PORTAL_JWT_SECRET;
  const jwtSecret = process.env.JWT_SECRET;
  const isProduction = process.env.NODE_ENV === 'production';

  // Liste des secrets dangereux à rejeter
  const DANGEROUS_DEFAULTS = [
    'portal-secret-change-in-production',
    'change-in-production',
    'secret',
    'password'
  ];

  if (isProduction) {
    // En production, exiger PORTAL_JWT_SECRET ou JWT_SECRET
    const secret = portalSecret || jwtSecret;

    if (!secret) {
      console.error('');
      console.error('╔════════════════════════════════════════════════════════════╗');
      console.error('║           ERREUR CRITIQUE DE SÉCURITÉ                      ║');
      console.error('╠════════════════════════════════════════════════════════════╣');
      console.error('║  PORTAL_JWT_SECRET non configuré en production!            ║');
      console.error('║                                                            ║');
      console.error('║  Générez un secret avec:                                   ║');
      console.error('║  node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
      console.error('║                                                            ║');
      console.error('║  Puis ajoutez dans .env:                                   ║');
      console.error('║  PORTAL_JWT_SECRET=votre_secret                            ║');
      console.error('╚════════════════════════════════════════════════════════════╝');
      console.error('');
      process.exit(1);
    }

    // Vérifier que le secret n'est pas une valeur par défaut
    const secretLower = secret.toLowerCase();
    for (const dangerous of DANGEROUS_DEFAULTS) {
      if (secretLower.includes(dangerous)) {
        console.error('❌ PORTAL_JWT_SECRET contient une valeur par défaut dangereuse!');
        process.exit(1);
      }
    }

    // Vérifier la longueur minimale
    if (secret.length < 32) {
      console.error('❌ PORTAL_JWT_SECRET trop court! Minimum 32 caractères requis.');
      process.exit(1);
    }

    // Recommander d'utiliser un secret différent du JWT_SECRET principal
    if (portalSecret && jwtSecret && portalSecret === jwtSecret) {
      console.warn('⚠️  PORTAL_JWT_SECRET identique à JWT_SECRET. Recommandé: utilisez des secrets différents.');
    }

    return secret;
  }

  // En développement
  if (!portalSecret && !jwtSecret) {
    const devSecret = 'dev-portal-' + crypto.randomBytes(16).toString('hex');
    console.warn('⚠️  MODE DEV: PORTAL_JWT_SECRET non défini, secret temporaire généré.');
    return devSecret;
  }

  return portalSecret || jwtSecret;
};

const PORTAL_JWT_SECRET = getPortalJwtSecret();

// Rate limiters
const { loginLimiter, checkLoginBlock, resetLoginAttempts } = require('../config/rateLimiters');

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
 * Accepte username OU email pour unifier avec la connexion mobile
 * Rate limited: 5 tentatives par 15 minutes
 */
router.post('/login', checkLoginBlock, loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Identifiant et mot de passe requis' });
    }

    const db = getDatabase();
    const isEmail = username.includes('@');

    // 1. Vérifier si c'est un super admin du license server
    const admin = db.prepare('SELECT * FROM admins WHERE username = ? AND is_active = 1').get(username);
    if (admin && bcrypt.compareSync(password, admin.password_hash)) {
      resetLoginAttempts(req);

      const token = jwt.sign(
        { id: admin.id, username: admin.username, role: admin.role, fullName: admin.full_name },
        PORTAL_JWT_SECRET,
        { expiresIn: PORTAL_TOKEN_EXPIRY }
      );

      db.prepare('UPDATE admins SET last_login = ? WHERE id = ?').run(Date.now(), admin.id);

      console.log(`✅ Login admin réussi: ${username}`);

      return res.json({
        success: true,
        token,
        user: {
          id: admin.id,
          username: admin.username,
          fullName: admin.full_name,
          role: admin.role,
          restaurantId: null
        }
      });
    }

    // 2. Si c'est un email, vérifier dans restaurant_admins (même table que mobile)
    if (isEmail) {
      const restaurantAdmin = db.prepare(`
        SELECT ra.*, r.name as restaurant_name, r.is_active as restaurant_active
        FROM restaurant_admins ra
        JOIN restaurants r ON ra.restaurant_id = r.id
        WHERE ra.email = ? AND ra.is_active = 1
      `).get(username.toLowerCase());

      if (restaurantAdmin) {
        const validPassword = await bcrypt.compare(password, restaurantAdmin.password_hash);
        if (validPassword) {
          if (!restaurantAdmin.restaurant_active) {
            return res.status(403).json({ error: 'Restaurant inactif ou supprimé' });
          }

          resetLoginAttempts(req);

          const token = jwt.sign(
            {
              id: restaurantAdmin.id,
              username: restaurantAdmin.email,
              role: 'restaurant_owner',
              restaurantId: restaurantAdmin.restaurant_id,
              fullName: restaurantAdmin.name
            },
            PORTAL_JWT_SECRET,
            { expiresIn: PORTAL_TOKEN_EXPIRY }
          );

          db.prepare(`UPDATE restaurant_admins SET last_login = datetime('now') WHERE id = ?`).run(restaurantAdmin.id);

          console.log(`✅ Login restaurant admin (email) réussi: ${username}`);

          return res.json({
            success: true,
            token,
            user: {
              id: restaurantAdmin.id,
              username: restaurantAdmin.email,
              fullName: restaurantAdmin.name,
              role: 'restaurant_owner',
              restaurantId: restaurantAdmin.restaurant_id,
              restaurantName: restaurantAdmin.restaurant_name
            }
          });
        }
      }
    }

    // 3. Vérifier si c'est un utilisateur portail (par username)
    const portalUser = db.prepare('SELECT * FROM restaurant_portal_users WHERE username = ? AND is_active = 1').get(username);
    if (portalUser && bcrypt.compareSync(password, portalUser.password_hash)) {
      const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ? AND is_active = 1').get(portalUser.restaurant_id);
      if (!restaurant) {
        return res.status(403).json({ error: 'Restaurant inactif ou supprimé' });
      }

      resetLoginAttempts(req);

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

      console.log(`✅ Login restaurant owner réussi: ${username}`);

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

    console.warn(`⚠️ Tentative de login échouée pour: ${username}`);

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
