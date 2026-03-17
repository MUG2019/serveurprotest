/**
 * Middleware d'authentification JWT sécurisé
 * Fonctionne entièrement hors ligne - validation cryptographique locale
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// Configuration sécurisée
const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  // En production, exiger un secret fort
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret === 'CHANGE_THIS_TO_A_SECURE_RANDOM_STRING_IN_PRODUCTION') {
      console.error('');
      console.error('========================================');
      console.error('   ERREUR CRITIQUE DE SECURITE');
      console.error('========================================');
      console.error('   JWT_SECRET non configure en production!');
      console.error('');
      console.error('   Generez un secret avec:');
      console.error('   node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
      console.error('');
      console.error('   Puis ajoutez dans .env:');
      console.error('   JWT_SECRET=votre_secret_genere');
      console.error('========================================');
      console.error('');
      process.exit(1);
    }

    // Vérifier la force du secret
    if (secret.length < 32) {
      console.error('❌ JWT_SECRET trop court. Minimum 32 caractères requis.');
      process.exit(1);
    }
  }

  return secret || 'dev-secret-not-for-production-' + crypto.randomBytes(16).toString('hex');
};

const JWT_SECRET = getJwtSecret();
const JWT_ALGORITHM = 'HS256';

// Service de révocation de tokens (sera initialisé avec la DB)
let tokenRevocationService = null;

/**
 * Initialise le service de révocation avec la base de données
 * @param {Object} db - Instance de la base de données
 */
function initTokenRevocation(db) {
  if (!tokenRevocationService && db) {
    const { getTokenRevocationService } = require('../services/tokenRevocationService');
    tokenRevocationService = getTokenRevocationService(db);
  }
  return tokenRevocationService;
}

/**
 * Vérifie si un token est révoqué (utilise le service persistant ou fallback mémoire)
 */
function isTokenRevoked(jti, userId, iat) {
  if (tokenRevocationService) {
    // Utiliser le service persistant
    if (tokenRevocationService.isRevoked(jti)) {
      return true;
    }
    // Vérifier si tous les tokens de l'utilisateur ont été révoqués
    if (userId && iat && tokenRevocationService.isUserRevokedAfter(userId, iat)) {
      return true;
    }
    return false;
  }
  // Fallback: pas de service initialisé
  return false;
}

/**
 * Génère un token JWT pour un utilisateur
 * @param {Object} user - Données utilisateur (sans password_hash)
 * @param {string} type - Type de token ('access' ou 'refresh')
 * @returns {string} Token JWT
 */
function generateToken(user, type = 'access') {
  const payload = {
    id: user.id,
    username: user.username,
    role: user.role,
    full_name: user.full_name,
    type: type,
    // Ajouter un identifiant unique pour permettre la révocation
    jti: crypto.randomBytes(16).toString('hex')
  };

  let expiresIn;
  if (type === 'refresh') {
    expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
  } else {
    expiresIn = process.env.JWT_EXPIRES_IN || '24h'; // Réduit de 7d à 24h
  }

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn,
    algorithm: JWT_ALGORITHM,
    issuer: 'restaurant-orders-server',
    audience: 'restaurant-orders-client'
  });
}

/**
 * Génère un access token et un refresh token
 * @param {Object} user - Données utilisateur
 * @returns {Object} { accessToken, refreshToken }
 */
function generateTokenPair(user) {
  return {
    accessToken: generateToken(user, 'access'),
    refreshToken: generateToken(user, 'refresh'),
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d'
  };
}

/**
 * Vérifie et décode un token JWT
 * @param {string} token - Token JWT
 * @returns {Object|null} Payload décodé ou null si invalide
 */
function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      issuer: 'restaurant-orders-server',
      audience: 'restaurant-orders-client'
    });

    // Vérifier si le token est révoqué (service persistant)
    if (isTokenRevoked(decoded.jti, decoded.id, decoded.iat)) {
      console.warn(`⚠️ Token révoqué utilisé: ${decoded.jti}`);
      return null;
    }

    return decoded;
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      // Token expiré - comportement normal
      return null;
    }
    if (error.name === 'JsonWebTokenError') {
      console.warn(`⚠️ Token JWT invalide: ${error.message}`);
    }
    return null;
  }
}

/**
 * Révoque un token (logout)
 * @param {string} token - Token à révoquer
 * @param {Object} options - Options supplémentaires (reason, revokedBy)
 * @returns {boolean} true si révoqué avec succès
 */
