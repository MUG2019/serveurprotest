/**
 * Migration: Supprimer les licences et simplifier le système
 * - Restaurant identifié par email admin
 * - max_devices par restaurant
 * - Tracking des appareils connectés
 */

module.exports = {
  name: '004_remove_licenses',

  up: (db) => {
    console.log('[Migration] Simplification du système - suppression des licences...');

    // 1. Ajouter max_devices à la table restaurants si elle n'existe pas
    try {
      const tableInfo = db.prepare("PRAGMA table_info(restaurants)").all();
      const hasMaxDevices = tableInfo.some(col => col.name === 'max_devices');

      if (!hasMaxDevices) {
        db.exec(`ALTER TABLE restaurants ADD COLUMN max_devices INTEGER DEFAULT 5;`);
        console.log('[Migration] Colonne max_devices ajoutée à restaurants');
      }
    } catch (e) {
      console.log('[Migration] max_devices existe déjà ou erreur:', e.message);
    }

    // 2. Créer la table des administrateurs restaurant (remplace license_admins)
    db.exec(`
      CREATE TABLE IF NOT EXISTS restaurant_admins (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        is_active INTEGER DEFAULT 1,
        last_login TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_restaurant_admins_email ON restaurant_admins(email);
      CREATE INDEX IF NOT EXISTS idx_restaurant_admins_restaurant ON restaurant_admins(restaurant_id);
    `);
    console.log('[Migration] Table restaurant_admins créée');

    // 3. Créer la table des appareils cloud actifs (connexions en cours)
    db.exec(`
      CREATE TABLE IF NOT EXISTS active_cloud_devices (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        device_name TEXT,
        device_type TEXT,
        user_id TEXT,
        user_name TEXT,
        ip_address TEXT,
        connected_at TEXT DEFAULT (datetime('now')),
        last_ping TEXT DEFAULT (datetime('now')),
        is_online INTEGER DEFAULT 1,
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_active_devices_restaurant ON active_cloud_devices(restaurant_id);
      CREATE INDEX IF NOT EXISTS idx_active_devices_device ON active_cloud_devices(device_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_active_devices_unique ON active_cloud_devices(restaurant_id, device_id);
    `);
    console.log('[Migration] Table active_cloud_devices créée');

    // 4. Migrer les données de license_admins vers restaurant_admins
    try {
      const licenseAdmins = db.prepare(`
        SELECT la.*, l.restaurant_id
        FROM license_admins la
        JOIN licenses l ON la.license_id = l.id
      `).all();

      const insertAdmin = db.prepare(`
        INSERT OR IGNORE INTO restaurant_admins (id, restaurant_id, email, password_hash, name, is_active, last_login, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const admin of licenseAdmins) {
        insertAdmin.run(
          admin.id,
          admin.restaurant_id,
          admin.email,
          admin.password_hash,
          admin.name,
          admin.is_active,
          admin.last_login,
          admin.created_at,
          admin.updated_at
        );
      }
      console.log(`[Migration] ${licenseAdmins.length} admins migrés vers restaurant_admins`);
    } catch (e) {
      console.log('[Migration] Pas de license_admins à migrer ou erreur:', e.message);
    }

    // 5. Créer la table cloud_staff (remplace cloud_users, lié à restaurant_id)
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_staff (
        id TEXT PRIMARY KEY,
        restaurant_id TEXT NOT NULL,
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        pin TEXT,
        permissions TEXT DEFAULT '[]',
        is_active INTEGER DEFAULT 1,
        last_login TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_cloud_staff_restaurant ON cloud_staff(restaurant_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_cloud_staff_username ON cloud_staff(restaurant_id, username);
      CREATE INDEX IF NOT EXISTS idx_cloud_staff_pin ON cloud_staff(restaurant_id, pin);
    `);
    console.log('[Migration] Table cloud_staff créée');

    // 6. Migrer les données de cloud_users vers cloud_staff
    try {
      const cloudUsers = db.prepare(`
        SELECT cu.*, l.restaurant_id
        FROM cloud_users cu
        JOIN licenses l ON cu.license_id = l.id
      `).all();

      const insertStaff = db.prepare(`
        INSERT OR IGNORE INTO cloud_staff (id, restaurant_id, username, password_hash, name, role, pin, permissions, is_active, last_login, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const user of cloudUsers) {
        insertStaff.run(
          user.id,
          user.restaurant_id,
          user.username,
          user.password_hash,
          user.name,
          user.role,
          user.pin,
          user.permissions || '[]',
          user.is_active,
          user.last_login,
          user.created_at,
          user.updated_at
        );
      }
      console.log(`[Migration] ${cloudUsers.length} staff migrés vers cloud_staff`);
    } catch (e) {
      console.log('[Migration] Pas de cloud_users à migrer ou erreur:', e.message);
    }

    // 7. Mettre à jour max_devices des restaurants existants (basé sur les anciennes licences)
    try {
      db.exec(`
        UPDATE restaurants
        SET max_devices = COALESCE(
          (SELECT l.max_users FROM licenses l WHERE l.restaurant_id = restaurants.id LIMIT 1),
          5
        )
        WHERE max_devices IS NULL OR max_devices = 0;
      `);
      console.log('[Migration] max_devices mis à jour pour les restaurants existants');
    } catch (e) {
      console.log('[Migration] Erreur mise à jour max_devices:', e.message);
    }

    // 8. Créer une vue pour faciliter les requêtes
    try {
      db.exec(`
        CREATE VIEW IF NOT EXISTS v_restaurant_device_count AS
        SELECT
          r.id as restaurant_id,
          r.name as restaurant_name,
          r.max_devices,
          r.is_active,
          COUNT(acd.id) as active_devices
        FROM restaurants r
        LEFT JOIN active_cloud_devices acd ON r.id = acd.restaurant_id AND acd.is_online = 1
        GROUP BY r.id;
      `);
      console.log('[Migration] Vue v_restaurant_device_count créée');
    } catch (e) {
      console.log('[Migration] Vue existe déjà ou erreur:', e.message);
    }

    // 9. Recreate cloud_refresh_tokens without FK constraint to licenses
    try {
      // Backup existing tokens
      const existingTokens = db.prepare('SELECT * FROM cloud_refresh_tokens').all();

      // Drop the old table
      db.exec('DROP TABLE IF EXISTS cloud_refresh_tokens');

      // Create new table with FK to restaurants instead
      db.exec(`
        CREATE TABLE cloud_refresh_tokens (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          token TEXT NOT NULL UNIQUE,
          user_id TEXT NOT NULL,
          user_type TEXT NOT NULL,
          restaurant_id TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          created_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON cloud_refresh_tokens(token);
        CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON cloud_refresh_tokens(user_id);
        CREATE INDEX IF NOT EXISTS idx_refresh_tokens_restaurant ON cloud_refresh_tokens(restaurant_id);
      `);

      // Restore tokens (mapping license_id to restaurant_id)
      const insertToken = db.prepare(`
        INSERT INTO cloud_refresh_tokens (token, user_id, user_type, restaurant_id, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const token of existingTokens) {
        // Try to map license_id to restaurant_id
        const license = db.prepare('SELECT restaurant_id FROM licenses WHERE id = ?').get(token.license_id);
        const restaurantId = license?.restaurant_id || token.license_id;
        try {
          insertToken.run(token.token, token.user_id, token.user_type, restaurantId, token.expires_at, token.created_at);
        } catch (e) {
          // Skip invalid tokens
        }
      }
      console.log('[Migration] cloud_refresh_tokens recréée avec FK vers restaurants');
    } catch (e) {
      console.log('[Migration] Erreur recreation cloud_refresh_tokens:', e.message);
    }

    console.log('[Migration] Simplification terminée avec succès');
    return true;
  },

  down: (db) => {
    console.log('[Migration] Rollback - suppression des nouvelles tables...');

    db.exec(`
      DROP VIEW IF EXISTS v_restaurant_device_count;
      DROP TABLE IF EXISTS active_cloud_devices;
      DROP TABLE IF EXISTS cloud_staff;
      DROP TABLE IF EXISTS restaurant_admins;
    `);

    // Supprimer la colonne max_devices (SQLite ne supporte pas ALTER TABLE DROP COLUMN avant v3.35)
    console.log('[Migration] Note: colonne max_devices conservée dans restaurants');

    console.log('[Migration] Rollback terminé');
    return true;
  },
};
