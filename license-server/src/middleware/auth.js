/**
 * Middleware d'authentification
 */

const jwt = require('jsonwebtoken');
const { getDatabase } = require('../services/database');

// JWT Secret - DOIT être défini en production
const DEFAULT_JWT_SECRET = 'restaurant-orders-license-secret-key-change-in-production';
const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_JWT_SECRET;

// Avertissement si JWT_SECRET n'est pas défini dans l'environnement
if (!process.env.JWT_SECRET) {
  console.warn('⚠️  ATTENTION: JWT_SECRET non défini! Utilisez une clé secrète en production.');
  console.warn('   Définissez JWT_SECRET dans votre fichier .env');
  console.warn('   Générez une clé avec: node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
}

// Middleware pour vérifier le token JWT (admin)
function authenticateAdmin(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ error: 'Token manquant' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const db = getDatabase();

    const admin = db.prepare('SELECT * FROM admins WHERE id = ? AND is_active = 1').get(decoded.id);

    if (!admin) {
      return res.status(401).json({ error: 'Admin non trouvé ou inactif' });
    }

    req.admin = admin;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token invalide' });
  }
}

// Middleware pour vérifier une clé de licence (pour les requêtes depuis l'app desktop)
function authenticateLicense(req, res, next) {
  const licenseKey = req.headers['x-license-key'];
  const hardwareId = req.headers['x-hardware-id'];

  if (!licenseKey) {
    return res.status(401).json({ error: 'Clé de licence manquante' });
  }

  const db = getDatabase();

  const license = db.prepare(`
    SELECT l.*, r.name as restaurant_name, r.is_active as restaurant_active
    FROM licenses l
    JOIN restaurants r ON l.restaurant_id = r.id
    WHERE l.license_key = ?
  `).get(licenseKey);

  if (!license) {
    return res.status(401).json({ error: 'Licence non trouvée' });
  }

  if (!license.restaurant_active) {
    return res.status(403).json({ error: 'Restaurant bloqué' });
  }

  if (license.status === 'revoked' || license.status === 'suspended') {
    return res.status(403).json({ error: 'Licence ' + license.status });
  }

  // Vérifier le hardware ID si défini
  if (license.hardware_id && hardwareId && license.hardware_id !== hardwareId) {
    return res.status(403).json({ error: 'Hardware ID non correspondant' });
  }

  req.license = license;
  next();
}

// Générer un token JWT pour un admin
function generateAdminToken(admin) {
  return jwt.sign(
    { id: admin.id, username: admin.username, role: admin.role },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

module.exports = {
  authenticateAdmin,
  authenticateLicense,
  generateAdminToken,
  JWT_SECRET
};
