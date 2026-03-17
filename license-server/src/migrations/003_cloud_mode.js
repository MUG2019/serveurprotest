/**
 * Migration: Ajouter le support du mode Cloud
 * Tables pour les utilisateurs cloud et la synchronisation
 */

module.exports = {
  name: '003_cloud_mode',

  up: (db) => {
    console.log('[Migration] Création des tables cloud...');

    // Table des administrateurs de licence (peuvent se connecter au cloud)
    db.exec(`
      CREATE TABLE IF NOT EXISTS license_admins (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        is_active INTEGER DEFAULT 1,
        last_login TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_license_admins_email ON license_admins(email);
      CREATE INDEX IF NOT EXISTS idx_license_admins_license ON license_admins(license_id);
    `);

    // Table des utilisateurs cloud (staff: serveur, cuisine, stock, etc.)
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_users (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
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
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_cloud_users_license ON cloud_users(license_id);
      CREATE INDEX IF NOT EXISTS idx_cloud_users_username ON cloud_users(license_id, username);
      CREATE INDEX IF NOT EXISTS idx_cloud_users_pin ON cloud_users(license_id, pin);
    `);

    // Table des refresh tokens cloud
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_refresh_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        user_type TEXT NOT NULL,
        license_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON cloud_refresh_tokens(token);
      CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON cloud_refresh_tokens(user_id);
    `);

    // Table de synchronisation - track les changements
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_sync_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        license_id TEXT NOT NULL,
        entity TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        action TEXT NOT NULL,
        data TEXT,
        timestamp INTEGER NOT NULL,
        synced_by TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_sync_log_license ON cloud_sync_log(license_id);
      CREATE INDEX IF NOT EXISTS idx_sync_log_timestamp ON cloud_sync_log(license_id, timestamp);
    `);

    // ============================================
    // TABLES DE DONNÉES RESTAURANT (Multi-tenant)
    // ============================================

    // Menu items
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_menu_items (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        category_id TEXT,
        image_url TEXT,
        is_available INTEGER DEFAULT 1,
        preparation_time INTEGER,
        allergens TEXT DEFAULT '[]',
        options TEXT DEFAULT '[]',
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_menu_items_license ON cloud_menu_items(license_id);
    `);

    // Categories
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_categories (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        color TEXT,
        icon TEXT,
        sort_order INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_categories_license ON cloud_categories(license_id);
    `);

    // Tables
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_tables (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        name TEXT NOT NULL,
        zone_id TEXT,
        capacity INTEGER DEFAULT 4,
        status TEXT DEFAULT 'available',
        current_order_id TEXT,
        qr_code TEXT,
        position_x REAL,
        position_y REAL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_tables_license ON cloud_tables(license_id);
    `);

    // Zones
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_zones (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        color TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_zones_license ON cloud_zones(license_id);
    `);

    // Commandes
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_orders (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        order_number INTEGER,
        table_id TEXT,
        table_name TEXT,
        server_id TEXT,
        server_name TEXT,
        status TEXT DEFAULT 'pending',
        order_type TEXT DEFAULT 'dine_in',
        items TEXT NOT NULL DEFAULT '[]',
        subtotal REAL DEFAULT 0,
        tax REAL DEFAULT 0,
        discount REAL DEFAULT 0,
        total REAL DEFAULT 0,
        notes TEXT,
        customer_name TEXT,
        customer_phone TEXT,
        paid_amount REAL DEFAULT 0,
        payment_status TEXT DEFAULT 'unpaid',
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        completed_at TEXT,
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_orders_license ON cloud_orders(license_id);
      CREATE INDEX IF NOT EXISTS idx_orders_status ON cloud_orders(license_id, status);
      CREATE INDEX IF NOT EXISTS idx_orders_created ON cloud_orders(license_id, created_at);
    `);

    // Paiements
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_payments (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        order_id TEXT NOT NULL,
        amount REAL NOT NULL,
        method TEXT NOT NULL,
        reference TEXT,
        received_by TEXT,
        notes TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id),
        FOREIGN KEY (order_id) REFERENCES cloud_orders(id)
      );

      CREATE INDEX IF NOT EXISTS idx_payments_license ON cloud_payments(license_id);
      CREATE INDEX IF NOT EXISTS idx_payments_order ON cloud_payments(order_id);
    `);

    // Stock / Ingrédients
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_ingredients (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        name TEXT NOT NULL,
        unit TEXT NOT NULL,
        current_stock REAL DEFAULT 0,
        min_stock_level REAL DEFAULT 0,
        cost_per_unit REAL DEFAULT 0,
        supplier TEXT,
        category TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_ingredients_license ON cloud_ingredients(license_id);
    `);

    // Mouvements de stock
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_stock_movements (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        ingredient_name TEXT,
        type TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT,
        stock_before REAL,
        stock_after REAL,
        reference TEXT,
        notes TEXT,
        created_by TEXT,
        created_by_name TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id),
        FOREIGN KEY (ingredient_id) REFERENCES cloud_ingredients(id)
      );

      CREATE INDEX IF NOT EXISTS idx_stock_movements_license ON cloud_stock_movements(license_id);
      CREATE INDEX IF NOT EXISTS idx_stock_movements_ingredient ON cloud_stock_movements(ingredient_id);
    `);

    // Mouvements de caisse
    db.exec(`
      CREATE TABLE IF NOT EXISTS cloud_cash_movements (
        id TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        balance REAL,
        description TEXT,
        reference TEXT,
        created_by TEXT,
        created_by_name TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (license_id) REFERENCES licenses(id)
      );

      CREATE INDEX IF NOT EXISTS idx_cash_movements_license ON cloud_cash_movements(license_id);
    `);

    console.log('[Migration] Tables cloud créées avec succès');
    return true;
  },

  down: (db) => {
    console.log('[Migration] Suppression des tables cloud...');

    const tables = [
      'cloud_cash_movements',
      'cloud_stock_movements',
      'cloud_ingredients',
      'cloud_payments',
      'cloud_orders',
      'cloud_zones',
      'cloud_tables',
      'cloud_categories',
      'cloud_menu_items',
      'cloud_sync_log',
      'cloud_refresh_tokens',
      'cloud_users',
      'license_admins',
    ];

    tables.forEach(table => {
      db.exec(`DROP TABLE IF EXISTS ${table}`);
    });

    console.log('[Migration] Tables cloud supprimées');
    return true;
  },
};
