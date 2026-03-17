/**
 * Routes de synchronisation bidirectionnelle
 * Permet au serveur local du restaurant de pousser/tirer les données admin
 */

const express = require('express');
const router = express.Router();
const { getDatabase } = require('../services/database');
const { authenticateLicense } = require('../middleware/auth');

// Entités synchronisables et leurs tables miroir correspondantes
const ENTITY_TABLE_MAP = {
  // Données de configuration (lecture/écriture depuis portail)
  menu_item: 'restaurant_menu_items',
  category: 'restaurant_categories',
  user: 'restaurant_users',
  zone: 'restaurant_zones',
  table: 'restaurant_tables',
  payment_method: 'restaurant_payment_methods',
  expense_category: 'restaurant_expense_categories',
  expense: 'restaurant_expenses',
  ingredient: 'restaurant_ingredients',
  modifier_group: 'restaurant_modifier_groups',
  modifier: 'restaurant_modifiers',
  allergen: 'restaurant_allergens',
  settings: 'restaurant_settings',

  // Données opérationnelles (lecture seule depuis portail)
  order: 'restaurant_orders',
  order_item: 'restaurant_order_items',
  bill_session: 'restaurant_bill_sessions',
  order_payment: 'restaurant_order_payments',
  bill_session_payment: 'restaurant_bill_session_payments',
  reservation: 'restaurant_reservations',
  takeaway_order: 'restaurant_takeaway_orders',
  tip: 'restaurant_tips',
  alert: 'restaurant_alerts',
  connected_device: 'restaurant_connected_devices',

  // Logs et audit (lecture seule)
  audit_log: 'restaurant_audit_logs',
  cash_movement: 'restaurant_cash_movements',

  // Stock (lecture seule depuis portail)
  stock_purchase: 'restaurant_stock_purchases',
  stock_purchase_item: 'restaurant_stock_purchase_items',
  stock_output: 'restaurant_stock_outputs',
  stock_output_item: 'restaurant_stock_output_items'
};

/**
 * POST /api/sync/push
 * Le serveur local pousse ses changements vers le cloud
 */
