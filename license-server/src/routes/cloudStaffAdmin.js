/**
 * Routes CRUD pour la gestion du personnel cloud
 * Utilisé par le portail web-admin pour gérer les utilisateurs cloud
 * (ceux qui se connectent directement au cloud sans serveur local)
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../services/database');
const { authenticatePortal, authorizeRestaurant } = require('./portalAuth');

// Appliquer auth + autorisation restaurant sur toutes les routes
router.use('/:restaurantId', authenticatePortal, authorizeRestaurant);

/**
 * GET /api/cloud-staff/:restaurantId
 * Liste tous les utilisateurs cloud pour un restaurant
 */
router.get('/:restaurantId', (req, res) => {
  try {
    const db = getDatabase();
    const { restaurantId } = req.params;

    // Trouver la licence associée au restaurant
    const license = db.prepare(`
      SELECT id, license_key FROM licenses
      WHERE restaurant_id = ? AND status = 'active'
      LIMIT 1
    `).get(restaurantId);

    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Aucune licence active trouvée pour ce restaurant'
      });
    }

    // Récupérer les utilisateurs cloud
    const users = db.prepare(`
      SELECT id, username, name, role, is_active, last_login, created_at, updated_at
      FROM cloud_users
      WHERE license_id = ?
      ORDER BY created_at DESC
    `).all(license.id);

    res.json({
      success: true,
      data: users,
      licenseKey: license.license_key
    });

  } catch (error) {
    console.error('[CloudStaffAdmin] Erreur getAll:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/cloud-staff/:restaurantId/license-info
 * Récupère les informations de licence pour le restaurant
 * NOTE: Cette route DOIT être avant /:restaurantId/:id pour éviter que "license-info" soit interprété comme un :id
 */
router.get('/:restaurantId/license-info', (req, res) => {
  try {
    const db = getDatabase();
    const { restaurantId } = req.params;

    // Récupérer la licence ET le max_users du restaurant
    const license = db.prepare(`
      SELECT l.id, l.license_key, l.plan, l.status,
             l.activation_date, l.expiration_date,
             r.name as restaurant_name,
             r.max_users
      FROM licenses l
      JOIN restaurants r ON l.restaurant_id = r.id
      WHERE l.restaurant_id = ? AND l.status = 'active'
      LIMIT 1
    `).get(restaurantId);

    if (!license) {
      // Même sans licence, on peut retourner les infos du restaurant
      const restaurant = db.prepare(`
        SELECT name, max_users FROM restaurants WHERE id = ?
      `).get(restaurantId);

      if (restaurant) {
        return res.json({
          success: true,
          data: {
            restaurant_name: restaurant.name,
            max_users: restaurant.max_users || 4,
            currentUsers: 1, // Au moins l'admin
            status: 'no_license'
          }
        });
      }

      return res.status(404).json({
        success: false,
        error: 'Aucune licence active trouvée pour ce restaurant'
      });
    }

    // Compter les utilisateurs cloud
    const userCount = db.prepare(`
      SELECT COUNT(*) as count FROM cloud_users WHERE license_id = ?
    `).get(license.id);

    res.json({
      success: true,
      data: {
        ...license,
        max_users: license.max_users || 4,
        currentUsers: userCount.count
      }
    });

  } catch (error) {
    console.error('[CloudStaffAdmin] Erreur license-info:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/cloud-staff/:restaurantId/:id
 * Récupère un utilisateur cloud spécifique
 */
router.get('/:restaurantId/:id', (req, res) => {
  try {
    const db = getDatabase();
    const { restaurantId, id } = req.params;

    // Trouver la licence associée au restaurant
    const license = db.prepare(`
      SELECT id FROM licenses
      WHERE restaurant_id = ? AND status = 'active'
      LIMIT 1
    `).get(restaurantId);

    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Aucune licence active trouvée pour ce restaurant'
      });
    }

    const user = db.prepare(`
      SELECT id, username, name, role, is_active, last_login, created_at, updated_at
      FROM cloud_users
      WHERE id = ? AND license_id = ?
    `).get(id, license.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Utilisateur non trouvé'
      });
    }

    res.json({ success: true, data: user });

  } catch (error) {
    console.error('[CloudStaffAdmin] Erreur getById:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/cloud-staff/:restaurantId
 * Crée un nouvel utilisateur cloud
 */
router.post('/:restaurantId', async (req, res) => {
  try {
    const db = getDatabase();
    const { restaurantId } = req.params;
    const { username, password, name, role } = req.body;

    // Validation
    if (!username || !password || !name || !role) {
      return res.status(400).json({
        success: false,
        error: 'Nom d\'utilisateur, mot de passe, nom et rôle requis'
      });
    }

    if (username.length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Le nom d\'utilisateur doit contenir au moins 3 caractères'
      });
    }

    if (password.length < 4) {
      return res.status(400).json({
        success: false,
        error: 'Le mot de passe doit contenir au moins 4 caractères'
      });
    }

    const validRoles = ['serveur', 'server', 'cuisine', 'kitchen', 'caisse', 'cashier', 'stock', 'stock_manager', 'manager'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        error: `Rôle invalide. Rôles valides: ${validRoles.join(', ')}`
      });
    }

    // Trouver la licence associée au restaurant ET le restaurant pour max_users
    const license = db.prepare(`
      SELECT id FROM licenses
      WHERE restaurant_id = ? AND status = 'active'
      LIMIT 1
    `).get(restaurantId);

    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Aucune licence active trouvée pour ce restaurant'
      });
    }

    // Récupérer la limite max_users du restaurant
    const restaurant = db.prepare(`
      SELECT max_users FROM restaurants WHERE id = ?
    `).get(restaurantId);

    const maxUsers = restaurant?.max_users || 4; // Default 4 si non défini

    // Compter les utilisateurs actuels (cloud_users + l'admin compte comme 1)
    const currentUserCount = db.prepare(`
      SELECT COUNT(*) as count FROM cloud_users WHERE license_id = ?
    `).get(license.id);

    // +1 pour l'admin du restaurant qui est déjà créé
    const totalUsers = currentUserCount.count + 1;

    if (totalUsers >= maxUsers) {
      return res.status(403).json({
        success: false,
        error: `Limite d'utilisateurs atteinte (${maxUsers}). Contactez votre administrateur pour augmenter la limite.`,
        code: 'USER_LIMIT_REACHED',
        currentUsers: totalUsers,
        maxUsers: maxUsers
      });
    }

    // Vérifier que le username n'existe pas déjà pour cette licence
    const existingUser = db.prepare(`
      SELECT id FROM cloud_users WHERE license_id = ? AND username = ?
    `).get(license.id, username);

    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'Ce nom d\'utilisateur est déjà utilisé'
      });
    }

    // Hasher le mot de passe
    const passwordHash = await bcrypt.hash(password, 10);

    // Créer l'utilisateur
    const userId = uuidv4();
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO cloud_users (id, license_id, username, password_hash, name, role, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(userId, license.id, username, passwordHash, name, role, now, now);

    res.status(201).json({
      success: true,
      data: {
        id: userId,
        username,
        name,
        role,
        is_active: 1,
        created_at: now
      }
    });

  } catch (error) {
    console.error('[CloudStaffAdmin] Erreur create:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/cloud-staff/:restaurantId/:id
 * Met à jour un utilisateur cloud
 */
router.put('/:restaurantId/:id', async (req, res) => {
  try {
    const db = getDatabase();
    const { restaurantId, id } = req.params;
    const { username, password, name, role, is_active } = req.body;

    // Trouver la licence associée au restaurant
    const license = db.prepare(`
      SELECT id FROM licenses
      WHERE restaurant_id = ? AND status = 'active'
      LIMIT 1
    `).get(restaurantId);

    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Aucune licence active trouvée pour ce restaurant'
      });
    }

    // Vérifier que l'utilisateur existe
    const existingUser = db.prepare(`
      SELECT * FROM cloud_users WHERE id = ? AND license_id = ?
    `).get(id, license.id);

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        error: 'Utilisateur non trouvé'
      });
    }

    // Validation des données
    if (username && username.length < 3) {
      return res.status(400).json({
        success: false,
        error: 'Le nom d\'utilisateur doit contenir au moins 3 caractères'
      });
    }

    if (password && password.length < 4) {
      return res.status(400).json({
        success: false,
        error: 'Le mot de passe doit contenir au moins 4 caractères'
      });
    }

    if (role) {
      const validRoles = ['serveur', 'server', 'cuisine', 'kitchen', 'caisse', 'cashier', 'stock', 'stock_manager', 'manager'];
      if (!validRoles.includes(role)) {
        return res.status(400).json({
          success: false,
          error: `Rôle invalide. Rôles valides: ${validRoles.join(', ')}`
        });
      }
    }

    // Vérifier si le nouveau username est unique (si changé)
    if (username && username !== existingUser.username) {
      const duplicateUser = db.prepare(`
        SELECT id FROM cloud_users WHERE license_id = ? AND username = ? AND id != ?
      `).get(license.id, username, id);

      if (duplicateUser) {
        return res.status(400).json({
          success: false,
          error: 'Ce nom d\'utilisateur est déjà utilisé'
        });
      }
    }

    // Préparer les mises à jour
    const updates = [];
    const values = [];

    if (username !== undefined) {
      updates.push('username = ?');
      values.push(username);
    }
    if (name !== undefined) {
      updates.push('name = ?');
      values.push(name);
    }
    if (role !== undefined) {
      updates.push('role = ?');
      values.push(role);
    }
    if (is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(is_active ? 1 : 0);
    }
    if (password) {
      const passwordHash = await bcrypt.hash(password, 10);
      updates.push('password_hash = ?');
      values.push(passwordHash);
    }

    updates.push('updated_at = ?');
    values.push(new Date().toISOString());

    // Exécuter la mise à jour
    values.push(id, license.id);
    db.prepare(`
      UPDATE cloud_users
      SET ${updates.join(', ')}
      WHERE id = ? AND license_id = ?
    `).run(...values);

    // Récupérer l'utilisateur mis à jour
    const updatedUser = db.prepare(`
      SELECT id, username, name, role, is_active, last_login, created_at, updated_at
      FROM cloud_users
      WHERE id = ? AND license_id = ?
    `).get(id, license.id);

    res.json({ success: true, data: updatedUser });

  } catch (error) {
    console.error('[CloudStaffAdmin] Erreur update:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/cloud-staff/:restaurantId/:id
 * Supprime un utilisateur cloud
 */
router.delete('/:restaurantId/:id', (req, res) => {
  try {
    const db = getDatabase();
    const { restaurantId, id } = req.params;

    // Trouver la licence associée au restaurant
    const license = db.prepare(`
      SELECT id FROM licenses
      WHERE restaurant_id = ? AND status = 'active'
      LIMIT 1
    `).get(restaurantId);

    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Aucune licence active trouvée pour ce restaurant'
      });
    }

    // Vérifier que l'utilisateur existe
    const existingUser = db.prepare(`
      SELECT id FROM cloud_users WHERE id = ? AND license_id = ?
    `).get(id, license.id);

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        error: 'Utilisateur non trouvé'
      });
    }

    // Supprimer les refresh tokens de l'utilisateur
    db.prepare(`
      DELETE FROM cloud_refresh_tokens WHERE user_id = ?
    `).run(id);

    // Supprimer l'utilisateur
    db.prepare(`
      DELETE FROM cloud_users WHERE id = ? AND license_id = ?
    `).run(id, license.id);

    res.json({ success: true });

  } catch (error) {
    console.error('[CloudStaffAdmin] Erreur delete:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/cloud-staff/:restaurantId/:id/toggle-active
 * Active/désactive un utilisateur cloud
 */
router.post('/:restaurantId/:id/toggle-active', (req, res) => {
  try {
    const db = getDatabase();
    const { restaurantId, id } = req.params;

    // Trouver la licence associée au restaurant
    const license = db.prepare(`
      SELECT id FROM licenses
      WHERE restaurant_id = ? AND status = 'active'
      LIMIT 1
    `).get(restaurantId);

    if (!license) {
      return res.status(404).json({
        success: false,
        error: 'Aucune licence active trouvée pour ce restaurant'
      });
    }

    // Récupérer l'utilisateur
    const user = db.prepare(`
      SELECT id, is_active FROM cloud_users WHERE id = ? AND license_id = ?
    `).get(id, license.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Utilisateur non trouvé'
      });
    }

    // Toggle l'état actif
    const newStatus = user.is_active ? 0 : 1;
    db.prepare(`
      UPDATE cloud_users
      SET is_active = ?, updated_at = ?
      WHERE id = ? AND license_id = ?
    `).run(newStatus, new Date().toISOString(), id, license.id);

    // Si désactivé, supprimer les refresh tokens
    if (newStatus === 0) {
      db.prepare(`
        DELETE FROM cloud_refresh_tokens WHERE user_id = ?
      `).run(id);
    }

    res.json({
      success: true,
      data: { is_active: newStatus }
    });

  } catch (error) {
    console.error('[CloudStaffAdmin] Erreur toggle-active:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
