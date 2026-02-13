/**
 * Middleware d'authentification pour les appareils mobiles
 * Utilise la clé de licence pour authentifier et identifier le restaurant
 */

const { getDatabase } = require('../services/database');

/**
 * Authentifie un appareil mobile via sa clé de licence
 * Headers requis:
 * - X-License-Key: La clé de licence du restaurant
 * - X-Device-Id: L'identifiant unique de l'appareil
 */
function authenticateMobile(req, res, next) {
  const licenseKey = req.headers['x-license-key'];
  const deviceId = req.headers['x-device-id'];

  if (!licenseKey) {
    return res.status(401).json({
      success: false,
      error: 'Clé de licence manquante',
      code: 'LICENSE_KEY_REQUIRED'
    });
  }

  if (!deviceId) {
    return res.status(401).json({
      success: false,
      error: 'ID appareil manquant',
      code: 'DEVICE_ID_REQUIRED'
    });
  }

  try {
    const db = getDatabase();

    // Valider la licence
    const license = db.prepare(`
      SELECT l.*, r.id as restaurant_id, r.name as restaurant_name, r.is_active as restaurant_active
      FROM licenses l
      JOIN restaurants r ON l.restaurant_id = r.id
      WHERE l.license_key = ?
    `).get(licenseKey);

    if (!license) {
      return res.status(401).json({
        success: false,
        error: 'Clé de licence invalide',
        code: 'INVALID_LICENSE'
      });
    }

    if (license.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: `Licence ${license.status}`,
        code: 'LICENSE_NOT_ACTIVE'
      });
    }

    if (!license.restaurant_active) {
      return res.status(403).json({
        success: false,
        error: 'Restaurant désactivé',
        code: 'RESTAURANT_INACTIVE'
      });
    }

    if (license.expiration_date && license.expiration_date < Date.now()) {
      return res.status(403).json({
        success: false,
        error: 'Licence expirée',
        code: 'LICENSE_EXPIRED'
      });
    }

    // Attacher les infos au request
    req.restaurantId = license.restaurant_id;
    req.restaurantName = license.restaurant_name;
    req.licenseId = license.id;
    req.deviceId = deviceId;
    req.licensePlan = license.plan;
    req.maxUsers = license.max_users;
    req.maxTables = license.max_tables;

    next();
  } catch (error) {
    console.error('❌ Erreur auth mobile:', error);
    return res.status(500).json({
      success: false,
      error: 'Erreur d\'authentification',
      code: 'AUTH_ERROR'
    });
  }
}

/**
 * Middleware optionnel - ne bloque pas si pas d'auth, mais attache les infos si présentes
 */
function optionalMobileAuth(req, res, next) {
  const licenseKey = req.headers['x-license-key'];
  const deviceId = req.headers['x-device-id'];

  if (!licenseKey || !deviceId) {
    return next();
  }

  try {
    const db = getDatabase();

    const license = db.prepare(`
      SELECT l.*, r.id as restaurant_id, r.name as restaurant_name, r.is_active as restaurant_active
      FROM licenses l
      JOIN restaurants r ON l.restaurant_id = r.id
      WHERE l.license_key = ? AND l.status = 'active' AND r.is_active = 1
    `).get(licenseKey);

    if (license) {
      req.restaurantId = license.restaurant_id;
      req.restaurantName = license.restaurant_name;
      req.licenseId = license.id;
      req.deviceId = deviceId;
    }

    next();
  } catch (error) {
    // En mode optionnel, on continue même en cas d'erreur
    next();
  }
}

module.exports = {
  authenticateMobile,
  optionalMobileAuth
};
