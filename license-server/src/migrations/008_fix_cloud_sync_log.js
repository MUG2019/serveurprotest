/**
 * Migration: Corriger cloud_sync_log pour utiliser restaurant_id
 * - Ajouter colonne restaurant_id (sans dépendre des licences)
 */

module.exports = {
  name: '008_fix_cloud_sync_log',

  up: (db) => {
    console.log('[Migration] Correction de cloud_sync_log...');

    // 1. Ajouter la colonne restaurant_id si elle n'existe pas
    try {
      db.exec(`ALTER TABLE cloud_sync_log ADD COLUMN restaurant_id TEXT`);
      console.log('[Migration] Colonne restaurant_id ajoutée à cloud_sync_log');
    } catch (e) {
      console.log('[Migration] Colonne restaurant_id existe déjà ou erreur:', e.message);
    }

    // 2. Utiliser license_id comme restaurant_id pour les anciennes entrées
    // (car maintenant license_id contient en fait le restaurant_id)
    try {
      db.exec(`
        UPDATE cloud_sync_log
        SET restaurant_id = license_id
        WHERE restaurant_id IS NULL AND license_id IS NOT NULL
      `);
      console.log('[Migration] license_id copié vers restaurant_id');
    } catch (e) {
      console.log('[Migration] Erreur copie:', e.message);
    }

    // 3. Créer des index pour restaurant_id
    try {
      db.exec(`CREATE INDEX IF NOT EXISTS idx_sync_log_restaurant ON cloud_sync_log(restaurant_id)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_sync_log_restaurant_timestamp ON cloud_sync_log(restaurant_id, timestamp)`);
      console.log('[Migration] Index créés pour restaurant_id');
    } catch (e) {
      console.log('[Migration] Erreur création index:', e.message);
    }

    console.log('[Migration] cloud_sync_log corrigée avec succès');
    return true;
  },

  down: (db) => {
    console.log('[Migration] Rollback - suppression des index');
    try {
      db.exec(`DROP INDEX IF EXISTS idx_sync_log_restaurant`);
      db.exec(`DROP INDEX IF EXISTS idx_sync_log_restaurant_timestamp`);
    } catch (e) {
      console.log('[Migration] Erreur rollback:', e.message);
    }
    return true;
  },
};
