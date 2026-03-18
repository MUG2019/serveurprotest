/**
 * Migration: Corriger la contrainte NOT NULL sur cloud_sync_log.license_id
 * Le système cloud utilise restaurant_id, pas license_id
 */

module.exports = {
  name: '011_fix_cloud_sync_log_constraint',

  up: (db) => {
    console.log('[Migration 011] Correction de cloud_sync_log...');

    try {
      // SQLite ne permet pas de modifier les contraintes, on doit recréer la table

      // 1. Renommer l'ancienne table
      try {
        db.exec(`ALTER TABLE cloud_sync_log RENAME TO cloud_sync_log_old`);
        console.log('[Migration 011] Table renommée en cloud_sync_log_old');
      } catch (e) {
        console.log('[Migration 011] Table déjà renommée ou inexistante:', e.message);
      }

      // 2. Créer la nouvelle table avec license_id nullable
      db.exec(`
        CREATE TABLE IF NOT EXISTS cloud_sync_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          license_id TEXT,
          restaurant_id TEXT,
          entity TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          action TEXT NOT NULL,
          data TEXT,
          timestamp INTEGER NOT NULL,
          synced_by TEXT,
          created_at TEXT DEFAULT (datetime('now'))
        )
      `);
      console.log('[Migration 011] Nouvelle table cloud_sync_log créée');

      // 3. Copier les données de l'ancienne table
      try {
        db.exec(`
          INSERT INTO cloud_sync_log (id, license_id, restaurant_id, entity, entity_id, action, data, timestamp, synced_by, created_at)
          SELECT id, license_id, restaurant_id, entity, entity_id, action, data, timestamp, synced_by, created_at
          FROM cloud_sync_log_old
        `);
        console.log('[Migration 011] Données copiées');
      } catch (e) {
        console.log('[Migration 011] Pas de données à copier:', e.message);
      }

      // 4. Supprimer l'ancienne table
      try {
        db.exec(`DROP TABLE IF EXISTS cloud_sync_log_old`);
        console.log('[Migration 011] Ancienne table supprimée');
      } catch (e) {
        console.log('[Migration 011] Erreur suppression:', e.message);
      }

      // 5. Recréer les index
      db.exec(`CREATE INDEX IF NOT EXISTS idx_sync_log_restaurant ON cloud_sync_log(restaurant_id)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_sync_log_restaurant_timestamp ON cloud_sync_log(restaurant_id, timestamp)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_sync_log_license ON cloud_sync_log(license_id)`);
      console.log('[Migration 011] Index créés');

      console.log('[Migration 011] ✓ Migration terminée avec succès');
      return true;
    } catch (error) {
      console.error('[Migration 011] Erreur:', error.message);
      return false;
    }
  },

  down: (db) => {
    console.log('[Migration 011] Rollback non nécessaire');
    return true;
  },
};