function revokeToken(token, options = {}) {
  try {
    // Décoder sans vérifier pour obtenir le jti et exp
    const decoded = jwt.decode(token);
    if (decoded && decoded.jti) {
      const expiresAt = decoded.exp ? decoded.exp * 1000 : Date.now() + 86400000;

      if (tokenRevocationService) {
        return tokenRevocationService.revokeToken(decoded.jti, expiresAt, {
          userId: decoded.id,
          username: decoded.username,
          ...options
        });
      }
      return true;
    }
  } catch (error) {
    console.error('Erreur lors de la révocation du token:', error);
  }
  return false;
}

/**
 * Révoque tous les tokens d'un utilisateur
 * @param {string} userId - ID de l'utilisateur
 * @param {string} reason - Raison de la révocation
 * @returns {boolean} true si révoqué avec succès
 */
function revokeAllUserTokens(userId, reason = 'logout_all') {
  if (tokenRevocationService) {
    return tokenRevocationService.revokeAllUserTokens(userId, reason);
  }
  return false;
}

/**
 * Obtient les statistiques de révocation de tokens
 * @returns {Object} Statistiques
 */
function getRevocationStats() {
  if (tokenRevocationService) {
    return tokenRevocationService.getStats();
  }
  return { initialized: false };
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

  // Vérifier la longueur basique du token
  if (token.length < 50 || token.length > 1000) {
    return res.status(401).json({
      success: false,
      error: 'Token invalide',
      code: 'INVALID_TOKEN'
    });
  }

  const decoded = verifyToken(token);

  if (!decoded) {
    return res.status(401).json({
      success: false,
      error: 'Token invalide ou expiré',
      code: 'INVALID_TOKEN'
    });
  }

  // Vérifier que c'est un access token (pas un refresh token)
  if (decoded.type === 'refresh') {
    return res.status(401).json({
      success: false,
      error: 'Utilisez un access token, pas un refresh token',
      code: 'WRONG_TOKEN_TYPE'
    });
  }

  // Ajouter les infos utilisateur à la requête
  req.user = decoded;
  req.token = token;
  next();
}

/**
 * Middleware d'authentification pour refresh token
 */
function authenticateRefresh(req, res, next) {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(401).json({
      success: false,
      error: 'Refresh token requis',
      code: 'NO_REFRESH_TOKEN'
    });
  }

  const decoded = verifyToken(refreshToken);

  if (!decoded) {
    return res.status(401).json({
      success: false,
      error: 'Refresh token invalide ou expiré',
      code: 'INVALID_REFRESH_TOKEN'
    });
  }

  if (decoded.type !== 'refresh') {
    return res.status(401).json({
      success: false,
      error: 'Token fourni n\'est pas un refresh token',
      code: 'WRONG_TOKEN_TYPE'
    });
  }

  req.user = decoded;
  req.refreshToken = refreshToken;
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

    // Manager a accès à presque tout sauf la gestion des admins
    if (req.user.role === 'manager' && !allowedRoles.includes('admin')) {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      // Log pour audit
      console.warn(`⚠️ Accès refusé: ${req.user.username} (${req.user.role}) -> ${req.method} ${req.path}`);

      return res.status(403).json({
        success: false,
        error: 'Accès non autorisé pour ce rôle',
        code: 'FORBIDDEN'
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
    if (decoded && decoded.type !== 'refresh') {
      req.user = decoded;
      req.token = token;
    }
  }

  next();
}

/**
 * Middleware pour vérifier que l'utilisateur agit sur ses propres données
 * ou est admin
 */
function authorizeOwnerOrAdmin(userIdParam = 'id') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Non authentifié',
        code: 'NOT_AUTHENTICATED'
      });
    }

    const targetUserId = req.params[userIdParam] || req.body.user_id;

    // Admin peut tout faire
    if (req.user.role === 'admin') {
      return next();
    }

    // L'utilisateur ne peut agir que sur ses propres données
    if (req.user.id !== targetUserId) {
      return res.status(403).json({
        success: false,
        error: 'Vous ne pouvez modifier que vos propres données',
        code: 'FORBIDDEN'
      });
    }

    next();
  };
}

module.exports = {
  generateToken,
  generateTokenPair,
  verifyToken,
  revokeToken,
  revokeAllUserTokens,
  getRevocationStats,
  initTokenRevocation,
  authenticate,
  authenticateRefresh,
  authorize,
  optionalAuth,
  authorizeOwnerOrAdmin,
  JWT_SECRET
};
