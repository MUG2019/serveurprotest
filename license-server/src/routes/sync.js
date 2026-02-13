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

function applyEntityChange(db, restaurantId, tableName, entityType, entityId, action, data) {
  if (action === 'delete') {
    db.prepare(`DELETE FROM ${tableName} WHERE id = ? AND restaurant_id = ?`).run(entityId, restaurantId);
    return;
  }

  // Obtenir les colonnes de la table
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all().map(c => c.name);

  // Construire les données à insérer/mettre à jour
  const record = { restaurant_id: restaurantId };
  for (const col of columns) {
    if (col === 'restaurant_id') continue;
    if (col === 'sync_version') {
      record.sync_version = 0;
      continue;
    }
    if (data && data[col] !== undefined) {
      record[col] = data[col];
    } else if (col === 'id' && entityId) {
      record.id = entityId;
    }
  }

  if (action === 'create' || action === 'update') {
    // UPSERT: INSERT OR REPLACE
    const cols = Object.keys(record);
    const placeholders = cols.map(() => '?').join(', ');
    const values = cols.map(c => record[c]);

    db.prepare(`INSERT OR REPLACE INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders})`).run(...values);
  }
}

function applySettingsChange(db, restaurantId, action, data) {
  if (!data) return;

  const existing = db.prepare('SELECT * FROM restaurant_settings WHERE restaurant_id = ?').get(restaurantId);

  if (existing) {
    const updates = [];
    const values = [];
    for (const [key, value] of Object.entries(data)) {
      if (key === 'id' || key === 'restaurant_id') continue;
      updates.push(`${key} = ?`);
      values.push(value);
    }
    if (updates.length > 0) {
      values.push(restaurantId);
      db.prepare(`UPDATE restaurant_settings SET ${updates.join(', ')} WHERE restaurant_id = ?`).run(...values);
    }
  } else {
    const record = { restaurant_id: restaurantId, ...data };
    delete record.id;
    const cols = Object.keys(record);
    const placeholders = cols.map(() => '?').join(', ');
    db.prepare(`INSERT INTO restaurant_settings (${cols.join(', ')}) VALUES (${placeholders})`).run(...cols.map(c => record[c]));
  }
}

module.exports = router;
