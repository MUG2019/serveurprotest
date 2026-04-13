/**
 * Service de base de données pour le serveur de licences
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

// Chemin de la base de données (configurable via variable d'environnement)
const dbPath = process.env.DB_PATH || path.join(__dirname, '../../data/licenses.db');
let db;

function initDatabase() {
  // Créer le dossier data si nécessaire
  const dataDir = path.dirname(dbPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Créer les tables
  db.exec(`
    -- Table des administrateurs (vous)
    CREATE TABLE IF NOT EXISTS admins (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email TEXT,
      full_name TEXT,
      role TEXT CHECK(role IN ('super_admin', 'admin', 'support')) DEFAULT 'admin',
      is_active INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      last_login INTEGER
    );

    -- Table des établissements (restaurants, bars, boîtes de nuit, shisha lounges, etc.)
    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      establishment_type TEXT DEFAULT 'restaurant',
      email TEXT,
      phone TEXT,
      address TEXT,
      country TEXT,
      city TEXT,
      currency TEXT DEFAULT 'GNF',
      notes TEXT,
      admin_username TEXT,
      admin_password_hash TEXT,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Table des licences
    CREATE TABLE IF NOT EXISTS licenses (
      id TEXT PRIMARY KEY,
      license_key TEXT NOT NULL UNIQUE,
      restaurant_id TEXT NOT NULL,
      hardware_id TEXT,
      plan TEXT CHECK(plan IN ('basic', 'pro', 'enterprise')) DEFAULT 'basic',
      status TEXT CHECK(status IN ('active', 'expired', 'suspended', 'revoked')) DEFAULT 'active',
      activation_date INTEGER,
      expiration_date INTEGER NOT NULL,
      max_users INTEGER DEFAULT 5,
      max_tables INTEGER DEFAULT 20,
      features TEXT, -- JSON array of enabled features
      last_check INTEGER,
      last_sync INTEGER,
      grace_period_days INTEGER DEFAULT 30,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Table des activations de licence
    CREATE TABLE IF NOT EXISTS license_activations (
      id TEXT PRIMARY KEY,
      license_id TEXT NOT NULL,
      hardware_id TEXT NOT NULL,
      device_name TEXT,
      os_info TEXT,
      ip_address TEXT,
      activated_at INTEGER NOT NULL,
      deactivated_at INTEGER,
      is_current INTEGER DEFAULT 1,
      FOREIGN KEY (license_id) REFERENCES licenses(id) ON DELETE CASCADE
    );

    -- Table des statistiques des restaurants
    CREATE TABLE IF NOT EXISTS restaurant_stats (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      license_id TEXT NOT NULL,
      total_orders INTEGER DEFAULT 0,
      total_revenue REAL DEFAULT 0,
      total_users INTEGER DEFAULT 0,
      total_tables INTEGER DEFAULT 0,
      total_menu_items INTEGER DEFAULT 0,
      app_version TEXT,
      last_sync INTEGER NOT NULL,
      sync_data TEXT, -- JSON with detailed stats
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
      FOREIGN KEY (license_id) REFERENCES licenses(id) ON DELETE CASCADE
    );

    -- Table des paiements
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      license_id TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'EUR',
      payment_method TEXT,
      payment_reference TEXT,
      status TEXT CHECK(status IN ('pending', 'completed', 'failed', 'refunded')) DEFAULT 'pending',
      notes TEXT,
      created_at INTEGER NOT NULL,
      completed_at INTEGER,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
      FOREIGN KEY (license_id) REFERENCES licenses(id) ON DELETE CASCADE
    );

    -- Table des versions de l'application
    CREATE TABLE IF NOT EXISTS app_versions (
      id TEXT PRIMARY KEY,
      version TEXT NOT NULL,
      platform TEXT CHECK(platform IN ('windows', 'mac', 'linux', 'android', 'all')) DEFAULT 'all',
      release_notes TEXT,
      download_url TEXT,
      file_path TEXT,
      file_size INTEGER,
      is_mandatory INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      min_version TEXT,
      created_at INTEGER NOT NULL,
      UNIQUE(version, platform)
    );

    -- Table des logs d'activité
    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT,
      ip_address TEXT,
      admin_id TEXT,
      created_at INTEGER NOT NULL
    );

    -- Index pour optimiser les requêtes
    CREATE INDEX IF NOT EXISTS idx_licenses_key ON licenses(license_key);
    CREATE INDEX IF NOT EXISTS idx_licenses_restaurant ON licenses(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_licenses_hardware ON licenses(hardware_id);
    CREATE INDEX IF NOT EXISTS idx_licenses_status ON licenses(status);
    CREATE INDEX IF NOT EXISTS idx_activations_license ON license_activations(license_id);
    CREATE INDEX IF NOT EXISTS idx_stats_restaurant ON restaurant_stats(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_payments_restaurant ON payments(restaurant_id);

    -- ==================== PORTAIL WEB ADMIN - TABLES MIROIR ====================

    -- Utilisateurs du portail web (propriétaires de restaurants)
    CREATE TABLE IF NOT EXISTS restaurant_portal_users (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      last_login INTEGER,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- État de synchronisation par restaurant
    CREATE TABLE IF NOT EXISTS sync_state (
      restaurant_id TEXT PRIMARY KEY,
      last_local_version INTEGER DEFAULT 0,
      last_cloud_version INTEGER DEFAULT 0,
      last_full_sync INTEGER,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Journal de synchronisation (changements à propager)
    CREATE TABLE IF NOT EXISTS sync_changelog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restaurant_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT CHECK(action IN ('create', 'update', 'delete')) NOT NULL,
      data TEXT,
      source TEXT CHECK(source IN ('local', 'cloud')) NOT NULL,
      sync_version INTEGER NOT NULL,
      conflict INTEGER DEFAULT 0,
      applied_to_local INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des articles du menu
    CREATE TABLE IF NOT EXISTS restaurant_menu_items (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      description TEXT,
      image_url TEXT,
      available INTEGER DEFAULT 1,
      stock_quantity INTEGER,
      sort_order INTEGER DEFAULT 0,
      created_at INTEGER,
      updated_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des catégories
    CREATE TABLE IF NOT EXISTS restaurant_categories (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      icon TEXT,
      color TEXT DEFAULT '#6366F1',
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des utilisateurs (staff)
    CREATE TABLE IF NOT EXISTS restaurant_users (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      username TEXT NOT NULL,
      password_hash TEXT,
      pin_hash TEXT,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER,
      updated_at INTEGER,
      last_login INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des zones
    CREATE TABLE IF NOT EXISTS restaurant_zones (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      color TEXT DEFAULT '#3498db',
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des tables
    CREATE TABLE IF NOT EXISTS restaurant_tables (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      table_name TEXT NOT NULL,
      zone_id TEXT,
      capacity INTEGER DEFAULT 4,
      status TEXT DEFAULT 'free',
      last_updated INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des modes de paiement
    CREATE TABLE IF NOT EXISTS restaurant_payment_methods (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT DEFAULT 'cash',
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des catégories de dépenses
    CREATE TABLE IF NOT EXISTS restaurant_expense_categories (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      icon TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des dépenses
    CREATE TABLE IF NOT EXISTS restaurant_expenses (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      category_id TEXT,
      amount REAL NOT NULL,
      description TEXT,
      receipt_url TEXT,
      created_at INTEGER,
      created_by TEXT,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des ingrédients (stock)
    CREATE TABLE IF NOT EXISTS restaurant_ingredients (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      current_stock REAL DEFAULT 0,
      min_stock_level REAL DEFAULT 0,
      cost_per_unit REAL DEFAULT 0,
      supplier TEXT,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER,
      updated_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des groupes de modificateurs
    CREATE TABLE IF NOT EXISTS restaurant_modifier_groups (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      min_selections INTEGER DEFAULT 0,
      max_selections INTEGER DEFAULT 1,
      is_required INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des modificateurs
    CREATE TABLE IF NOT EXISTS restaurant_modifiers (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      name TEXT NOT NULL,
      price_adjustment REAL DEFAULT 0,
      is_default INTEGER DEFAULT 0,
      is_available INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des allergènes
    CREATE TABLE IF NOT EXISTS restaurant_allergens (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      icon TEXT,
      description TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des infos restaurant
    CREATE TABLE IF NOT EXISTS restaurant_settings (
      restaurant_id TEXT PRIMARY KEY,
      name TEXT,
      address TEXT,
      phone TEXT,
      email TEXT,
      website TEXT,
      opening_hours TEXT,
      tax_rate REAL DEFAULT 0,
      currency TEXT DEFAULT 'GNF',
      logo_url TEXT,
      updated_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des logs d'audit (lecture seule sur le cloud)
    CREATE TABLE IF NOT EXISTS restaurant_audit_logs (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      user_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      old_value TEXT,
      new_value TEXT,
      ip_address TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des mouvements de caisse (lecture seule sur le cloud)
    CREATE TABLE IF NOT EXISTS restaurant_cash_movements (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      balance REAL NOT NULL,
      notes TEXT,
      created_at INTEGER NOT NULL,
      created_by TEXT,
      order_id TEXT,
      expense_id TEXT,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des achats de stock (lecture seule sur le cloud)
    CREATE TABLE IF NOT EXISTS restaurant_stock_purchases (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      reference TEXT,
      supplier TEXT,
      supplier_contact TEXT,
      notes TEXT,
      total_amount REAL NOT NULL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      paid_amount REAL DEFAULT 0,
      payment_method TEXT,
      payment_date INTEGER,
      created_at INTEGER NOT NULL,
      created_by TEXT,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des articles d'achats de stock
    CREATE TABLE IF NOT EXISTS restaurant_stock_purchase_items (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      purchase_id TEXT NOT NULL,
      ingredient_id TEXT,
      ingredient_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      total_price REAL NOT NULL,
      expiry_date INTEGER,
      batch_number TEXT,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des sorties de stock (lecture seule sur le cloud)
    CREATE TABLE IF NOT EXISTS restaurant_stock_outputs (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      reference TEXT,
      destination TEXT DEFAULT 'cuisine',
      recipient_name TEXT,
      reason TEXT,
      notes TEXT,
      status TEXT DEFAULT 'validated',
      validated_at INTEGER,
      validated_by TEXT,
      created_at INTEGER NOT NULL,
      created_by TEXT,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des articles de sorties de stock
    CREATE TABLE IF NOT EXISTS restaurant_stock_output_items (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      output_id TEXT NOT NULL,
      ingredient_id TEXT,
      ingredient_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_cost REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des fournisseurs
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
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_restaurant_suppliers_rid ON restaurant_suppliers(restaurant_id);

    -- =====================================================
    -- TABLES MIROIR ADDITIONNELLES POUR SYNC COMPLETE
    -- =====================================================

    -- Miroir des sessions de facturation
    CREATE TABLE IF NOT EXISTS restaurant_bill_sessions (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      table_name TEXT NOT NULL,
      status TEXT CHECK(status IN ('open', 'closed', 'paid')) DEFAULT 'open',
      total_amount REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      server_name TEXT,
      server_id TEXT,
      customers_count INTEGER DEFAULT 1,
      notes TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      closed_at INTEGER,
      paid_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des commandes
    CREATE TABLE IF NOT EXISTS restaurant_orders (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      table_name TEXT NOT NULL,
      bill_session_id TEXT,
      total_amount REAL NOT NULL,
      general_notes TEXT,
      status TEXT CHECK(status IN ('new', 'preparing', 'ready', 'served', 'cancelled')) DEFAULT 'new',
      order_type TEXT DEFAULT 'dine_in',
      priority INTEGER DEFAULT 0,
      device_id TEXT,
      server_name TEXT,
      server_id TEXT,
      customer_name TEXT,
      table_id TEXT,
      table_number TEXT,
      notes TEXT,
      created_by TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      preparation_started_at INTEGER,
      ready_at INTEGER,
      served_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des articles de commande
    CREATE TABLE IF NOT EXISTS restaurant_order_items (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      menu_item_id TEXT,
      name TEXT NOT NULL,
      category TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL,
      total_price REAL NOT NULL,
      notes TEXT,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des paiements de commandes
    CREATE TABLE IF NOT EXISTS restaurant_order_payments (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      bill_session_id TEXT,
      payment_method_id TEXT,
      payment_method_name TEXT,
      amount REAL NOT NULL,
      received_amount REAL,
      change_amount REAL DEFAULT 0,
      tip_amount REAL DEFAULT 0,
      created_at INTEGER NOT NULL,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des paiements de sessions
    CREATE TABLE IF NOT EXISTS restaurant_bill_session_payments (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      bill_session_id TEXT NOT NULL,
      payment_method_id TEXT,
      payment_method_name TEXT,
      amount REAL NOT NULL,
      received_amount REAL,
      change_amount REAL DEFAULT 0,
      tip_amount REAL DEFAULT 0,
      created_at INTEGER NOT NULL,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des alertes
    CREATE TABLE IF NOT EXISTS restaurant_alerts (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      type TEXT CHECK(type IN ('stock_low', 'stock_out', 'order_delay', 'system')) NOT NULL,
      severity TEXT CHECK(severity IN ('info', 'warning', 'critical')) DEFAULT 'info',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      data TEXT,
      is_read INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      read_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des réservations
    CREATE TABLE IF NOT EXISTS restaurant_reservations (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      customer_email TEXT,
      party_size INTEGER NOT NULL DEFAULT 2,
      table_id TEXT,
      reservation_date INTEGER NOT NULL,
      reservation_time TEXT NOT NULL,
      duration_minutes INTEGER DEFAULT 120,
      status TEXT CHECK(status IN ('pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show')) DEFAULT 'pending',
      notes TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      confirmed_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des commandes à emporter
    CREATE TABLE IF NOT EXISTS restaurant_takeaway_orders (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      order_number TEXT,
      total_amount REAL NOT NULL,
      status TEXT CHECK(status IN ('pending', 'preparing', 'ready', 'picked_up', 'cancelled')) DEFAULT 'pending',
      pickup_time INTEGER,
      notes TEXT,
      items TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      ready_at INTEGER,
      picked_up_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des pourboires
    CREATE TABLE IF NOT EXISTS restaurant_tips (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      order_id TEXT,
      bill_session_id TEXT,
      user_id TEXT,
      amount REAL NOT NULL,
      payment_method TEXT,
      created_at INTEGER NOT NULL,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des mouvements de stock
    CREATE TABLE IF NOT EXISTS restaurant_stock_movements (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      ingredient_id TEXT NOT NULL,
      type TEXT CHECK(type IN ('in', 'out', 'adjustment', 'waste', 'transfer')) NOT NULL,
      quantity REAL NOT NULL,
      quantity_before REAL DEFAULT 0,
      quantity_after REAL DEFAULT 0,
      unit TEXT,
      reason TEXT,
      notes TEXT,
      reference TEXT,
      reference_id TEXT,
      cost_per_unit REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      created_at INTEGER NOT NULL,
      created_by TEXT,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des pertes/gaspillages de stock
    CREATE TABLE IF NOT EXISTS restaurant_stock_waste (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      ingredient_id TEXT NOT NULL,
      ingredient_name TEXT,
      quantity REAL NOT NULL,
      unit TEXT,
      reason TEXT CHECK(reason IN ('expired', 'damaged', 'spillage', 'theft', 'other')) DEFAULT 'other',
      notes TEXT,
      cost_per_unit REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      waste_date INTEGER,
      created_at INTEGER NOT NULL,
      created_by TEXT,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des catégories d'ingrédients
    CREATE TABLE IF NOT EXISTS restaurant_ingredient_categories (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      color TEXT DEFAULT '#6366F1',
      icon TEXT,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des mouvements de caisse stock
    CREATE TABLE IF NOT EXISTS restaurant_stock_cash_movements (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      type TEXT CHECK(type IN ('in', 'out', 'transfer_in', 'transfer_out', 'adjustment')) NOT NULL,
      amount REAL NOT NULL,
      balance_before REAL DEFAULT 0,
      balance_after REAL DEFAULT 0,
      reason TEXT,
      notes TEXT,
      reference_type TEXT,
      reference_id TEXT,
      created_at INTEGER NOT NULL,
      created_by TEXT,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Miroir des appareils connectés
    CREATE TABLE IF NOT EXISTS restaurant_connected_devices (
      id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      device_type TEXT CHECK(device_type IN ('server', 'kitchen', 'admin', 'stock_manager')),
      ip_address TEXT,
      last_seen INTEGER,
      is_online INTEGER DEFAULT 0,
      connected_at INTEGER,
      last_seen_at INTEGER,
      sync_version INTEGER DEFAULT 0,
      PRIMARY KEY (id, restaurant_id),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    -- Index pour les tables miroir
    CREATE INDEX IF NOT EXISTS idx_sync_changelog_restaurant ON sync_changelog(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_sync_changelog_pending ON sync_changelog(restaurant_id, applied_to_local) WHERE applied_to_local = 0;
    CREATE INDEX IF NOT EXISTS idx_restaurant_menu_items_rid ON restaurant_menu_items(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_categories_rid ON restaurant_categories(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_users_rid ON restaurant_users(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_expenses_rid ON restaurant_expenses(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_ingredients_rid ON restaurant_ingredients(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_portal_users_restaurant ON restaurant_portal_users(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_stock_purchases_rid ON restaurant_stock_purchases(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_stock_purchase_items_rid ON restaurant_stock_purchase_items(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_stock_purchase_items_purchase ON restaurant_stock_purchase_items(purchase_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_stock_outputs_rid ON restaurant_stock_outputs(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_stock_output_items_rid ON restaurant_stock_output_items(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_stock_output_items_output ON restaurant_stock_output_items(output_id);

    -- Index pour les nouvelles tables miroir
    CREATE INDEX IF NOT EXISTS idx_restaurant_orders_rid ON restaurant_orders(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_orders_date ON restaurant_orders(restaurant_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_restaurant_orders_status ON restaurant_orders(restaurant_id, status);
    CREATE INDEX IF NOT EXISTS idx_restaurant_order_items_rid ON restaurant_order_items(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_order_items_order ON restaurant_order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_bill_sessions_rid ON restaurant_bill_sessions(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_bill_sessions_date ON restaurant_bill_sessions(restaurant_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_restaurant_order_payments_rid ON restaurant_order_payments(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_bill_session_payments_rid ON restaurant_bill_session_payments(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_alerts_rid ON restaurant_alerts(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_reservations_rid ON restaurant_reservations(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_reservations_date ON restaurant_reservations(restaurant_id, reservation_date);
    CREATE INDEX IF NOT EXISTS idx_restaurant_takeaway_orders_rid ON restaurant_takeaway_orders(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_tips_rid ON restaurant_tips(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_restaurant_connected_devices_rid ON restaurant_connected_devices(restaurant_id);
  `);

  // Migration: Ajouter les colonnes admin_username et admin_password_hash si elles n'existent pas
  try {
    const tableInfo = db.prepare("PRAGMA table_info(restaurants)").all();
    const hasAdminUsername = tableInfo.some(col => col.name === 'admin_username');
    const hasCurrency = tableInfo.some(col => col.name === 'currency');

    if (!hasAdminUsername) {
      db.exec(`
        ALTER TABLE restaurants ADD COLUMN admin_username TEXT;
        ALTER TABLE restaurants ADD COLUMN admin_password_hash TEXT;
      `);
      console.log('✅ Migration: Colonnes admin_username et admin_password_hash ajoutées');
    }

    if (!hasCurrency) {
      db.exec(`ALTER TABLE restaurants ADD COLUMN currency TEXT DEFAULT 'GNF';`);
      console.log('✅ Migration: Colonne currency ajoutée');
    }

    const hasEstablishmentType = tableInfo.some(col => col.name === 'establishment_type');
    if (!hasEstablishmentType) {
      db.exec(`ALTER TABLE restaurants ADD COLUMN establishment_type TEXT DEFAULT 'restaurant';`);
      console.log('✅ Migration: Colonne establishment_type ajoutée');
    }
  } catch (e) {
    // Les colonnes existent déjà, ignorer l'erreur
  }

  // Migration: Ajouter la colonne pin_hash à restaurant_users si elle n'existe pas
  try {
    const usersTableInfo = db.prepare("PRAGMA table_info(restaurant_users)").all();
    const hasPinHash = usersTableInfo.some(col => col.name === 'pin_hash');

    if (!hasPinHash) {
      db.exec(`ALTER TABLE restaurant_users ADD COLUMN pin_hash TEXT;`);
      console.log('✅ Migration: Colonne pin_hash ajoutée à restaurant_users');
    }
  } catch (e) {
    // Ignorer si la table n'existe pas encore ou la colonne existe déjà
  }

  // Migration: Créer la table restaurant_stock_movements si elle n'existe pas
  try {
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
        PRIMARY KEY (id, restaurant_id),
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_movements_rid ON restaurant_stock_movements(restaurant_id);
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_movements_ingredient ON restaurant_stock_movements(ingredient_id);
    `);
  } catch (e) {
    // Table existe déjà
  }

  // Migration: Ajouter les colonnes manquantes à restaurant_stock_movements
  try {
    db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN cost_per_unit REAL DEFAULT 0`);
    console.log('✅ Migration: Colonne cost_per_unit ajoutée à restaurant_stock_movements');
  } catch (e) {
    // Colonne existe déjà
  }
  try {
    db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN total_cost REAL DEFAULT 0`);
    console.log('✅ Migration: Colonne total_cost ajoutée à restaurant_stock_movements');
  } catch (e) {
    // Colonne existe déjà
  }
  try {
    db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN reference TEXT`);
    console.log('✅ Migration: Colonne reference ajoutée à restaurant_stock_movements');
  } catch (e) {
    // Colonne existe déjà
  }
  try {
    db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN created_by TEXT`);
    console.log('✅ Migration: Colonne created_by ajoutée à restaurant_stock_movements');
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Ajouter bill_session_id à restaurant_order_payments pour les paiements de sessions
  try {
    const paymentsTableInfo = db.prepare("PRAGMA table_info(restaurant_order_payments)").all();
    const hasBillSessionId = paymentsTableInfo.some(col => col.name === 'bill_session_id');

    if (!hasBillSessionId) {
      db.exec(`ALTER TABLE restaurant_order_payments ADD COLUMN bill_session_id TEXT`);
      console.log('✅ Migration: Colonne bill_session_id ajoutée à restaurant_order_payments');
    }
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Ajouter les colonnes manquantes à restaurant_orders
  try {
    const ordersTableInfo = db.prepare("PRAGMA table_info(restaurant_orders)").all();
    const existingCols = ordersTableInfo.map(col => col.name);

    const columnsToAdd = [
      { name: 'order_type', def: "TEXT DEFAULT 'dine_in'" },
      { name: 'customer_name', def: 'TEXT' },
      { name: 'table_id', def: 'TEXT' },
      { name: 'table_number', def: 'TEXT' },
      { name: 'notes', def: 'TEXT' },
      { name: 'created_by', def: 'TEXT' }
    ];

    columnsToAdd.forEach(col => {
      if (!existingCols.includes(col.name)) {
        try {
          db.exec(`ALTER TABLE restaurant_orders ADD COLUMN ${col.name} ${col.def}`);
          console.log(`✅ Migration: Colonne ${col.name} ajoutée à restaurant_orders`);
        } catch (e) {
          // Colonne existe déjà
        }
      }
    });
  } catch (e) {
    console.error('❌ Erreur migration restaurant_orders:', e.message);
  }

  // Migration: Ajouter les colonnes manquantes à restaurant_order_items
  try {
    db.exec(`ALTER TABLE restaurant_order_items ADD COLUMN modifiers TEXT`);
    console.log('✅ Migration: Colonne modifiers ajoutée à restaurant_order_items');
  } catch (e) {
    // Colonne existe déjà
  }
  try {
    db.exec(`ALTER TABLE restaurant_order_items ADD COLUMN created_at INTEGER`);
    console.log('✅ Migration: Colonne created_at ajoutée à restaurant_order_items');
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Ajouter les colonnes manquantes à restaurant_stock_movements
  try {
    db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN quantity_before REAL DEFAULT 0`);
    console.log('✅ Migration: Colonne quantity_before ajoutée à restaurant_stock_movements');
  } catch (e) {
    // Colonne existe déjà
  }
  try {
    db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN quantity_after REAL DEFAULT 0`);
    console.log('✅ Migration: Colonne quantity_after ajoutée à restaurant_stock_movements');
  } catch (e) {
    // Colonne existe déjà
  }
  try {
    db.exec(`ALTER TABLE restaurant_stock_movements ADD COLUMN reference_id TEXT`);
    console.log('✅ Migration: Colonne reference_id ajoutée à restaurant_stock_movements');
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Ajouter category_id à restaurant_ingredients
  try {
    db.exec(`ALTER TABLE restaurant_ingredients ADD COLUMN category_id TEXT`);
    console.log('✅ Migration: Colonne category_id ajoutée à restaurant_ingredients');
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Ajouter category_name à restaurant_ingredients (pour catégories statiques)
  try {
    db.exec(`ALTER TABLE restaurant_ingredients ADD COLUMN category_name TEXT`);
    console.log('✅ Migration: Colonne category_name ajoutée à restaurant_ingredients');
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Ajouter forced_by et forced_reason à restaurant_orders
  try {
    db.exec(`ALTER TABLE restaurant_orders ADD COLUMN forced_by TEXT`);
    console.log('✅ Migration: Colonne forced_by ajoutée à restaurant_orders');
  } catch (e) {
    // Colonne existe déjà
  }
  try {
    db.exec(`ALTER TABLE restaurant_orders ADD COLUMN forced_reason TEXT`);
    console.log('✅ Migration: Colonne forced_reason ajoutée à restaurant_orders');
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Ajouter device_id à restaurant_bill_sessions pour traçabilité
  try {
    db.exec(`ALTER TABLE restaurant_bill_sessions ADD COLUMN device_id TEXT`);
    console.log('✅ Migration: Colonne device_id ajoutée à restaurant_bill_sessions');
  } catch (e) {
    // Colonne existe déjà
  }

  // Migration: Créer les index pour les nouvelles tables
  try {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_waste_rid ON restaurant_stock_waste(restaurant_id);
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_waste_ingredient ON restaurant_stock_waste(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_restaurant_ingredient_categories_rid ON restaurant_ingredient_categories(restaurant_id);
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_cash_movements_rid ON restaurant_stock_cash_movements(restaurant_id);
      CREATE INDEX IF NOT EXISTS idx_restaurant_ingredients_category ON restaurant_ingredients(category_id);

      -- Index composites pour optimiser les requêtes par période
      CREATE INDEX IF NOT EXISTS idx_restaurant_orders_status_date ON restaurant_orders(restaurant_id, status, created_at);
      CREATE INDEX IF NOT EXISTS idx_restaurant_expenses_date ON restaurant_expenses(restaurant_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_restaurant_cash_movements_date ON restaurant_cash_movements(restaurant_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_movements_date ON restaurant_stock_movements(restaurant_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_purchases_date ON restaurant_stock_purchases(restaurant_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_restaurant_stock_outputs_date ON restaurant_stock_outputs(restaurant_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_restaurant_ingredients_stock ON restaurant_ingredients(restaurant_id, current_stock, min_stock_level);
      CREATE INDEX IF NOT EXISTS idx_restaurant_alerts_unread ON restaurant_alerts(restaurant_id, resolved);
      CREATE INDEX IF NOT EXISTS idx_restaurant_tables_status ON restaurant_tables(restaurant_id, status);
    `);
  } catch (e) {
    // Index existent déjà
  }

  // Créer un admin par défaut si aucun n'existe
  const adminCount = db.prepare('SELECT COUNT(*) as count FROM admins').get();
  if (adminCount.count === 0) {
    // Utiliser le mot de passe par défaut de l'environnement ou un mot de passe aléatoire
    const defaultPassword = process.env.DEFAULT_ADMIN_PASSWORD;
    const useRandomPassword = !defaultPassword || defaultPassword === 'admin123';

    let password;
    if (useRandomPassword) {
      // Générer un mot de passe aléatoire sécurisé
      const crypto = require('crypto');
      const fs = require('fs');
      const path = require('path');

      password = crypto.randomBytes(16).toString('hex');

      // Écrire le mot de passe dans un fichier sécurisé au lieu de le logger
      const credentialsPath = path.join(__dirname, '../../.admin-credentials');
      const credentialsContent = `
═══════════════════════════════════════════════════════════════
🔐 IDENTIFIANTS ADMIN PAR DÉFAUT
═══════════════════════════════════════════════════════════════
   Username: admin
   Password: ${password}

   ⚠️  IMPORTANT: Supprimez ce fichier après avoir noté le mot de passe!
   ⚠️  Changez-le immédiatement après la première connexion!
═══════════════════════════════════════════════════════════════
Généré le: ${new Date().toISOString()}
`;

      try {
        fs.writeFileSync(credentialsPath, credentialsContent, { mode: 0o600 });
        console.log('');
        console.log('═══════════════════════════════════════════════════════════════');
        console.log('🔐 ADMIN PAR DÉFAUT CRÉÉ');
        console.log('═══════════════════════════════════════════════════════════════');
        console.log(`   📄 Identifiants enregistrés dans: ${credentialsPath}`);
        console.log('   ⚠️  Supprimez ce fichier après avoir noté le mot de passe!');
        console.log('═══════════════════════════════════════════════════════════════');
        console.log('');
      } catch (fileError) {
        // Si impossible d'écrire le fichier, on le log quand même (dernier recours)
        console.error('⚠️  Impossible de créer le fichier credentials:', fileError.message);
        console.log(`   Password temporaire: ${password}`);
      }
    } else {
      password = defaultPassword;
      console.log('');
      console.log('✅ Admin créé avec DEFAULT_ADMIN_PASSWORD');
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    db.prepare(`
      INSERT INTO admins (id, username, password_hash, email, full_name, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(),
      'admin',
      hashedPassword,
      'admin@restaurant-orders.com',
      'Administrateur',
      'super_admin',
      Date.now()
    );
  }

  // Exécuter les migrations
  runMigrations(db);

  console.log('✅ Base de données des licences initialisée');
  return db;
}

/**
 * Exécute les migrations en attente
 */
