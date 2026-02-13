/**
 * Service de gestion des licences
 */

const { getDatabase } = require('./database');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

// Générer une clé de licence unique
function generateLicenseKey() {
  const segments = [];
  for (let i = 0; i < 4; i++) {
    segments.push(crypto.randomBytes(2).toString('hex').toUpperCase());
  }
  return segments.join('-'); // Format: XXXX-XXXX-XXXX-XXXX
}

// Créer une nouvelle licence
function createLicense(restaurantId, options = {}) {
  const db = getDatabase();
  const now = Date.now();

  const {
    plan = 'basic',
    durationMonths = 12,
    maxUsers = 5,
    maxTables = 20,
    features = ['orders', 'menu', 'tables', 'reports']
  } = options;

  const licenseKey = generateLicenseKey();
  const expirationDate = now + (durationMonths * 30 * 24 * 60 * 60 * 1000);
  const id = uuidv4();

  db.prepare(`
    INSERT INTO licenses (
      id, license_key, restaurant_id, plan, status,
      expiration_date, max_users, max_tables, features,
      grace_period_days, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, 30, ?, ?)
  `).run(
    id,
    licenseKey,
    restaurantId,
    plan,
    expirationDate,
    maxUsers,
    maxTables,
    JSON.stringify(features),
    now,
    now
  );

  return {
    id,
    licenseKey,
    restaurantId,
    plan,
    expirationDate,
    maxUsers,
    maxTables,
    features
  };
}

// Valider une licence
function validateLicense(licenseKey, hardwareId) {
  const db = getDatabase();
  const now = Date.now();

  const license = db.prepare(`
    SELECT l.*, r.name as restaurant_name, r.is_active as restaurant_active
    FROM licenses l
    JOIN restaurants r ON l.restaurant_id = r.id
    WHERE l.license_key = ?
  `).get(licenseKey);

  if (!license) {
    return { valid: false, error: 'LICENSE_NOT_FOUND', message: 'Licence non trouvée' };
  }

  // Vérifier si le restaurant est actif
  if (!license.restaurant_active) {
    return { valid: false, error: 'RESTAURANT_BLOCKED', message: 'Restaurant bloqué par l\'administrateur' };
  }

  // Vérifier le statut de la licence
  if (license.status === 'revoked') {
    return { valid: false, error: 'LICENSE_REVOKED', message: 'Licence révoquée' };
  }

  if (license.status === 'suspended') {
    return { valid: false, error: 'LICENSE_SUSPENDED', message: 'Licence suspendue' };
  }

  // Vérifier l'expiration
  const gracePeriodMs = license.grace_period_days * 24 * 60 * 60 * 1000;
  const expirationWithGrace = license.expiration_date + gracePeriodMs;

  if (now > expirationWithGrace) {
    // Mettre à jour le statut
    db.prepare('UPDATE licenses SET status = ? WHERE id = ?').run('expired', license.id);
    return { valid: false, error: 'LICENSE_EXPIRED', message: 'Licence expirée' };
  }

  const isInGracePeriod = now > license.expiration_date && now <= expirationWithGrace;

  // Vérifier le hardware ID
  if (license.hardware_id && license.hardware_id !== hardwareId) {
    return {
      valid: false,
      error: 'HARDWARE_MISMATCH',
      message: 'Cette licence est liée à un autre ordinateur'
    };
  }

  // Si pas encore de hardware ID, lier cette licence à cet ordinateur
  if (!license.hardware_id && hardwareId) {
    db.prepare('UPDATE licenses SET hardware_id = ?, activation_date = ? WHERE id = ?')
      .run(hardwareId, now, license.id);

    // Enregistrer l'activation
    db.prepare(`
      INSERT INTO license_activations (id, license_id, hardware_id, activated_at)
      VALUES (?, ?, ?, ?)
    `).run(uuidv4(), license.id, hardwareId, now);
  }

  // Mettre à jour last_check
  db.prepare('UPDATE licenses SET last_check = ? WHERE id = ?').run(now, license.id);

  return {
    valid: true,
    license: {
      id: license.id,
      licenseKey: license.license_key,
      restaurantName: license.restaurant_name,
      plan: license.plan,
      expirationDate: license.expiration_date,
      daysRemaining: Math.ceil((license.expiration_date - now) / (24 * 60 * 60 * 1000)),
      isInGracePeriod,
      gracePeriodDays: license.grace_period_days,
      maxUsers: license.max_users,
      maxTables: license.max_tables,
      features: JSON.parse(license.features || '[]')
    }
  };
}

