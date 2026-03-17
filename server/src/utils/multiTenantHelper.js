/**
 * Helper pour le support multi-tenant
 *
 * Fournit des utilitaires pour filtrer les données par restaurant_id
 * et gérer l'isolation des données entre restaurants.
 */

/**
 * Ajoute une clause WHERE restaurant_id à une requête SQL
 * @param {string} baseQuery - Requête SQL de base
 * @param {string} restaurantId - ID du restaurant
 * @param {boolean} hasExistingWhere - true si la requête a déjà une clause WHERE
 * @returns {string} Requête avec la clause restaurant_id
 */
function addRestaurantFilter(baseQuery, restaurantId, hasExistingWhere = false) {
  if (!restaurantId) {
    return baseQuery;
  }

  const connector = hasExistingWhere ? ' AND' : ' WHERE';
  return `${baseQuery}${connector} restaurant_id = ?`;
}

/**
 * Génère une clause WHERE pour le filtrage par restaurant
 * @param {string} restaurantId - ID du restaurant (optionnel)
 * @param {string} tableAlias - Alias de la table (optionnel, ex: 'o' pour orders)
 * @returns {string} Clause WHERE ou chaîne vide
 */
function getRestaurantWhereClause(restaurantId, tableAlias = '') {
  if (!restaurantId) {
    return '';
  }

  const prefix = tableAlias ? `${tableAlias}.` : '';
  return `${prefix}restaurant_id = ?`;
}

/**
 * Ajoute restaurant_id aux données à insérer
 * @param {Object} data - Données à insérer
 * @param {string} restaurantId - ID du restaurant
 * @returns {Object} Données avec restaurant_id
 */
function addRestaurantId(data, restaurantId) {
  if (!restaurantId) {
    return data;
  }

  return {
    ...data,
    restaurant_id: restaurantId
  };
}

/**
 * Valide que l'utilisateur a accès au restaurant demandé
 * @param {Object} user - Utilisateur authentifié
 * @param {string} restaurantId - ID du restaurant demandé
 * @returns {boolean} true si l'accès est autorisé
 */
function validateRestaurantAccess(user, restaurantId) {
  if (!user) {
    return false;
  }

  // Les admins ont accès à tous les restaurants
  if (user.role === 'admin' || user.role === 'super_admin') {
    return true;
  }

  // Les autres utilisateurs n'ont accès qu'à leur restaurant
  return user.restaurant_id === restaurantId;
}

/**
 * Middleware Express pour injecter le restaurant_id dans la requête
 * @param {Function} getRestaurantId - Fonction pour obtenir le restaurant_id
 * @returns {Function} Middleware Express
 */
function restaurantIdMiddleware(getRestaurantId) {
  return (req, res, next) => {
    // Essayer de récupérer le restaurant_id de plusieurs sources
    const restaurantId =
      req.params.restaurantId ||
      req.headers['x-restaurant-id'] ||
      req.user?.restaurant_id ||
      (typeof getRestaurantId === 'function' ? getRestaurantId() : getRestaurantId);

    req.restaurantId = restaurantId;
    next();
  };
}

/**
 * Wrapper pour les requêtes de base de données avec filtrage automatique
 */
class MultiTenantQueryBuilder {
  constructor(db, restaurantId) {
    this.db = db;
    this.restaurantId = restaurantId;
  }

  /**
   * Exécute un SELECT avec filtrage par restaurant_id
   */
  select(tableName, columns = '*', conditions = {}) {
    let query = `SELECT ${columns} FROM ${tableName}`;
    const params = [];

    const whereConditions = [];

    // Ajouter le filtre restaurant_id
    if (this.restaurantId) {
      whereConditions.push('restaurant_id = ?');
      params.push(this.restaurantId);
    }

    // Ajouter les autres conditions
    for (const [key, value] of Object.entries(conditions)) {
      if (value !== undefined && value !== null) {
        whereConditions.push(`${key} = ?`);
        params.push(value);
      }
    }

    if (whereConditions.length > 0) {
      query += ` WHERE ${whereConditions.join(' AND ')}`;
    }

    return this.db.prepare(query).all(...params);
  }

  /**
   * Exécute un INSERT avec restaurant_id automatique
   */
  insert(tableName, data) {
    const dataWithRestaurant = addRestaurantId(data, this.restaurantId);
    const columns = Object.keys(dataWithRestaurant);
    const values = Object.values(dataWithRestaurant);
    const placeholders = columns.map(() => '?').join(', ');

    const query = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`;
    return this.db.prepare(query).run(...values);
  }

  /**
   * Exécute un UPDATE avec vérification du restaurant_id
   */
  update(tableName, id, data) {
    const updates = Object.keys(data).map(key => `${key} = ?`).join(', ');
    const values = [...Object.values(data), id];

    let query = `UPDATE ${tableName} SET ${updates} WHERE id = ?`;

    if (this.restaurantId) {
      query += ' AND restaurant_id = ?';
      values.push(this.restaurantId);
    }

    return this.db.prepare(query).run(...values);
  }

  /**
   * Exécute un DELETE avec vérification du restaurant_id
   */
  delete(tableName, id) {
    let query = `DELETE FROM ${tableName} WHERE id = ?`;
    const params = [id];

    if (this.restaurantId) {
      query += ' AND restaurant_id = ?';
      params.push(this.restaurantId);
    }

    return this.db.prepare(query).run(...params);
  }
}

module.exports = {
  addRestaurantFilter,
  getRestaurantWhereClause,
  addRestaurantId,
  validateRestaurantAccess,
  restaurantIdMiddleware,
  MultiTenantQueryBuilder
};