function runMigrations(db) {
  // Créer la table de suivi des migrations si elle n'existe pas
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      executed_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Liste des migrations disponibles
  const migrationFiles = [
    { name: '003_cloud_mode', path: '../migrations/003_cloud_mode' },
    { name: '004_remove_licenses', path: '../migrations/004_remove_licenses' },
    { name: '005_populate_stock_movements', path: '../migrations/005_populate_stock_movements' },
    { name: '006_fix_payments_table', path: '../migrations/006_fix_payments_table' },
    { name: '007_subscription_system', path: '../migrations/007_subscription_system' },
    { name: '008_fix_cloud_sync_log', path: '../migrations/008_fix_cloud_sync_log' },
    { name: '009_fix_tables_schema', path: '../migrations/009_fix_tables_schema' },
    { name: '010_fix_all_schemas', path: '../migrations/010_fix_all_schemas' },
    { name: '011_fix_cloud_sync_log_constraint', path: '../migrations/011_fix_cloud_sync_log_constraint' },
  ];

  for (const migrationInfo of migrationFiles) {
    // Vérifier si la migration a déjà été exécutée
    const executed = db.prepare('SELECT * FROM migrations WHERE name = ?').get(migrationInfo.name);

    if (!executed) {
      try {
        const migration = require(migrationInfo.path);
        console.log(`[Migration] Exécution de ${migrationInfo.name}...`);
        migration.up(db);

        // Marquer comme exécutée
        db.prepare('INSERT INTO migrations (name) VALUES (?)').run(migrationInfo.name);
        console.log(`[Migration] ${migrationInfo.name} terminée avec succès`);
      } catch (error) {
        console.error(`[Migration] Erreur lors de ${migrationInfo.name}:`, error);
      }
    }
  }
}

function getDatabase() {
  if (!db) {
    initDatabase();
  }
  return db;
}

module.exports = {
  initDatabase,
  getDatabase
};
