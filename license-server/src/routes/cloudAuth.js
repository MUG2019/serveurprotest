/**
 * Routes d'authentification Cloud - Système simplifié
 * Sans licences - identification par email admin
 * Gestion des limites d'appareils par restaurant
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

// Rate limiting - ne bloque que les tentatives échouées
const {
  checkLoginBlock,
  recordFailedLogin,
  resetLoginAttempts,
  getRemainingAttempts
} = require('../config/rateLimiters');

// Configuration
const JWT_SECRET = process.env.JWT_SECRET || 'cloud-jwt-secret-change-in-production';
const JWT_EXPIRES_IN = '24h';

// Fonction pour s'assurer que la table active_cloud_devices existe avec les bons index
function ensureDevicesTable(db) {
  try {
    // Créer la table si elle n'existe pas
    db.prepare(`
      CREATE TABLE IF NOT EXISTS active_cloud_devices (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        device_name TEXT,
        device_type TEXT,
        user_id TEXT,
        user_name TEXT,
        ip_address TEXT,
        connected_at TEXT DEFAULT (datetime('now')),
        last_ping TEXT DEFAULT (datetime('now')),
        is_online INTEGER DEFAULT 1,
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      )
    `).run();

    // Créer l'index unique si nécessaire
    db.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_active_devices_unique
      ON active_cloud_devices(restaurant_id, device_id)
    `).run();

    // Créer l'index restaurant si nécessaire
    db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_active_devices_restaurant
      ON active_cloud_devices(restaurant_id)
    `).run();
  } catch (error) {
    console.error('[CloudAuth] Erreur init table devices:', error.message);
  }
}

/**
 * POST /auth/cloud/login
 * Connexion administrateur avec email/password
 * Trouve automatiquement le restaurant via l'email
 */
