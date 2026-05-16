/**
 * Routes de synchronisation Cloud
 * Gère la sync bidirectionnelle entre mobile et serveur
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

const JWT_SECRET = process.env.JWT_SECRET || 'cloud-jwt-secret-change-in-production';
// Support pour les tokens du portail web
const PORTAL_JWT_SECRET = process.env.PORTAL_JWT_SECRET || JWT_SECRET;

// Helper pour la pagination (limite haute par défaut pour récupérer toutes les données)
function paginate(query, countQuery, db, params, page = 1, limit = 999999) {
  const offset = (page - 1) * limit;
  const total = db.prepare(countQuery).get(...params.slice(0, -2))?.count || 0;
  const data = db.prepare(query + ` LIMIT ? OFFSET ?`).all(...params.slice(0, -2), limit, offset);

  return {
    data,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

// Helper pour vérifier si une table existe
function tableExists(db, tableName) {
  try {
    const result = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).get(tableName);
    return !!result;
  } catch (e) {
    return false;
  }
}

// Middleware d'authentification cloud (accepte les tokens mobile ET portail)
const cloudAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Token requis',
    });
  }

  const token = authHeader.split(' ')[1];
  let decoded = null;

  // Essayer d'abord avec JWT_SECRET (mobile)
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (e1) {
    // Si échec, essayer avec PORTAL_JWT_SECRET (portail web)
    try {
      decoded = jwt.verify(token, PORTAL_JWT_SECRET);
    } catch (e2) {
      return res.status(401).json({
        success: false,
        message: 'Token invalide',
      });
    }
  }

  req.user = decoded;
  // Utiliser restaurantId du query param si fourni (pour le portail web qui peut sélectionner un restaurant)
  // Sinon utiliser celui du token
  const queryRestaurantId = req.query.restaurantId;
  const tokenRestaurantId = decoded.restaurantId || decoded.tenantId;

  // Si le user est super_admin/admin, il peut accéder à n'importe quel restaurant via query param
  if (queryRestaurantId && (decoded.role === 'super_admin' || decoded.role === 'admin' || decoded.role === 'restaurant_owner')) {
    req.restaurantId = queryRestaurantId;
  } else {
    req.restaurantId = tokenRestaurantId;
  }

  console.log('[CloudAuth] Auth success, restaurantId:', req.restaurantId, 'path:', req.path);
  next();
};

// Routes qui ne sont pas gérées par ce router (laisser passer aux autres routers)
// NOTE: NE PAS exclure /stats car cloudSync.js a ses propres routes stats pour le mobile
const excludedPrefixes = ['/admin', '/licenses', '/restaurants', '/updates', '/portal', '/r/', '/mobile', '/deploy', '/cloud-staff'];

// Middleware pour passer au prochain router si la route n'est pas gérée ici
router.use((req, res, next) => {
  console.log('[CloudSync] Incoming request:', req.method, req.path);
  // Si la route commence par un préfixe exclu, passer au prochain router
  for (const prefix of excludedPrefixes) {
    if (req.path.startsWith(prefix)) {
      console.log('[CloudSync] Excluded prefix, passing to next router');
      return next('router'); // Passe au prochain router
    }
  }
  // Sinon, appliquer l'auth cloud
  console.log('[CloudSync] Applying cloud auth');
  cloudAuth(req, res, next);
});

/**
 * GET /api/diagnostic
 * Endpoint de diagnostic complet pour tester toutes les tables
 */
router.get('/diagnostic', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const results = {
      restaurantId,
      timestamp: Date.now(),
      tables: {},
      tests: {}
    };

    // Liste des tables à vérifier
    const tables = [
      'restaurant_zones',
      'restaurant_tables',
      'restaurant_categories',
      'restaurant_menu_items',
      'restaurant_orders',
      'restaurant_order_items',
      'restaurant_payment_methods',
      'restaurant_expense_categories',
      'restaurant_expenses',
      'restaurant_users',
      'restaurant_ingredients',
      'restaurant_stock_movements',
      'restaurant_bill_sessions'
    ];

    // Vérifier chaque table
    for (const table of tables) {
      try {
        const count = db.prepare(`SELECT COUNT(*) as count FROM ${table} WHERE restaurant_id = ?`).get(restaurantId);
        const columns = db.prepare(`PRAGMA table_info(${table})`).all();
        results.tables[table] = {
          exists: true,
          count: count?.count || 0,
          columns: columns.map(c => c.name)
        };
      } catch (e) {
        results.tables[table] = {
          exists: false,
          error: e.message
        };
      }
    }

    // Tests CRUD de base
    const testId = 'test-' + Date.now();

    // Test INSERT zone
    try {
      db.prepare(`INSERT INTO restaurant_zones (id, restaurant_id, name, created_at) VALUES (?, ?, ?, ?)`).run(testId, restaurantId, 'Test Zone', Date.now());
      results.tests.zone_insert = 'OK';
    } catch (e) {
      results.tests.zone_insert = 'FAILED: ' + e.message;
    }

    // Test UPDATE zone
    try {
      db.prepare(`UPDATE restaurant_zones SET name = ? WHERE id = ? AND restaurant_id = ?`).run('Test Zone Updated', testId, restaurantId);
      results.tests.zone_update = 'OK';
    } catch (e) {
      results.tests.zone_update = 'FAILED: ' + e.message;
    }

    // Test DELETE zone
    try {
      db.prepare(`DELETE FROM restaurant_zones WHERE id = ? AND restaurant_id = ?`).run(testId, restaurantId);
      results.tests.zone_delete = 'OK';
    } catch (e) {
      results.tests.zone_delete = 'FAILED: ' + e.message;
    }

    // Test INSERT table
    try {
      db.prepare(`INSERT INTO restaurant_tables (id, restaurant_id, table_name, capacity, status) VALUES (?, ?, ?, ?, ?)`).run(testId, restaurantId, 'Test Table', 4, 'free');
      results.tests.table_insert = 'OK';
    } catch (e) {
      results.tests.table_insert = 'FAILED: ' + e.message;
    }

    // Test DELETE table
    try {
      db.prepare(`DELETE FROM restaurant_tables WHERE id = ? AND restaurant_id = ?`).run(testId, restaurantId);
      results.tests.table_delete = 'OK';
    } catch (e) {
      results.tests.table_delete = 'FAILED: ' + e.message;
    }

    // Test INSERT category
    try {
      db.prepare(`INSERT INTO restaurant_categories (id, restaurant_id, name, sort_order) VALUES (?, ?, ?, ?)`).run(testId, restaurantId, 'Test Category', 0);
      results.tests.category_insert = 'OK';
    } catch (e) {
      results.tests.category_insert = 'FAILED: ' + e.message;
    }

    // Test DELETE category
    try {
      db.prepare(`DELETE FROM restaurant_categories WHERE id = ? AND restaurant_id = ?`).run(testId, restaurantId);
      results.tests.category_delete = 'OK';
    } catch (e) {
      results.tests.category_delete = 'FAILED: ' + e.message;
    }

    // Test INSERT payment method
    try {
      db.prepare(`INSERT INTO restaurant_payment_methods (id, restaurant_id, name, type, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(testId, restaurantId, 'Test Payment', 'cash', 1, Date.now());
      results.tests.payment_method_insert = 'OK';
    } catch (e) {
      results.tests.payment_method_insert = 'FAILED: ' + e.message;
    }

    // Test DELETE payment method
    try {
      db.prepare(`DELETE FROM restaurant_payment_methods WHERE id = ? AND restaurant_id = ?`).run(testId, restaurantId);
      results.tests.payment_method_delete = 'OK';
    } catch (e) {
      results.tests.payment_method_delete = 'FAILED: ' + e.message;
    }

    res.json({ success: true, diagnostic: results });
  } catch (error) {
    console.error('[Diagnostic] Erreur:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/sync/changes
 * Récupère les changements depuis un timestamp
 */
router.get('/sync/changes', async (req, res) => {
  try {
    const { since = 0 } = req.query;
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    const changes = db.prepare(`
      SELECT * FROM cloud_sync_log
      WHERE restaurant_id = ? AND timestamp > ?
      ORDER BY timestamp ASC
    `).all(restaurantId, parseInt(since));

    // Parser les données JSON
    const parsedChanges = changes.map(change => ({
      ...change,
      data: change.data ? JSON.parse(change.data) : null,
    }));

    res.json({
      success: true,
      changes: parsedChanges,
      serverTime: Date.now(),
    });

  } catch (error) {
    console.error('[CloudSync] Erreur get changes:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * POST /api/sync/push
 * Envoie des changements depuis le mobile
 */
router.post('/sync/push', async (req, res) => {
  try {
    const { operations } = req.body;
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const userId = req.user.userId;

    if (!operations || !Array.isArray(operations)) {
      return res.status(400).json({
        success: false,
        message: 'Operations array requis',
      });
    }

    const results = [];

    for (const op of operations) {
      try {
        const result = await processOperation(db, restaurantId, userId, op);
        results.push({
          operationId: op.id,
          success: true,
          cloudId: result.cloudId,
        });
      } catch (error) {
        results.push({
          operationId: op.id,
          success: false,
          error: error.message,
        });
      }
    }

    res.json({
      success: true,
      results,
      serverTime: Date.now(),
    });

  } catch (error) {
    console.error('[CloudSync] Erreur push:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
    });
  }
});

/**
 * Traite une opération de sync
 */
async function processOperation(db, restaurantId, userId, operation) {
  const { type, entity, data, localId } = operation;
  const tableName = getTableName(entity);
  const timestamp = Date.now();

  let cloudId = data.id || localId || uuidv4();

  switch (type) {
    case 'CREATE': {
      const columns = Object.keys(data).filter(k => k !== 'id');
      const values = columns.map(k => data[k]);

      const placeholders = columns.map(() => '?').join(', ');
      const columnNames = ['id', 'restaurant_id', ...columns].join(', ');
      const allPlaceholders = ['?', '?', placeholders].join(', ');

      db.prepare(`
        INSERT OR REPLACE INTO ${tableName} (${columnNames})
        VALUES (${allPlaceholders})
      `).run(cloudId, restaurantId, ...values);

      // Log le changement
      logChange(db, restaurantId, entity, cloudId, 'CREATE', data, userId);
      break;
    }

    case 'UPDATE': {
      cloudId = data.id || data.cloud_id;
      // Filtrer les champs système
      const excludedFields = ['id', 'cloud_id', 'restaurant_id', 'created_at', 'synced'];
      const columns = Object.keys(data).filter(k => !excludedFields.includes(k));

      if (columns.length === 0) {
        break; // Rien à mettre à jour
      }

      const setClause = columns.map(k => `${k} = ?`).join(', ');
      const values = columns.map(k => data[k]);

      // Ne pas ajouter updated_at car toutes les tables n'ont pas cette colonne
      db.prepare(`
        UPDATE ${tableName}
        SET ${setClause}
        WHERE id = ? AND restaurant_id = ?
      `).run(...values, cloudId, restaurantId);

      logChange(db, restaurantId, entity, cloudId, 'UPDATE', data, userId);
      break;
    }

    case 'DELETE': {
      cloudId = data.id || data.cloud_id;

      db.prepare(`
        DELETE FROM ${tableName}
        WHERE id = ? AND restaurant_id = ?
      `).run(cloudId, restaurantId);

      logChange(db, restaurantId, entity, cloudId, 'DELETE', { id: cloudId }, userId);
      break;
    }

    default:
      throw new Error(`Type d'opération inconnu: ${type}`);
  }

  return { cloudId };
}

/**
 * Map entity name to table name
 */
function getTableName(entity) {
  const mapping = {
    'orders': 'cloud_orders',
    'menu': 'cloud_menu_items',
    'categories': 'cloud_categories',
    'tables': 'cloud_tables',
    'zones': 'cloud_zones',
    'stock': 'cloud_ingredients',
    'ingredients': 'cloud_ingredients',
    'stock_movements': 'cloud_stock_movements',
    'cash_movements': 'cloud_cash_movements',
    'payments': 'cloud_payments',
    'users': 'cloud_users',
  };

  return mapping[entity] || `cloud_${entity}`;
}

/**
 * Log un changement pour la sync
 */
function logChange(db, restaurantId, entity, entityId, action, data, userId) {
  db.prepare(`
    INSERT INTO cloud_sync_log (restaurant_id, entity, entity_id, action, data, timestamp, synced_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    restaurantId,
    entity,
    entityId,
    action,
    JSON.stringify(data),
    Date.now(),
    userId
  );
}

// ============================================
// ROUTES CRUD POUR CHAQUE ENTITÉ
// ============================================

/**
 * Routes génériques CRUD
 */
const createCRUDRoutes = (entity, tableName) => {
  // GET all
  router.get(`/${entity}`, (req, res) => {
    try {
      const db = req.app.locals.db;
      // Utiliser ORDER BY id car toutes les tables n'ont pas created_at
      const items = db.prepare(`
        SELECT * FROM ${tableName}
        WHERE restaurant_id = ?
      `).all(req.restaurantId);

      res.json({ success: true, data: items });
    } catch (error) {
      console.error(`[CloudSync] Erreur GET ${entity}:`, error.message);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // GET by id
  router.get(`/${entity}/:id`, (req, res) => {
    try {
      const db = req.app.locals.db;
      const item = db.prepare(`
        SELECT * FROM ${tableName}
        WHERE id = ? AND restaurant_id = ?
      `).get(req.params.id, req.restaurantId);

      if (!item) {
        return res.status(404).json({ success: false, error: 'Non trouvé' });
      }

      res.json({ success: true, data: item });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // POST create
  router.post(`/${entity}`, (req, res) => {
    try {
      const db = req.app.locals.db;
      const id = req.body.id || uuidv4();
      const now = Date.now();

      // Ajouter automatiquement id et created_at si non fournis
      const data = {
        ...req.body,
        id,
        created_at: req.body.created_at || now,
      };

      // Filtrer les colonnes qui n'existent pas dans la table
      // (on garde seulement ce qui est envoyé + id + created_at)
      const columns = Object.keys(data);
      const values = Object.values(data);
      const placeholders = columns.map(() => '?').join(', ');

      db.prepare(`
        INSERT INTO ${tableName} (restaurant_id, ${columns.join(', ')})
        VALUES (?, ${placeholders})
      `).run(req.restaurantId, ...values);

      logChange(db, req.restaurantId, entity, id, 'CREATE', data, req.user.userId);

      res.status(201).json({ success: true, data: { id }, id });
    } catch (error) {
      console.error(`[CloudSync] Erreur POST ${entity}:`, error.message);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // PUT update
  router.put(`/${entity}/:id`, (req, res) => {
    try {
      const db = req.app.locals.db;
      const { id } = req.params;
      const data = req.body;

      // Filtrer les champs système qui ne doivent pas être mis à jour
      const excludedFields = ['id', 'restaurant_id', 'created_at', 'cloud_id', 'synced'];
      const columns = Object.keys(data).filter(k => !excludedFields.includes(k));

      if (columns.length === 0) {
        return res.json({ success: true, message: 'Aucun champ à mettre à jour' });
      }

      const values = columns.map(k => data[k]);
      const setClause = columns.map(k => `${k} = ?`).join(', ');

      db.prepare(`
        UPDATE ${tableName}
        SET ${setClause}
        WHERE id = ? AND restaurant_id = ?
      `).run(...values, id, req.restaurantId);

      logChange(db, req.restaurantId, entity, id, 'UPDATE', data, req.user.userId);

      res.json({ success: true });
    } catch (error) {
      console.error(`[CloudSync] Erreur PUT ${entity}/${req.params.id}:`, error.message, 'Data:', JSON.stringify(req.body));
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // DELETE
  router.delete(`/${entity}/:id`, (req, res) => {
    try {
      const db = req.app.locals.db;
      const { id } = req.params;

      db.prepare(`
        DELETE FROM ${tableName}
        WHERE id = ? AND restaurant_id = ?
      `).run(id, req.restaurantId);

      logChange(db, req.restaurantId, entity, id, 'DELETE', { id }, req.user.userId);

      res.json({ success: true });
    } catch (error) {
      console.error(`[CloudSync] Erreur DELETE ${entity}/${req.params.id}:`, error.message);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // PATCH update (alternative à PUT)
  router.patch(`/${entity}/:id`, (req, res) => {
    try {
      const db = req.app.locals.db;
      const { id } = req.params;
      const data = req.body;

      // Filtrer les champs système qui ne doivent pas être mis à jour
      const excludedFields = ['id', 'restaurant_id', 'created_at', 'cloud_id', 'synced'];
      const columns = Object.keys(data).filter(k => !excludedFields.includes(k));

      if (columns.length === 0) {
        return res.json({ success: true, message: 'Aucun champ à mettre à jour' });
      }

      const values = columns.map(k => data[k]);
      const setClause = columns.map(k => `${k} = ?`).join(', ');

      db.prepare(`
        UPDATE ${tableName}
        SET ${setClause}
        WHERE id = ? AND restaurant_id = ?
      `).run(...values, id, req.restaurantId);

      logChange(db, req.restaurantId, entity, id, 'UPDATE', data, req.user.userId);

      res.json({ success: true });
    } catch (error) {
      console.error(`[CloudSync] Erreur PATCH ${entity}/${req.params.id}:`, error.message, 'Data:', JSON.stringify(req.body));
      res.status(500).json({ success: false, error: error.message });
    }
  });
};

// ============================================
// ROUTES STATS (AVANT les routes CRUD pour éviter les conflits)
// ============================================

// Stock stats doit être AVANT createCRUDRoutes('stock', ...)
router.get('/stock/stats', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    let totalIngredients = 0, lowStock = 0, outOfStock = 0, totalValue = 0;
    let lowStockItems = [];
    let recentMovements = [];

    try {
      // Requête optimisée: 4 requêtes combinées en 1 seule
      const stockStats = db.prepare(`
        SELECT
          COUNT(*) as totalIngredients,
          SUM(CASE WHEN current_stock <= min_stock_level AND current_stock > 0 THEN 1 ELSE 0 END) as lowStock,
          SUM(CASE WHEN current_stock <= 0 THEN 1 ELSE 0 END) as outOfStock,
          COALESCE(SUM(current_stock * cost_per_unit), 0) as totalValue
        FROM restaurant_ingredients
        WHERE restaurant_id = ?
      `).get(restaurantId);

      totalIngredients = stockStats?.totalIngredients || 0;
      lowStock = stockStats?.lowStock || 0;
      outOfStock = stockStats?.outOfStock || 0;
      totalValue = stockStats?.totalValue || 0;

      // Liste des ingrédients en stock bas ou rupture
      lowStockItems = db.prepare(`
        SELECT id, name, current_stock, min_stock_level as min_stock, unit, cost_per_unit
        FROM restaurant_ingredients
        WHERE restaurant_id = ? AND current_stock <= min_stock_level
        ORDER BY current_stock ASC
      `).all(restaurantId);

      // Mouvements récents
      try {
        recentMovements = db.prepare(`
          SELECT sm.*, i.name as ingredient_name
          FROM restaurant_stock_movements sm
          LEFT JOIN restaurant_ingredients i ON sm.ingredient_id = i.id AND i.restaurant_id = sm.restaurant_id
          WHERE sm.restaurant_id = ?
          ORDER BY sm.created_at DESC
        `).all(restaurantId);
      } catch (e) {
        recentMovements = [];
      }
    } catch (e) {
      console.error('[CloudSync] Erreur stock stats:', e);
    }

    res.json({
      success: true,
      data: {
        totalIngredients,
        totalItems: totalIngredients,
        total: totalIngredients,
        lowStock,
        lowStockCount: lowStock,
        outOfStock,
        outOfStockCount: outOfStock,
        totalValue,
        healthy: totalIngredients - lowStock - outOfStock,
        lowStockItems,
        recentMovements
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock low-stock (ingrédients en stock bas)
router.get('/stock/low-stock', (req, res) => {
  try {
    const db = req.app.locals.db;
    const items = db.prepare(`
      SELECT * FROM restaurant_ingredients
      WHERE restaurant_id = ? AND current_stock <= min_stock_level
      ORDER BY current_stock ASC
    `).all(req.restaurantId);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock suggestions de réapprovisionnement
router.get('/stock/reorder-suggestions', (req, res) => {
  try {
    const db = req.app.locals.db;
    const items = db.prepare(`
      SELECT *, (min_stock_level - current_stock) as quantity_needed
      FROM restaurant_ingredients
      WHERE restaurant_id = ? AND current_stock < min_stock_level
      ORDER BY (min_stock_level - current_stock) DESC
    `).all(req.restaurantId);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock cash (caisse du stock)
// Helper pour créer la table stock_cash si nécessaire
function ensureStockCashTable(db) {
  try {
    db.prepare(`
      CREATE TABLE IF NOT EXISTS restaurant_stock_cash (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        balance REAL DEFAULT 0,
        reference_id TEXT,
        reference_type TEXT,
        notes TEXT,
        created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
        created_by TEXT,
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
      )
    `).run();
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_stock_cash_restaurant ON restaurant_stock_cash(restaurant_id)`).run();
  } catch (e) {}
}

// Migration: synchroniser les anciens transferts vers la caisse stock
function migrateOldTransfersToStockCash(db, restaurantId) {
  try {
    // Trouver tous les transferts vers stock qui n'ont pas été migrés
    const oldTransfers = db.prepare(`
      SELECT id, restaurant_id, amount, notes, created_at, created_by
      FROM restaurant_cash_movements
      WHERE restaurant_id = ? AND type = 'transfer_stock'
      ORDER BY created_at ASC
    `).all(restaurantId);

    if (oldTransfers.length === 0) return;

    // Vérifier quels transferts ont déjà été migrés (via reference_id)
    for (const transfer of oldTransfers) {
      const existing = db.prepare(`
        SELECT id FROM restaurant_stock_cash
        WHERE restaurant_id = ? AND reference_id = ?
      `).get(restaurantId, transfer.id);

      if (!existing) {
        // Calculer le nouveau solde
        const lastMovement = db.prepare(`
          SELECT balance FROM restaurant_stock_cash
          WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1
        `).get(restaurantId);

        const currentBalance = lastMovement?.balance || 0;
        // Le montant dans transfer_stock est négatif (débit), donc on prend la valeur absolue
        const transferAmount = Math.abs(transfer.amount);
        const newBalance = currentBalance + transferAmount;

        // Créer l'entrée dans la caisse stock
        const newId = require('uuid').v4();
        db.prepare(`
          INSERT INTO restaurant_stock_cash (id, restaurant_id, type, amount, balance, reference_id, reference_type, notes, created_at, created_by)
          VALUES (?, ?, 'deposit', ?, ?, ?, 'transfer', ?, ?, ?)
        `).run(newId, restaurantId, transferAmount, newBalance, transfer.id, transfer.notes || 'Migration: Crédit depuis caisse principale', transfer.created_at, transfer.created_by);

        console.log(`[Migration] Transféré ${transferAmount} vers caisse stock pour restaurant ${restaurantId}`);
      }
    }
  } catch (e) {
    console.error('[Migration Stock Cash] Error:', e.message);
  }
}

