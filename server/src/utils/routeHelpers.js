/**
 * Utilitaires pour les routes Express
 * Réduit la répétition dans les handlers de routes
 */

/**
 * Wrapper pour les handlers async avec gestion d'erreur automatique
 * @param {Function} fn - Handler async (req, res) => Promise
 * @returns {Function} Handler Express avec try-catch
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Envoie une réponse de succès standardisée
 * @param {Response} res - Response Express
 * @param {any} data - Données à envoyer
 * @param {number} status - Code HTTP (défaut: 200)
 */
function sendSuccess(res, data, status = 200) {
  res.status(status).json({ success: true, data });
}

/**
 * Envoie une réponse d'erreur standardisée
 * @param {Response} res - Response Express
 * @param {string} message - Message d'erreur
 * @param {number} status - Code HTTP (défaut: 500)
 * @param {Object} extra - Données supplémentaires
 */
function sendError(res, message, status = 500, extra = {}) {
  res.status(status).json({ success: false, error: message, ...extra });
}

/**
 * Middleware de gestion 404 pour une ressource
 * @param {string} resourceName - Nom de la ressource (ex: "Table")
 * @returns {Function} Middleware qui vérifie si data existe
 */
function notFoundCheck(resourceName) {
  return (data, res) => {
    if (!data) {
      sendError(res, `${resourceName} introuvable`, 404);
      return false;
    }
    return true;
  };
}

/**
 * Parse les paramètres de pagination depuis la requête
 * @param {Object} query - req.query
 * @param {Object} defaults - Valeurs par défaut { page: 1, limit: 50, maxLimit: 500 }
 * @returns {Object} { page, limit, offset }
 */
function parsePaginationParams(query, defaults = {}) {
  const maxLimit = defaults.maxLimit || 500;
  const defaultLimit = defaults.limit || 50;
  const defaultPage = defaults.page || 1;

  let page = parseInt(query.page) || defaultPage;
  let limit = parseInt(query.limit) || defaultLimit;

  // Validation
  if (page < 1) page = 1;
  if (limit < 1) limit = 1;
  if (limit > maxLimit) limit = maxLimit;

  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

/**
 * Pagine un array en mémoire
 * @param {Array} data - Données complètes
 * @param {number} page - Numéro de page (1-indexed)
 * @param {number} limit - Nombre d'éléments par page
 * @returns {Object} { data, pagination }
 */
function paginateArray(data, page, limit) {
  const total = data.length;
  const totalPages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;
  const paginatedData = data.slice(offset, offset + limit);

  return {
    data: paginatedData,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
      from: total > 0 ? offset + 1 : 0,
      to: Math.min(offset + limit, total)
    }
  };
}

/**
 * Génère les clauses SQL pour la pagination
 * @param {number} limit - Nombre d'éléments
 * @param {number} offset - Décalage
 * @returns {string} Clause SQL "LIMIT x OFFSET y"
 */
function paginationSQL(limit, offset) {
  return `LIMIT ${limit} OFFSET ${offset}`;
}

/**
 * Crée un objet de métadonnées de pagination
 * @param {number} total - Nombre total d'éléments
 * @param {number} page - Page actuelle
 * @param {number} limit - Éléments par page
 * @returns {Object} Métadonnées de pagination
 */
function createPaginationMeta(total, page, limit) {
  const totalPages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;

  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
    from: total > 0 ? offset + 1 : 0,
    to: Math.min(offset + limit, total)
  };
}

/**
 * Envoie une réponse paginée standardisée
 * @param {Response} res - Response Express
 * @param {Array} data - Données de la page
 * @param {Object} pagination - Métadonnées de pagination
 * @param {number} status - Code HTTP (défaut: 200)
 */
function sendPaginatedSuccess(res, data, pagination, status = 200) {
  res.status(status).json({
    success: true,
    data,
    pagination
  });
}

module.exports = {
  asyncHandler,
  sendSuccess,
  sendError,
  notFoundCheck,
  // Pagination helpers
  parsePaginationParams,
  paginateArray,
  paginationSQL,
  createPaginationMeta,
  sendPaginatedSuccess
};