// Obtenir une licence par ID
function getLicenseById(id) {
  const db = getDatabase();
  return db.prepare(`
    SELECT l.*, r.name as restaurant_name
    FROM licenses l
    JOIN restaurants r ON l.restaurant_id = r.id
    WHERE l.id = ?
  `).get(id);
}

// Obtenir toutes les licences d'un restaurant
function getLicensesByRestaurant(restaurantId) {
  const db = getDatabase();
  return db.prepare('SELECT * FROM licenses WHERE restaurant_id = ?').all(restaurantId);
}

// Suspendre une licence
function suspendLicense(licenseId, reason) {
  const db = getDatabase();
  db.prepare('UPDATE licenses SET status = ?, updated_at = ? WHERE id = ?')
    .run('suspended', Date.now(), licenseId);
  return { success: true };
}

// Réactiver une licence
function activateLicense(licenseId) {
  const db = getDatabase();
  db.prepare('UPDATE licenses SET status = ?, updated_at = ? WHERE id = ?')
    .run('active', Date.now(), licenseId);
  return { success: true };
}

// Révoquer une licence
function revokeLicense(licenseId) {
  const db = getDatabase();
  db.prepare('UPDATE licenses SET status = ?, updated_at = ? WHERE id = ?')
    .run('revoked', Date.now(), licenseId);
  return { success: true };
}

// Renouveler une licence
function renewLicense(licenseId, months = 12) {
  const db = getDatabase();
  const now = Date.now();
  const license = db.prepare('SELECT * FROM licenses WHERE id = ?').get(licenseId);

  if (!license) {
    return { success: false, error: 'License not found' };
  }

  // Calculer la nouvelle date d'expiration
  const baseDate = license.expiration_date > now ? license.expiration_date : now;
  const newExpiration = baseDate + (months * 30 * 24 * 60 * 60 * 1000);

  db.prepare(`
    UPDATE licenses
    SET expiration_date = ?, status = 'active', updated_at = ?
    WHERE id = ?
  `).run(newExpiration, now, licenseId);

  return { success: true, newExpirationDate: newExpiration };
}

// Transférer une licence (changer de hardware)
function transferLicense(licenseId, newHardwareId, reason) {
  const db = getDatabase();
  const now = Date.now();

  // Désactiver l'ancienne activation
  db.prepare(`
    UPDATE license_activations
    SET is_current = 0, deactivated_at = ?
    WHERE license_id = ? AND is_current = 1
  `).run(now, licenseId);

  // Mettre à jour la licence avec le nouveau hardware
  db.prepare('UPDATE licenses SET hardware_id = ?, updated_at = ? WHERE id = ?')
    .run(newHardwareId, now, licenseId);

  // Créer une nouvelle activation
  db.prepare(`
    INSERT INTO license_activations (id, license_id, hardware_id, activated_at)
    VALUES (?, ?, ?, ?)
  `).run(uuidv4(), licenseId, newHardwareId, now);

  return { success: true };
}

// Obtenir les statistiques globales
function getGlobalStats() {
  const db = getDatabase();

  const totalLicenses = db.prepare('SELECT COUNT(*) as count FROM licenses').get().count;
  const activeLicenses = db.prepare("SELECT COUNT(*) as count FROM licenses WHERE status = 'active'").get().count;
  const expiredLicenses = db.prepare("SELECT COUNT(*) as count FROM licenses WHERE status = 'expired'").get().count;
  const totalRestaurants = db.prepare('SELECT COUNT(*) as count FROM restaurants').get().count;
  const activeRestaurants = db.prepare('SELECT COUNT(*) as count FROM restaurants WHERE is_active = 1').get().count;

  const recentPayments = db.prepare(`
    SELECT SUM(amount) as total
    FROM payments
    WHERE status = 'completed' AND completed_at > ?
  `).get(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const licensesByPlan = db.prepare(`
    SELECT plan, COUNT(*) as count
    FROM licenses
    WHERE status = 'active'
    GROUP BY plan
  `).all();

  return {
    totalLicenses,
    activeLicenses,
    expiredLicenses,
    totalRestaurants,
    activeRestaurants,
    monthlyRevenue: recentPayments?.total || 0,
    licensesByPlan
  };
}

module.exports = {
  generateLicenseKey,
  createLicense,
  validateLicense,
  getLicenseById,
  getLicensesByRestaurant,
  suspendLicense,
  activateLicense,
  revokeLicense,
  renewLicense,
  transferLicense,
  getGlobalStats
};
