/**
 * Middleware d'authentification JWT
 * Fonctionne entièrement hors ligne - validation cryptographique locale
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_THIS_TO_A_SECURE_RANDOM_STRING_IN_PRODUCTION';

/**
 * Génère un token JWT pour un utilisateur
 * @param {Object} user - Données utilisateur (sans password_hash)
 * @returns {string} Token JWT
 */
function generateToken(user) {
  const payload = {
    id: user.id,
    username: user.username,
    role: user.role,
    full_name: user.full_name
  };

  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

/**
 * Vérifie et décode un token JWT
 * @param {string} token - Token JWT
 * @returns {Object|null} Payload décodé ou null si invalide
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

/**
 * Middleware d'authentification
 * Vérifie la présence et validité du token JWT
 */
function authenticate(req, res, next) {
  // Récupérer le token du header Authorization
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Token d\'authentification requis',
      code: 'NO_TOKEN'
    });
  }

  const token = authHeader.substring(7); // Enlever "Bearer "

  const decoded = verifyToken(token);

  if (!decoded) {
    return res.status(401).json({
      success: false,
      error: 'Token invalide ou expiré',
      code: 'INVALID_TOKEN'
    });
  }

  // Ajouter les infos utilisateur à la requête
  req.user = decoded;
  next();
}

/**
 * Middleware d'autorisation par rôle
 * @param {...string} allowedRoles - Rôles autorisés
 * @returns {Function} Middleware
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Non authentifié',
        code: 'NOT_AUTHENTICATED'
      });
    }

    // Admin a accès à tout
    if (req.user.role === 'admin') {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Accès non autorisé pour ce rôle',
        code: 'FORBIDDEN',
        required_roles: allowedRoles,
        current_role: req.user.role
      });
    }

    next();
  };
}

/**
 * Middleware optionnel - authentifie si token présent, sinon continue
 * Utile pour les routes publiques avec fonctionnalités enrichies si connecté
 */
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const decoded = verifyToken(token);
    if (decoded) {
      req.user = decoded;
    }
  }

  next();
}

module.exports = {
  generateToken,
  verifyToken,
  authenticate,
  authorize,
  optionalAuth,
  JWT_SECRET
};