router.post('/login', checkLoginBlock, async (req, res) => {
  try {
    const { email, password, deviceId, deviceName } = req.body;
    const db = req.app.locals.db;

    // S'assurer que la table des appareils existe
    ensureDevicesTable(db);

    console.log(`[CloudAuth] Tentative login admin: ${email}, deviceId: ${deviceId}, deviceName: ${deviceName}`);

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email et mot de passe requis',
      });
    }

    // Chercher l'admin dans restaurant_admins
    const admin = db.prepare(`
      SELECT ra.*, r.name as restaurant_name, r.max_devices, r.is_active as restaurant_active
      FROM restaurant_admins ra
      JOIN restaurants r ON ra.restaurant_id = r.id
      WHERE ra.email = ? AND ra.is_active = 1
    `).get(email.toLowerCase());

    if (!admin) {
      // Enregistrer la tentative échouée
      const { attemptsLeft } = recordFailedLogin(req);
      return res.status(401).json({
        success: false,
        message: 'Identifiants incorrects',
        attemptsLeft,
      });
    }

    // Vérifier le mot de passe
    const validPassword = await bcrypt.compare(password, admin.password_hash);
    if (!validPassword) {
      // Enregistrer la tentative échouée
      const { attemptsLeft } = recordFailedLogin(req);
      return res.status(401).json({
        success: false,
        message: 'Identifiants incorrects',
        attemptsLeft,
      });
    }

    // Vérifier que le restaurant est actif
    if (!admin.restaurant_active) {
      return res.status(403).json({
        success: false,
        message: 'Restaurant désactivé. Contactez l\'administrateur.',
        code: 'RESTAURANT_BLOCKED',
      });
    }

    // Login réussi - réinitialiser les tentatives échouées
    resetLoginAttempts(req);

    // Vérifier la limite d'appareils si deviceId fourni
    if (deviceId) {
      const deviceCheck = checkDeviceLimit(db, admin.restaurant_id, admin.max_devices, deviceId);
      if (!deviceCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: deviceCheck.message,
          code: 'DEVICE_LIMIT_EXCEEDED',
          maxDevices: admin.max_devices,
          activeDevices: deviceCheck.activeDevices,
        });
      }

      // Enregistrer/mettre à jour l'appareil connecté
      registerDevice(db, admin.restaurant_id, deviceId, deviceName, admin.id, admin.name);
    }

    // Générer les tokens
    const accessToken = jwt.sign(
      {
        userId: admin.id,
        email: admin.email,
        role: 'admin',
        restaurantId: admin.restaurant_id,
        restaurantName: admin.restaurant_name,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    const refreshToken = uuidv4();

    // Sauvegarder le refresh token
    db.prepare(`
      INSERT INTO cloud_refresh_tokens (token, user_id, user_type, restaurant_id, expires_at)
      VALUES (?, ?, 'admin', ?, datetime('now', '+30 days'))
    `).run(refreshToken, admin.id, admin.restaurant_id);

    // Mettre à jour last_login
    db.prepare(`
      UPDATE restaurant_admins SET last_login = datetime('now') WHERE id = ?
    `).run(admin.id);

    res.json({
      success: true,
      token: accessToken,
      refreshToken,
      restaurantId: admin.restaurant_id,
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: 'admin',
      },
      restaurant: {
        id: admin.restaurant_id,
        name: admin.restaurant_name,
        maxDevices: admin.max_devices,
      },
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur login admin:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /auth/cloud/staff-login
 * Connexion personnel avec email restaurant + PIN
 * Cherche d'abord dans cloud_staff, puis dans restaurant_users
 */
router.post('/staff-login', checkLoginBlock, async (req, res) => {
  try {
    const { restaurantEmail, pin, deviceId, deviceName } = req.body;
    const db = req.app.locals.db;

    if (!restaurantEmail || !pin) {
      return res.status(400).json({
        success: false,
        message: 'Email restaurant et PIN requis',
      });
    }

    // Trouver le restaurant via l'email admin
    const admin = db.prepare(`
      SELECT ra.restaurant_id, r.name as restaurant_name, r.max_devices, r.is_active
      FROM restaurant_admins ra
      JOIN restaurants r ON ra.restaurant_id = r.id
      WHERE ra.email = ?
    `).get(restaurantEmail.toLowerCase());

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Restaurant non trouvé',
      });
    }

    // Vérifier que le restaurant est actif
    if (!admin.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Restaurant désactivé. Contactez l\'administrateur.',
        code: 'RESTAURANT_BLOCKED',
      });
    }

    // Chercher d'abord dans cloud_staff par PIN direct
    let user = db.prepare(`
      SELECT id, name, role, pin FROM cloud_staff
      WHERE restaurant_id = ? AND pin = ? AND is_active = 1
    `).get(admin.restaurant_id, pin);

    let userSource = 'cloud_staff';

    // Si non trouvé, chercher dans restaurant_users avec pin_hash
    if (!user) {
      // Récupérer tous les utilisateurs actifs avec un PIN
      const users = db.prepare(`
        SELECT id, full_name as name, role, pin_hash FROM restaurant_users
        WHERE restaurant_id = ? AND is_active = 1 AND pin_hash IS NOT NULL
      `).all(admin.restaurant_id);

      // Vérifier le PIN hashé pour chaque utilisateur
      for (const u of users) {
        const validPin = await bcrypt.compare(String(pin), u.pin_hash);
        if (validPin) {
          user = u;
          userSource = 'restaurant_users';
          break;
        }
      }
    }

    if (!user) {
      // Enregistrer la tentative échouée
      const { attemptsLeft } = recordFailedLogin(req);
      return res.status(401).json({
        success: false,
        message: 'Code PIN incorrect',
        attemptsLeft,
      });
    }

    // Login réussi - réinitialiser les tentatives échouées
    resetLoginAttempts(req);

    // Vérifier la limite d'appareils si deviceId fourni
    if (deviceId) {
      const deviceCheck = checkDeviceLimit(db, admin.restaurant_id, admin.max_devices, deviceId);
      if (!deviceCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: deviceCheck.message,
          code: 'DEVICE_LIMIT_EXCEEDED',
          maxDevices: admin.max_devices,
          activeDevices: deviceCheck.activeDevices,
        });
      }

      registerDevice(db, admin.restaurant_id, deviceId, deviceName, user.id, user.name);
    }

    // Générer les tokens
    const accessToken = jwt.sign(
      {
        userId: user.id,
        name: user.name,
        role: user.role,
        restaurantId: admin.restaurant_id,
        restaurantName: admin.restaurant_name,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    const refreshToken = uuidv4();

    db.prepare(`
      INSERT INTO cloud_refresh_tokens (token, user_id, user_type, restaurant_id, expires_at)
      VALUES (?, ?, 'staff', ?, datetime('now', '+30 days'))
    `).run(refreshToken, user.id, admin.restaurant_id);

    // Mettre à jour last_login dans la bonne table
    if (userSource === 'cloud_staff') {
      db.prepare(`UPDATE cloud_staff SET last_login = datetime('now') WHERE id = ?`).run(user.id);
    } else {
      db.prepare(`UPDATE restaurant_users SET last_login = ? WHERE id = ?`).run(Date.now(), user.id);
    }

    res.json({
      success: true,
      token: accessToken,
      refreshToken,
      restaurantId: admin.restaurant_id,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
      restaurant: {
        id: admin.restaurant_id,
        name: admin.restaurant_name,
      },
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur login staff PIN:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /auth/cloud/staff-login-password
 * Connexion personnel avec email restaurant + username + password
 * Cherche d'abord dans cloud_staff, puis dans restaurant_users
 */
router.post('/staff-login-password', checkLoginBlock, async (req, res) => {
  try {
    const { restaurantEmail, username, password, deviceId, deviceName } = req.body;
    const db = req.app.locals.db;

    if (!restaurantEmail || !username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email restaurant, nom d\'utilisateur et mot de passe requis',
      });
    }

    // Trouver le restaurant via l'email admin
    const admin = db.prepare(`
      SELECT ra.restaurant_id, r.name as restaurant_name, r.max_devices, r.is_active
      FROM restaurant_admins ra
      JOIN restaurants r ON ra.restaurant_id = r.id
      WHERE ra.email = ?
    `).get(restaurantEmail.toLowerCase());

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Restaurant non trouvé',
      });
    }

    if (!admin.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Restaurant désactivé. Contactez l\'administrateur.',
        code: 'RESTAURANT_BLOCKED',
      });
    }

    // Chercher d'abord dans cloud_staff
    let user = db.prepare(`
      SELECT id, username, password_hash, name, role, is_active FROM cloud_staff
      WHERE restaurant_id = ? AND username = ? AND is_active = 1
    `).get(admin.restaurant_id, username);

    let userSource = 'cloud_staff';

    // Si non trouvé, chercher dans restaurant_users
    if (!user) {
      user = db.prepare(`
        SELECT id, username, password_hash, full_name as name, role, is_active FROM restaurant_users
        WHERE restaurant_id = ? AND username = ? AND is_active = 1
      `).get(admin.restaurant_id, username);
      userSource = 'restaurant_users';
    }

    if (!user) {
      // Enregistrer la tentative échouée
      const { attemptsLeft } = recordFailedLogin(req);
      return res.status(401).json({
        success: false,
        message: 'Utilisateur non trouvé',
        attemptsLeft,
      });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      // Enregistrer la tentative échouée
      const { attemptsLeft } = recordFailedLogin(req);
      return res.status(401).json({
        success: false,
        message: 'Mot de passe incorrect',
        attemptsLeft,
      });
    }

    // Login réussi - réinitialiser les tentatives échouées
    resetLoginAttempts(req);

    // Vérifier la limite d'appareils
    if (deviceId) {
      const deviceCheck = checkDeviceLimit(db, admin.restaurant_id, admin.max_devices, deviceId);
      if (!deviceCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: deviceCheck.message,
          code: 'DEVICE_LIMIT_EXCEEDED',
          maxDevices: admin.max_devices,
          activeDevices: deviceCheck.activeDevices,
        });
      }

      registerDevice(db, admin.restaurant_id, deviceId, deviceName, user.id, user.name);
    }

    const accessToken = jwt.sign(
      {
        userId: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        restaurantId: admin.restaurant_id,
        restaurantName: admin.restaurant_name,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    const refreshToken = uuidv4();

    db.prepare(`
      INSERT INTO cloud_refresh_tokens (token, user_id, user_type, restaurant_id, expires_at)
      VALUES (?, ?, 'staff', ?, datetime('now', '+30 days'))
    `).run(refreshToken, user.id, admin.restaurant_id);

    // Mettre à jour last_login dans la bonne table
    if (userSource === 'cloud_staff') {
      db.prepare(`UPDATE cloud_staff SET last_login = datetime('now') WHERE id = ?`).run(user.id);
    } else {
      db.prepare(`UPDATE restaurant_users SET last_login = ? WHERE id = ?`).run(Date.now(), user.id);
    }

    res.json({
      success: true,
      token: accessToken,
      refreshToken,
      restaurantId: admin.restaurant_id,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
      restaurant: {
        id: admin.restaurant_id,
        name: admin.restaurant_name,
      },
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur login staff password:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /auth/cloud/login-username-only
 * Connexion avec username + password uniquement (sans email restaurant)
 * Recherche dans cloud_staff et restaurant_users
 */
router.post('/login-username-only', checkLoginBlock, async (req, res) => {
  try {
    const { username, password, deviceId, deviceName } = req.body;
    const db = req.app.locals.db;

    // S'assurer que la table des appareils existe
    ensureDevicesTable(db);

    console.log(`[CloudAuth] Tentative login username-only: ${username}, deviceId: ${deviceId}`);

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Nom d\'utilisateur et mot de passe requis',
      });
    }

    let user = null;
    let userSource = null;
    let restaurantInfo = null;

    // Chercher d'abord dans cloud_staff
    const cloudStaffUser = db.prepare(`
      SELECT cs.*, r.name as restaurant_name, r.max_devices, r.is_active as restaurant_active
      FROM cloud_staff cs
      JOIN restaurants r ON cs.restaurant_id = r.id
      WHERE cs.username = ? AND cs.is_active = 1
    `).get(username);

    if (cloudStaffUser) {
      const validPassword = await bcrypt.compare(password, cloudStaffUser.password_hash);
      if (validPassword) {
        user = cloudStaffUser;
        userSource = 'cloud_staff';
        restaurantInfo = {
          id: cloudStaffUser.restaurant_id,
          name: cloudStaffUser.restaurant_name,
          maxDevices: cloudStaffUser.max_devices,
          isActive: cloudStaffUser.restaurant_active
        };
      }
    }

    // Si non trouvé, chercher dans restaurant_users
    if (!user) {
      const restaurantUser = db.prepare(`
        SELECT ru.*, r.name as restaurant_name, r.max_devices, r.is_active as restaurant_active
        FROM restaurant_users ru
        JOIN restaurants r ON ru.restaurant_id = r.id
        WHERE ru.username = ? AND ru.is_active = 1
      `).get(username);

      if (restaurantUser) {
        const validPassword = await bcrypt.compare(password, restaurantUser.password_hash);
        if (validPassword) {
          user = restaurantUser;
          user.name = restaurantUser.full_name;
          userSource = 'restaurant_users';
          restaurantInfo = {
            id: restaurantUser.restaurant_id,
            name: restaurantUser.restaurant_name,
            maxDevices: restaurantUser.max_devices,
            isActive: restaurantUser.restaurant_active
          };
        }
      }
    }

    // Si non trouvé, chercher dans restaurant_admins (par username si existe)
    if (!user) {
      const adminUser = db.prepare(`
        SELECT ra.*, r.name as restaurant_name, r.max_devices, r.is_active as restaurant_active
        FROM restaurant_admins ra
        JOIN restaurants r ON ra.restaurant_id = r.id
        WHERE (ra.username = ? OR ra.email = ?) AND ra.is_active = 1
      `).get(username, username);

      if (adminUser) {
        const validPassword = await bcrypt.compare(password, adminUser.password_hash);
        if (validPassword) {
          user = adminUser;
          userSource = 'admin';
          restaurantInfo = {
            id: adminUser.restaurant_id,
            name: adminUser.restaurant_name,
            maxDevices: adminUser.max_devices,
            isActive: adminUser.restaurant_active
          };
        }
      }
    }

    if (!user) {
      // Enregistrer la tentative échouée
      const { attemptsLeft } = recordFailedLogin(req);
      return res.status(401).json({
        success: false,
        message: 'Identifiants incorrects',
        attemptsLeft,
      });
    }

    // Vérifier que le restaurant est actif
    if (!restaurantInfo.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Restaurant désactivé. Contactez l\'administrateur.',
        code: 'RESTAURANT_BLOCKED',
      });
    }

    // Login réussi - réinitialiser les tentatives échouées
    resetLoginAttempts(req);

    // Vérifier la limite d'appareils si deviceId fourni
    if (deviceId) {
      const deviceCheck = checkDeviceLimit(db, restaurantInfo.id, restaurantInfo.maxDevices, deviceId);
      if (!deviceCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: deviceCheck.message,
          code: 'DEVICE_LIMIT_EXCEEDED',
          maxDevices: restaurantInfo.maxDevices,
          activeDevices: deviceCheck.activeDevices,
        });
      }

      registerDevice(db, restaurantInfo.id, deviceId, deviceName, user.id, user.name);
    }

    // Générer les tokens
    const accessToken = jwt.sign(
      {
        userId: user.id,
        name: user.name,
        username: user.username || username,
        role: userSource === 'admin' ? 'admin' : user.role,
        restaurantId: restaurantInfo.id,
        restaurantName: restaurantInfo.name,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    const refreshToken = uuidv4();

    db.prepare(`
      INSERT INTO cloud_refresh_tokens (token, user_id, user_type, restaurant_id, expires_at)
      VALUES (?, ?, ?, ?, datetime('now', '+30 days'))
    `).run(refreshToken, user.id, userSource === 'admin' ? 'admin' : 'staff', restaurantInfo.id);

    // Mettre à jour last_login
    if (userSource === 'cloud_staff') {
      db.prepare(`UPDATE cloud_staff SET last_login = datetime('now') WHERE id = ?`).run(user.id);
    } else if (userSource === 'restaurant_users') {
      db.prepare(`UPDATE restaurant_users SET last_login = ? WHERE id = ?`).run(Date.now(), user.id);
    } else if (userSource === 'admin') {
      db.prepare(`UPDATE restaurant_admins SET last_login = datetime('now') WHERE id = ?`).run(user.id);
    }

    console.log(`[CloudAuth] ✅ Login username-only réussi: ${username} -> restaurant ${restaurantInfo.name}`);

    res.json({
      success: true,
      token: accessToken,
      refreshToken,
      restaurantId: restaurantInfo.id,
      user: {
        id: user.id,
        name: user.name,
        username: user.username || username,
        role: userSource === 'admin' ? 'admin' : user.role,
      },
      restaurant: {
        id: restaurantInfo.id,
        name: restaurantInfo.name,
      },
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur login username-only:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /auth/cloud/refresh
 * Rafraîchir le token d'accès
 */
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const db = req.app.locals.db;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token requis',
      });
    }

    const tokenRecord = db.prepare(`
      SELECT * FROM cloud_refresh_tokens
      WHERE token = ? AND expires_at > datetime('now')
    `).get(refreshToken);

    if (!tokenRecord) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token invalide ou expiré',
      });
    }

    // Récupérer l'utilisateur et vérifier que le restaurant est toujours actif
    let user;
    let restaurantInfo;

    if (tokenRecord.user_type === 'admin') {
      user = db.prepare(`
        SELECT ra.*, r.name as restaurant_name, r.is_active as restaurant_active
        FROM restaurant_admins ra
        JOIN restaurants r ON ra.restaurant_id = r.id
        WHERE ra.id = ?
      `).get(tokenRecord.user_id);

      if (!user || !user.restaurant_active) {
        return res.status(403).json({
          success: false,
          message: 'Restaurant désactivé',
          code: 'RESTAURANT_BLOCKED',
        });
      }

      restaurantInfo = { id: user.restaurant_id, name: user.restaurant_name };
    } else {
      user = db.prepare(`
        SELECT cs.*, r.name as restaurant_name, r.is_active as restaurant_active
        FROM cloud_staff cs
        JOIN restaurants r ON cs.restaurant_id = r.id
        WHERE cs.id = ?
      `).get(tokenRecord.user_id);

      if (!user || !user.restaurant_active) {
        return res.status(403).json({
          success: false,
          message: 'Restaurant désactivé',
          code: 'RESTAURANT_BLOCKED',
        });
      }

      restaurantInfo = { id: user.restaurant_id, name: user.restaurant_name };
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Utilisateur non trouvé',
      });
    }

    const accessToken = jwt.sign(
      {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: tokenRecord.user_type === 'admin' ? 'admin' : user.role,
        restaurantId: restaurantInfo.id,
        restaurantName: restaurantInfo.name,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.json({
      success: true,
      token: accessToken,
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur refresh:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /auth/cloud/logout
 * Déconnexion - invalide le refresh token et libère l'appareil
 */
router.post('/logout', async (req, res) => {
  try {
    const { refreshToken, deviceId } = req.body;
    const db = req.app.locals.db;

    if (refreshToken) {
      // Récupérer l'info avant de supprimer
      const tokenInfo = db.prepare(`
        SELECT restaurant_id FROM cloud_refresh_tokens WHERE token = ?
      `).get(refreshToken);

      db.prepare(`DELETE FROM cloud_refresh_tokens WHERE token = ?`).run(refreshToken);

      // Marquer l'appareil comme déconnecté
      if (deviceId && tokenInfo) {
        db.prepare(`
          UPDATE active_cloud_devices
          SET is_online = 0
          WHERE restaurant_id = ? AND device_id = ?
        `).run(tokenInfo.restaurant_id, deviceId);
      }
    }

    res.json({ success: true });

  } catch (error) {
    console.error('[CloudAuth] Erreur logout:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /auth/cloud/register-staff
 * Créer un utilisateur staff (appelé par l'admin du restaurant)
 */
router.post('/register-staff', async (req, res) => {
  try {
    const { name, username, password, role, pin } = req.body;
    const db = req.app.locals.db;

    // Vérifier le token admin
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Non autorisé',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    if (decoded.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Réservé aux administrateurs',
      });
    }

    // Validation
    if (!name || !username || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'Nom, nom d\'utilisateur, mot de passe et rôle requis',
      });
    }

    if (username.length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Le nom d\'utilisateur doit contenir au moins 3 caractères',
      });
    }

    if (password.length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Le mot de passe doit contenir au moins 4 caractères',
      });
    }

    const validRoles = ['serveur', 'server', 'cuisine', 'kitchen', 'caisse', 'cashier', 'stock', 'stock_manager', 'manager', 'admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Rôle invalide. Rôles valides: ${validRoles.join(', ')}`,
      });
    }

    // Vérifier que le username n'existe pas déjà
    const existingUser = db.prepare(`
      SELECT id FROM cloud_staff WHERE restaurant_id = ? AND username = ?
    `).get(decoded.restaurantId, username);

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Ce nom d\'utilisateur est déjà utilisé',
      });
    }

    // Hasher le mot de passe
    const passwordHash = await bcrypt.hash(password, 10);

    // Créer l'utilisateur
    const userId = uuidv4();
    db.prepare(`
      INSERT INTO cloud_staff (id, restaurant_id, username, password_hash, name, role, pin, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
    `).run(userId, decoded.restaurantId, username, passwordHash, name, role, pin || null);

    res.status(201).json({
      success: true,
      user: {
        id: userId,
        username,
        name,
        role,
      },
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur register-staff:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * GET /auth/cloud/staff-list/:restaurantEmail
 * Liste publique du personnel pour l'écran de login
 * Combine les utilisateurs de cloud_staff et restaurant_users
 */
router.get('/staff-list/:restaurantEmail', async (req, res) => {
  try {
    const { restaurantEmail } = req.params;
    const db = req.app.locals.db;

    // Trouver le restaurant via l'email admin
    const admin = db.prepare(`
      SELECT ra.restaurant_id, r.name as restaurant_name, r.is_active
      FROM restaurant_admins ra
      JOIN restaurants r ON ra.restaurant_id = r.id
      WHERE ra.email = ?
    `).get(decodeURIComponent(restaurantEmail).toLowerCase());

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Restaurant non trouvé',
      });
    }

    if (!admin.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Restaurant désactivé',
        code: 'RESTAURANT_BLOCKED',
      });
    }

    // Récupérer les utilisateurs de cloud_staff
    const cloudStaff = db.prepare(`
      SELECT id, name, role, is_active, 'cloud_staff' as source
      FROM cloud_staff
      WHERE restaurant_id = ? AND is_active = 1
    `).all(admin.restaurant_id);

    // Récupérer les utilisateurs de restaurant_users
    const restaurantUsers = db.prepare(`
      SELECT id, full_name as name, role, is_active, 'restaurant_users' as source
      FROM restaurant_users
      WHERE restaurant_id = ? AND is_active = 1
    `).all(admin.restaurant_id);

    // Combiner et dédupliquer (par nom pour éviter les doublons)
    const allUsers = [...cloudStaff, ...restaurantUsers];
    const uniqueUsers = allUsers.reduce((acc, user) => {
      // Éviter les doublons basés sur le nom
      if (!acc.find(u => u.name.toLowerCase() === user.name.toLowerCase())) {
        acc.push(user);
      }
      return acc;
    }, []);

    // Trier par nom
    uniqueUsers.sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      success: true,
      restaurant: {
        id: admin.restaurant_id,
        name: admin.restaurant_name,
      },
      data: uniqueUsers,
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur get staff-list:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * GET /auth/cloud/staff
 * Liste les utilisateurs staff (authentifié admin)
 */