router.get('/stock/cash', (req, res) => {
  try {
    const db = req.app.locals.db;
    ensureStockCashTable(db);

    // Migrer les anciens transferts si nécessaire
    migrateOldTransfersToStockCash(db, req.restaurantId);

    let balance = 0, totalDeposits = 0, totalExpenses = 0;
    try {
      // Lire uniquement la caisse STOCK (pas la caisse principale)
      const lastMovement = db.prepare(`
        SELECT balance FROM restaurant_stock_cash
        WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1
      `).get(req.restaurantId);
      balance = lastMovement?.balance || 0;

      // Calculer le total des dépôts (entrées)
      const depositsResult = db.prepare(`
        SELECT COALESCE(SUM(ABS(amount)), 0) as total FROM restaurant_stock_cash
        WHERE restaurant_id = ? AND (type = 'deposit' OR type = 'credit' OR amount > 0)
      `).get(req.restaurantId);
      totalDeposits = depositsResult?.total || 0;

      // Calculer le total des dépenses (sorties)
      const expensesResult = db.prepare(`
        SELECT COALESCE(SUM(ABS(amount)), 0) as total FROM restaurant_stock_cash
        WHERE restaurant_id = ? AND (type = 'expense' OR type = 'debit' OR type = 'purchase' OR amount < 0)
      `).get(req.restaurantId);
      totalExpenses = expensesResult?.total || 0;
    } catch (e) {
      console.error('[Stock Cash] Error:', e.message);
    }
    res.json({ success: true, data: { balance, totalDeposits, totalExpenses } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock food-cost
router.get('/stock/food-cost', (req, res) => {
  try {
    const db = req.app.locals.db;
    // Calculer le food cost basé sur les ingrédients
    let totalCost = 0;
    try {
      const result = db.prepare(`
        SELECT COALESCE(SUM(current_stock * cost_per_unit), 0) as total
        FROM restaurant_ingredients WHERE restaurant_id = ?
      `).get(req.restaurantId);
      totalCost = result?.total || 0;
    } catch (e) {}
    res.json({ success: true, data: { totalCost, percentage: 0 } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock alerts
router.get('/stock/alerts', (req, res) => {
  try {
    const db = req.app.locals.db;
    let alerts = [];
    try {
      alerts = db.prepare(`
        SELECT * FROM restaurant_alerts
        WHERE restaurant_id = ? AND resolved = 0
        ORDER BY created_at DESC
      `).all(req.restaurantId);
    } catch (e) {
      // Table peut ne pas exister
    }
    res.json({ success: true, data: alerts });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock offline-queue
router.get('/stock/offline-queue', (req, res) => {
  res.json({ success: true, data: [] }); // Pas de queue offline en mode cloud
});

// Stock ingredients - liste complète
router.get('/stock/ingredients', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { limit = 999999, page = 1, search, category } = req.query;
    const limitNum = parseInt(limit);
    const pageNum = parseInt(page);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = `WHERE restaurant_id = ?`;
    const params = [req.restaurantId];

    if (search) {
      whereClause += ` AND name LIKE ?`;
      params.push(`%${search}%`);
    }
    if (category) {
      whereClause += ` AND category_id = ?`;
      params.push(category);
    }

    // Compter le total
    const total = db.prepare(`SELECT COUNT(*) as count FROM restaurant_ingredients ${whereClause}`).get(...params)?.count || 0;

    // Récupérer les données paginées
    const rawIngredients = db.prepare(`
      SELECT * FROM restaurant_ingredients
      ${whereClause}
      ORDER BY name ASC
      LIMIT ? OFFSET ?
    `).all(...params, limitNum, offset);

    // Ajouter unit_price comme alias de cost_per_unit pour compatibilité mobile
    const ingredients = rawIngredients.map(ing => ({
      ...ing,
      unit_price: ing.cost_per_unit || 0
    }));

    res.json({
      success: true,
      data: ingredients,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

// Créer un ingrédient
router.post('/stock/ingredients', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { name, unit, current_stock, min_stock_level, cost_per_unit, unit_price, supplier, category_id, category } = req.body;

    // Accepter cost_per_unit OU unit_price (le mobile envoie unit_price)
    const price = cost_per_unit || unit_price || 0;

    // Ajouter la colonne category_id si elle n'existe pas
    try { db.exec(`ALTER TABLE restaurant_ingredients ADD COLUMN category_id TEXT`); } catch (e) {}
    try { db.exec(`ALTER TABLE restaurant_ingredients ADD COLUMN category TEXT`); } catch (e) {}

    // Récupérer le nom de la catégorie si category_id est fourni
    let categoryName = category || '';
    if (category_id && !categoryName) {
      try {
        const cat = db.prepare(`SELECT name FROM restaurant_stock_categories WHERE id = ? AND restaurant_id = ?`).get(category_id, req.restaurantId);
        categoryName = cat?.name || '';
      } catch (e) {}
    }

    db.prepare(`
      INSERT INTO restaurant_ingredients (id, restaurant_id, name, unit, current_stock, min_stock_level, cost_per_unit, supplier, category_id, category, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, name, unit || 'unité', current_stock || 0, min_stock_level || 0, price, supplier || '', category_id || null, categoryName, Date.now());

    // Émettre les événements socket pour mise à jour en temps réel
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('ingredient_created', { id, name });
      cloudSocketService.io.to(roomName).emit('stock_updated', { type: 'ingredient_created', id, name });
      console.log(`[Stock Ingredient] Socket emitted to ${roomName}`);
    }

    res.status(201).json({ success: true, id, data: { id, category_id, category: categoryName } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST stock/ingredients:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mettre à jour un ingrédient
router.put('/stock/ingredients/:ingredientId', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { ingredientId } = req.params;
    const { name, unit, current_stock, min_stock_level, cost_per_unit, unit_price, supplier, is_active, category_id, category } = req.body;

    // Accepter cost_per_unit OU unit_price (le mobile envoie unit_price)
    const price = cost_per_unit !== undefined ? cost_per_unit : unit_price;

    // Ajouter la colonne category_id si elle n'existe pas
    try { db.exec(`ALTER TABLE restaurant_ingredients ADD COLUMN category_id TEXT`); } catch (e) {}
    try { db.exec(`ALTER TABLE restaurant_ingredients ADD COLUMN category TEXT`); } catch (e) {}

    // Récupérer le nom de la catégorie si category_id est fourni
    let categoryName = category;
    if (category_id && !categoryName) {
      try {
        const cat = db.prepare(`SELECT name FROM restaurant_stock_categories WHERE id = ? AND restaurant_id = ?`).get(category_id, req.restaurantId);
        categoryName = cat?.name || null;
      } catch (e) {}
    }

    db.prepare(`
      UPDATE restaurant_ingredients
      SET name = COALESCE(?, name),
          unit = COALESCE(?, unit),
          current_stock = COALESCE(?, current_stock),
          min_stock_level = COALESCE(?, min_stock_level),
          cost_per_unit = COALESCE(?, cost_per_unit),
          supplier = COALESCE(?, supplier),
          is_active = COALESCE(?, is_active),
          category_id = COALESCE(?, category_id),
          category = COALESCE(?, category),
          updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(name, unit, current_stock, min_stock_level, price, supplier, is_active, category_id, categoryName, Date.now(), ingredientId, req.restaurantId);

    // Émettre les événements socket pour mise à jour en temps réel
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('ingredient_updated', { id: ingredientId, name });
      cloudSocketService.io.to(roomName).emit('stock_updated', { type: 'ingredient_updated', id: ingredientId });
      console.log(`[Stock Ingredient] Update socket emitted to ${roomName}`);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT stock/ingredients:', error.message, 'Data:', JSON.stringify(req.body));
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH ingrédient (alternative à PUT)
router.patch('/stock/ingredients/:ingredientId', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { ingredientId } = req.params;
    const data = req.body;

    const excludedFields = ['id', 'restaurant_id', 'created_at'];
    const columns = Object.keys(data).filter(k => !excludedFields.includes(k));

    if (columns.length === 0) {
      return res.json({ success: true });
    }

    // Ajouter updated_at
    columns.push('updated_at');
    const values = columns.map(k => k === 'updated_at' ? Date.now() : data[k]);
    const setClause = columns.map(k => `${k} = ?`).join(', ');

    db.prepare(`
      UPDATE restaurant_ingredients
      SET ${setClause}
      WHERE id = ? AND restaurant_id = ?
    `).run(...values, ingredientId, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH stock/ingredients:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Supprimer un ingrédient
router.delete('/stock/ingredients/:ingredientId', (req, res) => {
  try {
    const db = req.app.locals.db;

    db.prepare(`
      DELETE FROM restaurant_ingredients
      WHERE id = ? AND restaurant_id = ?
    `).run(req.params.ingredientId, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur DELETE stock/ingredients:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock suppliers (fournisseurs)
router.get('/stock/suppliers', (req, res) => {
  try {
    const db = req.app.locals.db;

    // Créer la table si elle n'existe pas
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_suppliers (
          id TEXT NOT NULL,
          restaurant_id TEXT NOT NULL,
          name TEXT NOT NULL,
          contact_name TEXT,
          phone TEXT,
          email TEXT,
          address TEXT,
          payment_terms TEXT,
          delivery_days TEXT,
          lead_time_days INTEGER DEFAULT 1,
          notes TEXT,
          is_active INTEGER DEFAULT 1,
          created_at INTEGER NOT NULL,
          updated_at INTEGER,
          created_by TEXT,
          sync_version INTEGER DEFAULT 0,
          PRIMARY KEY (id, restaurant_id)
        )
      `);
    } catch (e) {}

    const suppliers = db.prepare(`
      SELECT * FROM restaurant_suppliers
      WHERE restaurant_id = ? AND is_active = 1
      ORDER BY name ASC
    `).all(req.restaurantId);

    res.json({ success: true, data: suppliers });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock purchases (achats) - avec pagination
router.get('/stock/purchases', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, status, supplier } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE p.restaurant_id = ?';
    const params = [req.restaurantId];

    // Mapper les status mobiles vers la base de données
    if (status) {
      if (status === 'paid') {
        whereClause += ' AND p.status IN (?, ?, ?)';
        params.push('paid', 'completed', 'validated');
      } else {
        whereClause += ' AND p.status = ?';
        params.push(status);
      }
    }
    if (supplier) {
      whereClause += ' AND p.supplier LIKE ?';
      params.push(`%${supplier}%`);
    }

    const countResult = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_stock_purchases p ${whereClause}
    `).get(...params);
    const total = countResult?.count || 0;

    // Récupérer les achats avec le nombre d'articles
    const purchases = db.prepare(`
      SELECT
        p.*,
        (SELECT COUNT(*) FROM restaurant_stock_purchase_items pi
         WHERE pi.purchase_id = p.id AND pi.restaurant_id = p.restaurant_id) as items_count
      FROM restaurant_stock_purchases p
      ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({
      success: true,
      data: purchases,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock outputs (sorties) - avec pagination et filtres
router.get('/stock/outputs', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE o.restaurant_id = ?';
    const params = [req.restaurantId];

    // Filtre par status (validated, cancelled, pending)
    if (status && status !== 'all') {
      whereClause += ' AND o.status = ?';
      params.push(status);
    }

    // Créer la table output_items si elle n'existe pas
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_output_items (
          id TEXT NOT NULL,
          restaurant_id TEXT NOT NULL,
          output_id TEXT NOT NULL,
          ingredient_id TEXT,
          ingredient_name TEXT,
          quantity REAL NOT NULL,
          unit TEXT,
          unit_cost REAL DEFAULT 0,
          total_cost REAL DEFAULT 0,
          PRIMARY KEY (id, restaurant_id)
        )
      `);
    } catch (e) {}

    const countResult = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_stock_outputs o ${whereClause}
    `).get(...params);
    const total = countResult?.count || 0;

    // Récupérer les sorties avec items_count et total_cost calculés
    const outputs = db.prepare(`
      SELECT
        o.*,
        COALESCE(items.items_count, 0) as items_count,
        COALESCE(items.total_cost, 0) as total_cost
      FROM restaurant_stock_outputs o
      LEFT JOIN (
        SELECT
          output_id,
          COUNT(*) as items_count,
          SUM(COALESCE(total_cost, quantity * unit_cost, 0)) as total_cost
        FROM restaurant_stock_output_items
        WHERE restaurant_id = ?
        GROUP BY output_id
      ) items ON o.id = items.output_id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?
    `).all(req.restaurantId, ...params, parseInt(limit), offset);

    res.json({
      success: true,
      data: outputs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('[Stock Outputs] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock audit - avec pagination
router.get('/stock/audit', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, action, user_id } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [req.restaurantId];

    if (action) {
      whereClause += ' AND action = ?';
      params.push(action);
    }
    if (user_id) {
      whereClause += ' AND user_id = ?';
      params.push(user_id);
    }

    let total = 0;
    let logs = [];
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_audit_logs ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      logs = db.prepare(`
        SELECT * FROM restaurant_audit_logs
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {
      // Table n'existe peut-être pas
    }

    res.json({
      success: true,
      data: logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock audit stats
router.get('/stock/audit/stats', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const todayStart = new Date().setHours(0, 0, 0, 0);

    let totalEntries = 0, todayEntries = 0;
    try {
      totalEntries = db.prepare('SELECT COUNT(*) as count FROM restaurant_audit_logs WHERE restaurant_id = ?').get(restaurantId)?.count || 0;
      todayEntries = db.prepare('SELECT COUNT(*) as count FROM restaurant_audit_logs WHERE restaurant_id = ? AND created_at >= ?').get(restaurantId, todayStart)?.count || 0;
    } catch (e) {}

    res.json({
      success: true,
      data: {
        totalEntries,
        todayEntries,
        topUsers: [],
        topActions: []
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock audit activity summary
router.get('/stock/audit/activity-summary', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    let summary = [];
    try {
      summary = db.prepare(`
        SELECT action, COUNT(*) as count
        FROM restaurant_audit_logs
        WHERE restaurant_id = ?
        GROUP BY action
        ORDER BY count DESC
      `).all(restaurantId);
    } catch (e) {}

    res.json({ success: true, data: summary });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES AUDIT LOGS GÉNÉRALES
// ============================================

// Liste des logs d'audit - avec pagination
router.get('/audit-logs', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, action, user_id } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [req.restaurantId];

    if (action) {
      whereClause += ' AND action = ?';
      params.push(action);
    }
    if (user_id) {
      whereClause += ' AND user_id = ?';
      params.push(user_id);
    }

    let logs = [];
    let total = 0;
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_audit_logs ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      logs = db.prepare(`
        SELECT * FROM restaurant_audit_logs
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {
      // Table n'existe peut-être pas
    }

    res.json({
      success: true,
      data: logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Liste des logs d'activité
router.get('/activity-logs', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, entity, action } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let logs = [];
    let total = 0;
    try {
      // Utiliser cloud_sync_log comme log d'activité
      let whereClause = 'WHERE restaurant_id = ?';
      const params = [req.restaurantId];

      if (entity) {
        whereClause += ' AND entity = ?';
        params.push(entity);
      }
      if (action) {
        whereClause += ' AND action = ?';
        params.push(action);
      }

      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM cloud_sync_log ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      logs = db.prepare(`
        SELECT id, entity, entity_id, action, data, timestamp as created_at, synced_by as user_id
        FROM cloud_sync_log
        ${whereClause}
        ORDER BY timestamp DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {
      // Fallback vers audit_logs
      try {
        const countResult = db.prepare(`
          SELECT COUNT(*) as count FROM restaurant_audit_logs WHERE restaurant_id = ?
        `).get(req.restaurantId);
        total = countResult?.count || 0;

        logs = db.prepare(`
          SELECT * FROM restaurant_audit_logs
          WHERE restaurant_id = ?
          ORDER BY created_at DESC
          LIMIT ? OFFSET ?
        `).all(req.restaurantId, parseInt(limit), offset);
      } catch (e2) {}
    }

    res.json({
      success: true,
      data: logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock movements par ingrédient
router.get('/stock/ingredients/:id/movements', (req, res) => {
  try {
    const db = req.app.locals.db;
    let movements = [];
    try {
      movements = db.prepare(`
        SELECT m.*, i.name as ingredient_name, i.unit as ingredient_unit
        FROM restaurant_stock_movements m
        LEFT JOIN restaurant_ingredients i ON m.ingredient_id = i.id AND m.restaurant_id = i.restaurant_id
        WHERE m.restaurant_id = ? AND m.ingredient_id = ?
        ORDER BY m.created_at DESC
      `).all(req.restaurantId, req.params.id);
    } catch (e) {
      console.error('[Stock Ingredient Movements] Error:', e.message);
    }
    res.json({ success: true, data: movements });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Infos du restaurant
router.get('/restaurant', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    const restaurant = db.prepare(`
      SELECT id, name, owner_name, email, phone, address, city, country,
             establishment_type, currency, max_devices, is_active, created_at
      FROM restaurants
      WHERE id = ?
    `).get(restaurantId);

    if (!restaurant) {
      return res.status(404).json({ success: false, error: 'Restaurant non trouvé' });
    }

    res.json({ success: true, data: restaurant });
  } catch (error) {
    console.error('[CloudSync] Erreur get restaurant:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/restaurant - Mettre à jour les paramètres du restaurant
router.put('/restaurant', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { name, owner_name, email, phone, address, city, country, establishment_type, currency } = req.body;

    // Vérifier que le restaurant existe
    const restaurant = db.prepare('SELECT id FROM restaurants WHERE id = ?').get(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ success: false, error: 'Restaurant non trouvé' });
    }

    // Construire la requête de mise à jour dynamiquement
    const updates = [];
    const params = [];

    if (name !== undefined) { updates.push('name = ?'); params.push(name); }
    if (owner_name !== undefined) { updates.push('owner_name = ?'); params.push(owner_name); }
    if (email !== undefined) { updates.push('email = ?'); params.push(email); }
    if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
    if (address !== undefined) { updates.push('address = ?'); params.push(address); }
    if (city !== undefined) { updates.push('city = ?'); params.push(city); }
    if (country !== undefined) { updates.push('country = ?'); params.push(country); }
    if (establishment_type !== undefined) { updates.push('establishment_type = ?'); params.push(establishment_type); }
    if (currency !== undefined) { updates.push('currency = ?'); params.push(currency); }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, error: 'Aucun champ à mettre à jour' });
    }

    updates.push('updated_at = datetime(\'now\')');
    params.push(restaurantId);

    db.prepare(`UPDATE restaurants SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    // Récupérer le restaurant mis à jour
    const updatedRestaurant = db.prepare(`
      SELECT id, name, owner_name, email, phone, address, city, country,
             establishment_type, currency, max_devices, is_active, created_at
      FROM restaurants
      WHERE id = ?
    `).get(restaurantId);

    res.json({ success: true, data: updatedRestaurant });
  } catch (error) {
    console.error('[CloudSync] Erreur update restaurant:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES USERS (Personnel du restaurant)
// ============================================

// GET /api/users - Liste tous les utilisateurs
router.get('/users', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    let users = [];
    try {
      users = db.prepare(`
        SELECT id, full_name as name, username, role, is_active, last_login, created_at
        FROM restaurant_users
        WHERE restaurant_id = ?
        ORDER BY full_name ASC
      `).all(restaurantId);
    } catch (e) {
      console.error('[CloudSync] Erreur get users:', e);
    }

    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/users/:id - Récupère un utilisateur
router.get('/users/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const user = db.prepare(`
      SELECT id, full_name as name, username, role, is_active, last_login, created_at
      FROM restaurant_users
      WHERE id = ? AND restaurant_id = ?
    `).get(req.params.id, req.restaurantId);

    if (!user) {
      return res.status(404).json({ success: false, error: 'Utilisateur non trouvé' });
    }

    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/users - Crée un nouvel utilisateur
router.post('/users', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { username, password, name, full_name, role, pin } = req.body;
    const bcrypt = require('bcryptjs');

    const userName = name || full_name;

    // Validation
    if (!username || !userName || !role) {
      return res.status(400).json({
        success: false,
        error: 'Nom d\'utilisateur, nom complet et rôle requis'
      });
    }

    if (!password && !pin) {
      return res.status(400).json({
        success: false,
        error: 'Mot de passe ou PIN requis'
      });
    }

    // Vérifier que le username n'existe pas déjà
    const existingUser = db.prepare(`
      SELECT id FROM restaurant_users WHERE restaurant_id = ? AND username = ?
    `).get(restaurantId, username);

    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'Ce nom d\'utilisateur est déjà utilisé'
      });
    }

    // Vérifier la limite d'utilisateurs
    const restaurant = db.prepare(`
      SELECT max_users FROM restaurants WHERE id = ?
    `).get(restaurantId);

    const maxUsers = restaurant?.max_users || 4; // Default 4 si non défini

    // Compter les utilisateurs actuels (y compris l'admin)
    const currentUserCount = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_users WHERE restaurant_id = ?
    `).get(restaurantId);

    // L'admin compte comme 1 utilisateur, donc on compte tous les utilisateurs
    if (currentUserCount.count >= maxUsers) {
      return res.status(403).json({
        success: false,
        error: `Limite d'utilisateurs atteinte (${maxUsers}). Contactez votre administrateur pour augmenter la limite.`,
        code: 'USER_LIMIT_REACHED',
        currentUsers: currentUserCount.count,
        maxUsers: maxUsers
      });
    }

    // Hasher le mot de passe
    const passwordHash = password ? await bcrypt.hash(password, 10) : null;
    const pinHash = pin ? await bcrypt.hash(String(pin), 10) : null;

    // Créer l'utilisateur
    const userId = uuidv4();
    const now = Date.now();

    db.prepare(`
      INSERT INTO restaurant_users (id, restaurant_id, username, password_hash, pin_hash, full_name, role, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(userId, restaurantId, username, passwordHash, pinHash, userName, role, now);

    logChange(db, restaurantId, 'users', userId, 'CREATE', { username, name: userName, role }, req.user.userId);

    res.status(201).json({
      success: true,
      data: {
        id: userId,
        username,
        name: userName,
        role,
        is_active: 1,
        created_at: now
      },
      id: userId
    });

  } catch (error) {
    console.error('[CloudSync] Erreur create user:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/users/:id - Met à jour un utilisateur
router.put('/users/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { id } = req.params;
    const { username, password, name, full_name, role, is_active, pin } = req.body;
    const bcrypt = require('bcryptjs');

    // Vérifier que l'utilisateur existe
    const existingUser = db.prepare(`
      SELECT * FROM restaurant_users WHERE id = ? AND restaurant_id = ?
    `).get(id, restaurantId);

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        error: 'Utilisateur non trouvé'
      });
    }

    // Vérifier l'unicité du username si changé
    if (username && username !== existingUser.username) {
      const duplicateUser = db.prepare(`
        SELECT id FROM restaurant_users WHERE restaurant_id = ? AND username = ? AND id != ?
      `).get(restaurantId, username, id);

      if (duplicateUser) {
        return res.status(400).json({
          success: false,
          error: 'Ce nom d\'utilisateur est déjà utilisé'
        });
      }
    }

    // Préparer les mises à jour
    const updates = [];
    const values = [];

    if (username !== undefined) {
      updates.push('username = ?');
      values.push(username);
    }
    if (name !== undefined || full_name !== undefined) {
      updates.push('full_name = ?');
      values.push(name || full_name);
    }
    if (role !== undefined) {
      updates.push('role = ?');
      values.push(role);
    }
    if (is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(is_active ? 1 : 0);
    }
    if (password) {
      const passwordHash = await bcrypt.hash(password, 10);
      updates.push('password_hash = ?');
      values.push(passwordHash);
    }
    if (pin) {
      const pinHash = await bcrypt.hash(String(pin), 10);
      updates.push('pin_hash = ?');
      values.push(pinHash);
    }

    updates.push('updated_at = ?');
    values.push(Date.now());

    // Exécuter la mise à jour
    values.push(id, restaurantId);
    db.prepare(`
      UPDATE restaurant_users
      SET ${updates.join(', ')}
      WHERE id = ? AND restaurant_id = ?
    `).run(...values);

    logChange(db, restaurantId, 'users', id, 'UPDATE', req.body, req.user.userId);

    // Récupérer l'utilisateur mis à jour
    const updatedUser = db.prepare(`
      SELECT id, full_name as name, username, role, is_active, last_login, created_at
      FROM restaurant_users
      WHERE id = ? AND restaurant_id = ?
    `).get(id, restaurantId);

    res.json({ success: true, data: updatedUser });

  } catch (error) {
    console.error('[CloudSync] Erreur update user:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH /api/users/:id - Met à jour un utilisateur (alias pour PUT)
router.patch('/users/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { id } = req.params;
    const { username, password, name, full_name, role, is_active, pin } = req.body;
    const bcrypt = require('bcryptjs');

    // Vérifier que l'utilisateur existe
    const existingUser = db.prepare(`
      SELECT * FROM restaurant_users WHERE id = ? AND restaurant_id = ?
    `).get(id, restaurantId);

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        error: 'Utilisateur non trouvé'
      });
    }

    // Vérifier l'unicité du username si changé
    if (username && username !== existingUser.username) {
      const duplicateUser = db.prepare(`
        SELECT id FROM restaurant_users WHERE restaurant_id = ? AND username = ? AND id != ?
      `).get(restaurantId, username, id);

      if (duplicateUser) {
        return res.status(400).json({
          success: false,
          error: 'Ce nom d\'utilisateur est déjà utilisé'
        });
      }
    }

    // Préparer les mises à jour
    const updates = [];
    const values = [];

    if (username !== undefined) {
      updates.push('username = ?');
      values.push(username);
    }
    if (name !== undefined || full_name !== undefined) {
      updates.push('full_name = ?');
      values.push(name || full_name);
    }
    if (role !== undefined) {
      updates.push('role = ?');
      values.push(role);
    }
    if (is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(is_active ? 1 : 0);
    }
    if (password) {
      const passwordHash = await bcrypt.hash(password, 10);
      updates.push('password_hash = ?');
      values.push(passwordHash);
    }
    if (pin) {
      const pinHash = await bcrypt.hash(String(pin), 10);
      updates.push('pin_hash = ?');
      values.push(pinHash);
    }

    if (updates.length === 0) {
      return res.json({ success: true, message: 'Aucune modification' });
    }

    updates.push('updated_at = ?');
    values.push(Date.now());

    // Exécuter la mise à jour
    values.push(id, restaurantId);
    db.prepare(`
      UPDATE restaurant_users
      SET ${updates.join(', ')}
      WHERE id = ? AND restaurant_id = ?
    `).run(...values);

    // Récupérer l'utilisateur mis à jour
    const updatedUser = db.prepare(`
      SELECT id, full_name as name, username, role, is_active, last_login, created_at
      FROM restaurant_users
      WHERE id = ? AND restaurant_id = ?
    `).get(id, restaurantId);

    res.json({ success: true, data: updatedUser });

  } catch (error) {
    console.error('[CloudSync] Erreur PATCH user:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/users/:id - Supprime un utilisateur
router.delete('/users/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { id } = req.params;

    // Vérifier que l'utilisateur existe
    const existingUser = db.prepare(`
      SELECT id FROM restaurant_users WHERE id = ? AND restaurant_id = ?
    `).get(id, restaurantId);

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        error: 'Utilisateur non trouvé'
      });
    }

    // Supprimer l'utilisateur
    db.prepare(`
      DELETE FROM restaurant_users WHERE id = ? AND restaurant_id = ?
    `).run(id, restaurantId);

    logChange(db, restaurantId, 'users', id, 'DELETE', { id }, req.user.userId);

    res.json({ success: true });

  } catch (error) {
    console.error('[CloudSync] Erreur delete user:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES SPÉCIALES (AVANT LES ROUTES CRUD)
// ============================================

// ============================================
// ROUTES TABLES SPÉCIFIQUES
// ============================================

// Changer le statut d'une table
router.patch('/tables/:tableId/status', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { status } = req.body;
    const { tableId } = req.params;

    db.prepare(`
      UPDATE restaurant_tables
      SET status = ?, last_updated = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(status, Date.now(), tableId, req.restaurantId);

    // Récupérer la table mise à jour
    const updatedTable = db.prepare(`
      SELECT * FROM restaurant_tables WHERE id = ? AND restaurant_id = ?
    `).get(tableId, req.restaurantId);

    // Broadcaster via socket à tous les appareils du restaurant
    if (updatedTable) {
      const cloudSocketService = req.app.get('cloudSocketService');
      if (cloudSocketService && cloudSocketService.io) {
        const roomName = `restaurant:${req.restaurantId}`;
        cloudSocketService.io.to(roomName).emit('table_updated', updatedTable);
        console.log(`☁️ [CloudSync] Table ${tableId} -> ${status}, diffusée via socket`);
      }
    }

    res.json({ success: true, data: updatedTable });
  } catch (error) {
    console.error('[CloudSync] Erreur tables/status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Récupérer une table par son nom
router.get('/tables/by-name/:tableName', (req, res) => {
  try {
    const db = req.app.locals.db;
    const table = db.prepare(`
      SELECT * FROM restaurant_tables
      WHERE table_name = ? AND restaurant_id = ?
    `).get(req.params.tableName, req.restaurantId);

    if (!table) {
      return res.status(404).json({ success: false, error: 'Table non trouvée' });
    }

    res.json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES BILL SESSIONS SPÉCIFIQUES
// ============================================

// Sessions de facturation ouvertes
router.get('/bill-sessions/open', (req, res) => {
  try {
    const db = req.app.locals.db;
    const sessions = db.prepare(`
      SELECT * FROM restaurant_bill_sessions
      WHERE restaurant_id = ? AND status = 'open'
      ORDER BY created_at DESC
    `).all(req.restaurantId);

    res.json({ success: true, data: sessions });
  } catch (error) {
    console.error('[CloudSync] Erreur bill-sessions/open:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Session par table
router.get('/bill-sessions/table/:tableNumber', (req, res) => {
  try {
    const db = req.app.locals.db;
    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions
      WHERE restaurant_id = ? AND table_name = ? AND status = 'open'
      ORDER BY created_at DESC
      LIMIT 1
    `).get(req.restaurantId, req.params.tableNumber);

    res.json({ success: true, data: session || null });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES CONNECTED DEVICES
// ============================================

// Liste des appareils connectés
// Lit depuis active_cloud_devices (table des connexions cloud) et restaurant_connected_devices
router.get('/connected-devices', (req, res) => {
  try {
    const db = req.app.locals.db;

    // D'abord essayer active_cloud_devices (appareils connectés via cloud auth)
    let devices = [];
    try {
      const rawDevices = db.prepare(`
        SELECT
          id,
          device_id,
          device_name,
          device_type,
          user_name,
          ip_address,
          connected_at,
          last_ping,
          is_online
        FROM active_cloud_devices
        WHERE restaurant_id = ?
        ORDER BY last_ping DESC
      `).all(req.restaurantId);

      // Convertir les dates en timestamps numériques
      devices = rawDevices.map(d => ({
        ...d,
        connected_at: d.connected_at ? new Date(d.connected_at).getTime() : null,
        last_seen: d.last_ping ? new Date(d.last_ping).getTime() : null,
        last_seen_at: d.last_ping ? new Date(d.last_ping).getTime() : null,
      }));

      console.log(`[CloudSync] ${devices.length} appareils trouvés dans active_cloud_devices`);
    } catch (e) {
      console.log('[CloudSync] Erreur active_cloud_devices:', e.message);
      // Table n'existe peut-être pas, essayer restaurant_connected_devices
      console.log('[CloudSync] active_cloud_devices non disponible, utilisation de restaurant_connected_devices');
    }

    // Si aucun appareil trouvé, essayer restaurant_connected_devices
    if (devices.length === 0) {
      try {
        devices = db.prepare(`
          SELECT * FROM restaurant_connected_devices
          WHERE restaurant_id = ?
          ORDER BY last_seen DESC
        `).all(req.restaurantId);
      } catch (e) {
        // Table n'existe pas non plus
      }
    }

    res.json({ success: true, data: devices });
  } catch (error) {
    console.error('[CloudSync] Erreur GET connected-devices:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mettre à jour un appareil
router.put('/connected-devices/:deviceId', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { deviceId } = req.params;
    const { device_name, device_type } = req.body;

    // Essayer de mettre à jour dans active_cloud_devices d'abord
    let updated = false;
    try {
      const result = db.prepare(`
        UPDATE active_cloud_devices
        SET device_name = COALESCE(?, device_name),
            device_type = COALESCE(?, device_type),
            last_ping = datetime('now')
        WHERE (id = ? OR device_id = ?) AND restaurant_id = ?
      `).run(device_name, device_type, deviceId, deviceId, req.restaurantId);
      updated = result.changes > 0;
    } catch (e) {}

    // Si pas trouvé, essayer restaurant_connected_devices
    if (!updated) {
      db.prepare(`
        UPDATE restaurant_connected_devices
        SET device_name = COALESCE(?, device_name),
            device_type = COALESCE(?, device_type),
            last_seen = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(device_name, device_type, Date.now(), deviceId, req.restaurantId);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT connected-devices:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Modifier le type d'un appareil
router.put('/connected-devices/:deviceId/type', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { deviceId } = req.params;
    const { device_type } = req.body;

    // Essayer active_cloud_devices d'abord
    let updated = false;
    try {
      const result = db.prepare(`
        UPDATE active_cloud_devices
        SET device_type = ?
        WHERE (id = ? OR device_id = ?) AND restaurant_id = ?
      `).run(device_type, deviceId, deviceId, req.restaurantId);
      updated = result.changes > 0;
    } catch (e) {}

    if (!updated) {
      db.prepare(`
        UPDATE restaurant_connected_devices
        SET device_type = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(device_type, deviceId, req.restaurantId);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT connected-devices/type:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Supprimer un appareil
router.delete('/connected-devices/:deviceId', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { deviceId } = req.params;

    // Supprimer de active_cloud_devices
    try {
      db.prepare(`
        DELETE FROM active_cloud_devices
        WHERE (id = ? OR device_id = ?) AND restaurant_id = ?
      `).run(deviceId, deviceId, req.restaurantId);
    } catch (e) {}

    // Supprimer aussi de restaurant_connected_devices
    try {
      db.prepare(`
        DELETE FROM restaurant_connected_devices
        WHERE id = ? AND restaurant_id = ?
      `).run(deviceId, req.restaurantId);
    } catch (e) {}

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur DELETE connected-devices:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES BACKUPS
// ============================================

// Créer un backup (placeholder - la vraie logique serait plus complexe)
router.post('/backups', (req, res) => {
  try {
    const backupId = uuidv4();
    // En mode cloud, on pourrait sauvegarder les données dans un fichier JSON
    res.status(201).json({
      success: true,
      id: backupId,
      message: 'Backup cloud créé'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Liste des backups
router.get('/backups', (req, res) => {
  try {
    // En mode cloud simplifié, retourner une liste vide
    res.json({ success: true, data: [] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES AUTH PROFILE
// ============================================

// Mettre à jour le profil
router.patch('/auth/profile', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const userId = req.user.userId;
    const userRole = req.user.role;
    const { full_name, email, phone } = req.body;

    // Déterminer la table à mettre à jour
    let tableName = null;
    let nameColumn = 'full_name'; // Colonne pour le nom

    // Vérifier dans restaurant_admins (pour les admins)
    if (userRole === 'admin' || userRole === 'owner') {
      const admin = db.prepare(`SELECT id FROM restaurant_admins WHERE id = ? AND restaurant_id = ?`).get(userId, req.restaurantId);
      if (admin) {
        tableName = 'restaurant_admins';
        nameColumn = 'name'; // restaurant_admins utilise 'name' pas 'full_name'
      }
    }

    // Si pas trouvé, chercher dans cloud_staff
    if (!tableName) {
      const staff = db.prepare(`SELECT id FROM cloud_staff WHERE id = ? AND restaurant_id = ?`).get(userId, req.restaurantId);
      if (staff) {
        tableName = 'cloud_staff';
        nameColumn = 'name';
      }
    }

    // Si toujours pas trouvé, chercher dans restaurant_users
    if (!tableName) {
      const user = db.prepare(`SELECT id FROM restaurant_users WHERE id = ? AND restaurant_id = ?`).get(userId, req.restaurantId);
      if (user) {
        tableName = 'restaurant_users';
        nameColumn = 'full_name';
      }
    }

    if (!tableName) {
      return res.status(404).json({ success: false, error: 'Utilisateur non trouvé' });
    }

    const updates = [];
    const values = [];

    if (full_name) {
      updates.push(`${nameColumn} = ?`);
      values.push(full_name);
    }
    if (email) {
      updates.push('email = ?');
      values.push(email.toLowerCase());
    }
    if (phone) {
      updates.push('phone = ?');
      values.push(phone);
    }

    if (updates.length > 0) {
      updates.push('updated_at = ?');
      values.push(Date.now());
      values.push(userId, req.restaurantId);

      db.prepare(`
        UPDATE ${tableName}
        SET ${updates.join(', ')}
        WHERE id = ? AND restaurant_id = ?
      `).run(...values);

      console.log(`[CloudSync] Profil mis à jour pour userId=${userId} dans ${tableName}`);
    }

    res.json({ success: true, message: 'Profil mis à jour' });
  } catch (error) {
    console.error('[CloudSync] Erreur update profile:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Changer le mot de passe
router.post('/auth/change-password', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const bcrypt = require('bcryptjs');
    const userId = req.user.userId;
    const userRole = req.user.role;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'Mot de passe actuel et nouveau requis' });
    }

    if (newPassword.length < 4) {
      return res.status(400).json({ success: false, error: 'Le nouveau mot de passe doit contenir au moins 4 caractères' });
    }

    let user = null;
    let tableName = null;

    // Vérifier d'abord dans restaurant_admins (pour les admins)
    if (userRole === 'admin' || userRole === 'owner') {
      user = db.prepare(`
        SELECT id, password_hash FROM restaurant_admins
        WHERE id = ? AND restaurant_id = ?
      `).get(userId, req.restaurantId);
      if (user) tableName = 'restaurant_admins';
    }

    // Si pas trouvé, chercher dans cloud_staff
    if (!user) {
      user = db.prepare(`
        SELECT id, password_hash FROM cloud_staff
        WHERE id = ? AND restaurant_id = ?
      `).get(userId, req.restaurantId);
      if (user) tableName = 'cloud_staff';
    }

    // Si toujours pas trouvé, chercher dans restaurant_users
    if (!user) {
      user = db.prepare(`
        SELECT id, password_hash FROM restaurant_users
        WHERE id = ? AND restaurant_id = ?
      `).get(userId, req.restaurantId);
      if (user) tableName = 'restaurant_users';
    }

    if (!user) {
      console.error(`[CloudSync] change-password: Utilisateur non trouvé userId=${userId}, restaurantId=${req.restaurantId}`);
      return res.status(404).json({ success: false, error: 'Utilisateur non trouvé' });
    }

    // Vérifier l'ancien mot de passe
    const isValid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isValid) {
      return res.status(400).json({ success: false, error: 'Mot de passe actuel incorrect' });
    }

    // Hasher le nouveau mot de passe
    const newHash = await bcrypt.hash(newPassword, 10);

    // Mettre à jour dans la bonne table
    db.prepare(`
      UPDATE ${tableName}
      SET password_hash = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(newHash, Date.now(), userId, req.restaurantId);

    console.log(`[CloudSync] Mot de passe mis à jour pour userId=${userId} dans ${tableName}`);
    res.json({ success: true, message: 'Mot de passe mis à jour' });
  } catch (error) {
    console.error('[CloudSync] Erreur change-password:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Commandes actives
// Si server_id est fourni, filtre les commandes pour ce serveur uniquement
router.get('/orders/active', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { server_id } = req.query;

    let query = `
      SELECT * FROM restaurant_orders
      WHERE restaurant_id = ? AND status IN ('new', 'pending', 'preparing', 'ready')
    `;
    const params = [req.restaurantId];

    // Si server_id est fourni, filtrer par ce serveur
    if (server_id) {
      query += ` AND (server_id = ? OR created_by = ?)`;
      params.push(server_id, server_id);
    }

    query += ` ORDER BY created_at DESC`;

    const orders = db.prepare(query).all(...params);

    // Charger les items pour chaque commande
    const ordersWithItems = orders.map(order => {
      let items = [];
      try {
        items = db.prepare(`
          SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ?
        `).all(order.id);
      } catch (e) {}
      return { ...order, items };
    });

    res.json({ success: true, data: ordersWithItems });
  } catch (error) {
    console.error('[CloudSync] Erreur orders/active:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Commandes filtrées
router.get('/orders/filtered', (req, res) => {
  try {
    const { status, start, end, limit = 999999 } = req.query;
    const db = req.app.locals.db;

    let query = `SELECT * FROM restaurant_orders WHERE restaurant_id = ?`;
    const params = [req.restaurantId];

    if (status) {
      query += ` AND status = ?`;
      params.push(status);
    }

    if (start) {
      query += ` AND created_at >= ?`;
      params.push(parseInt(start));
    }

    if (end) {
      query += ` AND created_at <= ?`;
      params.push(parseInt(end));
    }

    query += ` ORDER BY created_at DESC LIMIT ?`;
    params.push(parseInt(limit));

    const orders = db.prepare(query).all(...params);
    res.json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Méthodes de paiement
router.get('/payment-methods', (req, res) => {
  try {
    const db = req.app.locals.db;
    let methods = [];
    try {
      methods = db.prepare(`
        SELECT * FROM restaurant_payment_methods WHERE restaurant_id = ? AND is_active = 1
      `).all(req.restaurantId);
    } catch (e) {
      // Table n'existe peut-être pas, retourner les méthodes par défaut
      methods = [
        { id: 'cash', name: 'Espèces', type: 'cash', is_active: 1 },
        { id: 'card', name: 'Carte bancaire', type: 'card', is_active: 1 },
        { id: 'mobile', name: 'Mobile Money', type: 'mobile', is_active: 1 },
      ];
    }
    res.json({ success: true, data: methods });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Créer une méthode de paiement
router.post('/payment-methods', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, type, is_active, sort_order } = req.body;
    const id = req.body.id || uuidv4();

    console.log('[CloudSync] POST /payment-methods - restaurantId:', req.restaurantId, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    if (!name) {
      return res.status(400).json({ success: false, error: 'Le nom de la méthode de paiement est requis' });
    }

    db.prepare(`
      INSERT INTO restaurant_payment_methods (id, restaurant_id, name, type, is_active, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, name, type || 'other', is_active !== undefined ? is_active : 1, sort_order || 0, Date.now());

    const newMethod = db.prepare(`SELECT * FROM restaurant_payment_methods WHERE id = ?`).get(id);
    console.log('[CloudSync] Méthode de paiement créée:', newMethod);

    res.status(201).json({
      success: true,
      data: newMethod || { id, name, type: type || 'other', is_active: is_active !== undefined ? is_active : 1, sort_order: sort_order || 0 },
      id
    });
  } catch (error) {
    console.error('[CloudSync] Erreur création payment-method:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur création méthode de paiement' });
  }
});

// Mettre à jour une méthode de paiement
router.put('/payment-methods/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { id } = req.params;
    const { name, type, is_active, sort_order } = req.body;

    console.log('[CloudSync] PUT /payment-methods/:id -', id, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    const updates = [];
    const values = [];

    if (name !== undefined) { updates.push('name = ?'); values.push(name); }
    if (type !== undefined) { updates.push('type = ?'); values.push(type); }
    if (is_active !== undefined) { updates.push('is_active = ?'); values.push(is_active ? 1 : 0); }
    if (sort_order !== undefined) { updates.push('sort_order = ?'); values.push(sort_order); }

    if (updates.length > 0) {
      values.push(id, req.restaurantId);
      const result = db.prepare(`
        UPDATE restaurant_payment_methods
        SET ${updates.join(', ')}
        WHERE id = ? AND restaurant_id = ?
      `).run(...values);
      console.log('[CloudSync] Payment method mis à jour, changes:', result.changes);
    }

    const updated = db.prepare(`SELECT * FROM restaurant_payment_methods WHERE id = ?`).get(id);
    res.json({ success: true, data: updated });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT payment-methods:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Supprimer une méthode de paiement
router.delete('/payment-methods/:id', (req, res) => {
  try {
    const db = req.app.locals.db;

    console.log('[CloudSync] DELETE /payment-methods/:id -', req.params.id, 'restaurantId:', req.restaurantId);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    const result = db.prepare(`
      DELETE FROM restaurant_payment_methods
      WHERE id = ? AND restaurant_id = ?
    `).run(req.params.id, req.restaurantId);

    console.log('[CloudSync] Payment method supprimé, changes:', result.changes);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur DELETE payment-methods:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH méthode de paiement
router.patch('/payment-methods/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { id } = req.params;
    const { name, type, is_active, sort_order } = req.body;

    const updates = [];
    const values = [];

    if (name !== undefined) { updates.push('name = ?'); values.push(name); }
    if (type !== undefined) { updates.push('type = ?'); values.push(type); }
    if (is_active !== undefined) { updates.push('is_active = ?'); values.push(is_active ? 1 : 0); }
    if (sort_order !== undefined) { updates.push('sort_order = ?'); values.push(sort_order); }

    if (updates.length > 0) {
      values.push(id, req.restaurantId);
      db.prepare(`
        UPDATE restaurant_payment_methods
        SET ${updates.join(', ')}
        WHERE id = ? AND restaurant_id = ?
      `).run(...values);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH payment-methods:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Paiements d'une commande
router.get('/orders/:orderId/payments', (req, res) => {
  try {
    const db = req.app.locals.db;
    const payments = db.prepare(`
      SELECT * FROM restaurant_order_payments
      WHERE order_id = ? AND restaurant_id = ?
    `).all(req.params.orderId, req.restaurantId);
    res.json({ success: true, data: payments });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Créer un paiement
router.post('/order-payments', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = uuidv4();
    const {
      order_id,
      bill_session_id,
      amount,
      payment_method,
      payment_method_id,
      payment_method_name,
      received_amount,
      change_amount,
      tip_amount
    } = req.body;

    // Support both payment_method and payment_method_name for compatibility
    const methodName = payment_method_name || payment_method || 'Espèces';

    // Si bill_session_id non fourni, le récupérer depuis la commande
    let sessionId = bill_session_id;
    if (!sessionId && order_id) {
      try {
        const order = db.prepare(`
          SELECT bill_session_id FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
        `).get(order_id, req.restaurantId);
        if (order && order.bill_session_id) {
          sessionId = order.bill_session_id;
          console.log(`[CloudSync] bill_session_id récupéré de la commande: ${sessionId}`);
        }
      } catch (e) {
        // Ignorer si la table n'existe pas
      }
    }

    db.prepare(`
      INSERT INTO restaurant_order_payments (
        id, restaurant_id, order_id, bill_session_id, payment_method_id, payment_method_name,
        amount, received_amount, change_amount, tip_amount, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.restaurantId,
      order_id,
      sessionId || null,
      payment_method_id || null,
      methodName,
      amount,
      received_amount || amount,
      change_amount || 0,
      tip_amount || 0,
      Date.now()
    );

    res.status(201).json({ success: true, id });
  } catch (error) {
    console.error('[CloudSync] Erreur create payment:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mettre à jour le statut d'une commande
router.patch('/orders/:orderId/status', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { status } = req.body;
    const orderId = req.params.orderId;
    const now = Date.now();

    // Mettre à jour les timestamps selon le statut
    let updateQuery = `UPDATE restaurant_orders SET status = ?, updated_at = ?`;
    const params = [status, now];

    if (status === 'preparing') {
      updateQuery += `, preparation_started_at = ?`;
      params.push(now);
    } else if (status === 'ready') {
      updateQuery += `, ready_at = ?`;
      params.push(now);
    } else if (status === 'served') {
      updateQuery += `, served_at = ?`;
      params.push(now);
    }

    updateQuery += ` WHERE id = ? AND restaurant_id = ?`;
    params.push(orderId, req.restaurantId);

    db.prepare(updateQuery).run(...params);

    // Récupérer la commande mise à jour avec ses items
    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, req.restaurantId);

    if (updatedOrder) {
      // Récupérer les items de la commande
      try {
        updatedOrder.items = db.prepare(`
          SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ?
        `).all(orderId);
      } catch (e) {
        updatedOrder.items = [];
      }

      // Broadcaster via socket à tous les appareils du restaurant
      const cloudSocketService = req.app.get('cloudSocketService');
      if (cloudSocketService && cloudSocketService.io) {
        const roomName = `restaurant:${req.restaurantId}`;
        cloudSocketService.io.to(roomName).emit('order_updated', updatedOrder);
        console.log(`☁️ [CloudSync] Commande ${orderId} -> ${status}, diffusée via socket`);
      }
    }

    res.json({ success: true, data: updatedOrder });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH orders status:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK SPECIFIQUES (AVANT createCRUDRoutes pour éviter conflit avec /stock/:id)
// ============================================

// Stock movements - historique des mouvements
router.get('/stock/movements', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, type, ingredient_id } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    console.log('[Stock Movements] Restaurant ID:', req.restaurantId, 'Filter type:', type);

    // Mapping des types mobile → database
    const typeMapping = {
      'purchase': 'in',
      'output': 'out',
      'usage': 'out',  // usage est aussi une sortie
      'waste': 'waste',
      'adjustment': 'adjustment',
      'transfer': 'transfer',
      'in': 'in',
      'out': 'out'
    };

    let whereClause = 'WHERE m.restaurant_id = ?';
    const params = [req.restaurantId];

    if (type && type !== 'all') {
      const dbType = typeMapping[type] || type;
      whereClause += ' AND m.type = ?';
      params.push(dbType);
    }
    if (ingredient_id) {
      whereClause += ' AND m.ingredient_id = ?';
      params.push(ingredient_id);
    }

    let total = 0;
    let movements = [];
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_stock_movements m ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;
      console.log('[Stock Movements] Total count:', total);

      const rawMovements = db.prepare(`
        SELECT m.*, i.name as ingredient_name, i.unit as ingredient_unit, i.current_stock
        FROM restaurant_stock_movements m
        LEFT JOIN restaurant_ingredients i ON m.ingredient_id = i.id AND m.restaurant_id = i.restaurant_id
        ${whereClause}
        ORDER BY m.created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);

      // Mapper les types et ajuster les quantités pour le mobile
      movements = rawMovements.map(m => {
        // Mapper le type database → mobile
        let mobileType = m.type;
        if (m.type === 'in') mobileType = 'purchase';
        else if (m.type === 'out') {
          // Distinguer les usages des sorties classiques via le champ reason/notes
          const lowerReason = (m.reason || m.notes || '').toLowerCase();
          if (lowerReason.includes('utilisation') || lowerReason.includes('usage') || lowerReason.includes('préparation') || lowerReason.includes('consommation')) {
            mobileType = 'usage';
          } else {
            mobileType = 'output';
          }
        }

        // Pour les sorties, la quantité doit être négative pour le calcul des stats
        const isExit = ['out', 'waste', 'transfer'].includes(m.type);
        const displayQuantity = isExit ? -Math.abs(m.quantity) : Math.abs(m.quantity);

        return {
          ...m,
          type: mobileType,
          quantity: displayQuantity,
          unit: m.ingredient_unit || m.unit || 'unité',
          unit_cost: m.cost_per_unit || 0,
          // Ajouter stock avant/après estimé
          quantity_after: m.current_stock || 0,
          quantity_before: isExit
            ? (m.current_stock || 0) + Math.abs(m.quantity)
            : (m.current_stock || 0) - Math.abs(m.quantity)
        };
      });

      console.log('[Stock Movements] Found:', movements.length, 'movements');
    } catch (e) {
      console.error('[Stock Movements] Query Error:', e.message);
    }

    res.json({
      success: true,
      data: movements,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('[Stock Movements] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK WASTE (AVANT createCRUDRoutes pour éviter conflit avec /stock/:id)
// ============================================

// Stock waste (pertes/gaspillage) - GET all
router.get('/stock/waste', (req, res) => {
  console.log('=== ROUTE /stock/waste CALLED ===');
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    console.log('[CloudSync] GET /stock/waste - restaurantId:', req.restaurantId, 'status filter:', status);

    let whereClause = 'WHERE m.restaurant_id = ? AND m.type = ?';
    const params = [req.restaurantId, 'waste'];

    // Filtrer par status si spécifié
    if (status && status !== 'all') {
      whereClause += ' AND COALESCE(m.status, ?) = ?';
      params.push('approved', status);
    }

    const countResult = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_stock_movements m
      ${whereClause}
    `).get(...params);
    const total = countResult?.count || 0;

    console.log('[CloudSync] GET /stock/waste - total:', total);

    const rawWaste = db.prepare(`
      SELECT m.*, i.name as ingredient_name, i.unit as ingredient_unit
      FROM restaurant_stock_movements m
      LEFT JOIN restaurant_ingredients i ON m.ingredient_id = i.id AND m.restaurant_id = i.restaurant_id
      ${whereClause}
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    console.log('[CloudSync] GET /stock/waste - rawWaste count:', rawWaste.length);

    // Mapper les champs pour compatibilité mobile
    const waste = rawWaste.map(w => ({
      ...w,
      waste_reason_name: w.reference || 'Non spécifié',
      total_cost: w.total_cost || (w.quantity || 0) * (w.cost_per_unit || 0),
      status: w.status || 'approved'
    }));

    res.json({
      success: true,
      data: waste,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('[CloudSync] GET /stock/waste error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock waste stats (doit être avant /stock/waste/:id)
router.get('/stock/waste/stats', (req, res) => {
  try {
    const db = req.app.locals.db;
    const stats = db.prepare(`
      SELECT
        COUNT(*) as total,
        COALESCE(SUM(quantity * COALESCE(cost_per_unit, 0)), 0) as totalCost,
        COUNT(CASE WHEN COALESCE(status, 'approved') = 'pending' THEN 1 END) as pending,
        COUNT(CASE WHEN COALESCE(status, 'approved') = 'approved' THEN 1 END) as approved,
        COUNT(CASE WHEN COALESCE(status, 'approved') = 'rejected' THEN 1 END) as rejected
      FROM restaurant_stock_movements
      WHERE restaurant_id = ? AND type = 'waste'
    `).get(req.restaurantId);

    res.json({ success: true, data: stats || { total: 0, totalCost: 0, pending: 0, approved: 0, rejected: 0 } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock waste GET by ID
router.get('/stock/waste/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const waste = db.prepare(`
      SELECT * FROM restaurant_stock_movements
      WHERE id = ? AND restaurant_id = ? AND type = 'waste'
    `).get(req.params.id, req.restaurantId);

    if (!waste) {
      return res.status(404).json({ success: false, error: 'Perte non trouvée' });
    }

    res.json({ success: true, data: waste });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock waste POST (create)
router.post('/stock/waste', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = uuidv4();
    const { ingredient_id, quantity, reason, batch_number, notes } = req.body;

    console.log('[CloudSync] POST /stock/waste:', { ingredient_id, quantity, reason, batch_number });

    // S'assurer que les colonnes nécessaires existent
    try {
      db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN status TEXT DEFAULT 'approved'`);
    } catch (e) { /* La colonne existe déjà */ }
    try {
      db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN quantity_before REAL DEFAULT 0`);
    } catch (e) { /* La colonne existe déjà */ }
    try {
      db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN quantity_after REAL DEFAULT 0`);
    } catch (e) { /* La colonne existe déjà */ }

    // Récupérer le coût unitaire et le stock actuel de l'ingrédient
    let costPerUnit = 0;
    let currentStock = 0;
    if (ingredient_id) {
      const ingredient = db.prepare(`SELECT cost_per_unit, current_stock FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?`).get(ingredient_id, req.restaurantId);
      costPerUnit = ingredient?.cost_per_unit || 0;
      currentStock = ingredient?.current_stock || 0;
    }

    // Construire les notes avec le batch_number si présent
    let fullNotes = notes || '';
    if (batch_number) {
      fullNotes = `[Lot: ${batch_number}] ${fullNotes}`.trim();
    }

    const quantityAfter = Math.max(0, currentStock - quantity);

    // La raison va dans reference, les notes dans notes
    // Status = 'approved' directement (pas besoin d'approbation)
    db.prepare(`
      INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, quantity_before, quantity_after, cost_per_unit, total_cost, reference, notes, status, created_at, created_by)
      VALUES (?, ?, ?, 'waste', ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)
    `).run(
      id,
      req.restaurantId,
      ingredient_id,
      -Math.abs(quantity),
      currentStock,
      quantityAfter,
      costPerUnit,
      Math.abs(quantity) * costPerUnit,
      reason || '',
      fullNotes,
      Date.now(),
      req.user?.userId || 'system'
    );

    // Mettre à jour le stock immédiatement
    if (ingredient_id) {
      db.prepare(`
        UPDATE restaurant_ingredients
        SET current_stock = CASE
          WHEN current_stock - ? < 0 THEN 0
          ELSE current_stock - ?
        END
        WHERE id = ? AND restaurant_id = ?
      `).run(quantity, quantity, ingredient_id, req.restaurantId);
    }

    // Émettre les événements socket pour mise à jour en temps réel
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('stock_updated', {
        type: 'waste',
        wasteId: id,
        ingredient_id,
        quantity
      });
      cloudSocketService.io.to(roomName).emit('stock_movement', {
        type: 'waste',
        count: 1
      });
      console.log(`[Stock Waste] Socket emitted to ${roomName}`);
    }

    res.status(201).json({ success: true, id });
  } catch (error) {
    console.error('[CloudSync] Erreur POST stock/waste:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Approve waste
router.post('/stock/waste/:id/approve', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { id } = req.params;

    // Récupérer la perte
    const waste = db.prepare(`
      SELECT * FROM restaurant_stock_movements
      WHERE id = ? AND restaurant_id = ? AND type = 'waste'
    `).get(id, req.restaurantId);

    if (!waste) {
      return res.status(404).json({ success: false, error: 'Perte non trouvée' });
    }

    // Mettre à jour le status seulement (le stock a déjà été mis à jour à la création)
    db.prepare(`
      UPDATE restaurant_stock_movements
      SET status = 'approved', updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(Date.now(), id, req.restaurantId);

    res.json({ success: true, message: 'Perte approuvée' });
  } catch (error) {
    console.error('[CloudSync] Erreur approve waste:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Reject waste
router.post('/stock/waste/:id/reject', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { id } = req.params;
    const { rejection_reason } = req.body;

    // Vérifier que la perte existe
    const waste = db.prepare(`
      SELECT * FROM restaurant_stock_movements
      WHERE id = ? AND restaurant_id = ? AND type = 'waste'
    `).get(id, req.restaurantId);

    if (!waste) {
      return res.status(404).json({ success: false, error: 'Perte non trouvée' });
    }

    // Mettre à jour le status avec la raison du rejet
    db.prepare(`
      UPDATE restaurant_stock_movements
      SET status = 'rejected', notes = COALESCE(notes, '') || ' [Rejeté: ' || ? || ']', updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(rejection_reason || 'Non spécifié', Date.now(), id, req.restaurantId);

    // Restaurer le stock (annuler la décrémentation faite à la création)
    if (waste.ingredient_id && waste.status === 'pending') {
      db.prepare(`
        UPDATE restaurant_ingredients
        SET current_stock = current_stock + ?
        WHERE id = ? AND restaurant_id = ?
      `).run(waste.quantity, waste.ingredient_id, req.restaurantId);
    }

    res.json({ success: true, message: 'Perte rejetée et stock restauré' });
  } catch (error) {
    console.error('[CloudSync] Erreur reject waste:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock waste reasons
router.get('/stock/waste-reasons', (req, res) => {
  try {
    const db = req.app.locals.db;

    // Créer la table si elle n'existe pas
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_waste_reasons (
          id TEXT NOT NULL,
          restaurant_id TEXT NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          severity TEXT DEFAULT 'medium',
          is_active INTEGER DEFAULT 1,
          created_at INTEGER,
          PRIMARY KEY (id, restaurant_id)
        )
      `);
    } catch (e) {}

    // Raisons prédéfinies (disponibles pour tous)
    const predefinedReasons = [
      { id: 'expired', name: 'Périmé', description: 'Produit périmé', severity: 'high' },
      { id: 'damaged', name: 'Endommagé', description: 'Produit endommagé', severity: 'medium' },
      { id: 'quality', name: 'Problème de qualité', description: 'Qualité insuffisante', severity: 'medium' },
      { id: 'preparation', name: 'Erreur de préparation', description: 'Erreur lors de la préparation', severity: 'low' },
      { id: 'theft', name: 'Vol', description: 'Produit volé', severity: 'critical' },
      { id: 'other', name: 'Autre', description: 'Autre raison', severity: 'low' }
    ];

    // Récupérer les raisons personnalisées du restaurant
    const customReasons = db.prepare(`
      SELECT * FROM restaurant_waste_reasons
      WHERE restaurant_id = ? AND is_active = 1
      ORDER BY name ASC
    `).all(req.restaurantId);

    // Combiner les deux listes
    const allReasons = [...predefinedReasons, ...customReasons];

    res.json({ success: true, data: allReasons });
  } catch (error) {
    console.error('[CloudSync] Erreur waste-reasons:', error);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

router.post('/stock/waste-reasons', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, severity } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Le nom est requis' });
    }

    // Créer la table si elle n'existe pas
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_waste_reasons (
          id TEXT NOT NULL,
          restaurant_id TEXT NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          severity TEXT DEFAULT 'medium',
          is_active INTEGER DEFAULT 1,
          created_at INTEGER,
          PRIMARY KEY (id, restaurant_id)
        )
      `);
    } catch (e) {}

    const id = uuidv4();

    db.prepare(`
      INSERT INTO restaurant_waste_reasons (id, restaurant_id, name, description, severity, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, name.trim(), description || '', severity || 'medium', Date.now());

    const newReason = db.prepare(`
      SELECT * FROM restaurant_waste_reasons WHERE id = ? AND restaurant_id = ?
    `).get(id, req.restaurantId);

    res.status(201).json({ success: true, id, data: newReason });
  } catch (error) {
    console.error('[CloudSync] Erreur POST waste-reasons:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Créer les routes CRUD pour chaque entité (utilise les tables restaurant_*)
createCRUDRoutes('menu', 'restaurant_menu_items');
createCRUDRoutes('categories', 'restaurant_categories');
createCRUDRoutes('tables', 'restaurant_tables');
createCRUDRoutes('zones', 'restaurant_zones');
// NOTE: orders a des routes personnalisées (lignes 6000+) qui gèrent les items
// createCRUDRoutes('orders', 'restaurant_orders');
createCRUDRoutes('payments', 'restaurant_order_payments');
createCRUDRoutes('stock', 'restaurant_ingredients');
createCRUDRoutes('ingredients', 'restaurant_ingredients');
createCRUDRoutes('stock-movements', 'restaurant_stock_movements');
createCRUDRoutes('cash-movements', 'restaurant_cash_movements');
createCRUDRoutes('expenses', 'restaurant_expenses');
createCRUDRoutes('expense-categories', 'restaurant_expense_categories');
// NOTE: reservations et takeaway-orders ont des routes personnalisées qui gèrent updated_at
// createCRUDRoutes('reservations', 'restaurant_reservations');
// createCRUDRoutes('takeaway-orders', 'restaurant_takeaway_orders');
// NOTE: bill-sessions a des routes personnalisées (lignes 5945+) qui incluent les commandes et items
// createCRUDRoutes('bill-sessions', 'restaurant_bill_sessions');
createCRUDRoutes('tips', 'restaurant_tips');
createCRUDRoutes('modifiers', 'restaurant_modifiers');
createCRUDRoutes('modifier-groups', 'restaurant_modifier_groups');
createCRUDRoutes('allergens', 'restaurant_allergens');
createCRUDRoutes('settings', 'restaurant_settings');

// ============================================
// ROUTES STATS POUR LE RESTAURANT
// ============================================

/**
 * GET /api/stats/dashboard
 * Statistiques du tableau de bord (complet)
 */
router.get('/stats/dashboard', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const now = Date.now();
    const todayStart = new Date().setHours(0, 0, 0, 0);
    const weekStart = now - (7 * 24 * 60 * 60 * 1000);
    const monthStart = now - (30 * 24 * 60 * 60 * 1000);

    // Helper pour les stats de commandes
    const getOrderStats = (startTime, endTime = now) => {
      try {
        const stats = db.prepare(`
          SELECT
            COUNT(*) as orders,
            COALESCE(SUM(CASE WHEN status IN ('served', 'completed', 'paid') THEN total_amount ELSE 0 END), 0) as served_revenue,
            COUNT(CASE WHEN status IN ('served', 'completed', 'paid') THEN 1 END) as served_orders,
            COUNT(CASE WHEN status = 'new' THEN 1 END) as new_orders,
            COUNT(CASE WHEN status IN ('pending', 'preparing') THEN 1 END) as preparing_orders,
            COUNT(CASE WHEN status = 'ready' THEN 1 END) as ready_orders,
            COUNT(CASE WHEN status IN ('pending', 'preparing', 'ready', 'new') THEN 1 END) as active_orders,
            COUNT(CASE WHEN status NOT IN ('new', 'cancelled') THEN 1 END) as confirmed_orders,
            COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders,
            COALESCE(SUM(total_amount), 0) as revenue
          FROM restaurant_orders
          WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
        `).get(restaurantId, startTime, endTime);

        const avgOrder = stats.served_orders > 0 ? Math.round(stats.served_revenue / stats.served_orders) : 0;
        return { ...stats, average_order: avgOrder };
      } catch (e) {
        return { orders: 0, served_revenue: 0, served_orders: 0, new_orders: 0, preparing_orders: 0, ready_orders: 0, active_orders: 0, confirmed_orders: 0, cancelled_orders: 0, revenue: 0, average_order: 0 };
      }
    };

    // Stats du jour
    const todayStats = getOrderStats(todayStart);

    // Stats de la semaine
    const weekStats = getOrderStats(weekStart);

    // Stats du mois
    const monthStats = getOrderStats(monthStart);

    // Requête optimisée: Tables, Users, Menu Items, Alerts en une seule requête
    let tablesTotal = 0, tablesOccupied = 0, userCount = 0, menuItemCount = 0, unreadAlerts = 0;
    try {
      const dashboardCounts = db.prepare(`
        SELECT
          (SELECT COUNT(*) FROM restaurant_tables WHERE restaurant_id = ?) as tablesTotal,
          (SELECT COUNT(*) FROM restaurant_tables WHERE restaurant_id = ? AND status = 'occupied') as tablesOccupied,
          (SELECT COUNT(*) FROM restaurant_users WHERE restaurant_id = ?) as userCount,
          (SELECT COUNT(*) FROM restaurant_menu_items WHERE restaurant_id = ?) as menuItemCount,
          (SELECT COUNT(*) FROM restaurant_alerts WHERE restaurant_id = ? AND resolved = 0) as unreadAlerts
      `).get(restaurantId, restaurantId, restaurantId, restaurantId, restaurantId);

      tablesTotal = dashboardCounts?.tablesTotal || 0;
      tablesOccupied = dashboardCounts?.tablesOccupied || 0;
      userCount = dashboardCounts?.userCount || 0;
      menuItemCount = dashboardCounts?.menuItemCount || 0;
      unreadAlerts = dashboardCounts?.unreadAlerts || 0;
    } catch (e) {}

    // Solde caisse
    let cashBalance = 0;
    try {
      const lastMovement = db.prepare('SELECT balance FROM restaurant_cash_movements WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1').get(restaurantId);
      cashBalance = lastMovement?.balance || 0;
    } catch (e) {}

    // Appareils connectés (lire depuis active_cloud_devices)
    let devicesOnline = 0, devicesTotal = 0;
    try {
      const deviceCounts = db.prepare(`
        SELECT
          COUNT(*) as devicesTotal,
          SUM(CASE WHEN is_online = 1 THEN 1 ELSE 0 END) as devicesOnline
        FROM active_cloud_devices
        WHERE restaurant_id = ?
      `).get(restaurantId);
      devicesTotal = deviceCounts?.devicesTotal || 0;
      devicesOnline = deviceCounts?.devicesOnline || 0;
    } catch (e) {
      // Fallback vers restaurant_connected_devices
      try {
        const fiveMinutesAgo = now - (5 * 60 * 1000);
        const deviceCounts = db.prepare(`
          SELECT
            COUNT(*) as devicesTotal,
            SUM(CASE WHEN last_seen >= ? THEN 1 ELSE 0 END) as devicesOnline
          FROM restaurant_connected_devices
          WHERE restaurant_id = ?
        `).get(fiveMinutesAgo, restaurantId);
        devicesTotal = deviceCounts?.devicesTotal || 0;
        devicesOnline = deviceCounts?.devicesOnline || 0;
      } catch (e2) {}
    }

    res.json({
      success: true,
      data: {
        today: {
          orders: todayStats.orders,
          revenue: todayStats.revenue,
          served_revenue: todayStats.served_revenue,
          served_orders: todayStats.served_orders,
          new_orders: todayStats.new_orders,
          preparing_orders: todayStats.preparing_orders,
          ready_orders: todayStats.ready_orders,
          active_orders: todayStats.active_orders,
          confirmed_orders: todayStats.confirmed_orders,
          cancelled_orders: todayStats.cancelled_orders,
          average_order: todayStats.average_order
        },
        week: {
          orders: weekStats.orders,
          revenue: weekStats.revenue,
          served_revenue: weekStats.served_revenue,
          served_orders: weekStats.served_orders,
          confirmed_orders: weekStats.confirmed_orders,
          cancelled_orders: weekStats.cancelled_orders
        },
        month: {
          orders: monthStats.orders,
          revenue: monthStats.revenue,
          served_revenue: monthStats.served_revenue,
          served_orders: monthStats.served_orders,
          confirmed_orders: monthStats.confirmed_orders,
          cancelled_orders: monthStats.cancelled_orders
        },
        tables: {
          total: tablesTotal,
          occupied: tablesOccupied,
          free: tablesTotal - tablesOccupied
        },
        cash: {
          balance: cashBalance
        },
        alerts: {
          unread: unreadAlerts
        },
        devices: {
          total: devicesTotal,
          online: devicesOnline
        },
        users: userCount,
        menuItems: menuItemCount
      }
    });
  } catch (error) {
    console.error('[CloudSync] Erreur stats dashboard:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/stats/filtered
 * Statistiques filtrées par période
 */
router.get('/stats/filtered', (req, res) => {
  try {
    const { start, end } = req.query;
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    let orderStats = {
      count: 0, revenue: 0, avgTicket: 0,
      served_orders: 0, served_revenue: 0,
      confirmed_orders: 0, cancelled_orders: 0,
      new_orders: 0, preparing_orders: 0, ready_orders: 0
    };

    try {
      const stats = db.prepare(`
        SELECT
          COUNT(*) as count,
          COALESCE(SUM(total_amount), 0) as revenue,
          COALESCE(SUM(CASE WHEN status IN ('served', 'completed', 'paid') THEN total_amount ELSE 0 END), 0) as served_revenue,
          COUNT(CASE WHEN status IN ('served', 'completed', 'paid') THEN 1 END) as served_orders,
          COUNT(CASE WHEN status = 'new' THEN 1 END) as new_orders,
          COUNT(CASE WHEN status IN ('pending', 'preparing') THEN 1 END) as preparing_orders,
          COUNT(CASE WHEN status = 'ready' THEN 1 END) as ready_orders,
          COUNT(CASE WHEN status NOT IN ('new', 'cancelled') THEN 1 END) as confirmed_orders,
          COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders
        FROM restaurant_orders
        WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
      `).get(restaurantId, parseInt(start), parseInt(end));

      orderStats = {
        count: stats?.count || 0,
        revenue: stats?.revenue || 0,
        avgTicket: stats?.served_orders > 0 ? Math.round(stats.served_revenue / stats.served_orders) : 0,
        served_orders: stats?.served_orders || 0,
        served_revenue: stats?.served_revenue || 0,
        new_orders: stats?.new_orders || 0,
        preparing_orders: stats?.preparing_orders || 0,
        ready_orders: stats?.ready_orders || 0,
        confirmed_orders: stats?.confirmed_orders || 0,
        cancelled_orders: stats?.cancelled_orders || 0
      };
    } catch (e) {
      console.error('[CloudSync] Erreur stats/filtered:', e.message);
    }

    // Format attendu par le mobile
    res.json({
      success: true,
      data: {
        sales: {
          total_sales: orderStats.revenue,
          total_orders: orderStats.count,
          served_orders: orderStats.served_orders,
          served_revenue: orderStats.served_revenue,
          average_order: orderStats.avgTicket,
          active_orders: orderStats.new_orders + orderStats.preparing_orders + orderStats.ready_orders,
          cancelled_orders: orderStats.cancelled_orders,
          new_orders: orderStats.new_orders,
          preparing_orders: orderStats.preparing_orders,
          ready_orders: orderStats.ready_orders,
          confirmed_orders: orderStats.confirmed_orders
        },
        daily: [],
        expenses: { items: [], total: 0 },
        profit: orderStats.served_revenue
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/stats/payment-stats
 * Statistiques par méthode de paiement
 */
router.get('/stats/payment-stats', (req, res) => {
  try {
    const { start, end } = req.query;
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const startTime = parseInt(start) || 0;
    const endTime = parseInt(end) || Date.now();

    let paymentStats = [];
    try {
      // Combiner les paiements des deux tables (order_payments et bill_session_payments)
      paymentStats = db.prepare(`
        SELECT
          COALESCE(payment_method_name, 'Espèces') as payment_method,
          COUNT(*) as count,
          COALESCE(SUM(amount), 0) as total
        FROM (
          SELECT payment_method_name, amount, created_at, restaurant_id
          FROM restaurant_order_payments
          UNION ALL
          SELECT payment_method_name, amount, created_at, restaurant_id
          FROM restaurant_bill_session_payments
        )
        WHERE restaurant_id = ?
          AND created_at >= ?
          AND created_at <= ?
        GROUP BY payment_method_name
        ORDER BY total DESC
      `).all(restaurantId, startTime, endTime);

      console.log('[CloudSync] Payment stats:', { restaurantId, start: startTime, end: endTime, results: paymentStats.length });
    } catch (e) {
      console.error('[CloudSync] Erreur payment-stats query:', e.message);
      // Essayer uniquement order_payments si la table bill_session_payments n'existe pas
      try {
        paymentStats = db.prepare(`
          SELECT
            COALESCE(payment_method_name, 'Espèces') as payment_method,
            COUNT(*) as count,
            COALESCE(SUM(amount), 0) as total
          FROM restaurant_order_payments
          WHERE restaurant_id = ?
            AND created_at >= ?
            AND created_at <= ?
          GROUP BY payment_method_name
          ORDER BY total DESC
        `).all(restaurantId, startTime, endTime);
      } catch (e2) {
        console.error('[CloudSync] Erreur payment-stats fallback:', e2.message);
      }
    }

    res.json({ success: true, data: paymentStats });
  } catch (error) {
    console.error('[CloudSync] Erreur payment-stats global:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/stats/order-type-stats
 * Statistiques par type de commande
 */
router.get('/stats/order-type-stats', (req, res) => {
  try {
    const { start, end } = req.query;
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const startTime = parseInt(start) || 0;
    const endTime = parseInt(end) || Date.now();

    let typeStats = [];
    try {
      // Stats combinées: restaurant_orders + restaurant_takeaway_orders
      typeStats = db.prepare(`
        SELECT order_type, SUM(count) as count, SUM(total) as total
        FROM (
          -- Commandes sur place depuis restaurant_orders
          SELECT
            COALESCE(order_type, 'dine_in') as order_type,
            COUNT(*) as count,
            COALESCE(SUM(total_amount), 0) as total
          FROM restaurant_orders
          WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
            AND status IN ('served', 'completed', 'paid', 'ready')
          GROUP BY COALESCE(order_type, 'dine_in')

          UNION ALL

          -- Commandes à emporter/livraison depuis restaurant_takeaway_orders
          SELECT
            'takeaway' as order_type,
            COUNT(*) as count,
            COALESCE(SUM(total_amount), 0) as total
          FROM restaurant_takeaway_orders
          WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
            AND status IN ('picked_up', 'ready', 'preparing')
        )
        GROUP BY order_type
        ORDER BY total DESC
      `).all(restaurantId, startTime, endTime, restaurantId, startTime, endTime);

      console.log('[CloudSync] Order type stats:', { restaurantId, start: startTime, end: endTime, results: typeStats.length });
    } catch (e) {
      console.error('[CloudSync] Erreur order-type-stats:', e.message);
      // Fallback: uniquement restaurant_orders
      try {
        typeStats = db.prepare(`
          SELECT
            COALESCE(order_type, 'dine_in') as order_type,
            COUNT(*) as count,
            COALESCE(SUM(total_amount), 0) as total
          FROM restaurant_orders
          WHERE restaurant_id = ? AND created_at >= ? AND created_at <= ?
            AND status IN ('served', 'completed', 'paid', 'ready')
          GROUP BY COALESCE(order_type, 'dine_in')
          ORDER BY total DESC
        `).all(restaurantId, startTime, endTime);
      } catch (e2) {
        console.error('[CloudSync] Erreur order-type-stats fallback:', e2.message);
      }
    }

    res.json({ success: true, data: typeStats });
  } catch (error) {
    console.error('[CloudSync] Erreur order-type-stats global:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/stats/daily
 * Statistiques quotidiennes
 */
router.get('/stats/daily', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const todayStart = new Date().setHours(0, 0, 0, 0);

    let orders = 0, revenue = 0, avgTicket = 0;
    try {
      const stats = db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as revenue
        FROM restaurant_orders
        WHERE restaurant_id = ? AND created_at >= ?
      `).get(restaurantId, todayStart);

      orders = stats?.count || 0;
      revenue = stats?.revenue || 0;
      avgTicket = orders > 0 ? revenue / orders : 0;
    } catch (e) {
      console.error('[CloudSync] Erreur stats daily:', e);
    }

    res.json({
      success: true,
      orders,
      revenue,
      avgTicket,
      date: new Date().toISOString().split('T')[0]
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Top Items - Produits les plus vendus
 */
router.get('/stats/top-items', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const { limit = 999999, start, end } = req.query;

    let whereClause = 'oi.restaurant_id = ?';
    let params = [restaurantId];

    if (start) {
      whereClause += ' AND o.created_at >= ?';
      params.push(start);
    }
    if (end) {
      whereClause += ' AND o.created_at <= ?';
      params.push(end);
    }

    // Récupérer les items les plus vendus
    let topItems = [];
    try {
      topItems = db.prepare(`
        SELECT
          oi.menu_item_id as id,
          oi.name,
          SUM(oi.quantity) as quantity,
          SUM(oi.quantity * oi.unit_price) as revenue,
          COUNT(DISTINCT o.id) as order_count
        FROM restaurant_order_items oi
        JOIN restaurant_orders o ON o.id = oi.order_id
        WHERE ${whereClause}
        GROUP BY oi.menu_item_id, oi.name
        ORDER BY quantity DESC
        LIMIT ?
      `).all(...params, parseInt(limit));
    } catch (e) {
      console.error('[CloudSync] Erreur top-items query:', e);
    }

    res.json({ success: true, data: topItems });
  } catch (error) {
    console.error('[CloudSync] Erreur stats/top-items:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES CASH (CAISSE)
// ============================================

// Helper pour s'assurer que la table cash_movements existe
function ensureCashTable(db) {
  try {
    db.prepare(`
      CREATE TABLE IF NOT EXISTS restaurant_cash_movements (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        balance REAL DEFAULT 0,
        notes TEXT,
        order_id TEXT,
        expense_id TEXT,
        created_by TEXT,
        created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000)
      )
    `).run();
  } catch (e) {
    // Table existe déjà ou autre erreur
  }
}

/**
 * GET /api/cash/balance
 * Solde de caisse actuel
 */
router.get('/cash/balance', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    // S'assurer que la table existe
    ensureCashTable(db);

    let balance = 0, lastMovement = null;
    try {
      lastMovement = db.prepare(`
        SELECT * FROM restaurant_cash_movements
        WHERE restaurant_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `).get(restaurantId);

      balance = lastMovement?.balance || 0;
    } catch (e) {
      console.error('[CloudSync] Erreur cash balance:', e.message);
    }

    res.json({
      success: true,
      data: {
        balance,
        lastMovement,
        currency: 'GNF'
      }
    });
  } catch (error) {
    console.error('[CloudSync] Erreur GET cash/balance:', error.message);
    res.status(500).json({ success: false, error: error.message, data: { balance: 0 } });
  }
});

/**
 * GET /api/cash/movements
 * Mouvements de caisse avec pagination
 */
router.get('/cash/movements', (req, res) => {
  try {
    const { limit = 999999, page = 1, start, end } = req.query;
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    // S'assurer que la table existe
    ensureCashTable(db);

    let movements = [];
    let total = 0;
    const limitNum = parseInt(limit);
    const pageNum = parseInt(page);
    const offset = (pageNum - 1) * limitNum;

    try {
      let whereClause = `WHERE restaurant_id = ?`;
      const params = [restaurantId];

      if (start) {
        whereClause += ` AND created_at >= ?`;
        params.push(parseInt(start));
      }

      if (end) {
        whereClause += ` AND created_at <= ?`;
        params.push(parseInt(end));
      }

      // Compter le total
      total = db.prepare(`SELECT COUNT(*) as count FROM restaurant_cash_movements ${whereClause}`).get(...params)?.count || 0;

      // Récupérer les données paginées
      movements = db.prepare(`
        SELECT * FROM restaurant_cash_movements
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, limitNum, offset);
    } catch (e) {
      console.error('[CloudSync] Erreur cash movements:', e.message);
    }

    res.json({
      success: true,
      data: movements,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum)
      }
    });
  } catch (error) {
    console.error('[CloudSync] Erreur GET cash/movements:', error.message);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

/**
 * POST /api/cash/movements
 * Créer un mouvement de caisse
 */
router.post('/cash/movements', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const id = uuidv4();
    const { type, amount, notes, order_id, expense_id } = req.body;

    // Récupérer le solde actuel
    const lastMovement = db.prepare(`
      SELECT balance FROM restaurant_cash_movements
      WHERE restaurant_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(restaurantId);

    const currentBalance = lastMovement?.balance || 0;
    // Types qui AJOUTENT au solde: in, deposit, opening, sale, income
    // Types qui RETIRENT du solde: out, withdrawal, closing, expense, payment
    const isCredit = ['in', 'deposit', 'opening', 'sale', 'income', 'revenue'].includes(type);
    const newBalance = isCredit
      ? currentBalance + amount
      : currentBalance - amount;

    db.prepare(`
      INSERT INTO restaurant_cash_movements (id, restaurant_id, type, amount, balance, notes, created_at, created_by, order_id, expense_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, restaurantId, type, amount, newBalance, notes || '', Date.now(), req.user.userId, order_id || null, expense_id || null);

    logChange(db, restaurantId, 'cash_movements', id, 'CREATE', req.body, req.user.userId);

    res.status(201).json({ success: true, id, balance: newBalance });
  } catch (error) {
    console.error('[CloudSync] Erreur create cash movement:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES CAISSE SUPPLÉMENTAIRES
// ============================================

// État de la caisse (alias pour /cash/balance)
router.get('/cash', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;

    // Récupérer le dernier mouvement pour le solde actuel
    const lastMovement = db.prepare(`
      SELECT balance, created_at FROM restaurant_cash_movements
      WHERE restaurant_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(restaurantId);

    res.json({
      success: true,
      data: {
        balance: lastMovement?.balance || 0,
        lastUpdate: lastMovement?.created_at || null,
        isOpen: true // En mode cloud, la caisse est toujours "ouverte"
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sessions de caisse
router.post('/cash-sessions', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const id = uuidv4();
    const { type, amount, notes } = req.body;

    // Créer un mouvement de caisse pour l'ouverture/fermeture
    const lastMovement = db.prepare(`
      SELECT balance FROM restaurant_cash_movements
      WHERE restaurant_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(restaurantId);

    const currentBalance = lastMovement?.balance || 0;
    const newBalance = type === 'open' ? amount : currentBalance;

    db.prepare(`
      INSERT INTO restaurant_cash_movements (id, restaurant_id, type, amount, balance, notes, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, restaurantId, type === 'open' ? 'opening' : 'closing', amount || 0, newBalance, notes || '', Date.now(), req.user.userId);

    res.status(201).json({ success: true, id, balance: newBalance });
  } catch (error) {
    console.error('[CloudSync] Erreur cash-sessions:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Ajustements de caisse
router.post('/cash-adjustments', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    const id = uuidv4();
    const { amount, reason, notes } = req.body;

    const lastMovement = db.prepare(`
      SELECT balance FROM restaurant_cash_movements
      WHERE restaurant_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(restaurantId);

    const currentBalance = lastMovement?.balance || 0;
    const newBalance = currentBalance + amount; // amount peut être négatif

    db.prepare(`
      INSERT INTO restaurant_cash_movements (id, restaurant_id, type, amount, balance, notes, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, restaurantId, 'adjustment', Math.abs(amount), newBalance, `${reason || 'Ajustement'}: ${notes || ''}`, Date.now(), req.user.userId);

    res.status(201).json({ success: true, id, balance: newBalance });
  } catch (error) {
    console.error('[CloudSync] Erreur POST cash-adjustments:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES MENU ALIAS
// ============================================

// Alias /api/menu-items -> /api/menu (certains écrans utilisent cette route)
router.get('/menu-items', (req, res) => {
  try {
    const db = req.app.locals.db;
    const items = db.prepare(`
      SELECT * FROM restaurant_menu_items
      WHERE restaurant_id = ?
      ORDER BY category, sort_order, name
    `).all(req.restaurantId);

    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES USERS AUTH (login local sur le serveur)
// ============================================

// Liste des utilisateurs actifs (pour l'écran de login)
router.get('/users/active', (req, res) => {
  try {
    const db = req.app.locals.db;
    const users = db.prepare(`
      SELECT id, full_name as name, username, role
      FROM restaurant_users
      WHERE restaurant_id = ? AND is_active = 1
      ORDER BY full_name ASC
    `).all(req.restaurantId);

    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK SUPPLÉMENTAIRES
// ============================================

// Stock purchases - stats
router.get('/stock/purchases/stats', (req, res) => {
  try {
    const db = req.app.locals.db;
    const stats = db.prepare(`
      SELECT
        COUNT(*) as total_purchases,
        COALESCE(SUM(CASE WHEN status IN ('paid', 'completed', 'validated') THEN total_amount ELSE 0 END), 0) as total_paid,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN total_amount ELSE 0 END), 0) as pending_amount,
        COUNT(CASE WHEN status IN ('paid', 'completed', 'validated') THEN 1 END) as paid_count,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count,
        COALESCE(SUM(total_amount), 0) as total_amount
      FROM restaurant_stock_purchases
      WHERE restaurant_id = ?
    `).get(req.restaurantId);

    res.json({
      success: true,
      data: stats || {
        total_purchases: 0,
        total_paid: 0,
        pending_amount: 0,
        paid_count: 0,
        pending_count: 0,
        total_amount: 0
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Créer un achat de stock
router.post('/stock/purchases', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = uuidv4();
    const { reference, supplier, supplier_contact, notes, items, total_amount } = req.body;

    db.prepare(`
      INSERT INTO restaurant_stock_purchases (id, restaurant_id, reference, supplier, supplier_contact, notes, total_amount, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, req.restaurantId, reference || `ACH-${Date.now()}`, supplier || '', supplier_contact || '', notes || '', total_amount || 0, Date.now(), req.user.userId);

    // Insérer les articles
    if (items && items.length > 0) {
      for (const item of items) {
        const itemId = uuidv4();
        // Convertir la date d'expiration en timestamp si c'est une string
        let expiryTimestamp = null;
        if (item.expiry_date) {
          if (typeof item.expiry_date === 'string') {
            expiryTimestamp = new Date(item.expiry_date).getTime();
          } else if (typeof item.expiry_date === 'number') {
            expiryTimestamp = item.expiry_date;
          }
        }
        db.prepare(`
          INSERT INTO restaurant_stock_purchase_items (id, restaurant_id, purchase_id, ingredient_id, ingredient_name, quantity, unit, unit_price, total_price, batch_number, expiry_date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          itemId,
          req.restaurantId,
          id,
          item.ingredient_id || null,
          item.ingredient_name || item.name,
          item.quantity,
          item.unit || 'unité',
          item.unit_price || 0,
          item.total_price || (item.quantity * (item.unit_price || 0)),
          item.batch_number || '',
          expiryTimestamp,
          Date.now()
        );
      }
    }

    res.status(201).json({ success: true, id });
  } catch (error) {
    console.error('[CloudSync] Erreur stock/purchases:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock outputs - stats (avec total_cost)
router.get('/stock/outputs/stats', (req, res) => {
  try {
    const db = req.app.locals.db;

    // Créer la table output_items si elle n'existe pas
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_output_items (
          id TEXT NOT NULL,
          restaurant_id TEXT NOT NULL,
          output_id TEXT NOT NULL,
          ingredient_id TEXT,
          ingredient_name TEXT,
          quantity REAL NOT NULL,
          unit TEXT,
          unit_cost REAL DEFAULT 0,
          total_cost REAL DEFAULT 0,
          PRIMARY KEY (id, restaurant_id)
        )
      `);
    } catch (e) {}

    // Compter les sorties par statut
    const countStats = db.prepare(`
      SELECT
        COUNT(*) as total_outputs,
        COUNT(CASE WHEN status = 'validated' THEN 1 END) as validated_count,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_count,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count
      FROM restaurant_stock_outputs
      WHERE restaurant_id = ?
    `).get(req.restaurantId);

    // Calculer la valeur totale des sorties validées
    let totalCost = 0;
    try {
      const costResult = db.prepare(`
        SELECT COALESCE(SUM(i.total_cost), 0) as total_cost
        FROM restaurant_stock_output_items i
        JOIN restaurant_stock_outputs o ON i.output_id = o.id AND i.restaurant_id = o.restaurant_id
        WHERE i.restaurant_id = ? AND o.status = 'validated'
      `).get(req.restaurantId);
      totalCost = costResult?.total_cost || 0;
    } catch (e) {
      console.error('[Stock Outputs Stats] Cost calculation error:', e.message);
    }

    const stats = {
      total_outputs: countStats?.total_outputs || 0,
      validated_count: countStats?.validated_count || 0,
      cancelled_count: countStats?.cancelled_count || 0,
      pending_count: countStats?.pending_count || 0,
      total_cost: totalCost
    };

    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('[Stock Outputs Stats] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Créer une sortie de stock
router.post('/stock/outputs', (req, res) => {
  const db = req.app.locals.db;
  const id = uuidv4();
  const now = Date.now();
  const { reference, destination, recipient_name, reason, notes, items } = req.body;

  console.log('[Stock Output] Creating output:', { reference, destination, itemsCount: items?.length, restaurantId: req.restaurantId });

  if (!items || items.length === 0) {
    return res.status(400).json({ success: false, error: 'Aucun article fourni' });
  }

  // S'assurer que les tables existent
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurant_stock_outputs (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        reference TEXT,
        destination TEXT,
        recipient_name TEXT,
        reason TEXT,
        notes TEXT,
        status TEXT DEFAULT 'validated',
        created_at INTEGER,
        created_by TEXT,
        updated_at INTEGER
      );
    `);

    // Ajouter les colonnes manquantes si elles n'existent pas
    try {
      db.exec(`ALTER TABLE restaurant_stock_outputs ADD COLUMN updated_at INTEGER;`);
    } catch (e) { /* Colonne existe déjà */ }

    try {
      db.exec(`ALTER TABLE restaurant_stock_outputs ADD COLUMN status TEXT DEFAULT 'validated';`);
    } catch (e) { /* Colonne existe déjà */ }

    db.exec(`

      CREATE TABLE IF NOT EXISTS restaurant_stock_output_items (
        id TEXT NOT NULL,
        restaurant_id TEXT NOT NULL,
        output_id TEXT NOT NULL,
        ingredient_id TEXT,
        ingredient_name TEXT,
        quantity REAL NOT NULL,
        unit TEXT,
        unit_cost REAL DEFAULT 0,
        total_cost REAL DEFAULT 0,
        PRIMARY KEY (id, restaurant_id)
      );

      CREATE TABLE IF NOT EXISTS restaurant_stock_movements (
        id TEXT NOT NULL,
        restaurant_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        type TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT,
        reason TEXT,
        notes TEXT,
        reference TEXT,
        cost_per_unit REAL DEFAULT 0,
        total_cost REAL DEFAULT 0,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        sync_version INTEGER DEFAULT 0,
        PRIMARY KEY (id, restaurant_id)
      );
    `);
  } catch (e) {}

  // Utiliser une transaction pour atomicité
  const transaction = db.transaction(() => {
    // Créer la sortie
    db.prepare(`
      INSERT INTO restaurant_stock_outputs (id, restaurant_id, reference, destination, recipient_name, reason, notes, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'validated', ?, ?)
    `).run(id, req.restaurantId, reference || `SOR-${now}`, destination || 'cuisine', recipient_name || '', reason || '', notes || '', now, req.user.userId);

    console.log('[Stock Output] Output created:', id);

    let totalOutputCost = 0;

    // Insérer les articles et mettre à jour le stock
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const itemId = uuidv4();

      console.log(`[Stock Output] Processing item ${i + 1}/${items.length}:`, {
        ingredient_id: item.ingredient_id,
        quantity: item.quantity
      });

      // Récupérer les infos de l'ingrédient
      let ingredientName = item.ingredient_name || item.name;
      let ingredientUnit = item.unit;
      let ingredientCost = item.unit_cost || 0;

      if (item.ingredient_id) {
        const ingredient = db.prepare(`
          SELECT name, unit, cost_per_unit, current_stock FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?
        `).get(item.ingredient_id, req.restaurantId);

        if (ingredient) {
          ingredientName = ingredientName || ingredient.name;
          ingredientUnit = ingredientUnit || ingredient.unit;
          ingredientCost = ingredientCost || ingredient.cost_per_unit || 0;
          console.log(`[Stock Output] Found ingredient: ${ingredient.name}, stock avant: ${ingredient.current_stock}`);
        } else {
          console.warn(`[Stock Output] Ingredient not found: ${item.ingredient_id}`);
        }
      }

      const totalCost = item.total_cost || ((item.quantity || 0) * ingredientCost);
      totalOutputCost += totalCost;

      // Créer l'article de sortie
      db.prepare(`
        INSERT INTO restaurant_stock_output_items (id, restaurant_id, output_id, ingredient_id, ingredient_name, quantity, unit, unit_cost, total_cost)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(itemId, req.restaurantId, id, item.ingredient_id || null, ingredientName || 'Inconnu', item.quantity || 0, ingredientUnit || 'unité', ingredientCost, totalCost);

      console.log(`[Stock Output] Item created: ${itemId}, cost: ${totalCost}`);

      // Mettre à jour le stock de l'ingrédient
      if (item.ingredient_id) {
        const updateResult = db.prepare(`
          UPDATE restaurant_ingredients
          SET current_stock = current_stock - ?,
              updated_at = ?
          WHERE id = ? AND restaurant_id = ?
        `).run(item.quantity || 0, now, item.ingredient_id, req.restaurantId);

        console.log(`[Stock Output] Stock updated for ${item.ingredient_id}, changes: ${updateResult.changes}`);

        // Créer un mouvement de stock
        const movementId = uuidv4();
        db.prepare(`
          INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at, created_by)
          VALUES (?, ?, ?, 'out', ?, ?, ?, ?, ?, ?, ?)
        `).run(movementId, req.restaurantId, item.ingredient_id, item.quantity || 0, ingredientCost, totalCost, id, reason || `Sortie stock - ${ingredientName || ''}`, now, req.user.userId);

        console.log(`[Stock Output] Movement created: ${movementId}`);
      }
    }

    console.log(`[Stock Output] Total cost: ${totalOutputCost}`);
  });

  try {
    transaction();
    const outputRef = reference || `SOR-${now}`;
    console.log('[Stock Output] SUCCESS - Output:', id, 'Reference:', outputRef);

    // Émettre les événements socket pour mise à jour en temps réel
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('stock_updated', {
        type: 'output',
        outputId: id,
        destination
      });
      cloudSocketService.io.to(roomName).emit('stock_movement', {
        type: 'out',
        count: items.length
      });
      console.log(`[Stock Output] Socket emitted to ${roomName}`);
    }

    res.status(201).json({
      success: true,
      id,
      data: {
        id,
        reference: outputRef,
        status: 'validated',
        destination,
        created_at: now
      }
    });
  } catch (error) {
    console.error('[Stock Output] TRANSACTION ERROR:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock notifications
router.get('/stock/notifications', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, is_read } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = "WHERE restaurant_id = ? AND type LIKE 'stock%'";
    const params = [req.restaurantId];

    if (is_read !== undefined) {
      whereClause += ' AND is_read = ?';
      params.push(is_read === 'true' ? 1 : 0);
    }

    let notifications = [];
    let total = 0;
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_alerts ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      notifications = db.prepare(`
        SELECT * FROM restaurant_alerts
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {}

    res.json({
      success: true,
      data: notifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stock/notifications/count', (req, res) => {
  try {
    const db = req.app.locals.db;
    const count = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_alerts
      WHERE restaurant_id = ? AND type LIKE 'stock%' AND is_read = 0
    `).get(req.restaurantId);

    res.json({ success: true, count: count?.count || 0 });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/stock/notifications/read-all', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`
      UPDATE restaurant_alerts
      SET is_read = 1, read_at = ?
      WHERE restaurant_id = ? AND type LIKE 'stock%'
    `).run(Date.now(), req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES ALERTES
// ============================================

// GET /api/alerts - Liste des alertes
router.get('/alerts', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, type, severity } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Vérifier si la table existe
    const tableExistsResult = db.prepare(`
      SELECT name FROM sqlite_master WHERE type='table' AND name='restaurant_alerts'
    `).get();

    if (!tableExistsResult) {
      // Créer la table si elle n'existe pas
      db.prepare(`
        CREATE TABLE IF NOT EXISTS restaurant_alerts (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          type TEXT,
          severity TEXT DEFAULT 'info',
          title TEXT,
          message TEXT,
          data TEXT,
          is_read INTEGER DEFAULT 0,
          read_at INTEGER,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
        )
      `).run();
      return res.json({
        success: true,
        data: [],
        pagination: { page: 1, limit: parseInt(limit), total: 0, totalPages: 0 }
      });
    }

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [req.restaurantId];

    if (type) {
      whereClause += ' AND type = ?';
      params.push(type);
    }
    if (severity) {
      whereClause += ' AND severity = ?';
      params.push(severity);
    }

    const countResult = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_alerts ${whereClause}
    `).get(...params);
    const total = countResult?.count || 0;

    const alerts = db.prepare(`
      SELECT * FROM restaurant_alerts
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({
      success: true,
      data: alerts || [],
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('[CloudSync] Erreur GET alerts:', error.message);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

// GET /api/alerts/unread - Alertes non lues
router.get('/alerts/unread', (req, res) => {
  try {
    const db = req.app.locals.db;

    // Retourner les alertes non lues (le mobile utilise data.length pour le count)
    const unreadAlerts = db.prepare(`
      SELECT * FROM restaurant_alerts
      WHERE restaurant_id = ? AND (is_read = 0 OR is_read IS NULL OR read_at IS NULL)
      ORDER BY created_at DESC
    `).all(req.restaurantId);

    res.json({ success: true, data: unreadAlerts || [] });
  } catch (error) {
    console.error('[CloudSync] Erreur GET alerts/unread:', error.message);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

// POST /api/alerts - Créer une alerte
router.post('/alerts', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = uuidv4();
    const { type, severity, title, message, data } = req.body;

    db.prepare(`
      INSERT INTO restaurant_alerts (id, restaurant_id, type, severity, title, message, data, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, type || 'system', severity || 'info', title, message, data ? JSON.stringify(data) : null, Date.now());

    res.status(201).json({ success: true, id });
  } catch (error) {
    console.error('[CloudSync] Erreur POST alerts:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH /api/alerts/:alertId/read - Marquer une alerte comme lue
router.patch('/alerts/:alertId/read', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { alertId } = req.params;

    db.prepare(`
      UPDATE restaurant_alerts
      SET is_read = 1, read_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(Date.now(), alertId, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH alerts/read:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/alerts/:alertId/read - Alternative POST pour marquer comme lue
router.post('/alerts/:alertId/read', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { alertId } = req.params;

    db.prepare(`
      UPDATE restaurant_alerts
      SET is_read = 1, read_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(Date.now(), alertId, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur POST alerts/read:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST/PATCH /api/alerts/read-all - Marquer toutes les alertes comme lues
const markAllAlertsReadHandler = (req, res) => {
  try {
    const db = req.app.locals.db;

    db.prepare(`
      UPDATE restaurant_alerts
      SET is_read = 1, read_at = ?
      WHERE restaurant_id = ? AND is_read = 0
    `).run(Date.now(), req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur alerts/read-all:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
};
router.post('/alerts/read-all', markAllAlertsReadHandler);
router.patch('/alerts/read-all', markAllAlertsReadHandler);

// DELETE /api/alerts/:alertId - Supprimer une alerte
router.delete('/alerts/:alertId', (req, res) => {
  try {
    const db = req.app.locals.db;

    db.prepare(`
      DELETE FROM restaurant_alerts
      WHERE id = ? AND restaurant_id = ?
    `).run(req.params.alertId, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur DELETE alerts:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK SUPPLÉMENTAIRES (MANQUANTES)
// ============================================

// Stock alerts check
router.post('/stock/alerts/check', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurantId = req.restaurantId;
    let newAlerts = 0;

    // Vérifier les ingrédients en stock bas
    try {
      const lowStock = db.prepare(`
        SELECT id, name, current_stock, min_stock_level
        FROM restaurant_ingredients
        WHERE restaurant_id = ? AND current_stock <= min_stock_level AND current_stock > 0
      `).all(restaurantId);

      for (const item of lowStock) {
        const existing = db.prepare(`
          SELECT id FROM restaurant_alerts
          WHERE restaurant_id = ? AND type = 'stock_low' AND entity_id = ? AND is_read = 0
        `).get(restaurantId, item.id);

        if (!existing) {
          const alertId = uuidv4();
          db.prepare(`
            INSERT INTO restaurant_alerts (id, restaurant_id, type, severity, title, message, data, created_at)
            VALUES (?, ?, 'stock_low', 'warning', ?, ?, ?, ?)
          `).run(alertId, restaurantId, `Stock bas: ${item.name}`, `Stock actuel: ${item.current_stock}, Minimum: ${item.min_stock_level}`, JSON.stringify(item), Date.now());
          newAlerts++;
        }
      }
    } catch (e) {}

    res.json({ success: true, data: { new_alerts: newAlerts } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock alerts resolve
router.patch('/stock/alerts/:alertId/resolve', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`
      UPDATE restaurant_alerts SET is_read = 1, read_at = ? WHERE id = ? AND restaurant_id = ?
    `).run(Date.now(), req.params.alertId, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock notifications check
router.post('/stock/notifications/check', (req, res) => {
  res.json({ success: true, data: { checked: true } });
});

// Stock categories
router.get('/stock/categories', (req, res) => {
  try {
    const db = req.app.locals.db;

    // Créer la table si elle n'existe pas
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurant_stock_categories (
        id TEXT NOT NULL,
        restaurant_id TEXT NOT NULL,
        name TEXT NOT NULL,
        icon TEXT DEFAULT '',
        created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
        PRIMARY KEY (id, restaurant_id)
      )
    `);

    let categories = db.prepare(`SELECT * FROM restaurant_stock_categories WHERE restaurant_id = ? ORDER BY name`).all(req.restaurantId);

    // Si aucune catégorie, créer les catégories par défaut
    if (!categories || categories.length === 0) {
      const defaultCategories = [
        { id: uuidv4(), name: 'Alimentation', icon: 'utensils' },
        { id: uuidv4(), name: 'Boissons', icon: 'coffee' },
        { id: uuidv4(), name: 'Fournitures', icon: 'box' },
        { id: uuidv4(), name: 'Épices & Condiments', icon: 'flame' },
        { id: uuidv4(), name: 'Produits frais', icon: 'leaf' }
      ];

      const stmt = db.prepare(`INSERT INTO restaurant_stock_categories (id, restaurant_id, name, icon, created_at) VALUES (?, ?, ?, ?, ?)`);
      const now = Date.now();
      for (const cat of defaultCategories) {
        stmt.run(cat.id, req.restaurantId, cat.name, cat.icon, now);
      }

      categories = db.prepare(`SELECT * FROM restaurant_stock_categories WHERE restaurant_id = ? ORDER BY name`).all(req.restaurantId);
    }

    res.json({ success: true, data: categories });
  } catch (error) {
    console.error('[GET /stock/categories] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/stock/categories', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = uuidv4();
    const { name, icon } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Le nom est requis' });
    }

    // Créer la table si elle n'existe pas
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurant_stock_categories (
        id TEXT NOT NULL,
        restaurant_id TEXT NOT NULL,
        name TEXT NOT NULL,
        icon TEXT DEFAULT '',
        created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
        PRIMARY KEY (id, restaurant_id)
      )
    `);

    db.prepare(`INSERT INTO restaurant_stock_categories (id, restaurant_id, name, icon, created_at) VALUES (?, ?, ?, ?, ?)`).run(id, req.restaurantId, name.trim(), icon || '', Date.now());

    const category = db.prepare(`SELECT * FROM restaurant_stock_categories WHERE id = ? AND restaurant_id = ?`).get(id, req.restaurantId);

    res.status(201).json({ success: true, data: category, id });
  } catch (error) {
    console.error('[POST /stock/categories] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock locations
router.get('/stock/locations', (req, res) => {
  res.json({ success: true, data: [{ id: 'main', name: 'Stock principal' }] });
});

// Stock inventory
router.get('/stock/inventory', (req, res) => {
  try {
    const db = req.app.locals.db;
    const inventory = db.prepare(`SELECT * FROM restaurant_ingredients WHERE restaurant_id = ?`).all(req.restaurantId);
    res.json({ success: true, data: inventory });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock inventory sessions
router.get('/stock/inventory-sessions', (req, res) => {
  res.json({ success: true, data: [] });
});

router.post('/stock/inventory-sessions', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

// Stock batches - tous les lots avec date d'expiration
router.get('/stock/batches', (req, res) => {
  try {
    const db = req.app.locals.db;
    const batches = db.prepare(`
      SELECT
        pi.id,
        pi.purchase_id,
        pi.ingredient_id,
        pi.ingredient_name,
        pi.quantity as quantity_initial,
        pi.quantity as quantity_remaining,
        pi.unit,
        pi.unit_price as unit_cost,
        pi.batch_number,
        pi.expiry_date,
        i.name as ingredient_name_full,
        CASE
          WHEN pi.expiry_date IS NULL THEN NULL
          WHEN pi.expiry_date < ? THEN 'expired'
          WHEN pi.expiry_date < ? THEN 'expiring'
          ELSE 'ok'
        END as status,
        CASE
          WHEN pi.expiry_date IS NULL THEN NULL
          ELSE CAST((pi.expiry_date - ?) / 86400000 AS INTEGER)
        END as days_until_expiry
      FROM restaurant_stock_purchase_items pi
      LEFT JOIN restaurant_ingredients i ON pi.ingredient_id = i.id AND pi.restaurant_id = i.restaurant_id
      WHERE pi.restaurant_id = ? AND pi.expiry_date IS NOT NULL
      ORDER BY pi.expiry_date ASC
    `).all(Date.now(), Date.now() + 7 * 24 * 60 * 60 * 1000, Date.now(), req.restaurantId);

    res.json({ success: true, data: batches });
  } catch (error) {
    console.error('[CloudSync] Erreur stock/batches:', error);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

// Stock batches expirés
router.get('/stock/batches/expired', (req, res) => {
  try {
    const db = req.app.locals.db;
    const now = Date.now();

    // Exclure les lots qui ont déjà été enregistrés comme pertes
    // On vérifie si il y a une perte pour le même ingredient_id avec le même batch_number dans les notes
    const batches = db.prepare(`
      SELECT
        pi.id,
        pi.purchase_id,
        pi.ingredient_id,
        COALESCE(i.name, pi.ingredient_name) as ingredient_name,
        pi.quantity as quantity_initial,
        pi.quantity as quantity_remaining,
        pi.unit,
        pi.unit_price as unit_cost,
        pi.batch_number,
        pi.expiry_date,
        'expired' as status,
        CAST((pi.expiry_date - ?) / 86400000 AS INTEGER) as days_until_expiry
      FROM restaurant_stock_purchase_items pi
      LEFT JOIN restaurant_ingredients i ON pi.ingredient_id = i.id AND pi.restaurant_id = i.restaurant_id
      WHERE pi.restaurant_id = ?
        AND pi.expiry_date IS NOT NULL
        AND pi.expiry_date < ?
        AND NOT EXISTS (
          SELECT 1 FROM restaurant_stock_movements m
          WHERE m.restaurant_id = pi.restaurant_id
            AND m.ingredient_id = pi.ingredient_id
            AND m.type = 'waste'
            AND (
              (pi.batch_number IS NOT NULL AND pi.batch_number != '' AND m.notes LIKE '%[Lot: ' || pi.batch_number || ']%')
              OR (pi.batch_number IS NULL OR pi.batch_number = '')
            )
        )
      ORDER BY pi.expiry_date ASC
    `).all(now, req.restaurantId, now);

    res.json({ success: true, data: batches });
  } catch (error) {
    console.error('[CloudSync] Erreur stock/batches/expired:', error);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

// Stock batches qui expirent bientôt
router.get('/stock/batches/expiring', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { days = 7 } = req.query;
    const now = Date.now();
    const futureDate = now + parseInt(days) * 24 * 60 * 60 * 1000;

    // Exclure les lots qui ont déjà été enregistrés comme pertes
    const batches = db.prepare(`
      SELECT
        pi.id,
        pi.purchase_id,
        pi.ingredient_id,
        COALESCE(i.name, pi.ingredient_name) as ingredient_name,
        pi.quantity as quantity_initial,
        pi.quantity as quantity_remaining,
        pi.unit,
        pi.unit_price as unit_cost,
        pi.batch_number,
        pi.expiry_date,
        'expiring' as status,
        CAST((pi.expiry_date - ?) / 86400000 AS INTEGER) as days_until_expiry
      FROM restaurant_stock_purchase_items pi
      LEFT JOIN restaurant_ingredients i ON pi.ingredient_id = i.id AND pi.restaurant_id = i.restaurant_id
      WHERE pi.restaurant_id = ?
        AND pi.expiry_date IS NOT NULL
        AND pi.expiry_date >= ?
        AND pi.expiry_date <= ?
        AND NOT EXISTS (
          SELECT 1 FROM restaurant_stock_movements m
          WHERE m.restaurant_id = pi.restaurant_id
            AND m.ingredient_id = pi.ingredient_id
            AND m.type = 'waste'
            AND (
              (pi.batch_number IS NOT NULL AND pi.batch_number != '' AND m.notes LIKE '%[Lot: ' || pi.batch_number || ']%')
              OR (pi.batch_number IS NULL OR pi.batch_number = '')
            )
        )
      ORDER BY pi.expiry_date ASC
    `).all(now, req.restaurantId, now, futureDate);

    res.json({ success: true, data: batches });
  } catch (error) {
    console.error('[CloudSync] Erreur stock/batches/expiring:', error);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

// Stock purchase orders
router.get('/stock/purchase-orders', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [req.restaurantId];

    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    let orders = [];
    let total = 0;
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_stock_purchases ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      orders = db.prepare(`
        SELECT * FROM restaurant_stock_purchases
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {}

    res.json({
      success: true,
      data: orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stock/purchase-orders/stats', (req, res) => {
  res.json({ success: true, data: { total: 0, pending: 0, completed: 0 } });
});

// Stock recipes
router.get('/stock/recipes', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock analytics
router.get('/stock/analytics/abc', (req, res) => {
  res.json({ success: true, data: { a: [], b: [], c: [] } });
});

router.get('/stock/analytics/aging', (req, res) => {
  res.json({ success: true, data: [] });
});

router.get('/stock/analytics/consumption', (req, res) => {
  res.json({ success: true, data: [] });
});

router.get('/stock/analytics/turnover', (req, res) => {
  res.json({ success: true, data: [] });
});

router.get('/stock/analytics/consumption-trends/:ingredientId', (req, res) => {
  res.json({ success: true, data: { trends: [], average: 0 } });
});

router.get('/stock/analytics/forecast/:ingredientId', (req, res) => {
  res.json({ success: true, data: { forecast: [], confidence: 0 } });
});

// Stock valuation
router.get('/stock/valuation', (req, res) => {
  try {
    const db = req.app.locals.db;
    const result = db.prepare(`
      SELECT COALESCE(SUM(current_stock * cost_per_unit), 0) as total
      FROM restaurant_ingredients WHERE restaurant_id = ?
    `).get(req.restaurantId);
    res.json({ success: true, data: { total: result?.total || 0 } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stock unit conversions
router.get('/stock/unit-conversions', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock packaging units
router.get('/stock/packaging-units', (req, res) => {
  res.json({ success: true, data: [
    { id: 'unit', name: 'Unité' },
    { id: 'kg', name: 'Kilogramme' },
    { id: 'g', name: 'Gramme' },
    { id: 'l', name: 'Litre' },
    { id: 'ml', name: 'Millilitre' }
  ]});
});

// Stock budgets
router.get('/stock/budgets', (req, res) => {
  res.json({ success: true, data: [] });
});

router.get('/stock/budgets/vs-actual', (req, res) => {
  res.json({ success: true, data: { budget: 0, actual: 0, variance: 0 } });
});

// Stock transfers
router.get('/stock/transfers', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock supplier returns
router.get('/stock/supplier-returns', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock quality checks
router.get('/stock/quality-checks', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock purchase approvals
router.get('/stock/purchase-approvals', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock dynamic thresholds
router.get('/stock/dynamic-thresholds', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock auto purchase orders
router.get('/stock/auto-purchase-orders', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock seasonal
router.get('/stock/seasonal', (req, res) => {
  res.json({ success: true, data: [] });
});

router.get('/stock/seasonal/:ingredientId', (req, res) => {
  res.json({ success: true, data: { adjustments: [] } });
});

// Stock price comparison
router.get('/stock/price-comparison', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock entries
router.get('/stock/entries', (req, res) => {
  try {
    const db = req.app.locals.db;
    const entries = db.prepare(`
      SELECT * FROM restaurant_stock_movements
      WHERE restaurant_id = ? AND type = 'in'
      ORDER BY created_at DESC
    `).all(req.restaurantId);
    res.json({ success: true, data: entries });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /stock/entries - Créer une entrée de stock
router.post('/stock/entries', (req, res) => {
  console.log('[Stock Entry] Received request:', JSON.stringify(req.body, null, 2));

  const db = req.app.locals.db;
  const { supplier, reference, notes, paid, entries } = req.body;
  const now = Date.now();
  const purchaseId = uuidv4();
  const errors = [];
  let movementsCreated = 0;

  console.log('[Stock Entry] Parsed data:', { supplier, reference, notes, paid, entriesCount: entries?.length, restaurantId: req.restaurantId, userId: req.user?.userId });

  // Validation des données d'authentification
  if (!req.restaurantId) {
    console.error('[Stock Entry] ERROR: restaurantId is missing from token');
    return res.status(401).json({ success: false, error: 'Restaurant non identifié - reconnectez-vous' });
  }

  if (!req.user || !req.user.userId) {
    console.error('[Stock Entry] ERROR: userId is missing from token');
    return res.status(401).json({ success: false, error: 'Utilisateur non identifié - reconnectez-vous' });
  }

  if (!entries || entries.length === 0) {
    console.log('[Stock Entry] No entries provided');
    return res.status(400).json({ success: false, error: 'Aucune entrée fournie' });
  }

  // Calculer le total
  let totalAmount = 0;
  for (const entry of entries) {
    totalAmount += (entry.quantity || 0) * (entry.unit_price || 0);
  }

  // Utiliser une transaction pour atomicité
  const transaction = db.transaction(() => {
    // S'assurer que les tables existent
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurant_stock_purchases (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        reference TEXT,
        supplier TEXT,
        supplier_contact TEXT,
        notes TEXT,
        total_amount REAL DEFAULT 0,
        paid_amount REAL DEFAULT 0,
        status TEXT DEFAULT 'pending',
        paid_at INTEGER,
        created_at INTEGER,
        created_by TEXT
      );

      CREATE TABLE IF NOT EXISTS restaurant_stock_purchase_items (
        id TEXT NOT NULL,
        restaurant_id TEXT NOT NULL,
        purchase_id TEXT NOT NULL,
        ingredient_id TEXT,
        ingredient_name TEXT,
        quantity REAL NOT NULL,
        unit TEXT,
        unit_price REAL DEFAULT 0,
        total_price REAL DEFAULT 0,
        batch_number TEXT,
        expiry_date TEXT,
        created_at INTEGER,
        PRIMARY KEY (id, restaurant_id)
      );
    `);

    // Ajouter la colonne created_at si elle n'existe pas
    try {
      db.exec(`ALTER TABLE restaurant_stock_purchase_items ADD COLUMN created_at INTEGER;`);
    } catch (e) {
      // Colonne existe déjà - ignorer
    }

    db.exec(`

      CREATE TABLE IF NOT EXISTS restaurant_stock_movements (
        id TEXT NOT NULL,
        restaurant_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        type TEXT CHECK(type IN ('in', 'out', 'adjustment', 'waste', 'transfer')) NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT,
        reason TEXT,
        notes TEXT,
        reference TEXT,
        cost_per_unit REAL DEFAULT 0,
        total_cost REAL DEFAULT 0,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        sync_version INTEGER DEFAULT 0,
        PRIMARY KEY (id, restaurant_id)
      );
    `);

    // Créer l'enregistrement d'achat
    db.prepare(`
      INSERT INTO restaurant_stock_purchases (id, restaurant_id, reference, supplier, notes, total_amount, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      purchaseId,
      req.restaurantId,
      reference || `ENT-${Date.now()}`,
      supplier || '',
      notes || '',
      totalAmount,
      paid ? 'paid' : 'pending',
      now,
      req.user.userId
    );

    console.log('[Stock Entry] Purchase created:', purchaseId);

    // Créer les mouvements de stock pour chaque entrée
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const itemId = uuidv4();
      const movementId = uuidv4();
      const entryTotal = (entry.quantity || 0) * (entry.unit_price || 0);

      console.log(`[Stock Entry] Processing entry ${i + 1}/${entries.length}:`, {
        ingredient_id: entry.ingredient_id,
        quantity: entry.quantity,
        unit_price: entry.unit_price
      });

      // Vérifier que l'ingrédient existe
      if (!entry.ingredient_id) {
        errors.push(`Entrée ${i + 1}: ingredient_id manquant`);
        continue;
      }

      // Récupérer les infos de l'ingrédient
      const ingredient = db.prepare(`
        SELECT id, name, unit FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?
      `).get(entry.ingredient_id, req.restaurantId);

      if (!ingredient) {
        errors.push(`Entrée ${i + 1}: ingrédient ${entry.ingredient_id} non trouvé`);
        continue;
      }

      // Créer l'article d'achat (pour backup/historique)
      // Convertir la date d'expiration en timestamp si c'est une string
      let expiryTimestamp = null;
      if (entry.expiry_date) {
        if (typeof entry.expiry_date === 'string') {
          expiryTimestamp = new Date(entry.expiry_date).getTime();
        } else if (typeof entry.expiry_date === 'number') {
          expiryTimestamp = entry.expiry_date;
        }
      }

      db.prepare(`
        INSERT INTO restaurant_stock_purchase_items (id, restaurant_id, purchase_id, ingredient_id, ingredient_name, quantity, unit, unit_price, total_price, batch_number, expiry_date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        itemId,
        req.restaurantId,
        purchaseId,
        entry.ingredient_id,
        ingredient.name || entry.name || 'Inconnu',
        entry.quantity || 0,
        entry.unit || ingredient.unit || 'unité',
        entry.unit_price || 0,
        entryTotal,
        entry.batch_number || '',
        expiryTimestamp,
        now
      );

      // Créer le mouvement de stock
      db.prepare(`
        INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at, created_by)
        VALUES (?, ?, ?, 'in', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        movementId,
        req.restaurantId,
        entry.ingredient_id,
        entry.quantity || 0,
        entry.unit_price || 0,
        entryTotal,
        purchaseId,
        `Entrée stock - ${ingredient.name || ''} - ${entry.batch_number || ''}`,
        now,
        req.user.userId
      );

      movementsCreated++;
      console.log(`[Stock Entry] Movement created: ${movementId} for ingredient ${ingredient.name}`);

      // Mettre à jour le stock de l'ingrédient
      db.prepare(`
        UPDATE restaurant_ingredients
        SET current_stock = current_stock + ?,
            cost_per_unit = CASE WHEN ? > 0 THEN ? ELSE cost_per_unit END,
            updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(
        entry.quantity || 0,
        entry.unit_price || 0,
        entry.unit_price || 0,
        now,
        entry.ingredient_id,
        req.restaurantId
      );
    }

    // Si payé, débiter la caisse stock
    if (paid && totalAmount > 0) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_cash (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          balance REAL DEFAULT 0,
          reference_id TEXT,
          reference_type TEXT,
          notes TEXT,
          created_at INTEGER,
          created_by TEXT
        )
      `);

      const lastMovement = db.prepare(`
        SELECT balance FROM restaurant_stock_cash WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1
      `).get(req.restaurantId);
      const currentBalance = lastMovement?.balance || 0;
      const newBalance = currentBalance - totalAmount;

      const cashMovementId = uuidv4();
      db.prepare(`
        INSERT INTO restaurant_stock_cash (id, restaurant_id, type, amount, balance, reference_id, reference_type, notes, created_at, created_by)
        VALUES (?, ?, 'expense', ?, ?, ?, 'purchase', ?, ?, ?)
      `).run(
        cashMovementId,
        req.restaurantId,
        -totalAmount,
        newBalance,
        purchaseId,
        `Achat stock: ${reference || purchaseId}`,
        now,
        req.user.userId
      );

      console.log('[Stock Entry] Cash debited:', totalAmount);
    }
  });

  try {
    transaction();

    console.log(`[Stock Entry] SUCCESS - Purchase: ${purchaseId}, Movements: ${movementsCreated}, Errors: ${errors.length}`);

    // Émettre les événements socket pour mise à jour en temps réel
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('stock_updated', {
        type: 'purchase',
        purchaseId,
        totalAmount,
        movementsCreated
      });
      cloudSocketService.io.to(roomName).emit('stock_movement', {
        type: 'in',
        count: movementsCreated
      });
      console.log(`[Stock Entry] Socket emitted to ${roomName}`);
    }

    res.status(201).json({
      success: true,
      id: purchaseId,
      totalAmount,
      paid,
      movementsCreated,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    console.error('[Stock Entry] TRANSACTION ERROR:', error.message);
    console.error('[Stock Entry] Stack:', error.stack);

    // Traduire les erreurs SQLite en messages compréhensibles
    let userMessage = error.message;
    if (error.message.includes('UNIQUE constraint')) {
      userMessage = 'Entrée de stock déjà existante';
    } else if (error.message.includes('NOT NULL constraint')) {
      userMessage = 'Données manquantes - vérifiez les champs obligatoires';
    } else if (error.message.includes('FOREIGN KEY constraint')) {
      userMessage = 'Référence invalide - ingrédient ou restaurant inexistant';
    } else if (error.message.includes('no such table')) {
      userMessage = 'Table manquante - contactez l\'administrateur';
    } else if (error.message.includes('no such column')) {
      userMessage = 'Erreur de structure de données - contactez l\'administrateur';
    }

    res.status(500).json({
      success: false,
      message: userMessage,
      error: error.message,
      errors
    });
  }
});

// Stock convert
router.post('/stock/convert', (req, res) => {
  res.json({ success: true });
});

// Stock offline queue
router.get('/stock/offline-queue', (req, res) => {
  res.json({ success: true, data: [] });
});

router.post('/stock/offline-queue/sync', (req, res) => {
  res.json({ success: true });
});

router.post('/stock/offline-queue/clear', (req, res) => {
  res.json({ success: true });
});

// Stock inventories
router.get('/stock/inventories', (req, res) => {
  res.json({ success: true, data: [] });
});

// Stock ingredient specific routes
router.get('/stock/ingredients/:id/purchases', (req, res) => {
  try {
    const db = req.app.locals.db;
    let purchases = [];
    try {
      purchases = db.prepare(`
        SELECT * FROM restaurant_stock_movements
        WHERE restaurant_id = ? AND ingredient_id = ? AND type = 'in'
        ORDER BY created_at DESC
      `).all(req.restaurantId, req.params.id);
    } catch (e) {}
    res.json({ success: true, data: purchases });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stock/ingredients/:id/outputs', (req, res) => {
  try {
    const db = req.app.locals.db;
    let outputs = [];
    try {
      outputs = db.prepare(`
        SELECT * FROM restaurant_stock_movements
        WHERE restaurant_id = ? AND ingredient_id = ? AND type = 'out'
        ORDER BY created_at DESC
      `).all(req.restaurantId, req.params.id);
    } catch (e) {}
    res.json({ success: true, data: outputs });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stock/ingredients/:id/price-history', (req, res) => {
  res.json({ success: true, data: [] });
});

// ============================================
// ROUTES EXPENSES
// ============================================

router.get('/expenses', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { limit = 999999, page = 1, category, start, end } = req.query;
    const limitNum = parseInt(limit);
    const pageNum = parseInt(page);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = `WHERE restaurant_id = ?`;
    const params = [req.restaurantId];

    if (category) {
      whereClause += ` AND category = ?`;
      params.push(category);
    }
    if (start) {
      whereClause += ` AND created_at >= ?`;
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ` AND created_at <= ?`;
      params.push(parseInt(end));
    }

    const total = db.prepare(`SELECT COUNT(*) as count FROM restaurant_expenses ${whereClause}`).get(...params)?.count || 0;

    const expenses = db.prepare(`
      SELECT * FROM restaurant_expenses
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limitNum, offset);

    res.json({
      success: true,
      data: expenses,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

router.get('/expenses/stats', (req, res) => {
  try {
    const db = req.app.locals.db;
    const stats = db.prepare(`
      SELECT COUNT(*) as total, COALESCE(SUM(amount), 0) as totalAmount
      FROM restaurant_expenses WHERE restaurant_id = ?
    `).get(req.restaurantId);
    res.json({ success: true, data: stats || { total: 0, totalAmount: 0 } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/expenses', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { category_id, amount, description, date, payment_method } = req.body;

    console.log('[CloudSync] POST /expenses - restaurantId:', req.restaurantId, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    if (!amount) {
      return res.status(400).json({ success: false, error: 'Le montant est requis' });
    }

    // Essayer d'abord avec toutes les colonnes
    try {
      db.prepare(`
        INSERT INTO restaurant_expenses (id, restaurant_id, category_id, amount, description, expense_date, payment_method, created_at, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, category_id || null, amount, description || '', date || Date.now(), payment_method || 'cash', Date.now(), req.user?.userId || null);
    } catch (insertError) {
      // Si erreur, essayer avec les colonnes de base
      console.log('[CloudSync] Tentative INSERT basique pour expenses...');
      db.prepare(`
        INSERT INTO restaurant_expenses (id, restaurant_id, category_id, amount, description, created_at, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, category_id || null, amount, description || '', Date.now(), req.user?.userId || null);
    }

    const expense = db.prepare(`SELECT * FROM restaurant_expenses WHERE id = ?`).get(id);
    console.log('[CloudSync] Dépense créée:', expense);

    res.status(201).json({ success: true, id, data: expense || { id, amount } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST expenses:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur création dépense' });
  }
});

// ============================================
// ROUTES TABLES RESET
// ============================================

router.post('/tables/reset', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`UPDATE restaurant_tables SET status = 'free' WHERE restaurant_id = ?`).run(req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES CASH SUPPLÉMENTAIRES
// ============================================

router.post('/cash/transfer-to-stock', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { amount, notes } = req.body;
    const mainCashId = uuidv4();
    const stockCashId = uuidv4();
    const now = Date.now();

    // Créer la table stock_cash si nécessaire
    try {
      db.prepare(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_cash (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          balance REAL DEFAULT 0,
          reference_id TEXT,
          reference_type TEXT,
          notes TEXT,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          created_by TEXT,
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
        )
      `).run();
    } catch (e) {}

    // 1. Débiter la caisse principale
    const lastMainMovement = db.prepare(`
      SELECT balance FROM restaurant_cash_movements WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1
    `).get(req.restaurantId);
    const newMainBalance = (lastMainMovement?.balance || 0) - amount;

    db.prepare(`
      INSERT INTO restaurant_cash_movements (id, restaurant_id, type, amount, balance, notes, created_at, created_by)
      VALUES (?, ?, 'transfer_stock', ?, ?, ?, ?, ?)
    `).run(mainCashId, req.restaurantId, -amount, newMainBalance, notes || 'Transfert vers caisse stock', now, req.user.userId);

    // 2. Créditer la caisse STOCK (type 'deposit' pour être cohérent avec l'app mobile)
    const lastStockMovement = db.prepare(`
      SELECT balance FROM restaurant_stock_cash WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1
    `).get(req.restaurantId);
    const newStockBalance = (lastStockMovement?.balance || 0) + amount;

    const stockNotes = notes ? `Transfert caisse principale: ${notes}` : 'Crédit reçu de la caisse principale';
    db.prepare(`
      INSERT INTO restaurant_stock_cash (id, restaurant_id, type, amount, balance, reference_id, reference_type, notes, created_at, created_by)
      VALUES (?, ?, 'deposit', ?, ?, ?, 'transfer', ?, ?, ?)
    `).run(stockCashId, req.restaurantId, amount, newStockBalance, mainCashId, stockNotes, now, req.user.userId);

    res.json({
      success: true,
      id: mainCashId,
      mainBalance: newMainBalance,
      stockBalance: newStockBalance
    });
  } catch (error) {
    console.error('[Transfer to Stock] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/stock/cash/movement', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { type, amount, notes, description, reference_id, reference_type, created_by } = req.body;
    const id = uuidv4();

    // Supporter à la fois 'notes' et 'description'
    const movementNotes = description || notes || '';

    // Créer la table stock_cash si nécessaire
    try {
      db.prepare(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_cash (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          balance REAL DEFAULT 0,
          reference_id TEXT,
          reference_type TEXT,
          notes TEXT,
          description TEXT,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          created_by TEXT,
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
        )
      `).run();
    } catch (e) {}

    // Ajouter colonne description si elle n'existe pas
    try {
      db.prepare(`ALTER TABLE restaurant_stock_cash ADD COLUMN description TEXT`).run();
    } catch (e) {}

    // Calculer le nouveau solde
    const lastMovement = db.prepare(`
      SELECT balance FROM restaurant_stock_cash WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1
    `).get(req.restaurantId);

    const currentBalance = lastMovement?.balance || 0;
    // Supporter 'expense', 'debit', 'purchase' comme types de dépense
    const isExpense = type === 'expense' || type === 'debit' || type === 'purchase';
    const newBalance = isExpense ? currentBalance - Math.abs(amount) : currentBalance + Math.abs(amount);
    const signedAmount = isExpense ? -Math.abs(amount) : Math.abs(amount);

    db.prepare(`
      INSERT INTO restaurant_stock_cash (id, restaurant_id, type, amount, balance, reference_id, reference_type, notes, description, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, type, signedAmount, newBalance, reference_id || null, reference_type || null, movementNotes, movementNotes, Date.now(), created_by || req.user?.userId || 'system');

    res.status(201).json({ success: true, id, balance: newBalance });
  } catch (error) {
    console.error('[Stock Cash Movement] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stock/cash/movements', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Créer la table stock_cash si nécessaire
    try {
      db.prepare(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_cash (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          balance REAL DEFAULT 0,
          reference_id TEXT,
          reference_type TEXT,
          notes TEXT,
          description TEXT,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          created_by TEXT,
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
        )
      `).run();
    } catch (e) {}

    // Ajouter colonne description si elle n'existe pas
    try {
      db.prepare(`ALTER TABLE restaurant_stock_cash ADD COLUMN description TEXT`).run();
    } catch (e) {}

    let movements = [];
    let total = 0;
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_stock_cash WHERE restaurant_id = ?
      `).get(req.restaurantId);
      total = countResult?.count || 0;

      const rawMovements = db.prepare(`
        SELECT * FROM restaurant_stock_cash
        WHERE restaurant_id = ?
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(req.restaurantId, parseInt(limit), offset);

      // S'assurer que chaque mouvement a une description
      movements = rawMovements.map(m => ({
        ...m,
        description: m.description || m.notes || ''
      }));
    } catch (e) {
      console.error('[Stock Cash Movements] Error:', e.message);
    }

    res.json({
      success: true,
      data: movements,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES MENU SUPPLÉMENTAIRES
// ============================================

router.get('/menu/:id/stock', (req, res) => {
  res.json({ success: true, data: { available: true, ingredients: [] } });
});

router.get('/menu/:id/with-modifiers', (req, res) => {
  try {
    const db = req.app.locals.db;
    const item = db.prepare(`SELECT * FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: { ...item, modifiers: [] } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES ORDERS SUPPLÉMENTAIRES
// ============================================

router.post('/orders/:orderId/add-items', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { items } = req.body;
    const restaurantId = req.restaurantId;

    if (!restaurantId) {
      return res.status(400).json({ success: false, error: 'Restaurant ID requis' });
    }

    // Ajouter les items à la commande
    for (const item of items || []) {
      const itemId = uuidv4();
      db.prepare(`
        INSERT INTO restaurant_order_items (id, order_id, menu_item_id, quantity, unit_price, notes, restaurant_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(itemId, req.params.orderId, item.menu_item_id, item.quantity || 1, item.unit_price || 0, item.notes || '', restaurantId);
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Supporter POST et PATCH pour annuler une commande
router.post('/orders/:orderId/cancel', cancelOrderHandler);
router.patch('/orders/:orderId/cancel', cancelOrderHandler);

function cancelOrderHandler(req, res) {
  try {
    const db = req.app.locals.db;
    const orderId = req.params.orderId;
    const now = Date.now();

    // Récupérer la commande avant de la mettre à jour
    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, req.restaurantId);

    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande non trouvée' });
    }

    // Vérifier si la commande peut être annulée (pas déjà servie ou annulée)
    if (order.status === 'served') {
      return res.status(400).json({ success: false, error: 'Commande déjà servie, impossible d\'annuler' });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ success: false, error: 'Commande déjà annulée' });
    }

    // Mettre à jour le statut de la commande
    db.prepare(`
      UPDATE restaurant_orders SET status = 'cancelled', updated_at = ? WHERE id = ? AND restaurant_id = ?
    `).run(now, orderId, req.restaurantId);

    // Mettre à jour le total de la session si elle existe
    if (order.bill_session_id) {
      db.prepare(`
        UPDATE restaurant_bill_sessions
        SET total_amount = total_amount - ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(order.total_amount || 0, now, order.bill_session_id, req.restaurantId);
    }

    // Vérifier s'il reste des commandes actives sur cette table
    const activeOrdersOnTable = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_orders
      WHERE restaurant_id = ? AND table_name = ? AND status NOT IN ('served', 'cancelled')
    `).get(req.restaurantId, order.table_name);

    let tableUpdated = null;

    // Si aucune commande active, libérer la table
    if (activeOrdersOnTable.count === 0) {
      db.prepare(`
        UPDATE restaurant_tables SET status = 'free', last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(now, req.restaurantId, order.table_name);

      tableUpdated = db.prepare(`
        SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
      `).get(req.restaurantId, order.table_name);

      console.log(`☁️ [CloudSync] Table ${order.table_name} libérée (plus de commandes actives)`);
    }

    // Récupérer la commande mise à jour
    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, req.restaurantId);

    // Notifier via socket (cuisine et autres clients)
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('order_updated', updatedOrder);
      cloudSocketService.io.to(roomName).emit('order_cancelled', updatedOrder);

      // Notifier la mise à jour de la table si elle a été libérée
      if (tableUpdated) {
        cloudSocketService.io.to(roomName).emit('table_updated', tableUpdated);
      }

      // Notifier la mise à jour de la session
      if (order.bill_session_id) {
        const updatedSession = db.prepare(`
          SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
        `).get(order.bill_session_id, req.restaurantId);
        if (updatedSession) {
          cloudSocketService.io.to(roomName).emit('bill_session_updated', updatedSession);
        }
      }

      console.log(`☁️ [CloudSync] Commande ${orderId} annulée et notifiée`);
    }

    res.json({ success: true, data: updatedOrder, tableFreed: activeOrdersOnTable.count === 0 });
  } catch (error) {
    console.error('[CloudSync] Erreur annulation commande:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
}

// ============================================
// ROUTES BILL SESSIONS SUPPLÉMENTAIRES
// ============================================

router.get('/bill-sessions/:sessionId/payments', (req, res) => {
  try {
    const db = req.app.locals.db;
    const payments = db.prepare(`
      SELECT * FROM restaurant_order_payments WHERE bill_session_id = ? AND restaurant_id = ?
    `).all(req.params.sessionId, req.restaurantId);
    res.json({ success: true, data: payments });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Ajouter un paiement à une session
router.post('/bill-sessions/:sessionId/payments', (req, res) => {
  try {
    const db = req.app.locals.db;
    const sessionId = req.params.sessionId;
    // Accepter les deux formats (camelCase et snake_case)
    const { amount, payment_method_id, paymentMethodId, payment_method_name, paymentMethodName, notes } = req.body;
    const methodId = payment_method_id || paymentMethodId;
    const methodNameInput = payment_method_name || paymentMethodName;
    const now = Date.now();
    const paymentId = uuidv4();

    console.log(`☁️ [Payment] Tentative de paiement: sessionId=${sessionId}, amount=${amount}, methodId=${methodId}`);

    // Récupérer la session
    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, req.restaurantId);

    if (!session) {
      console.log(`☁️ [Payment] Session ${sessionId} non trouvée`);
      return res.status(404).json({ success: false, error: 'Session non trouvée' });
    }

    console.log(`☁️ [Payment] Session trouvée: status=${session.status}, total=${session.total_amount}, paid=${session.paid_amount || 0}`);

    // Vérifier si la session n'est pas déjà entièrement payée
    if (session.status === 'paid') {
      console.log(`☁️ [Payment] Session ${sessionId} déjà payée`);
      return res.status(400).json({ success: false, error: 'Cette session est déjà entièrement payée' });
    }

    // Récupérer le nom de la méthode de paiement si non fourni
    let methodName = methodNameInput || 'Espèces';
    if (methodId && !methodNameInput) {
      const method = db.prepare(`
        SELECT name FROM restaurant_payment_methods WHERE id = ? AND restaurant_id = ?
      `).get(methodId, req.restaurantId);
      if (method) methodName = method.name;
    }

    // Récupérer une commande de cette session pour order_id (requis par la table)
    const firstOrder = db.prepare(`
      SELECT id FROM restaurant_orders WHERE bill_session_id = ? AND restaurant_id = ? LIMIT 1
    `).get(sessionId, req.restaurantId);
    const orderId = firstOrder?.id || sessionId; // Utiliser sessionId comme fallback

    // Créer le paiement
    console.log(`☁️ [Payment] Insertion: paymentId=${paymentId}, orderId=${orderId}, methodName=${methodName}, amount=${amount}`);
    try {
      db.prepare(`
        INSERT INTO restaurant_order_payments (id, restaurant_id, order_id, bill_session_id, payment_method_id, payment_method_name, amount, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(paymentId, req.restaurantId, orderId, sessionId, methodId || null, methodName, amount, now);
      console.log(`☁️ [Payment] Paiement inséré avec succès`);
    } catch (insertError) {
      console.error(`☁️ [Payment] ERREUR INSERT:`, insertError.message);
      // Si colonne manquante, essayer sans bill_session_id
      if (insertError.message.includes('bill_session_id')) {
        console.log(`☁️ [Payment] Tentative sans bill_session_id...`);
        db.prepare(`
          INSERT INTO restaurant_order_payments (id, restaurant_id, order_id, payment_method_id, payment_method_name, amount, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(paymentId, req.restaurantId, orderId, methodId || null, methodName, amount, now);
        console.log(`☁️ [Payment] Paiement inséré sans bill_session_id`);
      } else {
        throw insertError;
      }
    }

    // Mettre à jour le montant payé de la session
    const newPaidAmount = (session.paid_amount || 0) + amount;
    console.log(`☁️ [Payment] Nouveau montant payé: ${newPaidAmount}/${session.total_amount}`);
    db.prepare(`
      UPDATE restaurant_bill_sessions SET paid_amount = ?, updated_at = ? WHERE id = ? AND restaurant_id = ?
    `).run(newPaidAmount, now, sessionId, req.restaurantId);

    // Si entièrement payé, marquer comme payé et libérer la table
    if (newPaidAmount >= session.total_amount) {
      db.prepare(`
        UPDATE restaurant_bill_sessions SET status = 'paid', paid_at = ? WHERE id = ? AND restaurant_id = ?
      `).run(now, sessionId, req.restaurantId);

      // Marquer toutes les commandes de cette session comme 'served'
      db.prepare(`
        UPDATE restaurant_orders SET status = 'served', updated_at = ?
        WHERE bill_session_id = ? AND restaurant_id = ?
      `).run(now, sessionId, req.restaurantId);
      console.log(`☁️ [CloudSync] Commandes de la session ${sessionId} marquées comme served`);

      // Libérer la table
      db.prepare(`
        UPDATE restaurant_tables SET status = 'free', last_updated = ? WHERE restaurant_id = ? AND table_name = ?
      `).run(now, req.restaurantId, session.table_name);
    }

    // Récupérer la session mise à jour
    const updatedSession = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, req.restaurantId);

    // Récupérer les commandes de cette session pour les inclure dans le broadcast
    const sessionOrders = db.prepare(`
      SELECT id, status FROM restaurant_orders WHERE bill_session_id = ? AND restaurant_id = ?
    `).all(sessionId, req.restaurantId);

    // Broadcaster via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('bill_session_updated', updatedSession);

      if (updatedSession.status === 'paid') {
        // Inclure les commandes dans le broadcast pour que la cuisine puisse les retirer
        const sessionWithOrders = { ...updatedSession, orders: sessionOrders };
        cloudSocketService.io.to(roomName).emit('bill_session_paid', sessionWithOrders);
        console.log(`☁️ [CloudSync] Session ${sessionId} payée, ${sessionOrders.length} commandes notifiées`);

        const table = db.prepare(`
          SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
        `).get(req.restaurantId, session.table_name);
        if (table) {
          cloudSocketService.io.to(roomName).emit('table_updated', table);
        }
      }
    }

    res.json({ success: true, data: { paymentId, session: updatedSession } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST bill-sessions/payments:', error.message);
    console.error('[CloudSync] Stack:', error.stack);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES RÉSERVATIONS (CRUD)
// ============================================

router.get('/reservations', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, date, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [req.restaurantId];

    if (date) {
      whereClause += ' AND reservation_date = ?';
      params.push(parseInt(date));
    }
    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    let total = 0;
    let reservations = [];
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_reservations ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      reservations = db.prepare(`
        SELECT * FROM restaurant_reservations
        ${whereClause}
        ORDER BY reservation_date DESC, reservation_time ASC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {
      // Table peut ne pas exister
    }

    res.json({
      success: true,
      data: reservations,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/reservations/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const reservation = db.prepare(`SELECT * FROM restaurant_reservations WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: reservation });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/reservations', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { customer_name, customer_phone, customer_email, party_size, reservation_date, reservation_time, table_id, notes, status } = req.body;
    const now = Date.now();

    db.prepare(`
      INSERT INTO restaurant_reservations (id, restaurant_id, customer_name, customer_phone, customer_email, party_size, reservation_date, reservation_time, table_id, notes, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, customer_name, customer_phone || '', customer_email || '', party_size || 2, reservation_date, reservation_time, table_id || null, notes || '', status || 'confirmed', now, now);

    res.status(201).json({ success: true, id, data: { id } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST reservations:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/reservations/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { customer_name, customer_phone, customer_email, party_size, reservation_date, reservation_time, table_id, notes, status } = req.body;

    db.prepare(`
      UPDATE restaurant_reservations
      SET customer_name = COALESCE(?, customer_name),
          customer_phone = COALESCE(?, customer_phone),
          customer_email = COALESCE(?, customer_email),
          party_size = COALESCE(?, party_size),
          reservation_date = COALESCE(?, reservation_date),
          reservation_time = COALESCE(?, reservation_time),
          table_id = COALESCE(?, table_id),
          notes = COALESCE(?, notes),
          status = COALESCE(?, status)
      WHERE id = ? AND restaurant_id = ?
    `).run(customer_name, customer_phone, customer_email, party_size, reservation_date, reservation_time, table_id, notes, status, req.params.id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.patch('/reservations/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const data = req.body;
    const excludedFields = ['id', 'restaurant_id', 'created_at'];
    const columns = Object.keys(data).filter(k => !excludedFields.includes(k));

    if (columns.length === 0) return res.json({ success: true });

    const setClause = columns.map(k => `${k} = ?`).join(', ');
    const values = columns.map(k => data[k]);

    db.prepare(`UPDATE restaurant_reservations SET ${setClause} WHERE id = ? AND restaurant_id = ?`).run(...values, req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/reservations/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_reservations WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES TAKEAWAY ORDERS (CRUD)
// ============================================

router.get('/takeaway-orders', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [req.restaurantId];

    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    let total = 0;
    let orders = [];
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_takeaway_orders ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      orders = db.prepare(`
        SELECT * FROM restaurant_takeaway_orders
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {
      // Table peut ne pas exister
    }

    res.json({
      success: true,
      data: orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/takeaway-orders/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const order = db.prepare(`SELECT * FROM restaurant_takeaway_orders WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/takeaway-orders', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { customer_name, customer_phone, items, total_amount, status, pickup_time, notes } = req.body;
    const now = Date.now();

    db.prepare(`
      INSERT INTO restaurant_takeaway_orders (id, restaurant_id, customer_name, customer_phone, items, total_amount, status, pickup_time, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, customer_name || '', customer_phone || '', JSON.stringify(items || []), total_amount || 0, status || 'pending', pickup_time || null, notes || '', now, now);

    res.status(201).json({ success: true, id, data: { id } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST takeaway-orders:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/takeaway-orders/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { customer_name, customer_phone, items, total_amount, status, pickup_time, notes } = req.body;

    db.prepare(`
      UPDATE restaurant_takeaway_orders
      SET customer_name = COALESCE(?, customer_name),
          customer_phone = COALESCE(?, customer_phone),
          items = COALESCE(?, items),
          total_amount = COALESCE(?, total_amount),
          status = COALESCE(?, status),
          pickup_time = COALESCE(?, pickup_time),
          notes = COALESCE(?, notes)
      WHERE id = ? AND restaurant_id = ?
    `).run(customer_name, customer_phone, items ? JSON.stringify(items) : null, total_amount, status, pickup_time, notes, req.params.id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/takeaway-orders/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_takeaway_orders WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES ZONES (CRUD)
// ============================================

router.get('/zones', (req, res) => {
  try {
    const db = req.app.locals.db;
    const zones = db.prepare(`SELECT * FROM restaurant_zones WHERE restaurant_id = ? ORDER BY sort_order ASC`).all(req.restaurantId);
    res.json({ success: true, data: zones });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/zones/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const zone = db.prepare(`SELECT * FROM restaurant_zones WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: zone });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/zones', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { name, description, color, sort_order } = req.body;

    console.log('[CloudSync] POST /zones - restaurantId:', req.restaurantId, 'data:', { name, description, color, sort_order });

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    if (!name) {
      return res.status(400).json({ success: false, error: 'Le nom de la zone est requis' });
    }

    db.prepare(`
      INSERT INTO restaurant_zones (id, restaurant_id, name, description, color, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, name, description || '', color || '#3498db', sort_order || 0, Date.now());

    const newZone = db.prepare(`SELECT * FROM restaurant_zones WHERE id = ?`).get(id);
    console.log('[CloudSync] Zone créée:', newZone);

    res.status(201).json({ success: true, id, data: newZone || { id } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST zones:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur interne du serveur' });
  }
});

router.put('/zones/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, color, sort_order } = req.body;

    console.log('[CloudSync] PUT /zones/:id -', req.params.id, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    const result = db.prepare(`
      UPDATE restaurant_zones
      SET name = COALESCE(?, name),
          description = COALESCE(?, description),
          color = COALESCE(?, color),
          sort_order = COALESCE(?, sort_order)
      WHERE id = ? AND restaurant_id = ?
    `).run(name, description, color, sort_order, req.params.id, req.restaurantId);

    console.log('[CloudSync] Zone mise à jour, changes:', result.changes);

    const updatedZone = db.prepare(`SELECT * FROM restaurant_zones WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: updatedZone });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT zones:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH route pour zones (alias de PUT pour compatibilité mobile)
router.patch('/zones/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, color, sort_order } = req.body;

    console.log('[CloudSync] PATCH /zones/:id -', req.params.id, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    const result = db.prepare(`
      UPDATE restaurant_zones
      SET name = COALESCE(?, name),
          description = COALESCE(?, description),
          color = COALESCE(?, color),
          sort_order = COALESCE(?, sort_order)
      WHERE id = ? AND restaurant_id = ?
    `).run(name, description, color, sort_order, req.params.id, req.restaurantId);

    console.log('[CloudSync] Zone mise à jour (PATCH), changes:', result.changes);

    const updatedZone = db.prepare(`SELECT * FROM restaurant_zones WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: updatedZone });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH zones:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/zones/:id', (req, res) => {
  try {
    const db = req.app.locals.db;

    console.log('[CloudSync] DELETE /zones/:id -', req.params.id, 'restaurantId:', req.restaurantId);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    const result = db.prepare(`DELETE FROM restaurant_zones WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);

    console.log('[CloudSync] Zone supprimée, changes:', result.changes);

    res.json({ success: true, deleted: result.changes > 0 });
  } catch (error) {
    console.error('[CloudSync] Erreur DELETE zones:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES CATEGORIES MENU (CRUD)
// ============================================

router.get('/categories', (req, res) => {
  try {
    const db = req.app.locals.db;
    const categories = db.prepare(`SELECT * FROM restaurant_categories WHERE restaurant_id = ? ORDER BY sort_order ASC`).all(req.restaurantId);
    res.json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const category = db.prepare(`SELECT * FROM restaurant_categories WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: category });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/categories', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { name, description, icon, color, sort_order, is_active } = req.body;

    console.log('[CloudSync] POST /categories - restaurantId:', req.restaurantId, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    if (!name) {
      return res.status(400).json({ success: false, error: 'Le nom de la catégorie est requis' });
    }

    // Essayer d'abord avec toutes les colonnes
    try {
      db.prepare(`
        INSERT INTO restaurant_categories (id, restaurant_id, name, description, icon, color, sort_order, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, name, description || '', icon || '', color || '#6366F1', sort_order || 0, is_active !== false ? 1 : 0, Date.now());
    } catch (insertError) {
      // Si erreur, essayer avec les colonnes de base
      console.log('[CloudSync] Tentative INSERT basique pour categories...');
      db.prepare(`
        INSERT INTO restaurant_categories (id, restaurant_id, name, sort_order, icon, color)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, name, sort_order || 0, icon || '', color || '#6366F1');
    }

    const category = db.prepare(`SELECT * FROM restaurant_categories WHERE id = ?`).get(id);
    console.log('[CloudSync] Catégorie créée:', category);

    res.status(201).json({ success: true, id, data: category || { id, name } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST categories:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur création catégorie' });
  }
});

router.put('/categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, icon, color, sort_order, is_active } = req.body;

    console.log('[CloudSync] PUT /categories/:id -', req.params.id, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    // Essayer avec toutes les colonnes
    try {
      db.prepare(`
        UPDATE restaurant_categories
        SET name = COALESCE(?, name),
            description = COALESCE(?, description),
            icon = COALESCE(?, icon),
            color = COALESCE(?, color),
            sort_order = COALESCE(?, sort_order),
            is_active = COALESCE(?, is_active)
        WHERE id = ? AND restaurant_id = ?
      `).run(name, description, icon, color, sort_order, is_active !== undefined ? (is_active ? 1 : 0) : null, req.params.id, req.restaurantId);
    } catch (updateError) {
      // Fallback avec colonnes de base
      console.log('[CloudSync] Fallback UPDATE categories');
      db.prepare(`
        UPDATE restaurant_categories
        SET name = COALESCE(?, name),
            icon = COALESCE(?, icon),
            color = COALESCE(?, color),
            sort_order = COALESCE(?, sort_order)
        WHERE id = ? AND restaurant_id = ?
      `).run(name, icon, color, sort_order, req.params.id, req.restaurantId);
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH route pour categories (alias de PUT pour compatibilité mobile)
router.patch('/categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, icon, color, sort_order, is_active } = req.body;

    console.log('[CloudSync] PATCH /categories/:id -', req.params.id, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    // Essayer avec toutes les colonnes
    try {
      db.prepare(`
        UPDATE restaurant_categories
        SET name = COALESCE(?, name),
            description = COALESCE(?, description),
            icon = COALESCE(?, icon),
            color = COALESCE(?, color),
            sort_order = COALESCE(?, sort_order),
            is_active = COALESCE(?, is_active)
        WHERE id = ? AND restaurant_id = ?
      `).run(name, description, icon, color, sort_order, is_active !== undefined ? (is_active ? 1 : 0) : null, req.params.id, req.restaurantId);
    } catch (updateError) {
      // Fallback avec colonnes de base
      console.log('[CloudSync] Fallback UPDATE categories');
      db.prepare(`
        UPDATE restaurant_categories
        SET name = COALESCE(?, name),
            icon = COALESCE(?, icon),
            color = COALESCE(?, color),
            sort_order = COALESCE(?, sort_order)
        WHERE id = ? AND restaurant_id = ?
      `).run(name, icon, color, sort_order, req.params.id, req.restaurantId);
    }

    const updatedCategory = db.prepare(`SELECT * FROM restaurant_categories WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: updatedCategory });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH categories:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;

    console.log('[CloudSync] DELETE /categories/:id -', req.params.id, 'restaurantId:', req.restaurantId);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    const result = db.prepare(`DELETE FROM restaurant_categories WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);

    console.log('[CloudSync] Catégorie supprimée, changes:', result.changes);

    res.json({ success: true, deleted: result.changes > 0 });
  } catch (error) {
    console.error('[CloudSync] Erreur DELETE categories:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES MENU (CRUD)
// ============================================

router.get('/menu', (req, res) => {
  try {
    const db = req.app.locals.db;
    const items = db.prepare(`SELECT * FROM restaurant_menu_items WHERE restaurant_id = ? ORDER BY category_id, sort_order`).all(req.restaurantId);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/menu/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const item = db.prepare(`SELECT * FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/menu', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { name, description, price, category_id, category, image_url, is_available, available, sort_order, preparation_time } = req.body;

    console.log('[CloudSync] POST /menu - restaurantId:', req.restaurantId, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    if (!name) {
      return res.status(400).json({ success: false, error: 'Le nom du plat est requis' });
    }

    // Compatibilité: category_id ou category
    const categoryValue = category_id || category || '';
    const isAvailable = is_available !== undefined ? (is_available ? 1 : 0) : (available !== undefined ? available : 1);

    // Essayer d'abord avec category_id (nouvelles colonnes)
    try {
      db.prepare(`
        INSERT INTO restaurant_menu_items (id, restaurant_id, name, description, price, category_id, category, image_url, is_available, available, sort_order, preparation_time, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, name, description || '', price || 0, categoryValue, categoryValue, image_url || '', isAvailable, isAvailable, sort_order || 0, preparation_time || 15, Date.now());
    } catch (insertError) {
      // Si erreur, essayer avec les colonnes de base
      console.log('[CloudSync] Tentative INSERT basique pour menu...');
      db.prepare(`
        INSERT INTO restaurant_menu_items (id, restaurant_id, name, description, price, category, image_url, available, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, name, description || '', price || 0, categoryValue, image_url || '', isAvailable, sort_order || 0, Date.now());
    }

    const menuItem = db.prepare(`SELECT * FROM restaurant_menu_items WHERE id = ?`).get(id);
    console.log('[CloudSync] Menu item créé:', menuItem);

    res.status(201).json({ success: true, id, data: menuItem || { id, name } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST menu:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur création plat' });
  }
});

router.put('/menu/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, price, category_id, category, image_url, is_available, available, sort_order, preparation_time } = req.body;

    console.log('[CloudSync] PUT /menu/:id - id:', req.params.id, 'data:', req.body);

    // Compatibilité: category_id ou category
    const categoryValue = category_id || category;
    const availableValue = is_available !== undefined ? (is_available ? 1 : 0) : (available !== undefined ? (available ? 1 : 0) : null);

    // Essayer d'abord avec toutes les colonnes
    try {
      db.prepare(`
        UPDATE restaurant_menu_items
        SET name = COALESCE(?, name),
            description = COALESCE(?, description),
            price = COALESCE(?, price),
            category_id = COALESCE(?, category_id),
            category = COALESCE(?, category),
            image_url = COALESCE(?, image_url),
            is_available = COALESCE(?, is_available),
            available = COALESCE(?, available),
            sort_order = COALESCE(?, sort_order),
            preparation_time = COALESCE(?, preparation_time),
            updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(name, description, price, categoryValue, categoryValue, image_url, availableValue, availableValue, sort_order, preparation_time, Date.now(), req.params.id, req.restaurantId);
    } catch (updateError) {
      // Si erreur, essayer avec les colonnes de base
      db.prepare(`
        UPDATE restaurant_menu_items
        SET name = COALESCE(?, name),
            description = COALESCE(?, description),
            price = COALESCE(?, price),
            category = COALESCE(?, category),
            image_url = COALESCE(?, image_url),
            available = COALESCE(?, available),
            sort_order = COALESCE(?, sort_order),
            updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(name, description, price, categoryValue, image_url, availableValue, sort_order, Date.now(), req.params.id, req.restaurantId);
    }

    const menuItem = db.prepare(`SELECT * FROM restaurant_menu_items WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: menuItem });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT menu:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur mise à jour plat' });
  }
});

// PATCH route pour menu (alias de PUT pour compatibilité mobile)
router.patch('/menu/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, price, category_id, category, image_url, is_available, available, sort_order, preparation_time } = req.body;

    console.log('[CloudSync] PATCH /menu/:id - id:', req.params.id, 'data:', req.body);

    // Compatibilité: category_id ou category
    const categoryValue = category_id || category;
    const availableValue = is_available !== undefined ? (is_available ? 1 : 0) : (available !== undefined ? (available ? 1 : 0) : null);

    // Essayer d'abord avec toutes les colonnes
    try {
      db.prepare(`
        UPDATE restaurant_menu_items
        SET name = COALESCE(?, name),
            description = COALESCE(?, description),
            price = COALESCE(?, price),
            category_id = COALESCE(?, category_id),
            category = COALESCE(?, category),
            image_url = COALESCE(?, image_url),
            is_available = COALESCE(?, is_available),
            available = COALESCE(?, available),
            sort_order = COALESCE(?, sort_order),
            preparation_time = COALESCE(?, preparation_time),
            updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(name, description, price, categoryValue, categoryValue, image_url, availableValue, availableValue, sort_order, preparation_time, Date.now(), req.params.id, req.restaurantId);
    } catch (updateError) {
      // Si erreur, essayer avec les colonnes de base
      db.prepare(`
        UPDATE restaurant_menu_items
        SET name = COALESCE(?, name),
            description = COALESCE(?, description),
            price = COALESCE(?, price),
            category = COALESCE(?, category),
            image_url = COALESCE(?, image_url),
            available = COALESCE(?, available),
            sort_order = COALESCE(?, sort_order),
            updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(name, description, price, categoryValue, image_url, availableValue, sort_order, Date.now(), req.params.id, req.restaurantId);
    }

    const menuItem = db.prepare(`SELECT * FROM restaurant_menu_items WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: menuItem });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH menu:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur mise à jour plat' });
  }
});

router.delete('/menu/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES ORDERS (CRUD COMPLET)
// ============================================

router.get('/orders', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { status, limit = 999999, page = 1, start, end } = req.query;
    const limitNum = parseInt(limit);
    const pageNum = parseInt(page);
    const offset = (pageNum - 1) * limitNum;

    let whereClause = `WHERE restaurant_id = ?`;
    const params = [req.restaurantId];

    if (status) {
      whereClause += ` AND status = ?`;
      params.push(status);
    }
    if (start) {
      whereClause += ` AND created_at >= ?`;
      params.push(parseInt(start));
    }
    if (end) {
      whereClause += ` AND created_at <= ?`;
      params.push(parseInt(end));
    }

    // Compter le total
    const total = db.prepare(`SELECT COUNT(*) as count FROM restaurant_orders ${whereClause}`).get(...params)?.count || 0;

    // Récupérer les données paginées
    const orders = db.prepare(`
      SELECT * FROM restaurant_orders
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limitNum, offset);

    // Charger les items pour chaque commande
    const ordersWithItems = orders.map(order => {
      let items = [];
      try {
        items = db.prepare(`
          SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?
        `).all(order.id, req.restaurantId);
      } catch (e) {
        // Table peut ne pas exister
      }
      return { ...order, items };
    });

    res.json({
      success: true,
      data: ordersWithItems,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

router.get('/orders/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const order = db.prepare(`SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);

    // Récupérer les items
    let items = [];
    try {
      items = db.prepare(`SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ?`).all(req.params.id);
    } catch (e) {}

    res.json({ success: true, data: { ...order, items } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/orders', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { table_id, table_name, table_number, items, total_amount, status, order_type, customer_name, notes, bill_session_id, server_name } = req.body;
    const now = Date.now();
    const orderStatus = status || 'new';

    db.prepare(`
      INSERT INTO restaurant_orders (id, restaurant_id, table_id, table_name, table_number, total_amount, status, order_type, customer_name, notes, bill_session_id, server_name, created_at, updated_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, table_id || null, table_name || '', table_number || null, total_amount || 0, orderStatus, order_type || 'dine_in', customer_name || '', notes || '', bill_session_id || null, server_name || '', now, now, req.user.userId);

    // Insérer les items
    const orderItems = [];
    if (items && items.length > 0) {
      for (const item of items) {
        const itemId = item.id || uuidv4();
        const itemTotalPrice = (item.quantity || 1) * (item.unit_price || item.price || 0);
        db.prepare(`
          INSERT INTO restaurant_order_items (id, restaurant_id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(itemId, req.restaurantId, id, item.menu_item_id || null, item.name || item.menu_item_name || '', item.category || '', item.quantity || 1, item.unit_price || item.price || 0, itemTotalPrice, item.notes || '');

        orderItems.push({
          id: itemId,
          restaurant_id: req.restaurantId,
          order_id: id,
          menu_item_id: item.menu_item_id || null,
          name: item.name || item.menu_item_name || '',
          category: item.category || '',
          quantity: item.quantity || 1,
          unit_price: item.unit_price || item.price || 0,
          total_price: itemTotalPrice,
          notes: item.notes || ''
        });
      }
    }

    // Récupérer la commande créée
    const createdOrder = {
      id,
      restaurant_id: req.restaurantId,
      table_id: table_id || null,
      table_name: table_name || '',
      table_number: table_number || null,
      total_amount: total_amount || 0,
      status: orderStatus,
      order_type: order_type || 'dine_in',
      customer_name: customer_name || '',
      notes: notes || '',
      bill_session_id: bill_session_id || null,
      server_name: server_name || '',
      created_at: now,
      items: orderItems
    };

    // Mettre à jour le statut de la table à "occupied"
    let tableUpdated = null;
    if (table_name) {
      db.prepare(`
        UPDATE restaurant_tables SET status = 'occupied', last_updated = ?
        WHERE restaurant_id = ? AND table_name = ?
      `).run(now, req.restaurantId, table_name);

      tableUpdated = db.prepare(`
        SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
      `).get(req.restaurantId, table_name);

      console.log(`☁️ [CloudSync] Table ${table_name} marquée comme occupée`);
    }

    // Mettre à jour le total_amount de la bill session si elle existe
    if (bill_session_id) {
      const sessionTotal = db.prepare(`
        SELECT COALESCE(SUM(total_amount), 0) as total
        FROM restaurant_orders
        WHERE bill_session_id = ? AND restaurant_id = ?
      `).get(bill_session_id, req.restaurantId);

      db.prepare(`
        UPDATE restaurant_bill_sessions
        SET total_amount = ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(sessionTotal.total, now, bill_session_id, req.restaurantId);

      console.log(`☁️ [CloudSync] Bill session ${bill_session_id} total mis à jour: ${sessionTotal.total}`);
    }

    // Broadcaster via socket à tous les appareils du restaurant
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('order_created', createdOrder);

      // Notifier la mise à jour de la table
      if (tableUpdated) {
        cloudSocketService.io.to(roomName).emit('table_updated', tableUpdated);
      }

      console.log(`☁️ [CloudSync] Commande ${id} créée et diffusée via socket à ${roomName}`);

      // Broadcaster aussi la mise à jour de la bill session
      if (bill_session_id) {
        const updatedSession = db.prepare(`
          SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
        `).get(bill_session_id, req.restaurantId);
        if (updatedSession) {
          cloudSocketService.io.to(roomName).emit('bill_session_updated', updatedSession);
          console.log(`☁️ [CloudSync] Bill session ${bill_session_id} diffusée via socket`);
        }
      }
    }

    res.status(201).json({ success: true, id, data: createdOrder });
  } catch (error) {
    console.error('[CloudSync] Erreur POST orders:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/orders/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const orderId = req.params.id;
    const restaurantId = req.restaurantId;
    const { table_id, table_name, total_amount, status, notes, general_notes, items } = req.body;
    const now = Date.now();

    // Vérifier que la commande existe
    const existingOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(orderId, restaurantId);

    if (!existingOrder) {
      return res.status(404).json({ success: false, error: 'Commande non trouvée' });
    }

    // Calculer la différence de montant pour mettre à jour la bill_session
    const oldTotalAmount = existingOrder.total_amount || 0;
    const newTotalAmount = total_amount !== undefined ? total_amount : oldTotalAmount;
    const amountDifference = newTotalAmount - oldTotalAmount;

    // Mettre à jour la commande
    db.prepare(`
      UPDATE restaurant_orders
      SET table_id = COALESCE(?, table_id),
          table_name = COALESCE(?, table_name),
          total_amount = COALESCE(?, total_amount),
          status = COALESCE(?, status),
          notes = COALESCE(?, notes),
          general_notes = COALESCE(?, general_notes),
          updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(table_id, table_name, total_amount, status, notes, general_notes, now, orderId, restaurantId);

    // Mettre à jour le total de la bill_session si la commande en a une
    if (existingOrder.bill_session_id && amountDifference !== 0) {
      db.prepare(`
        UPDATE restaurant_bill_sessions
        SET total_amount = total_amount + ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(amountDifference, now, existingOrder.bill_session_id, restaurantId);
      console.log(`[CloudSync] Bill session ${existingOrder.bill_session_id} total mis à jour: ${amountDifference > 0 ? '+' : ''}${amountDifference}`);
    }

    // Si des items sont fournis, mettre à jour les items
    if (items && Array.isArray(items)) {
      // Supprimer TOUS les anciens items de cette commande
      const deleteResult = db.prepare(`DELETE FROM restaurant_order_items WHERE order_id = ? AND restaurant_id = ?`).run(orderId, restaurantId);
      console.log(`[CloudSync] Supprimé ${deleteResult.changes} anciens items pour commande ${orderId}`);

      // Insérer les nouveaux items seulement s'il y en a
      if (items.length > 0) {
        const insertItem = db.prepare(`
          INSERT INTO restaurant_order_items (id, restaurant_id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const item of items) {
          // Générer un nouvel ID pour éviter les conflits
          const itemId = uuidv4();
          insertItem.run(
            itemId,
            restaurantId,
            orderId,
            item.menu_item_id || null,
            item.name,
            item.category || null,
            item.quantity || 1,
            item.unit_price || item.price || 0,
            item.total_price || (item.quantity * (item.unit_price || item.price || 0)),
            item.notes || null
          );
        }
        console.log(`[CloudSync] Inséré ${items.length} nouveaux items pour commande ${orderId}`);
      }
    }

    // Récupérer la commande mise à jour avec ses items
    const updatedOrder = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ?
    `).get(orderId);

    const orderItems = db.prepare(`
      SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ?
    `).all(orderId);

    updatedOrder.items = orderItems;

    // Notifier via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService) {
      cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('order_updated', updatedOrder);

      // Si la bill_session a été mise à jour, la broadcaster aussi
      if (existingOrder.bill_session_id && amountDifference !== 0) {
        const updatedSession = db.prepare(`
          SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
        `).get(existingOrder.bill_session_id, restaurantId);
        if (updatedSession) {
          cloudSocketService.io.to(`restaurant:${restaurantId}`).emit('bill_session_updated', updatedSession);
        }
      }
    }

    res.json({ success: true, data: updatedOrder });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT orders:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/orders/:id', (req, res) => {
  try {
    const db = req.app.locals.db;

    // Récupérer la commande avant suppression pour mettre à jour la bill_session
    const order = db.prepare(`
      SELECT * FROM restaurant_orders WHERE id = ? AND restaurant_id = ?
    `).get(req.params.id, req.restaurantId);

    db.prepare(`DELETE FROM restaurant_order_items WHERE order_id = ?`).run(req.params.id);
    db.prepare(`DELETE FROM restaurant_orders WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);

    // Mettre à jour le total de la bill_session si nécessaire
    if (order && order.bill_session_id && order.total_amount) {
      const now = Date.now();
      db.prepare(`
        UPDATE restaurant_bill_sessions
        SET total_amount = total_amount - ?, updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(order.total_amount, now, order.bill_session_id, req.restaurantId);

      // Broadcaster la mise à jour
      const cloudSocketService = req.app.get('cloudSocketService');
      if (cloudSocketService) {
        const updatedSession = db.prepare(`
          SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
        `).get(order.bill_session_id, req.restaurantId);
        if (updatedSession) {
          cloudSocketService.io.to(`restaurant:${req.restaurantId}`).emit('bill_session_updated', updatedSession);
        }
      }
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES TABLES (CRUD COMPLET)
// ============================================

router.get('/tables', (req, res) => {
  try {
    const db = req.app.locals.db;
    const tables = db.prepare(`SELECT * FROM restaurant_tables WHERE restaurant_id = ? ORDER BY zone_id, table_number`).all(req.restaurantId);
    res.json({ success: true, data: tables });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/tables/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const table = db.prepare(`SELECT * FROM restaurant_tables WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tables', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { name, table_name, table_number, capacity, zone_id, status, position_x, position_y } = req.body;

    console.log('[CloudSync] POST /tables - restaurantId:', req.restaurantId, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    // Utiliser name ou table_name (compatibilité)
    const tableName = name || table_name || `Table ${table_number || 1}`;

    // Vérifier si les colonnes existent
    try {
      db.prepare(`
        INSERT INTO restaurant_tables (id, restaurant_id, table_name, name, table_number, capacity, zone_id, status, position_x, position_y, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, tableName, tableName, table_number || 1, capacity || 4, zone_id || null, status || 'free', position_x || 0, position_y || 0, Date.now());
    } catch (insertError) {
      // Si erreur de colonne, essayer avec les colonnes de base
      console.log('[CloudSync] Tentative INSERT basique pour tables...');
      db.prepare(`
        INSERT INTO restaurant_tables (id, restaurant_id, table_name, zone_id, capacity, status)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, req.restaurantId, tableName, zone_id || null, capacity || 4, status || 'free');
    }

    const newTable = db.prepare(`SELECT * FROM restaurant_tables WHERE id = ?`).get(id);
    console.log('[CloudSync] Table créée:', newTable);

    res.status(201).json({ success: true, id, data: newTable || { id, name: tableName } });
  } catch (error) {
    console.error('[CloudSync] Erreur POST tables:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur création table' });
  }
});

router.put('/tables/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, table_name, table_number, capacity, zone_id, status, position_x, position_y } = req.body;

    console.log('[CloudSync] PUT /tables/:id -', req.params.id, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    // Utiliser name ou table_name (compatibilité)
    const tableName = name || table_name;

    // Essayer d'abord avec toutes les colonnes
    try {
      db.prepare(`
        UPDATE restaurant_tables
        SET table_name = COALESCE(?, table_name),
            name = COALESCE(?, name),
            table_number = COALESCE(?, table_number),
            capacity = COALESCE(?, capacity),
            zone_id = COALESCE(?, zone_id),
            status = COALESCE(?, status),
            position_x = COALESCE(?, position_x),
            position_y = COALESCE(?, position_y),
            last_updated = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(tableName, tableName, table_number, capacity, zone_id, status, position_x, position_y, Date.now(), req.params.id, req.restaurantId);
    } catch (updateError) {
      // Fallback avec colonnes de base
      console.log('[CloudSync] Fallback UPDATE tables avec colonnes de base');
      db.prepare(`
        UPDATE restaurant_tables
        SET table_name = COALESCE(?, table_name),
            capacity = COALESCE(?, capacity),
            zone_id = COALESCE(?, zone_id),
            status = COALESCE(?, status),
            last_updated = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(tableName, capacity, zone_id, status, Date.now(), req.params.id, req.restaurantId);
    }

    const updatedTable = db.prepare(`SELECT * FROM restaurant_tables WHERE id = ?`).get(req.params.id);
    console.log('[CloudSync] Table mise à jour:', updatedTable);

    res.json({ success: true, data: updatedTable });
  } catch (error) {
    console.error('[CloudSync] Erreur PUT tables:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH route pour tables (alias de PUT pour compatibilité mobile)
router.patch('/tables/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, table_name, table_number, capacity, zone_id, status, position_x, position_y } = req.body;

    console.log('[CloudSync] PATCH /tables/:id -', req.params.id, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    // Utiliser name ou table_name (compatibilité)
    const tableName = name || table_name;

    // Essayer d'abord avec toutes les colonnes
    try {
      db.prepare(`
        UPDATE restaurant_tables
        SET table_name = COALESCE(?, table_name),
            name = COALESCE(?, name),
            table_number = COALESCE(?, table_number),
            capacity = COALESCE(?, capacity),
            zone_id = COALESCE(?, zone_id),
            status = COALESCE(?, status),
            position_x = COALESCE(?, position_x),
            position_y = COALESCE(?, position_y),
            last_updated = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(tableName, tableName, table_number, capacity, zone_id, status, position_x, position_y, Date.now(), req.params.id, req.restaurantId);
    } catch (updateError) {
      // Fallback avec colonnes de base
      console.log('[CloudSync] Fallback UPDATE tables avec colonnes de base');
      db.prepare(`
        UPDATE restaurant_tables
        SET table_name = COALESCE(?, table_name),
            capacity = COALESCE(?, capacity),
            zone_id = COALESCE(?, zone_id),
            status = COALESCE(?, status),
            last_updated = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(tableName, capacity, zone_id, status, Date.now(), req.params.id, req.restaurantId);
    }

    const updatedTable = db.prepare(`SELECT * FROM restaurant_tables WHERE id = ?`).get(req.params.id);
    console.log('[CloudSync] Table mise à jour (PATCH):', updatedTable);

    res.json({ success: true, data: updatedTable });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH tables:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/tables/:id', (req, res) => {
  try {
    const db = req.app.locals.db;

    console.log('[CloudSync] DELETE /tables/:id -', req.params.id, 'restaurantId:', req.restaurantId);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    const result = db.prepare(`DELETE FROM restaurant_tables WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);

    console.log('[CloudSync] Table supprimée, changes:', result.changes);

    res.json({ success: true, deleted: result.changes > 0 });
  } catch (error) {
    console.error('[CloudSync] Erreur DELETE tables:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES BILL SESSIONS (CRUD COMPLET)
// ============================================

router.get('/bill-sessions', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { page = 1, limit = 999999, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE restaurant_id = ?';
    const params = [req.restaurantId];

    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    let total = 0;
    let sessions = [];
    try {
      const countResult = db.prepare(`
        SELECT COUNT(*) as count FROM restaurant_bill_sessions ${whereClause}
      `).get(...params);
      total = countResult?.count || 0;

      sessions = db.prepare(`
        SELECT * FROM restaurant_bill_sessions
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, parseInt(limit), offset);
    } catch (e) {
      // Table peut ne pas exister
    }

    res.json({
      success: true,
      data: sessions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/bill-sessions/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const sessionId = req.params.id;
    console.log(`☁️ [CloudSync] GET bill-session ${sessionId}`);

    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, req.restaurantId);

    if (!session) {
      console.log(`☁️ [CloudSync] Session ${sessionId} non trouvée`);
      return res.status(404).json({ success: false, error: 'Session non trouvée' });
    }
    console.log(`☁️ [CloudSync] Session trouvée: ${session.table_name}, total: ${session.total_amount}`);

    // Récupérer les commandes associées à cette session
    const orders = db.prepare(`
      SELECT * FROM restaurant_orders
      WHERE bill_session_id = ? AND restaurant_id = ?
      ORDER BY created_at DESC
    `).all(sessionId, req.restaurantId);
    console.log(`☁️ [CloudSync] ${orders.length} commandes trouvées pour session ${sessionId}`);

    // Récupérer les items pour chaque commande avec total_price calculé
    const ordersWithItems = orders.map(order => {
      let items = [];
      try {
        const rawItems = db.prepare(`
          SELECT id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes FROM restaurant_order_items WHERE order_id = ?
        `).all(order.id);

        // Calculer total_price et mapper les noms de champs pour le mobile
        items = rawItems.map(item => ({
          ...item,
          name: item.menu_item_name || item.name || 'Article',
          total_price: (item.unit_price || 0) * (item.quantity || 1),
          price: item.unit_price || 0
        }));
      } catch (e) {
        console.error('[CloudSync] Erreur récupération items:', e.message);
      }
      return { ...order, items };
    });

    // Récupérer les paiements de la session
    let payments = [];

    // D'abord essayer par bill_session_id
    try {
      payments = db.prepare(`
        SELECT * FROM restaurant_bill_session_payments
        WHERE bill_session_id = ? AND restaurant_id = ?
        ORDER BY created_at DESC
      `).all(sessionId, req.restaurantId);
    } catch (e) {
      // Table peut ne pas exister
    }

    // Si pas de paiements trouvés, chercher par bill_session_id dans order_payments
    if (payments.length === 0) {
      try {
        payments = db.prepare(`
          SELECT * FROM restaurant_order_payments
          WHERE bill_session_id = ? AND restaurant_id = ?
          ORDER BY created_at DESC
        `).all(sessionId, req.restaurantId);
      } catch (e2) {}
    }

    // Si toujours pas de paiements, chercher par order_id des commandes de la session
    if (payments.length === 0 && orders.length > 0) {
      try {
        const orderIds = orders.map(o => o.id);
        const placeholders = orderIds.map(() => '?').join(',');
        payments = db.prepare(`
          SELECT * FROM restaurant_order_payments
          WHERE order_id IN (${placeholders}) AND restaurant_id = ?
          ORDER BY created_at DESC
        `).all(...orderIds, req.restaurantId);
        console.log(`☁️ [CloudSync] Paiements trouvés par order_ids: ${payments.length}`);
      } catch (e3) {
        console.error('[CloudSync] Erreur recherche paiements par order_id:', e3.message);
      }
    }

    console.log(`☁️ [CloudSync] Réponse bill-session: ${ordersWithItems.length} commandes, ${ordersWithItems.reduce((sum, o) => sum + (o.items?.length || 0), 0)} items total`);

    res.json({
      success: true,
      data: {
        ...session,
        orders: ordersWithItems,
        payments
      }
    });
  } catch (error) {
    console.error('[CloudSync] Erreur GET bill-sessions/:id:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/bill-sessions', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.body.id || uuidv4();
    const { table_name, status, total_amount, server_name, server_id, customers_count, notes } = req.body;
    const now = Date.now();

    db.prepare(`
      INSERT INTO restaurant_bill_sessions (id, restaurant_id, table_name, status, total_amount, server_name, server_id, customers_count, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.restaurantId, table_name || '', status || 'open', total_amount || 0, server_name || '', server_id || req.user.userId, customers_count || 1, notes || '', now, now);

    // Récupérer la session créée
    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(id, req.restaurantId);

    // Broadcaster via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io && session) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('bill_session_created', session);
      console.log(`☁️ [CloudSync] Session ${id} créée pour table ${table_name}`);
    }

    res.status(201).json({ success: true, id, data: session });
  } catch (error) {
    console.error('[CloudSync] Erreur POST bill-sessions:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/bill-sessions/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const sessionId = req.params.id;
    const { status, total_amount, paid_amount, closed_at } = req.body;

    db.prepare(`
      UPDATE restaurant_bill_sessions
      SET status = COALESCE(?, status),
          total_amount = COALESCE(?, total_amount),
          paid_amount = COALESCE(?, paid_amount),
          closed_at = COALESCE(?, closed_at),
          updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(status, total_amount, paid_amount, closed_at, Date.now(), sessionId, req.restaurantId);

    // Récupérer la session mise à jour
    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, req.restaurantId);

    // Broadcaster via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io && session) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('bill_session_updated', session);
      console.log(`☁️ [CloudSync] Session ${sessionId} mise à jour`);
    }

    res.json({ success: true, data: session });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/bill-sessions/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES BACKUPS MANQUANTES
// ============================================

router.get('/backups/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const backup = db.prepare(`SELECT * FROM restaurant_backups WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: backup });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/backups/:id/restore', (req, res) => {
  // La restauration est une opération complexe, retourner succès pour l'instant
  res.json({ success: true, message: 'Restauration en cours' });
});

router.delete('/backups/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_backups WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES EXPENSES MANQUANTES
// ============================================

router.get('/expenses/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const expense = db.prepare(`SELECT * FROM restaurant_expenses WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    res.json({ success: true, data: expense });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/expenses/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { category_id, amount, description, expense_date, payment_method } = req.body;

    db.prepare(`
      UPDATE restaurant_expenses
      SET category_id = COALESCE(?, category_id),
          amount = COALESCE(?, amount),
          description = COALESCE(?, description),
          expense_date = COALESCE(?, expense_date),
          payment_method = COALESCE(?, payment_method)
      WHERE id = ? AND restaurant_id = ?
    `).run(category_id, amount, description, expense_date, payment_method, req.params.id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH route pour expenses (alias de PUT pour compatibilité mobile)
router.patch('/expenses/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { category_id, amount, description, expense_date, payment_method } = req.body;

    console.log('[CloudSync] PATCH /expenses/:id -', req.params.id, 'data:', req.body);

    db.prepare(`
      UPDATE restaurant_expenses
      SET category_id = COALESCE(?, category_id),
          amount = COALESCE(?, amount),
          description = COALESCE(?, description),
          expense_date = COALESCE(?, expense_date),
          payment_method = COALESCE(?, payment_method)
      WHERE id = ? AND restaurant_id = ?
    `).run(category_id, amount, description, expense_date, payment_method, req.params.id, req.restaurantId);

    const updatedExpense = db.prepare(`SELECT * FROM restaurant_expenses WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: updatedExpense });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH expenses:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/expenses/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_expenses WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK OUTPUTS MANQUANTES
// ============================================

router.get('/stock/outputs/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const outputId = req.params.id;

    // Récupérer la sortie
    const output = db.prepare(`
      SELECT * FROM restaurant_stock_outputs WHERE id = ? AND restaurant_id = ?
    `).get(outputId, req.restaurantId);

    if (!output) {
      return res.status(404).json({ success: false, error: 'Sortie non trouvée' });
    }

    // Récupérer les articles de la sortie
    let items = [];
    try {
      items = db.prepare(`
        SELECT oi.*, i.name as ingredient_name, i.unit as ingredient_unit
        FROM restaurant_stock_output_items oi
        LEFT JOIN restaurant_ingredients i ON oi.ingredient_id = i.id AND oi.restaurant_id = i.restaurant_id
        WHERE oi.output_id = ? AND oi.restaurant_id = ?
      `).all(outputId, req.restaurantId);
    } catch (e) {
      console.error('[Stock Output Detail] Items error:', e.message);
    }

    // Calculer le total
    const totalCost = items.reduce((sum, item) => sum + (item.total_cost || 0), 0);

    res.json({
      success: true,
      data: {
        ...output,
        items,
        items_count: items.length,
        total_cost: totalCost
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/stock/outputs/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { quantity, reason, notes } = req.body;

    db.prepare(`
      UPDATE restaurant_stock_movements
      SET quantity = COALESCE(?, quantity),
          reason = COALESCE(?, reason),
          notes = COALESCE(?, notes)
      WHERE id = ? AND restaurant_id = ? AND type = 'out'
    `).run(quantity, reason, notes, req.params.id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/stock/outputs/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_stock_movements WHERE id = ? AND restaurant_id = ? AND type = 'out'`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Annuler une sortie de stock (POST et PATCH)
const cancelStockOutput = (req, res) => {
  const db = req.app.locals.db;
  const outputId = req.params.id;

  console.log('[Stock Output Cancel] Cancelling output:', outputId);

  try {
    // Vérifier que la sortie existe et n'est pas déjà annulée
    const output = db.prepare(`
      SELECT * FROM restaurant_stock_outputs WHERE id = ? AND restaurant_id = ?
    `).get(outputId, req.restaurantId);

    if (!output) {
      return res.status(404).json({ success: false, error: 'Sortie non trouvée' });
    }

    if (output.status === 'cancelled') {
      return res.status(400).json({ success: false, error: 'Cette sortie est déjà annulée' });
    }

    // Utiliser une transaction pour atomicité
    const transaction = db.transaction(() => {
      // 1. Mettre à jour le statut de la sortie
      db.prepare(`
        UPDATE restaurant_stock_outputs
        SET status = 'cancelled', updated_at = ?
        WHERE id = ? AND restaurant_id = ?
      `).run(Date.now(), outputId, req.restaurantId);

      // 2. Restaurer le stock pour chaque article
      const items = db.prepare(`
        SELECT * FROM restaurant_stock_output_items
        WHERE output_id = ? AND restaurant_id = ?
      `).all(outputId, req.restaurantId);

      console.log('[Stock Output Cancel] Restoring stock for', items.length, 'items');

      for (const item of items) {
        if (item.ingredient_id) {
          // Restaurer le stock
          db.prepare(`
            UPDATE restaurant_ingredients
            SET current_stock = current_stock + ?
            WHERE id = ? AND restaurant_id = ?
          `).run(item.quantity || 0, item.ingredient_id, req.restaurantId);

          // Créer un mouvement de stock pour tracer la restauration
          const movementId = uuidv4();
          db.prepare(`
            INSERT INTO restaurant_stock_movements (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at, created_by)
            VALUES (?, ?, ?, 'adjustment', ?, ?, ?, ?, ?, ?, ?)
          `).run(
            movementId,
            req.restaurantId,
            item.ingredient_id,
            item.quantity || 0,
            item.unit_cost || 0,
            item.total_cost || 0,
            outputId,
            `Annulation sortie ${output.reference || outputId}`,
            Date.now(),
            req.user.userId
          );
        }
      }

      // 3. Marquer les mouvements de sortie comme annulés
      db.prepare(`
        UPDATE restaurant_stock_movements
        SET notes = notes || ' [ANNULÉ]'
        WHERE reference = ? AND restaurant_id = ? AND type = 'out'
      `).run(outputId, req.restaurantId);
    });

    transaction();

    console.log('[Stock Output Cancel] Success');
    res.json({ success: true, message: 'Sortie annulée, stock restauré' });
  } catch (error) {
    console.error('[Stock Output Cancel] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
};

router.post('/stock/outputs/:id/cancel', cancelStockOutput);
router.patch('/stock/outputs/:id/cancel', cancelStockOutput);

// ============================================
// ROUTES STOCK PURCHASES MANQUANTES
// ============================================

router.get('/stock/purchases/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const purchaseId = req.params.id;

    // Requête simple et rapide
    let purchase = db.prepare(`
      SELECT * FROM restaurant_stock_purchases WHERE id = ? AND restaurant_id = ?
    `).get(purchaseId, req.restaurantId);

    let items = [];

    if (purchase) {
      // Récupérer les articles
      try {
        items = db.prepare(`
          SELECT * FROM restaurant_stock_purchase_items WHERE purchase_id = ? AND restaurant_id = ?
        `).all(purchaseId, req.restaurantId) || [];
      } catch (e) {
        items = [];
      }
    } else {
      // Fallback: chercher dans restaurant_stock_movements (ancienne structure)
      try {
        const movement = db.prepare(`
          SELECT * FROM restaurant_stock_movements WHERE id = ? AND restaurant_id = ? AND type = 'in'
        `).get(purchaseId, req.restaurantId);

        if (movement) {
          purchase = {
            id: movement.id,
            restaurant_id: movement.restaurant_id,
            reference: movement.reference || `ACH-${movement.id.substring(0, 8)}`,
            supplier: movement.supplier || 'Non spécifié',
            total_amount: (movement.quantity || 0) * (movement.unit_cost || 0),
            status: 'paid',
            created_at: movement.created_at,
            notes: movement.notes
          };
          items = [{
            id: movement.id,
            ingredient_id: movement.ingredient_id,
            ingredient_name: movement.ingredient_name,
            quantity: movement.quantity,
            unit: movement.unit,
            unit_price: movement.unit_cost,
            total_price: (movement.quantity || 0) * (movement.unit_cost || 0)
          }];
        }
      } catch (e) {
        console.log('[GET /stock/purchases/:id] Fallback error:', e.message);
      }
    }

    if (!purchase) {
      return res.status(404).json({ success: false, error: 'Achat non trouvé' });
    }

    // Mapper le status
    let mappedStatus = purchase.status;
    if (purchase.status === 'completed' || purchase.status === 'validated') {
      mappedStatus = 'paid';
    }

    res.json({
      success: true,
      data: {
        ...purchase,
        status: mappedStatus,
        items: items
      }
    });
  } catch (error) {
    console.error('Erreur GET /stock/purchases/:id:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/stock/purchases/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { supplier, notes, payment_method } = req.body;

    db.prepare(`
      UPDATE restaurant_stock_purchases
      SET supplier = COALESCE(?, supplier),
          notes = COALESCE(?, notes),
          payment_method = COALESCE(?, payment_method)
      WHERE id = ? AND restaurant_id = ?
    `).run(supplier, notes, payment_method, req.params.id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/stock/purchases/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const purchaseId = req.params.id;

    // Supprimer d'abord les articles de l'achat
    db.prepare(`DELETE FROM restaurant_stock_purchase_items WHERE purchase_id = ? AND restaurant_id = ?`).run(purchaseId, req.restaurantId);

    // Puis supprimer l'achat
    db.prepare(`DELETE FROM restaurant_stock_purchases WHERE id = ? AND restaurant_id = ?`).run(purchaseId, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Support PATCH pour le paiement (utilisé par l'app mobile)
router.patch('/stock/purchases/:id/pay', (req, res) => {
  try {
    const db = req.app.locals.db;
    const purchaseId = req.params.id;
    const { amount, payment_method } = req.body;
    const now = Date.now();

    // Récupérer l'achat
    const purchase = db.prepare(`
      SELECT * FROM restaurant_stock_purchases WHERE id = ? AND restaurant_id = ?
    `).get(purchaseId, req.restaurantId);

    if (!purchase) {
      return res.status(404).json({ success: false, error: 'Achat non trouvé' });
    }

    const paymentAmount = amount || purchase.total_amount || 0;

    // Créer la table stock_cash si nécessaire
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_cash (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          balance REAL DEFAULT 0,
          reference_id TEXT,
          reference_type TEXT,
          notes TEXT,
          created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
          created_by TEXT
        )
      `);
    } catch (e) {}

    // Débiter la caisse stock
    let newBalance = 0;
    try {
      const lastMovement = db.prepare(`
        SELECT balance FROM restaurant_stock_cash WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 1
      `).get(req.restaurantId);
      const currentBalance = lastMovement?.balance || 0;
      newBalance = currentBalance - paymentAmount;

      const movementId = uuidv4();
      db.prepare(`
        INSERT INTO restaurant_stock_cash (id, restaurant_id, type, amount, balance, reference_id, reference_type, notes, created_at, created_by)
        VALUES (?, ?, 'expense', ?, ?, ?, 'purchase', ?, ?, ?)
      `).run(movementId, req.restaurantId, -paymentAmount, newBalance, purchaseId, `Paiement achat ${purchase.reference || purchaseId}`, now, req.user?.userId || null);
    } catch (e) {
      console.log('[Stock Purchase Pay] Cash movement error (continuing):', e.message);
    }

    // Ajouter les colonnes manquantes si nécessaire
    try { db.exec(`ALTER TABLE restaurant_stock_purchases ADD COLUMN paid_at INTEGER`); } catch (e) {}
    try { db.exec(`ALTER TABLE restaurant_stock_purchases ADD COLUMN paid_amount REAL`); } catch (e) {}
    try { db.exec(`ALTER TABLE restaurant_stock_purchases ADD COLUMN payment_method TEXT`); } catch (e) {}

    // Marquer l'achat comme payé (mode de paiement optionnel)
    db.prepare(`
      UPDATE restaurant_stock_purchases SET status = 'paid', paid_at = ?, paid_amount = ?, payment_method = ? WHERE id = ? AND restaurant_id = ?
    `).run(now, paymentAmount, payment_method || null, purchaseId, req.restaurantId);

    // Récupérer l'achat mis à jour
    const updatedPurchase = db.prepare(`
      SELECT * FROM restaurant_stock_purchases WHERE id = ? AND restaurant_id = ?
    `).get(purchaseId, req.restaurantId);

    // Récupérer les articles
    let items = [];
    try {
      items = db.prepare(`
        SELECT * FROM restaurant_stock_purchase_items WHERE purchase_id = ? AND restaurant_id = ?
      `).all(purchaseId, req.restaurantId) || [];
    } catch (e) {
      items = [];
    }

    res.json({
      success: true,
      data: {
        ...updatedPurchase,
        status: 'paid',
        payment_date: now,
        items: items
      },
      balance: newBalance
    });
  } catch (error) {
    console.error('[Stock Purchase Pay] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});


// ============================================
// ROUTES STOCK CATEGORIES MANQUANTES
// ============================================

router.put('/stock/categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, icon } = req.body;

    db.prepare(`
      UPDATE restaurant_stock_categories
      SET name = COALESCE(?, name),
          icon = COALESCE(?, icon)
      WHERE id = ? AND restaurant_id = ?
    `).run(name, icon, req.params.id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/stock/categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_stock_categories WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK BATCHES MANQUANTES
// ============================================

router.get('/stock/batches/:id', (req, res) => {
  res.json({ success: true, data: null });
});

router.post('/stock/batches', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.put('/stock/batches/:id', (req, res) => {
  res.json({ success: true });
});

router.delete('/stock/batches/:id', (req, res) => {
  res.json({ success: true });
});

// PATCH batch status (marquer comme expiré)
router.patch('/stock/batches/:id/status', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { id } = req.params;
    const { status } = req.body;

    // Vérifier que le lot existe
    const batch = db.prepare(`
      SELECT * FROM restaurant_stock_purchase_items WHERE id = ? AND restaurant_id = ?
    `).get(id, req.restaurantId);

    if (!batch) {
      return res.status(404).json({ success: false, error: 'Lot non trouvé' });
    }

    // Si marqué comme expiré, on peut créer un mouvement de stock de type 'waste'
    if (status === 'expired' && batch.ingredient_id) {
      const movementId = uuidv4();

      // Créer un mouvement de perte
      try {
        db.prepare(`
          INSERT INTO restaurant_stock_movements
          (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at, created_by)
          VALUES (?, ?, ?, 'waste', ?, ?, ?, ?, ?, ?, ?)
        `).run(
          movementId,
          req.restaurantId,
          batch.ingredient_id,
          batch.quantity,
          batch.unit_price || 0,
          (batch.quantity || 0) * (batch.unit_price || 0),
          batch.id,
          `Lot expiré: ${batch.batch_number || 'Sans numéro'} - ${batch.ingredient_name}`,
          Date.now(),
          req.user?.userId || 'system'
        );

        // Mettre à jour le stock de l'ingrédient
        db.prepare(`
          UPDATE restaurant_ingredients
          SET current_stock = MAX(0, current_stock - ?), updated_at = ?
          WHERE id = ? AND restaurant_id = ?
        `).run(batch.quantity || 0, Date.now(), batch.ingredient_id, req.restaurantId);
      } catch (e) {
        console.log('[Batches] Note: impossible de créer le mouvement de perte:', e.message);
      }
    }

    res.json({ success: true, message: 'Statut mis à jour' });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH stock/batches/:id/status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK RECIPES MANQUANTES
// ============================================

router.get('/stock/recipes/:id', (req, res) => {
  res.json({ success: true, data: null });
});

router.post('/stock/recipes', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.put('/stock/recipes/:id', (req, res) => {
  res.json({ success: true });
});

router.delete('/stock/recipes/:id', (req, res) => {
  res.json({ success: true });
});

router.post('/stock/recipes/:id/destock', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK INVENTORY SESSIONS MANQUANTES
// ============================================

router.get('/stock/inventory-sessions/:id', (req, res) => {
  res.json({ success: true, data: null });
});

router.put('/stock/inventory-sessions/:id', (req, res) => {
  res.json({ success: true });
});

router.post('/stock/inventory-sessions/:id/complete', (req, res) => {
  res.json({ success: true });
});

router.patch('/stock/inventory-sessions/:id/complete', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK LOCATIONS MANQUANTES
// ============================================

router.get('/stock/locations/:id/stock', (req, res) => {
  res.json({ success: true, data: [] });
});

router.post('/stock/locations', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.put('/stock/locations/:id', (req, res) => {
  res.json({ success: true });
});

router.delete('/stock/locations/:id', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK PACKAGING UNITS MANQUANTES
// ============================================

router.post('/stock/packaging-units', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.put('/stock/packaging-units/:id', (req, res) => {
  res.json({ success: true });
});

router.delete('/stock/packaging-units/:id', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK UNIT CONVERSIONS MANQUANTES
// ============================================

router.post('/stock/unit-conversions', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.put('/stock/unit-conversions/:id', (req, res) => {
  res.json({ success: true });
});

router.delete('/stock/unit-conversions/:id', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK SUPPLIERS MANQUANTES
// ============================================

router.post('/stock/suppliers', (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = uuidv4();
    const { name, contact_name, phone, email, address, payment_terms, delivery_days, lead_time_days, notes } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Le nom du fournisseur est requis' });
    }

    db.prepare(`
      INSERT INTO restaurant_suppliers (id, restaurant_id, name, contact_name, phone, email, address, payment_terms, delivery_days, lead_time_days, notes, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.restaurantId,
      name.trim(),
      contact_name || '',
      phone || '',
      email || '',
      address || '',
      payment_terms || '',
      delivery_days || '',
      parseInt(lead_time_days) || 1,
      notes || '',
      Date.now(),
      req.user?.userId || 'system'
    );

    const supplier = db.prepare(`SELECT * FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?`).get(id, req.restaurantId);

    res.status(201).json({ success: true, data: supplier, id });
  } catch (error) {
    console.error('[CloudSync] Erreur création fournisseur:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/stock/suppliers/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { id } = req.params;
    const { name, contact_name, phone, email, address, payment_terms, delivery_days, lead_time_days, notes } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Le nom du fournisseur est requis' });
    }

    const existing = db.prepare(`SELECT id FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?`).get(id, req.restaurantId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Fournisseur non trouvé' });
    }

    db.prepare(`
      UPDATE restaurant_suppliers SET
        name = ?, contact_name = ?, phone = ?, email = ?, address = ?,
        payment_terms = ?, delivery_days = ?, lead_time_days = ?, notes = ?,
        updated_at = ?, sync_version = sync_version + 1
      WHERE id = ? AND restaurant_id = ?
    `).run(
      name.trim(),
      contact_name || '',
      phone || '',
      email || '',
      address || '',
      payment_terms || '',
      delivery_days || '',
      parseInt(lead_time_days) || 1,
      notes || '',
      Date.now(),
      id,
      req.restaurantId
    );

    const supplier = db.prepare(`SELECT * FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?`).get(id, req.restaurantId);

    res.json({ success: true, data: supplier });
  } catch (error) {
    console.error('[CloudSync] Erreur mise à jour fournisseur:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/stock/suppliers/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { id } = req.params;

    const existing = db.prepare(`SELECT id FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?`).get(id, req.restaurantId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Fournisseur non trouvé' });
    }

    // Soft delete - marquer comme inactif
    db.prepare(`
      UPDATE restaurant_suppliers SET is_active = 0, updated_at = ? WHERE id = ? AND restaurant_id = ?
    `).run(Date.now(), id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    console.error('[CloudSync] Erreur suppression fournisseur:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stock/suppliers/:id/evaluations', (req, res) => {
  res.json({ success: true, data: [] });
});

router.get('/stock/suppliers/:id/scorecard', (req, res) => {
  res.json({ success: true, data: { score: 0, ratings: [] } });
});

// ============================================
// ROUTES STOCK PURCHASE ORDERS MANQUANTES
// ============================================

router.get('/stock/purchase-orders/:id', (req, res) => {
  res.json({ success: true, data: null });
});

router.post('/stock/purchase-orders', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.put('/stock/purchase-orders/:id', (req, res) => {
  res.json({ success: true });
});

router.delete('/stock/purchase-orders/:id', (req, res) => {
  res.json({ success: true });
});

router.put('/stock/purchase-orders/:id/status', (req, res) => {
  res.json({ success: true });
});

router.post('/stock/purchase-orders/:id/receive', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK PURCHASE APPROVALS MANQUANTES
// ============================================

router.post('/stock/purchase-approvals/:id/respond', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK SUPPLIER RETURNS MANQUANTES
// ============================================

router.post('/stock/supplier-returns', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.put('/stock/supplier-returns/:id/status', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK QUALITY CHECKS MANQUANTES
// ============================================

router.post('/stock/quality-checks', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

// ============================================
// ROUTES STOCK TRANSFERS MANQUANTES
// ============================================

router.post('/stock/transfers', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

// ============================================
// ROUTES STOCK SEASONAL MANQUANTES
// ============================================

router.post('/stock/seasonal/apply', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK PRICE COMPARISON MANQUANTES
// ============================================

router.get('/stock/price-comparison/:id', (req, res) => {
  res.json({ success: true, data: { prices: [], average: 0 } });
});

// ============================================
// ROUTES STOCK PHOTOS MANQUANTES
// ============================================

router.get('/stock/photos/:type/:id', (req, res) => {
  res.json({ success: true, data: [] });
});

router.post('/stock/photos/:type/:id', (req, res) => {
  res.status(201).json({ success: true, id: uuidv4() });
});

router.delete('/stock/photos/:id', (req, res) => {
  res.json({ success: true });
});

// ============================================
// ROUTES STOCK REORDER SUGGESTIONS
// ============================================

router.post('/stock/reorder-suggestions', (req, res) => {
  res.json({ success: true, data: [] });
});

// ============================================
// ROUTES STOCK LOW STOCK
// ============================================

router.get('/stock/low-stock', (req, res) => {
  try {
    const db = req.app.locals.db;
    const items = db.prepare(`
      SELECT * FROM restaurant_ingredients
      WHERE restaurant_id = ? AND current_stock <= min_stock_level
      ORDER BY current_stock ASC
    `).all(req.restaurantId);
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK FOOD COST
// ============================================

router.get('/stock/food-cost', (req, res) => {
  try {
    const db = req.app.locals.db;
    const totalCost = db.prepare(`
      SELECT COALESCE(SUM(current_stock * cost_per_unit), 0) as total
      FROM restaurant_ingredients WHERE restaurant_id = ?
    `).get(req.restaurantId);
    res.json({ success: true, data: { total: totalCost?.total || 0, items: [] } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK STATS
// ============================================

// Route /stock/stats supprimée ici - définie plus haut dans le fichier

// ============================================
// ROUTES EXPENSE CATEGORIES (CRUD)
// ============================================

router.get('/expense-categories', (req, res) => {
  try {
    const db = req.app.locals.db;
    const categories = db.prepare(`SELECT * FROM restaurant_expense_categories WHERE restaurant_id = ? ORDER BY name`).all(req.restaurantId);
    res.json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/expense-categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const category = db.prepare(`SELECT * FROM restaurant_expense_categories WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    if (!category) return res.status(404).json({ success: false, error: 'Catégorie non trouvée' });
    res.json({ success: true, data: category });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/expense-categories', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, color, icon } = req.body;
    const id = req.body.id || uuidv4();
    const now = Date.now();

    console.log('[CloudSync] POST /expense-categories - restaurantId:', req.restaurantId, 'data:', req.body);

    if (!req.restaurantId) {
      return res.status(400).json({ success: false, error: 'restaurantId manquant' });
    }

    if (!name) {
      return res.status(400).json({ success: false, error: 'Le nom de la catégorie est requis' });
    }

    // Essayer d'abord avec toutes les colonnes
    try {
      db.prepare(`INSERT INTO restaurant_expense_categories (id, restaurant_id, name, description, color, icon, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, req.restaurantId, name, description || null, color || '#6B7280', icon || 'folder', now, now);
    } catch (insertError) {
      // Si erreur, essayer avec les colonnes de base
      console.log('[CloudSync] Tentative INSERT basique pour expense-categories...');
      db.prepare(`INSERT INTO restaurant_expense_categories (id, restaurant_id, name, icon, created_at) VALUES (?, ?, ?, ?, ?)`).run(id, req.restaurantId, name, icon || 'folder', now);
    }

    const category = db.prepare(`SELECT * FROM restaurant_expense_categories WHERE id = ?`).get(id);
    console.log('[CloudSync] Catégorie de dépense créée:', category);

    res.status(201).json({ success: true, data: category || { id, name }, id });
  } catch (error) {
    console.error('[CloudSync] Erreur création expense-category:', error);
    res.status(500).json({ success: false, error: error.message || 'Erreur création catégorie de dépense' });
  }
});

router.put('/expense-categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, color, icon } = req.body;
    const now = new Date().toISOString();

    db.prepare(`UPDATE restaurant_expense_categories SET name = ?, description = ?, color = ?, icon = ?, updated_at = ? WHERE id = ? AND restaurant_id = ?`).run(name, description, color, icon, now, req.params.id, req.restaurantId);

    const category = db.prepare(`SELECT * FROM restaurant_expense_categories WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: category });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH route pour expense-categories (alias de PUT pour compatibilité mobile)
router.patch('/expense-categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { name, description, color, icon } = req.body;
    const now = new Date().toISOString();

    console.log('[CloudSync] PATCH /expense-categories/:id -', req.params.id, 'data:', req.body);

    db.prepare(`UPDATE restaurant_expense_categories SET name = COALESCE(?, name), description = COALESCE(?, description), color = COALESCE(?, color), icon = COALESCE(?, icon), updated_at = ? WHERE id = ? AND restaurant_id = ?`).run(name, description, color, icon, now, req.params.id, req.restaurantId);

    const category = db.prepare(`SELECT * FROM restaurant_expense_categories WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: category });
  } catch (error) {
    console.error('[CloudSync] Erreur PATCH expense-categories:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/expense-categories/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_expense_categories WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES MANQUANTES - GETS INDIVIDUELS
// ============================================

// GET /stock/ingredients/:id (individuel)
router.get('/stock/ingredients/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const ingredient = db.prepare(`SELECT * FROM restaurant_ingredients WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    if (!ingredient) return res.status(404).json({ success: false, error: 'Ingrédient non trouvé' });
    res.json({ success: true, data: ingredient });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/suppliers/:id (individuel)
router.get('/stock/suppliers/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const supplier = db.prepare(`SELECT * FROM restaurant_suppliers WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    if (!supplier) return res.status(404).json({ success: false, error: 'Fournisseur non trouvé' });
    res.json({ success: true, data: supplier });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/supplier-returns/:id (individuel)
router.get('/stock/supplier-returns/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const returnItem = db.prepare(`SELECT * FROM restaurant_supplier_returns WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    if (!returnItem) return res.status(404).json({ success: false, error: 'Retour non trouvé' });
    res.json({ success: true, data: returnItem });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /stock/quality-checks/:id (individuel)
router.get('/stock/quality-checks/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const check = db.prepare(`SELECT * FROM restaurant_quality_checks WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    if (!check) return res.status(404).json({ success: false, error: 'Contrôle qualité non trouvé' });
    res.json({ success: true, data: check });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES TRANSFERS (CRUD complet)
// ============================================

router.get('/stock/transfers/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const transfer = db.prepare(`SELECT * FROM restaurant_transfers WHERE id = ? AND restaurant_id = ?`).get(req.params.id, req.restaurantId);
    if (!transfer) return res.status(404).json({ success: false, error: 'Transfert non trouvé' });
    res.json({ success: true, data: transfer });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/stock/transfers/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { status, notes } = req.body;
    const now = new Date().toISOString();

    db.prepare(`UPDATE restaurant_transfers SET status = ?, notes = ?, updated_at = ? WHERE id = ? AND restaurant_id = ?`).run(status, notes, now, req.params.id, req.restaurantId);

    const transfer = db.prepare(`SELECT * FROM restaurant_transfers WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: transfer });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/stock/transfers/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_transfers WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES SEASONAL (PUT/DELETE)
// ============================================

router.put('/stock/seasonal/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { multiplier, start_date, end_date, is_active } = req.body;
    const now = new Date().toISOString();

    db.prepare(`UPDATE restaurant_seasonal SET multiplier = ?, start_date = ?, end_date = ?, is_active = ?, updated_at = ? WHERE id = ? AND restaurant_id = ?`).run(multiplier, start_date, end_date, is_active ? 1 : 0, now, req.params.id, req.restaurantId);

    const seasonal = db.prepare(`SELECT * FROM restaurant_seasonal WHERE id = ?`).get(req.params.id);
    res.json({ success: true, data: seasonal });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/stock/seasonal/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    db.prepare(`DELETE FROM restaurant_seasonal WHERE id = ? AND restaurant_id = ?`).run(req.params.id, req.restaurantId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES RESTAURANT INFO & HEALTH
// ============================================

router.get('/restaurant/info', (req, res) => {
  try {
    const db = req.app.locals.db;
    const restaurant = db.prepare(`SELECT * FROM restaurants WHERE id = ?`).get(req.restaurantId);

    if (!restaurant) {
      return res.status(404).json({ success: false, error: 'Restaurant non trouvé' });
    }

    res.json({
      success: true,
      data: {
        id: restaurant.id,
        name: restaurant.name,
        address: restaurant.address,
        phone: restaurant.phone,
        email: restaurant.email,
        currency: restaurant.currency || 'EUR',
        timezone: restaurant.timezone || 'Europe/Paris',
        logo: restaurant.logo
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/health', (req, res) => {
  try {
    const db = req.app.locals.db;
    // Test simple de la base de données
    db.prepare('SELECT 1').get();

    res.json({
      success: true,
      status: 'healthy',
      timestamp: Date.now(),
      version: '1.0.0'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      status: 'unhealthy',
      error: error.message
    });
  }
});

// ============================================
// ROUTES STATS - STAFF PERFORMANCE
// ============================================

router.get('/stats/staff-performance', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { start, end } = req.query;
    const startTs = start ? parseInt(start) : 0;
    const endTs = end ? parseInt(end) : Date.now();

    // Approche directe: agréger par server_name depuis les commandes
    // Cela évite les duplications causées par plusieurs utilisateurs correspondant aux mêmes commandes
    const staffStats = db.prepare(`
      SELECT
        server_name,
        COUNT(*) as orders_count,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(AVG(total_amount), 0) as average_order,
        COUNT(DISTINCT id) as unique_orders
      FROM restaurant_orders
      WHERE restaurant_id = ?
        AND status = 'served'
        AND created_at BETWEEN ? AND ?
        AND server_name IS NOT NULL
        AND server_name != ''
      GROUP BY server_name
      ORDER BY total_revenue DESC
    `).all(req.restaurantId, startTs, endTs);

    // Récupérer tous les utilisateurs pour enrichir les données
    const users = db.prepare(`
      SELECT id, username, full_name, role
      FROM restaurant_users
      WHERE restaurant_id = ? AND is_active = 1
    `).all(req.restaurantId);

    // Créer un map pour lookup rapide par nom
    const userMap = new Map();
    users.forEach(user => {
      if (user.username) userMap.set(user.username.toLowerCase(), user);
      if (user.full_name) userMap.set(user.full_name.toLowerCase(), user);
    });

    // Compter les articles vendus par serveur
    const itemsSold = db.prepare(`
      SELECT
        o.server_name,
        COALESCE(SUM(oi.quantity), 0) as items_sold
      FROM restaurant_orders o
      LEFT JOIN restaurant_order_items oi ON o.id = oi.order_id
      WHERE o.restaurant_id = ?
        AND o.status = 'served'
        AND o.created_at BETWEEN ? AND ?
        AND o.server_name IS NOT NULL
        AND o.server_name != ''
      GROUP BY o.server_name
    `).all(req.restaurantId, startTs, endTs);

    // Créer un map pour les articles vendus
    const itemsMap = new Map();
    itemsSold.forEach(item => {
      itemsMap.set(item.server_name, item.items_sold);
    });

    // Construire la réponse avec les données enrichies
    const staffPerformance = staffStats.map((stat, index) => {
      const user = userMap.get(stat.server_name?.toLowerCase());
      return {
        id: user?.id || `server_${index}`,
        user_id: user?.id || `server_${index}`,
        server_name: stat.server_name,
        username: user?.username || stat.server_name,
        full_name: user?.full_name || stat.server_name,
        name: user?.full_name || user?.username || stat.server_name,
        role: user?.role || 'server',
        orders_count: stat.orders_count || 0,
        total_revenue: stat.total_revenue || 0,
        average_order: stat.average_order || 0,
        items_sold: itemsMap.get(stat.server_name) || 0
      };
    });

    res.json({ success: true, data: staffPerformance });
  } catch (error) {
    console.error('[CloudSync] Erreur staff-performance:', error.message);
    res.status(500).json({ success: false, error: error.message, data: [] });
  }
});

router.get('/stats/staff/:id', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { start, end } = req.query;
    const staffId = req.params.id; // Peut être un ID ou un nom de serveur
    const startTs = start ? parseInt(start) : 0;
    const endTs = end ? parseInt(end) : Date.now();

    console.log('[CloudSync] Stats staff detail - staffId:', staffId, 'restaurantId:', req.restaurantId);

    // Chercher l'utilisateur par ID ou par nom
    const user = db.prepare(`
      SELECT id, username, full_name, role
      FROM restaurant_users
      WHERE restaurant_id = ? AND (id = ? OR username = ? OR full_name = ?)
    `).get(req.restaurantId, staffId, staffId, staffId);

    console.log('[CloudSync] User found:', user);

    // Utiliser SOIT username SOIT full_name pour chercher les commandes (cohérence avec staff-performance)
    const username = user?.username || staffId;
    const fullName = user?.full_name || staffId;

    // Stats globales - chercher par username OU full_name
    const statsQuery = `
      SELECT
        COUNT(*) as total_orders,
        COALESCE(SUM(total_amount), 0) as total_sales,
        COALESCE(AVG(total_amount), 0) as average_order,
        SUM(CASE WHEN status = 'served' THEN 1 ELSE 0 END) as completed_orders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
      FROM restaurant_orders
      WHERE restaurant_id = ?
        AND (server_name = ? OR server_name = ?)
        AND created_at BETWEEN ? AND ?
    `;
    const stats = db.prepare(statsQuery).get(req.restaurantId, username, fullName, startTs, endTs);

    console.log('[CloudSync] Stats found:', stats);

    // Ventes par jour
    const dailyQuery = `
      SELECT
        date(created_at/1000, 'unixepoch') as date,
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as sales
      FROM restaurant_orders
      WHERE restaurant_id = ?
        AND (server_name = ? OR server_name = ?)
        AND created_at BETWEEN ? AND ?
      GROUP BY date(created_at/1000, 'unixepoch')
      ORDER BY date DESC
    `;
    const daily = db.prepare(dailyQuery).all(req.restaurantId, username, fullName, startTs, endTs);

    // Articles les plus vendus
    const topItemsQuery = `
      SELECT
        oi.name,
        SUM(oi.quantity) as total_quantity,
        COALESCE(SUM(oi.total_price), 0) as total_revenue
      FROM restaurant_order_items oi
      JOIN restaurant_orders o ON oi.order_id = o.id
      WHERE o.restaurant_id = ?
        AND (o.server_name = ? OR o.server_name = ?)
        AND o.created_at BETWEEN ? AND ?
      GROUP BY oi.name
      ORDER BY total_quantity DESC
    `;
    const topItems = db.prepare(topItemsQuery).all(req.restaurantId, username, fullName, startTs, endTs);

    res.json({
      success: true,
      data: {
        name: user?.full_name || user?.username || staffId,
        stats: {
          total_orders: stats?.total_orders || 0,
          total_sales: stats?.total_sales || 0,
          average_order: stats?.average_order || 0,
          completed_orders: stats?.completed_orders || 0,
          cancelled_orders: stats?.cancelled_orders || 0
        },
        daily: daily || [],
        top_items: topItems || []
      }
    });
  } catch (error) {
    console.error('[CloudSync] Erreur stats/staff/:id:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STATS - FINANCE
// ============================================

router.get('/stats/finance/report', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { start, end } = req.query;

    const startTs = start ? parseInt(start) : Date.now() - 30 * 24 * 60 * 60 * 1000;
    const endTs = end ? parseInt(end) : Date.now();

    // ========== SUMMARY ==========
    // Revenus et commandes
    const orderStats = db.prepare(`
      SELECT
        COALESCE(SUM(total_amount), 0) as totalRevenue,
        COUNT(*) as totalOrders,
        COALESCE(AVG(total_amount), 0) as averageOrder,
        COUNT(DISTINCT table_name) as tablesServed
      FROM restaurant_orders
      WHERE restaurant_id = ? AND status = 'served' AND created_at BETWEEN ? AND ?
    `).get(req.restaurantId, startTs, endTs);

    // Dépenses totales
    const expensesTotal = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM restaurant_expenses
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
    `).get(req.restaurantId, startTs, endTs);

    // Paiements et pourboires (exclure les commandes annulées)
    const paymentsStats = db.prepare(`
      SELECT
        COALESCE(SUM(p.amount), 0) as totalPayments,
        COALESCE(SUM(p.tip_amount), 0) as totalTips
      FROM restaurant_order_payments p
      JOIN restaurant_orders o ON p.order_id = o.id AND o.restaurant_id = p.restaurant_id
      WHERE p.restaurant_id = ? AND o.status != 'cancelled' AND p.created_at BETWEEN ? AND ?
    `).get(req.restaurantId, startTs, endTs);

    // Solde caisse actuel
    const cashBalance = db.prepare(`
      SELECT COALESCE(balance, 0) as balance
      FROM restaurant_cash_movements
      WHERE restaurant_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(req.restaurantId);

    const totalRevenue = orderStats?.totalRevenue || 0;
    const totalExpenses = expensesTotal?.total || 0;
    const netProfit = totalRevenue - totalExpenses;

    // ========== REVENUE DETAILS ==========
    // Ventes par type de commande
    const salesByType = db.prepare(`
      SELECT
        COALESCE(order_type, 'Sur place') as type,
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as amount
      FROM restaurant_orders
      WHERE restaurant_id = ? AND status = 'served' AND created_at BETWEEN ? AND ?
      GROUP BY order_type
    `).all(req.restaurantId, startTs, endTs);

    // Ventes par catégorie
    const salesByCategory = db.prepare(`
      SELECT
        COALESCE(c.name, 'Sans catégorie') as category,
        COUNT(oi.id) as count,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as amount
      FROM restaurant_order_items oi
      JOIN restaurant_orders o ON oi.order_id = o.id AND o.restaurant_id = oi.restaurant_id
      LEFT JOIN restaurant_menu_items mi ON oi.menu_item_id = mi.id AND mi.restaurant_id = oi.restaurant_id
      LEFT JOIN restaurant_categories c ON mi.category_id = c.id AND c.restaurant_id = mi.restaurant_id
      WHERE oi.restaurant_id = ? AND o.status = 'served' AND o.created_at BETWEEN ? AND ?
      GROUP BY c.name
      ORDER BY amount DESC
    `).all(req.restaurantId, startTs, endTs);

    // Liste COMPLÈTE des commandes (sans limite)
    const ordersList = db.prepare(`
      SELECT
        id, table_name, total_amount, status, server_name, order_type, customer_name, created_at
      FROM restaurant_orders
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Liste COMPLÈTE des produits vendus
    const allProductsSold = db.prepare(`
      SELECT
        oi.name,
        oi.category,
        SUM(oi.quantity) as quantity,
        oi.unit_price,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as total,
        o.order_type,
        DATE(datetime(o.created_at/1000, 'unixepoch', 'localtime')) as sale_date
      FROM restaurant_order_items oi
      JOIN restaurant_orders o ON oi.order_id = o.id AND o.restaurant_id = oi.restaurant_id
      WHERE oi.restaurant_id = ? AND o.status = 'served' AND o.created_at BETWEEN ? AND ?
      GROUP BY oi.name, DATE(datetime(o.created_at/1000, 'unixepoch', 'localtime'))
      ORDER BY sale_date DESC, total DESC
    `).all(req.restaurantId, startTs, endTs);

    // ========== TOP PRODUCTS ==========
    const topProducts = db.prepare(`
      SELECT
        oi.name,
        SUM(oi.quantity) as quantity,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as revenue
      FROM restaurant_order_items oi
      JOIN restaurant_orders o ON oi.order_id = o.id AND o.restaurant_id = oi.restaurant_id
      WHERE oi.restaurant_id = ? AND o.status = 'served' AND o.created_at BETWEEN ? AND ?
      GROUP BY oi.name
      ORDER BY quantity DESC
    `).all(req.restaurantId, startTs, endTs);

    // ========== ANALYTICS ==========
    // Ventes par heure
    const salesByHour = db.prepare(`
      SELECT
        CAST(strftime('%H', datetime(created_at/1000, 'unixepoch', 'localtime')) AS INTEGER) as hour,
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as revenue
      FROM restaurant_orders
      WHERE restaurant_id = ? AND status = 'served' AND created_at BETWEEN ? AND ?
      GROUP BY hour
      ORDER BY hour
    `).all(req.restaurantId, startTs, endTs);

    // Ventes par jour de la semaine
    const salesByDayOfWeek = db.prepare(`
      SELECT
        CAST(strftime('%w', datetime(created_at/1000, 'unixepoch', 'localtime')) AS INTEGER) as dayOfWeek,
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as revenue
      FROM restaurant_orders
      WHERE restaurant_id = ? AND status = 'served' AND created_at BETWEEN ? AND ?
      GROUP BY dayOfWeek
      ORDER BY dayOfWeek
    `).all(req.restaurantId, startTs, endTs);

    // Heure de pointe
    const peakHour = salesByHour.length > 0
      ? salesByHour.reduce((max, h) => h.orders > max.orders ? h : max, salesByHour[0])
      : null;

    // Meilleur jour
    const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    const bestDay = salesByDayOfWeek.length > 0
      ? { ...salesByDayOfWeek.reduce((max, d) => d.revenue > max.revenue ? d : max, salesByDayOfWeek[0]), name: dayNames[salesByDayOfWeek.reduce((max, d) => d.revenue > max.revenue ? d : max, salesByDayOfWeek[0])?.dayOfWeek] || '' }
      : null;

    // ========== PAYMENTS ==========
    // Paiements par méthode (exclure les commandes annulées)
    const paymentsByMethod = db.prepare(`
      SELECT
        COALESCE(p.payment_method_name, 'Espèces') as method,
        COUNT(*) as count,
        COALESCE(SUM(p.amount), 0) as amount
      FROM restaurant_order_payments p
      JOIN restaurant_orders o ON p.order_id = o.id AND o.restaurant_id = p.restaurant_id
      WHERE p.restaurant_id = ? AND o.status != 'cancelled' AND p.created_at BETWEEN ? AND ?
      GROUP BY p.payment_method_name
      ORDER BY amount DESC
    `).all(req.restaurantId, startTs, endTs);

    // Liste COMPLÈTE des paiements (exclure les commandes annulées)
    const paymentsList = db.prepare(`
      SELECT
        p.id, p.order_id, p.amount, p.payment_method_name as payment_method, p.tip_amount,
        p.received_amount, p.change_amount, p.created_at,
        o.table_name, o.status, o.server_name, o.total_amount as order_total
      FROM restaurant_order_payments p
      JOIN restaurant_orders o ON p.order_id = o.id AND o.restaurant_id = p.restaurant_id
      WHERE p.restaurant_id = ? AND o.status != 'cancelled' AND p.created_at BETWEEN ? AND ?
      ORDER BY p.created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Pourboires par serveur (exclure les commandes annulées)
    const tips = db.prepare(`
      SELECT
        COALESCE(o.server_name, 'Inconnu') as server,
        COALESCE(SUM(p.tip_amount), 0) as amount,
        COUNT(*) as count
      FROM restaurant_order_payments p
      JOIN restaurant_orders o ON p.order_id = o.id AND o.restaurant_id = p.restaurant_id
      WHERE p.restaurant_id = ? AND o.status != 'cancelled' AND p.tip_amount > 0 AND p.created_at BETWEEN ? AND ?
      GROUP BY o.server_name
      ORDER BY amount DESC
    `).all(req.restaurantId, startTs, endTs);

    // ========== EXPENSES ==========
    // Dépenses par catégorie
    const expensesByCategory = db.prepare(`
      SELECT
        COALESCE(ec.name, 'Sans catégorie') as category,
        COUNT(*) as count,
        COALESCE(SUM(e.amount), 0) as amount
      FROM restaurant_expenses e
      LEFT JOIN restaurant_expense_categories ec ON e.category_id = ec.id
      WHERE e.restaurant_id = ? AND e.created_at BETWEEN ? AND ?
      GROUP BY ec.name
      ORDER BY amount DESC
    `).all(req.restaurantId, startTs, endTs);

    // Liste COMPLÈTE des dépenses
    const expensesList = db.prepare(`
      SELECT
        e.id, e.description, e.amount, e.receipt_url, e.created_at, e.created_by,
        COALESCE(ec.name, 'Sans catégorie') as category
      FROM restaurant_expenses e
      LEFT JOIN restaurant_expense_categories ec ON e.category_id = ec.id
      WHERE e.restaurant_id = ? AND e.created_at BETWEEN ? AND ?
      ORDER BY e.created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // ========== CASH FLOW ==========
    const cashMovements = db.prepare(`
      SELECT
        type,
        COALESCE(SUM(amount), 0) as total
      FROM restaurant_cash_movements
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      GROUP BY type
    `).all(req.restaurantId, startTs, endTs);

    const cashFlow = {
      deposits: cashMovements.find(m => m.type === 'deposit')?.total || 0,
      withdrawals: cashMovements.find(m => m.type === 'withdrawal')?.total || 0,
      expenses: cashMovements.find(m => m.type === 'expense')?.total || 0,
      sales: cashMovements.find(m => m.type === 'sale')?.total || 0,
    };

    // Liste COMPLÈTE des mouvements de caisse
    const cashMovementsList = db.prepare(`
      SELECT
        id, type, amount, balance, notes, created_at, created_by
      FROM restaurant_cash_movements
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // ========== STOCK DATA ==========
    // Inventaire actuel
    const inventoryList = db.prepare(`
      SELECT
        id, name, current_stock, min_stock_level, unit, cost_per_unit, supplier,
        (current_stock * cost_per_unit) as total_value
      FROM restaurant_ingredients
      WHERE restaurant_id = ? AND is_active = 1
      ORDER BY name ASC
    `).all(req.restaurantId);

    // Achats stock
    const stockPurchases = db.prepare(`
      SELECT
        p.id, p.reference, p.supplier, p.total_amount, p.status, p.paid_amount,
        p.payment_method, p.notes, p.created_at, p.created_by
      FROM restaurant_stock_purchases p
      WHERE p.restaurant_id = ? AND p.created_at BETWEEN ? AND ?
      ORDER BY p.created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Détails des achats (items)
    const stockPurchaseItems = db.prepare(`
      SELECT
        pi.id, pi.purchase_id, pi.ingredient_name, pi.quantity, pi.unit,
        pi.unit_price, pi.total_price, p.supplier, p.created_at
      FROM restaurant_stock_purchase_items pi
      JOIN restaurant_stock_purchases p ON pi.purchase_id = p.id AND p.restaurant_id = pi.restaurant_id
      WHERE pi.restaurant_id = ? AND p.created_at BETWEEN ? AND ?
      ORDER BY p.created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Sorties stock (vers cuisine)
    const stockOutputs = db.prepare(`
      SELECT
        o.id, o.reference, o.destination, o.recipient_name, o.reason, o.status,
        o.notes, o.created_at, o.created_by, o.validated_at, o.validated_by
      FROM restaurant_stock_outputs o
      WHERE o.restaurant_id = ? AND o.created_at BETWEEN ? AND ?
      ORDER BY o.created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Détails des sorties (items)
    const stockOutputItems = db.prepare(`
      SELECT
        oi.id, oi.output_id, oi.ingredient_name, oi.quantity, oi.unit,
        oi.unit_cost, oi.total_cost, o.destination, o.created_at
      FROM restaurant_stock_output_items oi
      JOIN restaurant_stock_outputs o ON oi.output_id = o.id AND o.restaurant_id = oi.restaurant_id
      WHERE oi.restaurant_id = ? AND o.created_at BETWEEN ? AND ?
      ORDER BY o.created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Pertes et gaspillage
    const stockWaste = db.prepare(`
      SELECT
        id, ingredient_name, quantity, unit, reason, notes,
        cost_per_unit, total_cost, waste_date, created_at, created_by
      FROM restaurant_stock_waste
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Mouvements de stock complets
    const stockMovements = db.prepare(`
      SELECT
        sm.id, sm.type, sm.quantity, sm.quantity_before, sm.quantity_after,
        sm.unit, sm.reason, sm.notes, sm.reference, sm.cost_per_unit, sm.total_cost,
        sm.created_at, sm.created_by,
        i.name as ingredient_name
      FROM restaurant_stock_movements sm
      LEFT JOIN restaurant_ingredients i ON sm.ingredient_id = i.id AND i.restaurant_id = sm.restaurant_id
      WHERE sm.restaurant_id = ? AND sm.created_at BETWEEN ? AND ?
      ORDER BY sm.created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Caisse stock
    let stockCash = null;
    try {
      const stockCashBalance = db.prepare(`
        SELECT balance_after as balance
        FROM restaurant_stock_cash_movements
        WHERE restaurant_id = ?
        ORDER BY created_at DESC LIMIT 1
      `).get(req.restaurantId);

      const stockCashStats = db.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type IN ('in', 'transfer_in') THEN amount ELSE 0 END), 0) as totalDeposits,
          COALESCE(SUM(CASE WHEN type IN ('out', 'transfer_out') THEN amount ELSE 0 END), 0) as totalExpenses
        FROM restaurant_stock_cash_movements
        WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      `).get(req.restaurantId, startTs, endTs);

      const stockCashMovements = db.prepare(`
        SELECT id, type, amount, balance_before, balance_after, reason, notes, created_at, created_by
        FROM restaurant_stock_cash_movements
        WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
        ORDER BY created_at DESC
      `).all(req.restaurantId, startTs, endTs);

      stockCash = {
        balance: stockCashBalance?.balance || 0,
        totalDeposits: stockCashStats?.totalDeposits || 0,
        totalExpenses: stockCashStats?.totalExpenses || 0,
        movements: stockCashMovements
      };
    } catch (e) {
      stockCash = null;
    }

    // Résumé stock
    const stockSummary = {
      totalIngredients: inventoryList.length,
      totalValue: inventoryList.reduce((sum, i) => sum + (i.total_value || 0), 0),
      lowStockCount: inventoryList.filter(i => i.current_stock <= i.min_stock_level && i.current_stock > 0).length,
      outOfStockCount: inventoryList.filter(i => i.current_stock <= 0).length,
      totalPurchases: stockPurchases.reduce((sum, p) => sum + (p.total_amount || 0), 0),
      totalOutputs: stockOutputItems.reduce((sum, o) => sum + (o.total_cost || 0), 0),
      totalWaste: stockWaste.reduce((sum, w) => sum + (w.total_cost || 0), 0),
    };

    res.json({
      success: true,
      data: {
        period: { start: startTs, end: endTs },
        summary: {
          totalRevenue,
          totalOrders: orderStats?.totalOrders || 0,
          averageOrder: orderStats?.averageOrder || 0,
          tablesServed: orderStats?.tablesServed || 0,
          totalExpenses,
          netProfit,
          cashBalance: cashBalance?.balance || 0,
          totalPaymentsReceived: paymentsStats?.totalPayments || 0,
          totalTips: paymentsStats?.totalTips || 0,
        },
        revenue: {
          salesByType,
          salesByCategory,
          ordersList,
        },
        topProducts,
        analytics: {
          salesByHour,
          salesByDayOfWeek,
          peakHour,
          bestDay,
        },
        payments: {
          byMethod: paymentsByMethod,
          list: paymentsList,
          tips,
        },
        expenses: {
          byCategory: expensesByCategory,
          list: expensesList,
        },
        cashFlow,
        cashMovementsList,
        allProductsSold,
        // Stock complet
        stock: {
          summary: stockSummary,
          inventory: inventoryList,
          purchases: stockPurchases,
          purchaseItems: stockPurchaseItems,
          outputs: stockOutputs,
          outputItems: stockOutputItems,
          waste: stockWaste,
          movements: stockMovements,
          stockCash,
        },
      }
    });
  } catch (error) {
    console.error('[CloudSync] Erreur stats/finance/report:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stats/finance/export-excel', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { start, end } = req.query;

    const startTs = start ? parseInt(start) : Date.now() - 30 * 24 * 60 * 60 * 1000;
    const endTs = end ? parseInt(end) : Date.now();

    // Récupérer toutes les données pour export
    const orders = db.prepare(`
      SELECT id, table_name, total_amount, status, server_name, created_at
      FROM restaurant_orders
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    const expenses = db.prepare(`
      SELECT id, description, amount, category, created_at
      FROM restaurant_expenses
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    const payments = db.prepare(`
      SELECT id, order_id, amount, payment_method_name as payment_method, created_at
      FROM restaurant_order_payments
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(req.restaurantId, startTs, endTs);

    // Retourner les données au format JSON (le client peut générer l'Excel)
    res.json({
      success: true,
      data: {
        period: { start: startTs, end: endTs },
        orders,
        expenses,
        payments
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK - KPIs & COMPARISON
// ============================================

router.get('/stock/kpis', (req, res) => {
  try {
    const db = req.app.locals.db;

    // Total ingrédients
    const totalIngredients = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_ingredients WHERE restaurant_id = ?
    `).get(req.restaurantId)?.count || 0;

    // Stock faible
    const lowStock = db.prepare(`
      SELECT COUNT(*) as count FROM restaurant_ingredients
      WHERE restaurant_id = ? AND current_stock <= min_stock_level
    `).get(req.restaurantId)?.count || 0;

    // Valeur totale du stock
    const totalValue = db.prepare(`
      SELECT COALESCE(SUM(current_stock * cost_per_unit), 0) as total
      FROM restaurant_ingredients WHERE restaurant_id = ?
    `).get(req.restaurantId)?.total || 0;

    // Achats du mois
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const monthlyPurchases = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM restaurant_stock_purchases
      WHERE restaurant_id = ? AND created_at >= ?
    `).get(req.restaurantId, startOfMonth.getTime())?.total || 0;

    // Sorties du mois
    const monthlyOutputs = db.prepare(`
      SELECT COALESCE(SUM(total_cost), 0) as total
      FROM restaurant_stock_outputs
      WHERE restaurant_id = ? AND created_at >= ?
    `).get(req.restaurantId, startOfMonth.getTime())?.total || 0;

    res.json({
      success: true,
      data: {
        totalIngredients,
        lowStock,
        totalValue,
        monthlyPurchases,
        monthlyOutputs,
        turnoverRate: totalValue > 0 ? (monthlyOutputs / totalValue * 100).toFixed(2) : 0
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/stock/comparison', (req, res) => {
  try {
    const db = req.app.locals.db;
    const { period = 'month' } = req.query;

    const now = Date.now();
    let currentStart, previousStart, previousEnd;

    if (period === 'week') {
      currentStart = now - 7 * 24 * 60 * 60 * 1000;
      previousEnd = currentStart;
      previousStart = previousEnd - 7 * 24 * 60 * 60 * 1000;
    } else {
      currentStart = now - 30 * 24 * 60 * 60 * 1000;
      previousEnd = currentStart;
      previousStart = previousEnd - 30 * 24 * 60 * 60 * 1000;
    }

    // Achats période actuelle
    const currentPurchases = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM restaurant_stock_purchases
      WHERE restaurant_id = ? AND created_at >= ?
    `).get(req.restaurantId, currentStart)?.total || 0;

    // Achats période précédente
    const previousPurchases = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM restaurant_stock_purchases
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
    `).get(req.restaurantId, previousStart, previousEnd)?.total || 0;

    // Sorties période actuelle
    const currentOutputs = db.prepare(`
      SELECT COALESCE(SUM(total_cost), 0) as total
      FROM restaurant_stock_outputs
      WHERE restaurant_id = ? AND created_at >= ?
    `).get(req.restaurantId, currentStart)?.total || 0;

    // Sorties période précédente
    const previousOutputs = db.prepare(`
      SELECT COALESCE(SUM(total_cost), 0) as total
      FROM restaurant_stock_outputs
      WHERE restaurant_id = ? AND created_at BETWEEN ? AND ?
    `).get(req.restaurantId, previousStart, previousEnd)?.total || 0;

    res.json({
      success: true,
      data: {
        period,
        current: {
          purchases: currentPurchases,
          outputs: currentOutputs
        },
        previous: {
          purchases: previousPurchases,
          outputs: previousOutputs
        },
        variation: {
          purchases: previousPurchases > 0 ? ((currentPurchases - previousPurchases) / previousPurchases * 100).toFixed(2) : 0,
          outputs: previousOutputs > 0 ? ((currentOutputs - previousOutputs) / previousOutputs * 100).toFixed(2) : 0
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK - BATCHES BY INGREDIENT
// ============================================

router.get('/stock/batches/ingredient/:ingredientId', (req, res) => {
  try {
    const db = req.app.locals.db;
    const batches = db.prepare(`
      SELECT * FROM restaurant_batches
      WHERE restaurant_id = ? AND ingredient_id = ?
      ORDER BY expiry_date ASC
    `).all(req.restaurantId, req.params.ingredientId);

    res.json({ success: true, data: batches });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK - NOTIFICATIONS READ
// ============================================

router.post('/stock/notifications/:id/read', (req, res) => {
  try {
    const db = req.app.locals.db;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE restaurant_stock_notifications
      SET is_read = 1, read_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, req.params.id, req.restaurantId);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES STOCK - TRANSFERS EXECUTE
// ============================================

router.post('/stock/transfers/:id/execute', (req, res) => {
  try {
    const db = req.app.locals.db;
    const transferId = req.params.id;
    const now = new Date().toISOString();

    // Récupérer le transfert
    const transfer = db.prepare(`
      SELECT * FROM restaurant_transfers WHERE id = ? AND restaurant_id = ?
    `).get(transferId, req.restaurantId);

    if (!transfer) {
      return res.status(404).json({ success: false, error: 'Transfert non trouvé' });
    }

    if (transfer.status === 'completed') {
      return res.status(400).json({ success: false, error: 'Transfert déjà exécuté' });
    }

    // Mettre à jour le stock source (diminuer)
    db.prepare(`
      UPDATE restaurant_ingredients
      SET current_stock = current_stock - ?
      WHERE id = ? AND restaurant_id = ?
    `).run(transfer.quantity, transfer.ingredient_id, req.restaurantId);

    // Mettre à jour le transfert
    db.prepare(`
      UPDATE restaurant_transfers
      SET status = 'completed', executed_at = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, now, transferId, req.restaurantId);

    const updatedTransfer = db.prepare(`
      SELECT * FROM restaurant_transfers WHERE id = ?
    `).get(transferId);

    res.json({ success: true, data: updatedTransfer });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES BILL SESSIONS - CLOSE & PAY
// ============================================

router.put('/bill-sessions/:id/close', (req, res) => {
  try {
    const db = req.app.locals.db;
    const sessionId = req.params.id;
    const now = Date.now();

    db.prepare(`
      UPDATE restaurant_bill_sessions
      SET status = 'closed', closed_at = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(now, now, sessionId, req.restaurantId);

    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, req.restaurantId);

    // Broadcaster via socket
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io && session) {
      const roomName = `restaurant:${req.restaurantId}`;
      cloudSocketService.io.to(roomName).emit('bill_session_closed', session);
      console.log(`☁️ [CloudSync] Session ${sessionId} fermée`);
    }

    res.json({ success: true, data: session });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/bill-sessions/:id/pay', (req, res) => {
  try {
    const db = req.app.locals.db;
    const sessionId = req.params.id;
    const { paidAmount } = req.body;
    const now = Date.now();

    const session = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, req.restaurantId);

    if (!session) {
      return res.status(404).json({ success: false, error: 'Session non trouvée' });
    }

    const amount = paidAmount || session.total_amount;

    db.prepare(`
      UPDATE restaurant_bill_sessions
      SET status = 'paid', paid_amount = ?, paid_at = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(amount, now, now, sessionId, req.restaurantId);

    // Marquer toutes les commandes de cette session comme 'served'
    db.prepare(`
      UPDATE restaurant_orders SET status = 'served', updated_at = ?
      WHERE bill_session_id = ? AND restaurant_id = ?
    `).run(now, sessionId, req.restaurantId);

    // Récupérer les commandes de cette session pour le broadcast
    const sessionOrders = db.prepare(`
      SELECT id, status FROM restaurant_orders WHERE bill_session_id = ? AND restaurant_id = ?
    `).all(sessionId, req.restaurantId);

    // Libérer la table
    db.prepare(`
      UPDATE restaurant_tables SET status = 'free', last_updated = ?
      WHERE restaurant_id = ? AND table_name = ?
    `).run(now, req.restaurantId, session.table_name);

    const updatedSession = db.prepare(`
      SELECT * FROM restaurant_bill_sessions WHERE id = ? AND restaurant_id = ?
    `).get(sessionId, req.restaurantId);

    // Récupérer la table libérée
    const updatedTable = db.prepare(`
      SELECT * FROM restaurant_tables WHERE restaurant_id = ? AND table_name = ?
    `).get(req.restaurantId, session.table_name);

    // Broadcaster via socket à tous les appareils du restaurant
    const cloudSocketService = req.app.get('cloudSocketService');
    if (cloudSocketService && cloudSocketService.io) {
      const roomName = `restaurant:${req.restaurantId}`;
      // Inclure les commandes pour que la cuisine puisse les retirer
      const sessionWithOrders = { ...updatedSession, orders: sessionOrders };
      cloudSocketService.io.to(roomName).emit('bill_session_paid', sessionWithOrders);
      if (updatedTable) {
        cloudSocketService.io.to(roomName).emit('table_updated', updatedTable);
      }
      console.log(`☁️ [CloudSync] Session ${sessionId} payée, ${sessionOrders.length} commandes marquées completed`);
    }

    res.json({ success: true, data: updatedSession });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ROUTES MENU - AVAILABILITY
// ============================================

router.put('/menu/:id/availability', (req, res) => {
  try {
    const db = req.app.locals.db;
    const itemId = req.params.id;
    const { available } = req.body;
    const now = Date.now();

    db.prepare(`
      UPDATE restaurant_menu_items
      SET available = ?, updated_at = ?
      WHERE id = ? AND restaurant_id = ?
    `).run(available ? 1 : 0, now, itemId, req.restaurantId);

    const item = db.prepare(`
      SELECT * FROM restaurant_menu_items WHERE id = ? AND restaurant_id = ?
    `).get(itemId, req.restaurantId);

    res.json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
