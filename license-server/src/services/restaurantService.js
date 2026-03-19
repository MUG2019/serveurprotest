/**
 * Service de gestion des restaurants
 */

const { getDatabase } = require('./database');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

// Types d'établissements supportés
const ESTABLISHMENT_TYPES = {
  restaurant: { label: 'Restaurant', icon: '🍽️' },
  bar: { label: 'Bar', icon: '🍺' },
  nightclub: { label: 'Boîte de nuit', icon: '🎉' },
  shisha_lounge: { label: 'Shisha Lounge', icon: '💨' },
  cafe: { label: 'Café', icon: '☕' },
  fast_food: { label: 'Fast Food', icon: '🍔' },
  hotel_restaurant: { label: 'Restaurant d\'hôtel', icon: '🏨' },
  other: { label: 'Autre', icon: '🏪' }
};

// Créer un nouvel établissement
function createRestaurant(data) {
  const db = getDatabase();
  const now = Date.now();
  const id = uuidv4();

  const {
    name,
    ownerName,
    establishmentType,
    email,
    phone,
    address,
    country,
    city,
    currency,
    notes,
    adminUsername,
    adminPassword,
    adminEmail, // Email pour connexion cloud
    maxDevices,  // Nombre max de tablettes/appareils (legacy)
    maxUsers     // Nombre max d'utilisateurs (minimum 4)
  } = data;

  // Valider maxUsers (minimum 4)
  const userLimit = Math.max(4, parseInt(maxUsers) || 4);

  // Valider le type d'établissement
  const type = establishmentType && ESTABLISHMENT_TYPES[establishmentType] ? establishmentType : 'restaurant';

  // Hasher le mot de passe admin si fourni
  let adminPasswordHash = null;
  if (adminPassword) {
    adminPasswordHash = bcrypt.hashSync(adminPassword, 10);
  }

  // Vérifier que le username n'est pas déjà pris
  if (adminUsername) {
    const existingPortalUser = db.prepare('SELECT id FROM restaurant_portal_users WHERE username = ?').get(adminUsername);
    if (existingPortalUser) {
      throw new Error('Ce nom d\'utilisateur est déjà utilisé pour le portail');
    }
    const existingCloudAdmin = db.prepare('SELECT id FROM restaurant_admins WHERE email = ?').get(adminUsername.toLowerCase());
    if (existingCloudAdmin) {
      throw new Error('Ce nom d\'utilisateur est déjà utilisé');
    }
  }

  // Identifiant admin pour connexion cloud (utilise adminUsername, sinon adminEmail, sinon email)
  const cloudAdminIdentifier = (adminUsername || adminEmail || email || '').toLowerCase().trim();

  // Créer le restaurant et les utilisateurs dans une transaction
  const createWithUsers = db.transaction(() => {
    // Ajouter la colonne max_users si elle n'existe pas
    try { db.exec(`ALTER TABLE restaurants ADD COLUMN max_users INTEGER DEFAULT 4`); } catch (e) {}

    // Créer le restaurant avec max_devices et max_users
    db.prepare(`
      INSERT INTO restaurants (
        id, name, owner_name, establishment_type, email, phone, address,
        country, city, currency, notes, admin_username, admin_password_hash,
        max_devices, max_users, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(id, name, ownerName, type, email, phone, address, country, city, currency || 'GNF', notes, adminUsername || null, adminPasswordHash, maxDevices || 5, userLimit, now, now);

    // Créer automatiquement l'utilisateur portail avec les mêmes identifiants
    if (adminUsername && adminPasswordHash) {
      const portalUserId = uuidv4();
      db.prepare(`
        INSERT INTO restaurant_portal_users (id, restaurant_id, username, password_hash, full_name, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `).run(portalUserId, id, adminUsername, adminPasswordHash, ownerName || adminUsername, now);
    }

    // Créer l'admin cloud pour connexion mobile (utilise le username comme identifiant)
    if (cloudAdminIdentifier && adminPasswordHash) {
      const cloudAdminId = uuidv4();
      try {
        db.prepare(`
          INSERT INTO restaurant_admins (id, restaurant_id, email, password_hash, name, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, 1, datetime('now'))
        `).run(cloudAdminId, id, cloudAdminIdentifier, adminPasswordHash, ownerName || adminUsername || 'Admin');
      } catch (e) {
        // Identifiant peut être déjà utilisé, continuer sans erreur
        console.log('[RestaurantService] Note: restaurant_admins identifiant déjà utilisé:', e.message);
      }
    }
  });

  createWithUsers();

  return {
    id,
    name,
    ownerName,
    establishmentType: type,
    email,
    phone,
    address,
    country,
    city,
    currency: currency || 'GNF',
    adminUsername,
    adminIdentifier: cloudAdminIdentifier,
    maxDevices: maxDevices || 5,
    maxUsers: userLimit
  };
}

// Obtenir les types d'établissements disponibles
function getEstablishmentTypes() {
  return ESTABLISHMENT_TYPES;
}

// Obtenir tous les restaurants
function getAllRestaurants(options = {}) {
  const db = getDatabase();
  const { includeInactive = false, search = '', country = '' } = options;

  // Vérifier si la table active_cloud_devices existe
  let hasDevicesTable = false;
  try {
    db.prepare("SELECT 1 FROM active_cloud_devices LIMIT 1").get();
    hasDevicesTable = true;
  } catch (e) {
    // Table n'existe pas
  }

  let query = `
    SELECT r.*,
      COALESCE(r.max_devices, 5) as max_devices,
      ${hasDevicesTable ? '(SELECT COUNT(*) FROM active_cloud_devices WHERE restaurant_id = r.id AND is_online = 1) as active_devices,' : '0 as active_devices,'}
      (SELECT total_users FROM restaurant_stats WHERE restaurant_id = r.id ORDER BY last_sync DESC LIMIT 1) as total_users,
      (SELECT total_orders FROM restaurant_stats WHERE restaurant_id = r.id ORDER BY last_sync DESC LIMIT 1) as total_orders,
      (SELECT total_revenue FROM restaurant_stats WHERE restaurant_id = r.id ORDER BY last_sync DESC LIMIT 1) as total_revenue
    FROM restaurants r
    WHERE 1=1
  `;

  const params = [];

  if (!includeInactive) {
    query += ' AND r.is_active = 1';
  }

  if (search) {
    query += ' AND (r.name LIKE ? OR r.owner_name LIKE ? OR r.email LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  if (country) {
    query += ' AND r.country = ?';
    params.push(country);
  }

  query += ' ORDER BY r.created_at DESC';

  return db.prepare(query).all(...params);
}

// Obtenir un restaurant par ID
function getRestaurantById(id) {
  const db = getDatabase();

  const restaurant = db.prepare(`
    SELECT r.*,
      (SELECT COUNT(*) FROM licenses WHERE restaurant_id = r.id) as license_count,
      (SELECT COUNT(*) FROM licenses WHERE restaurant_id = r.id AND status = 'active') as active_license_count
    FROM restaurants r
    WHERE r.id = ?
  `).get(id);

  if (restaurant) {
    // Obtenir les licences du restaurant
    restaurant.licenses = db.prepare(`
      SELECT * FROM licenses WHERE restaurant_id = ? ORDER BY created_at DESC
    `).all(id);

    // Obtenir les dernières statistiques
    restaurant.latestStats = db.prepare(`
      SELECT * FROM restaurant_stats WHERE restaurant_id = ? ORDER BY last_sync DESC LIMIT 1
    `).get(id);

    // Obtenir l'historique des paiements
    restaurant.payments = db.prepare(`
      SELECT * FROM payments WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 10
    `).all(id);
  }

  return restaurant;
}

// Mettre à jour un restaurant
function updateRestaurant(id, data) {
  const db = getDatabase();
  const now = Date.now();

  const fields = [];
  const values = [];

  const allowedFields = ['name', 'owner_name', 'establishment_type', 'email', 'phone', 'address', 'country', 'city', 'currency', 'notes', 'admin_username'];

  for (const [key, value] of Object.entries(data)) {
    const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (allowedFields.includes(dbKey)) {
      fields.push(`${dbKey} = ?`);
      values.push(value);
    }
  }

  // Traitement spécial pour le mot de passe admin
  let hashedPassword = null;
  if (data.adminPassword) {
    hashedPassword = bcrypt.hashSync(data.adminPassword, 10);
    fields.push('admin_password_hash = ?');
    values.push(hashedPassword);
  }

  if (fields.length === 0) {
    return { success: false, error: 'No valid fields to update' };
  }

  fields.push('updated_at = ?');
  values.push(now);
  values.push(id);

  // Mettre à jour dans une transaction pour synchroniser le portail
  const updateWithPortal = db.transaction(() => {
    db.prepare(`UPDATE restaurants SET ${fields.join(', ')} WHERE id = ?`).run(...values);

    // Synchroniser les identifiants avec l'utilisateur portail
    if (data.adminUsername || hashedPassword) {
      const portalUser = db.prepare('SELECT id FROM restaurant_portal_users WHERE restaurant_id = ?').get(id);

      if (portalUser) {
        // Mettre à jour l'utilisateur portail existant
        const portalFields = [];
        const portalValues = [];

        if (data.adminUsername) {
          portalFields.push('username = ?');
          portalValues.push(data.adminUsername);
        }
        if (hashedPassword) {
          portalFields.push('password_hash = ?');
          portalValues.push(hashedPassword);
        }

        if (portalFields.length > 0) {
          portalValues.push(id);
          db.prepare(`UPDATE restaurant_portal_users SET ${portalFields.join(', ')} WHERE restaurant_id = ?`).run(...portalValues);
        }
      } else if (data.adminUsername && hashedPassword) {
        // Créer un nouvel utilisateur portail si aucun n'existe
        const restaurant = db.prepare('SELECT owner_name FROM restaurants WHERE id = ?').get(id);
        const portalUserId = uuidv4();
        db.prepare(`
          INSERT INTO restaurant_portal_users (id, restaurant_id, username, password_hash, full_name, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, 1, ?)
        `).run(portalUserId, id, data.adminUsername, hashedPassword, restaurant?.owner_name || data.adminUsername, now);
      }
    }
  });

  updateWithPortal();

  return { success: true };
}

// Récupérer les identifiants admin d'un restaurant (pour l'activation de licence)
function getRestaurantAdminCredentials(restaurantId) {
  const db = getDatabase();

  const restaurant = db.prepare(`
    SELECT id, name, admin_username, admin_password_hash
    FROM restaurants
    WHERE id = ? AND is_active = 1
  `).get(restaurantId);

  if (!restaurant) {
    return null;
  }

  return {
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    adminUsername: restaurant.admin_username,
    adminPasswordHash: restaurant.admin_password_hash
  };
}

// Récupérer les identifiants admin par clé de licence
function getAdminCredentialsByLicenseKey(licenseKey) {
  const db = getDatabase();

  const result = db.prepare(`
    SELECT r.id as restaurant_id, r.name as restaurant_name,
           r.owner_name, r.establishment_type, r.email, r.phone, r.address,
           r.country, r.city, r.currency,
           r.admin_username, r.admin_password_hash,
           l.id as license_id, l.status as license_status,
           l.max_users, l.max_tables, l.plan
    FROM licenses l
    JOIN restaurants r ON l.restaurant_id = r.id
    WHERE l.license_key = ? AND r.is_active = 1
  `).get(licenseKey);

  if (!result) {
    return null;
  }

  return {
    restaurantId: result.restaurant_id,
    restaurantName: result.restaurant_name,
    ownerName: result.owner_name,
    establishmentType: result.establishment_type || 'restaurant',
    email: result.email,
    phone: result.phone,
    address: result.address,
    country: result.country,
    city: result.city,
    currency: result.currency || 'GNF',
    adminUsername: result.admin_username,
    adminPasswordHash: result.admin_password_hash,
    licenseId: result.license_id,
    licenseStatus: result.license_status,
    maxUsers: result.max_users,
    maxTables: result.max_tables,
    plan: result.plan
  };
}

// Bloquer un restaurant
function blockRestaurant(id, reason) {
  const db = getDatabase();
  const now = Date.now();

  // Transaction pour bloquer et déconnecter tous les appareils
  const blockAll = db.transaction(() => {
    // Bloquer le restaurant
    db.prepare('UPDATE restaurants SET is_active = 0, updated_at = ? WHERE id = ?').run(now, id);

    // Marquer tous les appareils comme déconnectés
    try {
      db.prepare('UPDATE active_cloud_devices SET is_online = 0 WHERE restaurant_id = ?').run(id);
    } catch (e) {
      // Table peut ne pas exister encore
    }

    // Supprimer tous les refresh tokens du restaurant
    try {
      db.prepare('DELETE FROM cloud_refresh_tokens WHERE license_id = ?').run(id);
    } catch (e) {
      // Table peut ne pas exister
    }

    // Log l'action
    db.prepare(`
      INSERT INTO activity_logs (id, entity_type, entity_id, action, details, created_at)
      VALUES (?, 'restaurant', ?, 'block', ?, ?)
    `).run(uuidv4(), id, reason || 'Blocked by admin', now);
  });

  blockAll();

  return { success: true };
}

// Débloquer un restaurant
function unblockRestaurant(id) {
  const db = getDatabase();
  const now = Date.now();

  db.prepare('UPDATE restaurants SET is_active = 1, updated_at = ? WHERE id = ?').run(now, id);

  db.prepare(`
    INSERT INTO activity_logs (id, entity_type, entity_id, action, details, created_at)
    VALUES (?, 'restaurant', ?, 'unblock', 'Unblocked by admin', ?)
  `).run(uuidv4(), id, now);

  return { success: true };
}

// Supprimer un restaurant et toutes ses données associées
function deleteRestaurant(id) {
  const db = getDatabase();

  // Vérifier que le restaurant existe
  const restaurant = db.prepare('SELECT id, name FROM restaurants WHERE id = ?').get(id);
  if (!restaurant) {
    return { success: false, error: 'Restaurant non trouvé' };
  }

  // Désactiver les contraintes FK temporairement pour permettre la suppression
  db.pragma('foreign_keys = OFF');

  try {
    // Supprimer dans une transaction pour garantir l'intégrité
    const deleteAll = db.transaction(() => {
      // Supprimer les utilisateurs portail du restaurant
      db.prepare('DELETE FROM restaurant_portal_users WHERE restaurant_id = ?').run(id);

    // Supprimer les statistiques du restaurant
    db.prepare('DELETE FROM restaurant_stats WHERE restaurant_id = ?').run(id);

    // Supprimer les paiements
    db.prepare('DELETE FROM payments WHERE restaurant_id = ?').run(id);

    // Supprimer les licences
    db.prepare('DELETE FROM licenses WHERE restaurant_id = ?').run(id);

    // Supprimer les logs d'activité liés au restaurant
    db.prepare("DELETE FROM activity_logs WHERE entity_type = 'restaurant' AND entity_id = ?").run(id);

    // Supprimer toutes les données de stock et autres tables liées
    // L'ordre est important pour respecter les contraintes FK (enfants avant parents)
    const tablesToDelete = [
      // Cloud tables
      'cloud_refresh_tokens',
      'cloud_sync_log',
      'cloud_stock_movements',
      'cloud_payments',
      'cloud_orders',
      'cloud_ingredients',
      'cloud_menu_items',
      'cloud_categories',
      'cloud_tables',
      'cloud_zones',
      'cloud_users',
      'cloud_staff',
      'cloud_cash_movements',
      'active_cloud_devices',
      // Sync tables
      'sync_changelog',
      'sync_state',
      // Stock tables (enfants d'abord)
      'restaurant_stock_cash',
      'restaurant_stock_movements',
      'restaurant_stock_purchase_items',
      'restaurant_stock_purchases',
      'restaurant_stock_output_items',
      'restaurant_stock_outputs',
      'restaurant_stock_inventories',
      'restaurant_stock_inventory_items',
      'restaurant_waste_reasons',
      // Bills and payments
      'restaurant_bill_session_payments',
      'restaurant_bill_sessions',
      'restaurant_order_payments',
      'restaurant_order_items',
      'restaurant_orders',
      'restaurant_tips',
      'restaurant_cash_movements',
      'restaurant_payment_methods',
      // Menu
      'restaurant_modifiers',
      'restaurant_modifier_groups',
      'restaurant_allergens',
      'restaurant_menu_items',
      'restaurant_categories',
      // Expenses
      'restaurant_expenses',
      'restaurant_expense_categories',
      // Reservations & takeaway
      'restaurant_reservations',
      'restaurant_takeaway_orders',
      // Infrastructure
      'restaurant_tables',
      'restaurant_zones',
      'restaurant_connected_devices',
      'restaurant_alerts',
      // Users and settings
      'restaurant_users',
      'restaurant_admins',
      'restaurant_settings',
      'restaurant_audit_logs',
      // Suppliers and ingredients (après stock movements)
      'restaurant_suppliers',
      'restaurant_ingredients',
      'restaurant_ingredient_categories',
      // License activations
      'license_activations',
    ];

    for (const table of tablesToDelete) {
      try {
        db.prepare(`DELETE FROM ${table} WHERE restaurant_id = ?`).run(id);
      } catch (e) {
        // Table n'existe peut-être pas, ignorer silencieusement
      }
    }

    // Supprimer le restaurant
    db.prepare('DELETE FROM restaurants WHERE id = ?').run(id);
  });

    deleteAll();
  } finally {
    // Réactiver les contraintes FK
    db.pragma('foreign_keys = ON');
  }

  return { success: true, deletedRestaurant: restaurant.name };
}

// Obtenir les statistiques d'un restaurant
function getRestaurantStats(restaurantId) {
  const db = getDatabase();

  return db.prepare(`
    SELECT * FROM restaurant_stats
    WHERE restaurant_id = ?
    ORDER BY last_sync DESC
    LIMIT 30
  `).all(restaurantId);
}

// Enregistrer les statistiques d'un restaurant (appelé lors de la sync)
function recordStats(restaurantId, licenseId, stats) {
  const db = getDatabase();
  const now = Date.now();

  // Vérifier si une entrée existe déjà pour aujourd'hui
  const today = new Date().toISOString().split('T')[0];
  const existing = db.prepare(`
    SELECT id FROM restaurant_stats
    WHERE restaurant_id = ? AND date(last_sync/1000, 'unixepoch') = ?
  `).get(restaurantId, today);

  if (existing) {
    // Mettre à jour
    db.prepare(`
      UPDATE restaurant_stats SET
        total_orders = ?,
        total_revenue = ?,
        total_users = ?,
        total_tables = ?,
        total_menu_items = ?,
        app_version = ?,
        last_sync = ?,
        sync_data = ?
      WHERE id = ?
    `).run(
      stats.totalOrders,
      stats.totalRevenue,
      stats.totalUsers,
      stats.totalTables,
      stats.totalMenuItems,
      stats.appVersion,
      now,
      JSON.stringify(stats),
      existing.id
    );
  } else {
    // Créer une nouvelle entrée
    db.prepare(`
      INSERT INTO restaurant_stats (
        id, restaurant_id, license_id, total_orders, total_revenue,
        total_users, total_tables, total_menu_items, app_version,
        last_sync, sync_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(),
      restaurantId,
      licenseId,
      stats.totalOrders || 0,
      stats.totalRevenue || 0,
      stats.totalUsers || 0,
      stats.totalTables || 0,
      stats.totalMenuItems || 0,
      stats.appVersion,
      now,
      JSON.stringify(stats)
    );
  }

  // Mettre à jour last_sync sur la licence
  db.prepare('UPDATE licenses SET last_sync = ? WHERE id = ?').run(now, licenseId);

  return { success: true };
}

// Obtenir les pays avec le nombre de restaurants
function getCountries() {
  const db = getDatabase();
  return db.prepare(`
    SELECT country, COUNT(*) as count
    FROM restaurants
    WHERE country IS NOT NULL AND country != ''
    GROUP BY country
    ORDER BY count DESC
  `).all();
}

module.exports = {
  createRestaurant,
  getAllRestaurants,
  getRestaurantById,
  updateRestaurant,
  blockRestaurant,
  unblockRestaurant,
  deleteRestaurant,
  getRestaurantStats,
  recordStats,
  getCountries,
  getRestaurantAdminCredentials,
  getAdminCredentialsByLicenseKey,
  getEstablishmentTypes,
  ESTABLISHMENT_TYPES
};