router.get('/staff', async (req, res) => {
  try {
    const db = req.app.locals.db;

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Non autorisé',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    if (decoded.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Réservé aux administrateurs',
      });
    }

    const users = db.prepare(`
      SELECT id, username, name, role, is_active, last_login, created_at
      FROM cloud_staff
      WHERE restaurant_id = ?
      ORDER BY created_at DESC
    `).all(decoded.restaurantId);

    res.json({
      success: true,
      data: users,
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur get staff:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * GET /auth/cloud/devices
 * Liste les appareils connectés au restaurant
 */
router.get('/devices', async (req, res) => {
  try {
    const db = req.app.locals.db;

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Non autorisé',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    if (decoded.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Réservé aux administrateurs',
      });
    }

    // Récupérer les infos du restaurant
    const restaurant = db.prepare(`
      SELECT max_devices FROM restaurants WHERE id = ?
    `).get(decoded.restaurantId);

    const devices = db.prepare(`
      SELECT id, device_id, device_name, device_type, user_name, ip_address, connected_at, last_ping, is_online
      FROM active_cloud_devices
      WHERE restaurant_id = ?
      ORDER BY last_ping DESC
    `).all(decoded.restaurantId);

    const activeCount = devices.filter(d => d.is_online).length;

    res.json({
      success: true,
      maxDevices: restaurant?.max_devices || 5,
      activeDevices: activeCount,
      devices,
    });

  } catch (error) {
    console.error('[CloudAuth] Erreur get devices:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * DELETE /auth/cloud/devices/:deviceId
 * Déconnecter un appareil
 */
router.delete('/devices/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const db = req.app.locals.db;

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Non autorisé',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    if (decoded.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Réservé aux administrateurs',
      });
    }

    db.prepare(`
      DELETE FROM active_cloud_devices
      WHERE restaurant_id = ? AND device_id = ?
    `).run(decoded.restaurantId, deviceId);

    res.json({ success: true });

  } catch (error) {
    console.error('[CloudAuth] Erreur delete device:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /auth/cloud/heartbeat
 * Mise à jour du ping de l'appareil
 */
router.post('/heartbeat', async (req, res) => {
  try {
    const { deviceId } = req.body;
    const db = req.app.locals.db;

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    if (deviceId) {
      db.prepare(`
        UPDATE active_cloud_devices
        SET last_ping = datetime('now'), is_online = 1
        WHERE restaurant_id = ? AND device_id = ?
      `).run(decoded.restaurantId, deviceId);
    }

    res.json({ success: true });

  } catch (error) {
    res.status(401).json({ success: false });
  }
});

// ============================================
// FONCTIONS UTILITAIRES
// ============================================

/**
 * Vérifie si un nouvel appareil peut se connecter
 */
function checkDeviceLimit(db, restaurantId, maxDevices, deviceId) {
  // Nettoyer les appareils inactifs (pas de ping depuis 5 minutes)
  db.prepare(`
    UPDATE active_cloud_devices
    SET is_online = 0
    WHERE restaurant_id = ? AND last_ping < datetime('now', '-5 minutes')
  `).run(restaurantId);

  // Vérifier si cet appareil est déjà connecté
  const existingDevice = db.prepare(`
    SELECT id FROM active_cloud_devices
    WHERE restaurant_id = ? AND device_id = ?
  `).get(restaurantId, deviceId);

  if (existingDevice) {
    // L'appareil est déjà enregistré, autoriser
    return { allowed: true };
  }

  // Compter les appareils actifs
  const activeCount = db.prepare(`
    SELECT COUNT(*) as count
    FROM active_cloud_devices
    WHERE restaurant_id = ? AND is_online = 1
  `).get(restaurantId);

  if (activeCount.count >= maxDevices) {
    return {
      allowed: false,
      message: `Limite de ${maxDevices} appareil(s) atteinte. Déconnectez un appareil pour continuer.`,
      activeDevices: activeCount.count,
    };
  }

  return { allowed: true, activeDevices: activeCount.count };
}

/**
 * Enregistre ou met à jour un appareil connecté
 */
function registerDevice(db, restaurantId, deviceId, deviceName, userId, userName) {
  const ipAddress = ''; // Pourrait être passé depuis la requête

  try {
    // Vérifier si l'appareil existe déjà
    const existingDevice = db.prepare(`
      SELECT id FROM active_cloud_devices
      WHERE restaurant_id = ? AND device_id = ?
    `).get(restaurantId, deviceId);

    if (existingDevice) {
      // Mettre à jour l'appareil existant
      db.prepare(`
        UPDATE active_cloud_devices
        SET device_name = ?,
            user_id = ?,
            user_name = ?,
            last_ping = datetime('now'),
            is_online = 1
        WHERE restaurant_id = ? AND device_id = ?
      `).run(deviceName || 'Appareil Mobile', userId, userName, restaurantId, deviceId);
      console.log(`[CloudAuth] ✅ Appareil mis à jour: ${deviceName} (${deviceId}) pour restaurant ${restaurantId}`);
    } else {
      // Insérer un nouvel appareil
      db.prepare(`
        INSERT INTO active_cloud_devices (id, restaurant_id, device_id, device_name, user_id, user_name, ip_address, connected_at, last_ping, is_online)
        VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), 1)
      `).run(uuidv4(), restaurantId, deviceId, deviceName || 'Appareil Mobile', userId, userName, ipAddress);
      console.log(`[CloudAuth] ✅ Nouvel appareil enregistré: ${deviceName} (${deviceId}) pour restaurant ${restaurantId}`);
    }
  } catch (error) {
    console.error(`[CloudAuth] ❌ Erreur enregistrement appareil:`, error.message);
  }
}

module.exports = router;