router.post('/push', authenticateLicense, (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.license.restaurant_id;
    const { localVersion, changes } = req.body;

    if (!changes || !Array.isArray(changes)) {
      return res.status(400).json({ success: false, error: 'changes doit être un tableau' });
    }

    // Limite de taille pour éviter les DoS
    if (changes.length > 1000) {
      return res.status(400).json({
        success: false,
        error: `Trop de changements (${changes.length}). Maximum: 1000 par requête`
      });
    }

    // Valider le format des changements
    const validEntityTypes = Object.keys(ENTITY_TABLE_MAP);
    const validActions = ['create', 'update', 'delete'];

    for (const change of changes) {
      if (!change.entityType || !validEntityTypes.includes(change.entityType)) {
        return res.status(400).json({
          success: false,
          error: `Type d'entité invalide: ${change.entityType}`
        });
      }

      if (!change.action || !validActions.includes(change.action)) {
        return res.status(400).json({
          success: false,
          error: `Action invalide: ${change.action}. Valides: ${validActions.join(', ')}`
        });
      }

      if (!change.entityId && change.action !== 'create') {
        return res.status(400).json({
          success: false,
          error: 'entityId requis pour les actions update/delete'
        });
      }
    }

    // Assurer que sync_state existe pour ce restaurant
    const syncState = db.prepare('SELECT * FROM sync_state WHERE restaurant_id = ?').get(restaurantId);
    if (!syncState) {
      db.prepare('INSERT INTO sync_state (restaurant_id, last_local_version, last_cloud_version) VALUES (?, 0, 0)').run(restaurantId);
    }

    let applied = 0;
    let conflicts = 0;

    const applyChange = db.transaction(() => {
      for (const change of changes) {
        const { entityType, entityId, action, data, version } = change;
        const tableName = ENTITY_TABLE_MAP[entityType];

        if (!tableName) continue;

        // Vérifier si un changement cloud plus récent existe (conflit)
        const cloudChange = db.prepare(
          `SELECT id FROM sync_changelog WHERE restaurant_id = ? AND entity_type = ? AND entity_id = ? AND source = 'cloud' AND sync_version > ?`
        ).get(restaurantId, entityType, entityId, syncState ? syncState.last_local_version : 0);

        const isConflict = !!cloudChange;
        if (isConflict) conflicts++;

        // Appliquer le changement dans la table miroir
        if (entityType === 'settings') {
          applySettingsChange(db, restaurantId, action, data);
        } else {
          applyEntityChange(db, restaurantId, tableName, entityType, entityId, action, data);
        }

        // Logger dans sync_changelog
        db.prepare(
          `INSERT INTO sync_changelog (restaurant_id, entity_type, entity_id, action, data, source, sync_version, conflict, created_at)
           VALUES (?, ?, ?, ?, ?, 'local', ?, ?, ?)`
        ).run(restaurantId, entityType, entityId, action, JSON.stringify(data), version || 0, isConflict ? 1 : 0, Date.now());

        applied++;
      }

      // Mettre à jour le sync_state
      if (localVersion) {
        db.prepare('UPDATE sync_state SET last_local_version = ? WHERE restaurant_id = ?').run(localVersion, restaurantId);
      }
    });

    applyChange();

    // Mettre à jour last_sync sur la licence
    db.prepare('UPDATE licenses SET last_sync = ? WHERE id = ?').run(Date.now(), req.license.id);

    res.json({
      success: true,
      applied,
      conflicts,
      serverTimestamp: Date.now()
    });
  } catch (error) {
    console.error('Erreur sync push:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/sync/pull?since_version=N
 * Le serveur local récupère les changements cloud (écrits depuis le portail web)
 */
router.get('/pull', authenticateLicense, (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.license.restaurant_id;
    const sinceVersion = parseInt(req.query.since_version) || 0;

    const changes = db.prepare(
      `SELECT entity_type AS entityType, entity_id AS entityId, action, data, sync_version AS version
       FROM sync_changelog
       WHERE restaurant_id = ? AND source = 'cloud' AND sync_version > ?
       ORDER BY sync_version ASC`
    ).all(restaurantId, sinceVersion);

    // Parser le JSON data
    const parsedChanges = changes.map(c => ({
      ...c,
      data: c.data ? JSON.parse(c.data) : null
    }));

    // Obtenir la version cloud actuelle
    const syncState = db.prepare('SELECT last_cloud_version FROM sync_state WHERE restaurant_id = ?').get(restaurantId);

    res.json({
      success: true,
      cloudVersion: syncState ? syncState.last_cloud_version : 0,
      changes: parsedChanges,
      hasPendingChanges: parsedChanges.length > 0
    });
  } catch (error) {
    console.error('Erreur sync pull:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/sync/full
 * Sync complète : le serveur local envoie un snapshot complet de toutes ses données admin
 */
router.post('/full', authenticateLicense, (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.license.restaurant_id;
    const { snapshot } = req.body;

    if (!snapshot) {
      return res.status(400).json({ success: false, error: 'snapshot requis' });
    }

    // Validation du snapshot : doit être un objet
    if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) {
      return res.status(400).json({ success: false, error: 'snapshot doit être un objet' });
    }

    // Valider que toutes les clés du snapshot sont des entityTypes connus
    const validEntityTypes = Object.keys(ENTITY_TABLE_MAP);
    const unknownTypes = Object.keys(snapshot).filter(key => !validEntityTypes.includes(key));

    if (unknownTypes.length > 0) {
      console.warn(`Types d'entités inconnus ignorés: ${unknownTypes.join(', ')}`);
    }

    // Limite de taille pour éviter les DoS (max 10000 entités au total)
    let totalEntities = 0;
    for (const [entityType, entities] of Object.entries(snapshot)) {
      if (Array.isArray(entities)) {
        totalEntities += entities.length;
      }
    }

    if (totalEntities > 10000) {
      return res.status(400).json({
        success: false,
        error: `Trop d'entités dans le snapshot (${totalEntities}). Maximum: 10000`
      });
    }

    const applyFullSync = db.transaction(() => {
      // Pour chaque type d'entité dans le snapshot, remplacer tout dans la table miroir
      for (const [entityType, entities] of Object.entries(snapshot)) {
        const tableName = ENTITY_TABLE_MAP[entityType];
        if (!tableName) continue;

        if (entityType === 'settings') {
          // Settings est un objet unique, pas un tableau
          applySettingsChange(db, restaurantId, 'update', entities);
          continue;
        }

        if (!Array.isArray(entities)) continue;

        // Supprimer les anciennes données miroir
        db.prepare(`DELETE FROM ${tableName} WHERE restaurant_id = ?`).run(restaurantId);

        // Insérer les nouvelles données
        for (const entity of entities) {
          applyEntityChange(db, restaurantId, tableName, entityType, entity.id, 'create', entity);
        }
      }

      // Reset sync_state
      db.prepare(
        `INSERT OR REPLACE INTO sync_state (restaurant_id, last_local_version, last_cloud_version, last_full_sync)
         VALUES (?, 0, 0, ?)`
      ).run(restaurantId, Date.now());
    });

    applyFullSync();

    res.json({
      success: true,
      message: 'Sync complète effectuée',
      serverTimestamp: Date.now()
    });
  } catch (error) {
    console.error('Erreur sync full:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/sync/status
 * Retourne l'état de synchronisation pour le restaurant
 */
router.get('/status', authenticateLicense, (req, res) => {
  try {
    const db = getDatabase();
    const restaurantId = req.license.restaurant_id;

    const syncState = db.prepare('SELECT * FROM sync_state WHERE restaurant_id = ?').get(restaurantId);

    const pendingCloudChanges = db.prepare(
      `SELECT COUNT(*) as count FROM sync_changelog
       WHERE restaurant_id = ? AND source = 'cloud' AND applied_to_local = 0`
    ).get(restaurantId);

    res.json({
      success: true,
      syncState: syncState || { last_local_version: 0, last_cloud_version: 0, last_full_sync: null },
      pendingCloudChanges: pendingCloudChanges.count,
      hasPendingChanges: pendingCloudChanges.count > 0
    });
  } catch (error) {
    console.error('Erreur sync status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Fonctions utilitaires ---

// Cache des colonnes valides par table (évite les requêtes PRAGMA répétées)
const tableColumnsCache = new Map();

/**
 * Récupère les colonnes valides d'une table (avec cache)
 * Protège contre l'injection SQL en validant les noms de colonnes
 */
function getValidColumns(db, tableName) {
  // Vérifier le cache d'abord
  if (tableColumnsCache.has(tableName)) {
    return tableColumnsCache.get(tableName);
  }

  // Récupérer les colonnes depuis la base de données
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all().map(c => c.name);

  // Mettre en cache
  tableColumnsCache.set(tableName, new Set(columns));

  return tableColumnsCache.get(tableName);
}

/**
 * Valide qu'un nom de colonne est sûr (existe dans la table)
 * Regex supplémentaire pour une protection en profondeur
 */
function isValidColumnName(columnName, validColumns) {
  // Vérifier que la colonne existe dans la table
  if (!validColumns.has(columnName)) {
    return false;
  }

  // Protection supplémentaire : regex pour noms de colonnes valides uniquement
  // Autorise uniquement lettres, chiffres et underscores
  const safeColumnRegex = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
  return safeColumnRegex.test(columnName);
}

/**
 * Applique un changement d'entité de manière sécurisée
 * Protégé contre l'injection SQL via validation des colonnes
 */
function applyEntityChange(db, restaurantId, tableName, entityType, entityId, action, data) {
  if (action === 'delete') {
    db.prepare(`DELETE FROM ${tableName} WHERE id = ? AND restaurant_id = ?`).run(entityId, restaurantId);
    return;
  }

  // Obtenir les colonnes valides de la table
  const validColumns = getValidColumns(db, tableName);

  // Construire les données à insérer/mettre à jour
  // SEULEMENT avec des colonnes validées
  const record = { restaurant_id: restaurantId };

  for (const col of validColumns) {
    if (col === 'restaurant_id') continue;

    if (col === 'sync_version') {
      record.sync_version = 0;
      continue;
    }

    if (data && data[col] !== undefined) {
      // La colonne existe dans la table ET dans les données
      record[col] = data[col];
    } else if (col === 'id' && entityId) {
      record.id = entityId;
    }
  }

  if (action === 'create' || action === 'update') {
    // Les colonnes sont déjà validées car elles viennent de validColumns
    const cols = Object.keys(record).filter(col => isValidColumnName(col, validColumns) || col === 'restaurant_id');

    if (cols.length === 0) {
      console.warn(`Aucune colonne valide pour ${entityType}, données ignorées`);
      return;
    }

    const placeholders = cols.map(() => '?').join(', ');
    const values = cols.map(c => record[c]);

    db.prepare(`INSERT OR REPLACE INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`).run(...values);
  }
}

/**
 * Applique un changement de settings de manière sécurisée
 * Protégé contre l'injection SQL via validation des colonnes
 */
function applySettingsChange(db, restaurantId, action, data) {
  if (!data) return;

  // Obtenir les colonnes valides de la table settings
  const validColumns = getValidColumns(db, 'restaurant_settings');

  const existing = db.prepare('SELECT * FROM restaurant_settings WHERE restaurant_id = ?').get(restaurantId);

  if (existing) {
    const updates = [];
    const values = [];

    for (const [key, value] of Object.entries(data)) {
      // VALIDATION CRITIQUE : ignorer les colonnes non valides
      if (key === 'id' || key === 'restaurant_id') continue;
      if (!isValidColumnName(key, validColumns)) {
        console.warn(`Colonne invalide ignorée dans settings: ${key}`);
        continue;
      }

      updates.push(`${key} = ?`);
      values.push(value);
    }

    if (updates.length > 0) {
      values.push(restaurantId);
      db.prepare(`UPDATE restaurant_settings SET ${updates.join(', ')} WHERE restaurant_id = ?`).run(...values);
    }
  } else {
    // Filtrer uniquement les colonnes valides
    const record = { restaurant_id: restaurantId };

    for (const [key, value] of Object.entries(data)) {
      if (key === 'id' || key === 'restaurant_id') continue;
      if (isValidColumnName(key, validColumns)) {
        record[key] = value;
      } else {
        console.warn(`Colonne invalide ignorée dans settings: ${key}`);
      }
    }

    const cols = Object.keys(record);
    const placeholders = cols.map(() => '?').join(', ');
    db.prepare(`INSERT INTO restaurant_settings (${cols.join(', ')}) VALUES (${placeholders})`).run(...cols.map(c => record[c]));
  }
}

/**
 * Vide le cache des colonnes (utile après migration de schéma)
 */
function clearColumnsCache() {
  tableColumnsCache.clear();
}

module.exports = router;
