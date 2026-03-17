/**
 * Utilitaire de gestion des cookies sécurisés
 * Gère le stockage des refresh tokens dans des cookies httpOnly
 */

const crypto = require('crypto');

// Configuration des cookies
const COOKIE_CONFIG = {
  // Nom du cookie pour le refresh token
  REFRESH_TOKEN_COOKIE: 'refresh_token',

  // Nom du cookie CSRF
  CSRF_TOKEN_COOKIE: 'csrf_token',

  // Durée de vie du refresh token (7 jours en millisecondes)
  REFRESH_TOKEN_MAX_AGE: 7 * 24 * 60 * 60 * 1000,

  // Durée de vie du CSRF token (même que le refresh token)
  CSRF_TOKEN_MAX_AGE: 7 * 24 * 60 * 60 * 1000
};

/**
 * Options de base pour les cookies sécurisés
 * @param {boolean} isProduction - true si en production
 * @returns {Object} Options cookie
 */
function getSecureCookieOptions(isProduction = false) {
  return {
    httpOnly: true,
    secure: isProduction, // HTTPS uniquement en production
    sameSite: isProduction ? 'strict' : 'lax', // Protection CSRF
    path: '/',
    // Domain sera automatiquement défini par le navigateur
  };
}

/**
 * Définit le cookie de refresh token
 * @param {Object} res - Réponse Express
 * @param {string} refreshToken - Token JWT de refresh
 * @param {Object} options - Options supplémentaires
 */
function setRefreshTokenCookie(res, refreshToken, options = {}) {
  const isProduction = process.env.NODE_ENV === 'production';
  const maxAge = options.maxAge || COOKIE_CONFIG.REFRESH_TOKEN_MAX_AGE;

  const cookieOptions = {
    ...getSecureCookieOptions(isProduction),
    maxAge,
  };

  res.cookie(COOKIE_CONFIG.REFRESH_TOKEN_COOKIE, refreshToken, cookieOptions);
}

/**
 * Génère et définit un token CSRF
 * @param {Object} res - Réponse Express
 * @returns {string} Token CSRF généré
 */
function setCsrfTokenCookie(res) {
  const isProduction = process.env.NODE_ENV === 'production';
  const csrfToken = crypto.randomBytes(32).toString('hex');

  const cookieOptions = {
    ...getSecureCookieOptions(isProduction),
    httpOnly: false, // Le client doit pouvoir le lire pour l'envoyer dans les headers
    maxAge: COOKIE_CONFIG.CSRF_TOKEN_MAX_AGE,
  };

  res.cookie(COOKIE_CONFIG.CSRF_TOKEN_COOKIE, csrfToken, cookieOptions);
  return csrfToken;
}

/**
 * Récupère le refresh token depuis les cookies
 * @param {Object} req - Requête Express
 * @returns {string|null} Refresh token ou null
 */
function getRefreshTokenFromCookie(req) {
  return req.cookies?.[COOKIE_CONFIG.REFRESH_TOKEN_COOKIE] || null;
}

/**
 * Supprime les cookies d'authentification (logout)
 * @param {Object} res - Réponse Express
 */
function clearAuthCookies(res) {
  const isProduction = process.env.NODE_ENV === 'production';
  const cookieOptions = {
    ...getSecureCookieOptions(isProduction),
    maxAge: 0,
  };

  res.cookie(COOKIE_CONFIG.REFRESH_TOKEN_COOKIE, '', cookieOptions);
  res.cookie(COOKIE_CONFIG.CSRF_TOKEN_COOKIE, '', { ...cookieOptions, httpOnly: false });
}

/**
 * Middleware de vérification CSRF
 * Vérifie que le header X-CSRF-Token correspond au cookie
 */
function verifyCsrf(req, res, next) {
  // Ignorer pour les méthodes safe (GET, HEAD, OPTIONS)
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  // Ignorer si pas de cookie refresh_token (pas connecté via cookie)
  if (!req.cookies?.[COOKIE_CONFIG.REFRESH_TOKEN_COOKIE]) {
    return next();
  }

  const csrfFromCookie = req.cookies?.[COOKIE_CONFIG.CSRF_TOKEN_COOKIE];
  const csrfFromHeader = req.headers['x-csrf-token'];

  if (!csrfFromCookie || !csrfFromHeader) {
    return res.status(403).json({
      success: false,
      error: 'Token CSRF manquant',
      code: 'CSRF_MISSING'
    });
  }

  // Comparaison sécurisée (timing-safe)
  try {
    const cookieBuffer = Buffer.from(csrfFromCookie);
    const headerBuffer = Buffer.from(csrfFromHeader);

    if (cookieBuffer.length !== headerBuffer.length ||
        !crypto.timingSafeEqual(cookieBuffer, headerBuffer)) {
      return res.status(403).json({
        success: false,
        error: 'Token CSRF invalide',
        code: 'CSRF_INVALID'
      });
    }
  } catch (e) {
    return res.status(403).json({
      success: false,
      error: 'Token CSRF invalide',
      code: 'CSRF_INVALID'
    });
  }

  next();
}

/**
 * Middleware pour extraire le refresh token du cookie
 * et le rendre disponible dans req.refreshTokenFromCookie
 */
function extractRefreshTokenFromCookie(req, res, next) {
  req.refreshTokenFromCookie = getRefreshTokenFromCookie(req);
  next();
}

module.exports = {
  COOKIE_CONFIG,
  getSecureCookieOptions,
  setRefreshTokenCookie,
  setCsrfTokenCookie,
  getRefreshTokenFromCookie,
  clearAuthCookies,
  verifyCsrf,
  extractRefreshTokenFromCookie
};
