/**
 * Middleware d'authentification sécurisé pour License Server
 * Gère l'authentification admin et la validation des licences
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { getDatabase } = require('../services/database');

// Configuration JWT sécurisée
const JWT_ALGORITHM = 'HS256';

/**
 * Récupère le secret JWT de manière sécurisée
 * ARRÊTE le serveur en production si le secret n'est pas configuré correctement
 */
const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  const isProduction = process.env.NODE_ENV === 'production';

  // Liste des secrets par défaut dangereux à rejeter
  const DANGEROUS_DEFAULTS = [
    'restaurant-orders-license-secret-key-change-in-production',
    'change-in-production',
    'secret',
    'password',
    'admin',
    '123456',
    'default'
  ];

  if (isProduction) {
    // Vérifier que le secret est défini
    if (!secret) {
      console.error('');
      console.error('╔════════════════════════════════════════════════════════════╗');
      console.error('║           ERREUR CRITIQUE DE SÉCURITÉ                      ║');
      console.error('╠════════════════════════════════════════════════════════════╣');
      console.error('║  JWT_SECRET non configuré en production!                   ║');
      console.error('║                                                            ║');
      console.error('║  Générez un secret sécurisé avec:                          ║');
      console.error('║  node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
      console.error('║                                                            ║');
      console.error('║  Puis ajoutez dans votre fichier .env:                     ║');
      console.error('║  JWT_SECRET=votre_secret_généré                            ║');
      console.error('╚════════════════════════════════════════════════════════════╝');
      console.error('');
      process.exit(1);
    }

    // Vérifier que le secret n'est pas une valeur par défaut dangereuse
    const secretLower = secret.toLowerCase();
    for (const dangerous of DANGEROUS_DEFAULTS) {
      if (secretLower.includes(dangerous)) {
        console.error('');
        console.error('╔════════════════════════════════════════════════════════════╗');
        console.error('║           ERREUR CRITIQUE DE SÉCURITÉ                      ║');
        console.error('╠════════════════════════════════════════════════════════════╣');
        console.error('║  JWT_SECRET contient une valeur par défaut dangereuse!     ║');
        console.error('║                                                            ║');
        console.error('║  Générez un NOUVEAU secret sécurisé.                       ║');
        console.error('╚════════════════════════════════════════════════════════════╝');
        console.error('');
        process.exit(1);
      }
    }

    // Vérifier la longueur minimale (64 caractères recommandés pour HS256)
    if (secret.length < 32) {
      console.error('');
      console.error('╔════════════════════════════════════════════════════════════╗');
      console.error('║           ERREUR CRITIQUE DE SÉCURITÉ                      ║');
      console.error('╠════════════════════════════════════════════════════════════╣');
      console.error('║  JWT_SECRET trop court! Minimum 32 caractères requis.      ║');
      console.error('║  Recommandé: 64 caractères ou plus.                        ║');
      console.error('╚════════════════════════════════════════════════════════════╝');
      console.error('');
      process.exit(1);
    }

    console.log('✅ JWT_SECRET validé (production)');
    return secret;
  }

  // En développement, permettre un secret par défaut mais avertir
  if (!secret) {
    const devSecret = 'dev-only-secret-' + crypto.randomBytes(16).toString('hex');
    console.warn('');
    console.warn('⚠️  MODE DÉVELOPPEMENT: JWT_SECRET non défini');
    console.warn('   Un secret temporaire a été généré pour cette session.');
    console.warn('   Les tokens ne seront pas valides après redémarrage.');
    console.warn('');
    return devSecret;
  }

  return secret;
};

const JWT_SECRET = getJwtSecret();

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
