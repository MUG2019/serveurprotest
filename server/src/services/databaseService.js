/**
 * Service de gestion de la base de données SQLite
 * Fournit toutes les opérations CRUD pour les commandes, menus, tables, etc.
 */

const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const XLSX = require('xlsx');

class DatabaseService {
  constructor(dbPath = './database.sqlite') {
    // Mode verbose uniquement en développement
    const isProduction = process.env.NODE_ENV === 'production';
    const dbOptions = isProduction ? {} : { verbose: console.log };

    this.db = new Database(dbPath, dbOptions);
    this.db.pragma('journal_mode = WAL'); // Write-Ahead Logging pour meilleures performances
    this.db.pragma('foreign_keys = ON'); // Activer les contraintes de clés étrangères

    // Optimisations de sécurité
    this.db.pragma('secure_delete = ON'); // Suppression sécurisée
  }

  /**
   * Initialise toutes les tables de la base de données
   */
  initializeTables() {
    const schema = `
      -- Table des sessions de facturation (additions)
      CREATE TABLE IF NOT EXISTS bill_sessions (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        status TEXT CHECK(status IN ('open', 'closed', 'paid')) DEFAULT 'open',
        total_amount REAL DEFAULT 0,
        paid_amount REAL DEFAULT 0,
        server_name TEXT,
        customers_count INTEGER DEFAULT 1,
        notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        closed_at INTEGER,
        paid_at INTEGER
      );

      -- Table des commandes
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        bill_session_id TEXT,
        total_amount REAL NOT NULL,
        general_notes TEXT,
        status TEXT CHECK(status IN ('new', 'preparing', 'ready', 'served', 'cancelled')) DEFAULT 'new',
        priority INTEGER DEFAULT 0,
        device_id TEXT NOT NULL,
        server_name TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        preparation_started_at INTEGER,
        ready_at INTEGER,
        served_at INTEGER,
        synced INTEGER DEFAULT 1,
        FOREIGN KEY (bill_session_id) REFERENCES bill_sessions(id) ON DELETE SET NULL
      );

      -- Table des articles de commande
      CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        menu_item_id TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price REAL NOT NULL,
        total_price REAL NOT NULL,
        notes TEXT,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      );

      -- Table des articles du menu
      CREATE TABLE IF NOT EXISTS menu_items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price REAL NOT NULL,
        description TEXT,
        image_url TEXT,
        available INTEGER DEFAULT 1,
        stock_quantity INTEGER, -- NULL = stock illimité
        sort_order INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      -- Table des catégories
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        sort_order INTEGER DEFAULT 0,
        icon TEXT,
        color TEXT DEFAULT '#6366F1'
      );

      -- Table des zones du restaurant
      CREATE TABLE IF NOT EXISTS zones (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        color TEXT DEFAULT '#3498db',
        sort_order INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL
      );

      -- Table des tables du restaurant
      CREATE TABLE IF NOT EXISTS tables (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        zone_id TEXT,
        status TEXT CHECK(status IN ('free', 'occupied', 'waiting_payment')) DEFAULT 'free',
        capacity INTEGER DEFAULT 4,
        occupied_since INTEGER,
        last_updated INTEGER NOT NULL,
        FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE SET NULL
      );

      -- Table des informations du restaurant
      CREATE TABLE IF NOT EXISTS restaurant_info (
        id INTEGER PRIMARY KEY CHECK (id = 1), -- Une seule ligne
        name TEXT NOT NULL DEFAULT 'Mon Restaurant',
        address TEXT,
        phone TEXT,
        email TEXT,
        website TEXT,
        opening_hours TEXT,
        tax_rate REAL DEFAULT 0,
        currency TEXT DEFAULT 'GNF',
        logo_url TEXT,
        updated_at INTEGER NOT NULL
      );

      -- Table de configuration
      CREATE TABLE IF NOT EXISTS device_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      -- Table des utilisateurs (serveurs, cuisiniers, admin, gestionnaire stock)
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        role TEXT CHECK(role IN ('admin', 'server', 'kitchen', 'stock_manager')) NOT NULL,
        email TEXT,
        phone TEXT,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_login INTEGER
      );

      -- Table des modes de paiement
      CREATE TABLE IF NOT EXISTS payment_methods (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        type TEXT CHECK(type IN ('cash', 'card', 'mobile', 'other')) DEFAULT 'cash',
        is_active INTEGER DEFAULT 1,
        sort_order INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      -- Table des paiements liés aux commandes
      CREATE TABLE IF NOT EXISTS order_payments (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        payment_method_id TEXT NOT NULL,
        amount REAL NOT NULL,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
        FOREIGN KEY (payment_method_id) REFERENCES payment_methods(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      );

      -- Table des mouvements de caisse
      CREATE TABLE IF NOT EXISTS cash_movements (
        id TEXT PRIMARY KEY,
        type TEXT CHECK(type IN ('opening', 'closing', 'deposit', 'withdrawal', 'sale', 'expense')) NOT NULL,
        amount REAL NOT NULL,
        balance REAL NOT NULL,
        notes TEXT,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        order_id TEXT,
        expense_id TEXT,
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (order_id) REFERENCES orders(id),
        FOREIGN KEY (expense_id) REFERENCES expenses(id)
      );

      -- Table des catégories de dépenses
      CREATE TABLE IF NOT EXISTS expense_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        icon TEXT,
        sort_order INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      -- Table des dépenses
      CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY,
        category_id TEXT NOT NULL,
        amount REAL NOT NULL,
        description TEXT,
        receipt_url TEXT,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        FOREIGN KEY (category_id) REFERENCES expense_categories(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      );

      -- Table des alertes
      CREATE TABLE IF NOT EXISTS alerts (
        id TEXT PRIMARY KEY,
        type TEXT CHECK(type IN ('stock_low', 'stock_out', 'order_delay', 'system')) NOT NULL,
        severity TEXT CHECK(severity IN ('info', 'warning', 'critical')) DEFAULT 'info',
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        data TEXT, -- JSON
        is_read INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        read_at INTEGER
      );

      -- Table des paramètres d'alertes
      CREATE TABLE IF NOT EXISTS alert_settings (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL UNIQUE,
        enabled INTEGER DEFAULT 1,
        threshold INTEGER,
        config TEXT -- JSON
      );

      -- Table des logs d'audit
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        old_value TEXT, -- JSON
        new_value TEXT, -- JSON
        ip_address TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );

      -- Table des appareils connectés
      CREATE TABLE IF NOT EXISTS connected_devices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id TEXT UNIQUE NOT NULL,
        device_name TEXT NOT NULL,
        device_type TEXT CHECK(device_type IN ('server', 'kitchen', 'admin', 'stock_manager')) NOT NULL,
        ip_address TEXT,
        last_seen INTEGER NOT NULL,
        is_online INTEGER DEFAULT 0,
        connected_at INTEGER,
        last_seen_at INTEGER
      );

      -- Table des logs d'activité
      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        device_id TEXT,
        action TEXT NOT NULL,
        details TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );

      -- Table des sauvegardes
      CREATE TABLE IF NOT EXISTS backups (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        file_path TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        type TEXT CHECK(type IN ('manual', 'auto')) DEFAULT 'manual',
        FOREIGN KEY (created_by) REFERENCES users(id)
      );

      -- ==================== NOUVELLES FONCTIONNALITÉS ====================

      -- Table des groupes de modificateurs (ex: "Cuisson", "Extras", "Sauces")
      CREATE TABLE IF NOT EXISTS modifier_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        min_selections INTEGER DEFAULT 0,
        max_selections INTEGER DEFAULT 1,
        is_required INTEGER DEFAULT 0,
        sort_order INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL
      );

      -- Table des modificateurs (ex: "Bien cuit", "Saignant", "Extra fromage")
      CREATE TABLE IF NOT EXISTS modifiers (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL,
        name TEXT NOT NULL,
        price_adjustment REAL DEFAULT 0,
        is_default INTEGER DEFAULT 0,
        is_available INTEGER DEFAULT 1,
        sort_order INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (group_id) REFERENCES modifier_groups(id) ON DELETE CASCADE
      );

      -- Table de liaison entre articles du menu et groupes de modificateurs
      CREATE TABLE IF NOT EXISTS menu_item_modifier_groups (
        id TEXT PRIMARY KEY,
        menu_item_id TEXT NOT NULL,
        modifier_group_id TEXT NOT NULL,
        sort_order INTEGER DEFAULT 0,
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
        FOREIGN KEY (modifier_group_id) REFERENCES modifier_groups(id) ON DELETE CASCADE,
        UNIQUE(menu_item_id, modifier_group_id)
      );

      -- Table des modificateurs sélectionnés pour un article de commande
      CREATE TABLE IF NOT EXISTS order_item_modifiers (
        id TEXT PRIMARY KEY,
        order_item_id TEXT NOT NULL,
        modifier_id TEXT NOT NULL,
        modifier_name TEXT NOT NULL,
        price_adjustment REAL DEFAULT 0,
        FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE
      );

      -- Table des allergènes
      CREATE TABLE IF NOT EXISTS allergens (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        icon TEXT,
        description TEXT,
        sort_order INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      -- Table de liaison entre articles du menu et allergènes
      CREATE TABLE IF NOT EXISTS menu_item_allergens (
        id TEXT PRIMARY KEY,
        menu_item_id TEXT NOT NULL,
        allergen_id TEXT NOT NULL,
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
        FOREIGN KEY (allergen_id) REFERENCES allergens(id) ON DELETE CASCADE,
        UNIQUE(menu_item_id, allergen_id)
      );

      -- Table des réservations
      CREATE TABLE IF NOT EXISTS reservations (
        id TEXT PRIMARY KEY,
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
        FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE SET NULL
      );

      -- Table des commandes à emporter
      CREATE TABLE IF NOT EXISTS takeaway_orders (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        customer_phone TEXT,
        pickup_time INTEGER,
        delivery_address TEXT,
        delivery_fee REAL DEFAULT 0,
        order_type TEXT CHECK(order_type IN ('pickup', 'delivery')) DEFAULT 'pickup',
        status TEXT CHECK(status IN ('pending', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled')) DEFAULT 'pending',
        notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      );

      -- Table des promotions et remises
      CREATE TABLE IF NOT EXISTS promotions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        discount_type TEXT CHECK(discount_type IN ('percentage', 'fixed_amount', 'buy_x_get_y')) NOT NULL,
        discount_value REAL NOT NULL,
        min_order_amount REAL DEFAULT 0,
        max_discount_amount REAL,
        start_date INTEGER NOT NULL,
        end_date INTEGER,
        is_active INTEGER DEFAULT 1,
        usage_limit INTEGER,
        usage_count INTEGER DEFAULT 0,
        applies_to TEXT CHECK(applies_to IN ('all', 'category', 'item')) DEFAULT 'all',
        applies_to_ids TEXT,
        promo_code TEXT UNIQUE,
        auto_apply INTEGER DEFAULT 0,
        happy_hour_start TEXT,
        happy_hour_end TEXT,
        happy_hour_days TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      -- Table des promotions appliquées aux commandes
      CREATE TABLE IF NOT EXISTS order_promotions (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        promotion_id TEXT NOT NULL,
        discount_amount REAL NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
        FOREIGN KEY (promotion_id) REFERENCES promotions(id)
      );

      -- Table des pourboires
      CREATE TABLE IF NOT EXISTS tips (
        id TEXT PRIMARY KEY,
        bill_session_id TEXT,
        order_id TEXT,
        server_id TEXT,
        amount REAL NOT NULL,
        payment_method_id TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (bill_session_id) REFERENCES bill_sessions(id) ON DELETE SET NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
        FOREIGN KEY (server_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (payment_method_id) REFERENCES payment_methods(id)
      );

      -- Table des transferts de table
      CREATE TABLE IF NOT EXISTS table_transfers (
        id TEXT PRIMARY KEY,
        bill_session_id TEXT NOT NULL,
        from_table TEXT NOT NULL,
        to_table TEXT NOT NULL,
        transferred_by TEXT,
        reason TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (bill_session_id) REFERENCES bill_sessions(id) ON DELETE CASCADE,
        FOREIGN KEY (transferred_by) REFERENCES users(id)
      );

      -- Table des clients (pour historique et fidélité)
      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT UNIQUE,
        email TEXT,
        address TEXT,
        notes TEXT,
        total_visits INTEGER DEFAULT 0,
        total_spent REAL DEFAULT 0,
        loyalty_points INTEGER DEFAULT 0,
        last_visit INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      -- Table du programme de fidélité
      CREATE TABLE IF NOT EXISTS loyalty_rewards (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        points_required INTEGER NOT NULL,
        reward_type TEXT CHECK(reward_type IN ('discount_percentage', 'discount_fixed', 'free_item')) NOT NULL,
        reward_value REAL NOT NULL,
        menu_item_id TEXT,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
      );

      -- Table des récompenses réclamées
      CREATE TABLE IF NOT EXISTS loyalty_claims (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL,
        reward_id TEXT NOT NULL,
        points_used INTEGER NOT NULL,
        bill_session_id TEXT,
        status TEXT CHECK(status IN ('pending', 'applied', 'expired')) DEFAULT 'pending',
        created_at INTEGER NOT NULL,
        applied_at INTEGER,
        expires_at INTEGER,
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
        FOREIGN KEY (reward_id) REFERENCES loyalty_rewards(id),
        FOREIGN KEY (bill_session_id) REFERENCES bill_sessions(id) ON DELETE SET NULL
      );

      -- Table des ingrédients
      CREATE TABLE IF NOT EXISTS ingredients (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        unit TEXT NOT NULL,
        current_stock REAL DEFAULT 0,
        min_stock_level REAL DEFAULT 0,
        cost_per_unit REAL DEFAULT 0,
        supplier TEXT,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      -- Table de liaison entre articles du menu et ingrédients
      CREATE TABLE IF NOT EXISTS menu_item_ingredients (
        id TEXT PRIMARY KEY,
        menu_item_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        quantity_used REAL NOT NULL,
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE,
        UNIQUE(menu_item_id, ingredient_id)
      );

      -- Table des mouvements de stock d'ingrédients
      CREATE TABLE IF NOT EXISTS ingredient_movements (
        id TEXT PRIMARY KEY,
        ingredient_id TEXT NOT NULL,
        type TEXT CHECK(type IN ('purchase', 'usage', 'waste', 'adjustment')) NOT NULL,
        quantity REAL NOT NULL,
        balance REAL NOT NULL,
        notes TEXT,
        reference_id TEXT,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(id)
      );

      -- Table pour stocker les temps de préparation estimés
      CREATE TABLE IF NOT EXISTS preparation_times (
        id TEXT PRIMARY KEY,
        menu_item_id TEXT,
        category TEXT,
        average_time_minutes INTEGER NOT NULL,
        rush_hour_multiplier REAL DEFAULT 1.5,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
      );

      -- Table des paramètres de notification sonore
      CREATE TABLE IF NOT EXISTS sound_settings (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL UNIQUE,
        sound_file TEXT,
        is_enabled INTEGER DEFAULT 1,
        volume REAL DEFAULT 1.0,
        repeat_count INTEGER DEFAULT 1,
        repeat_interval INTEGER DEFAULT 5000
      );

      -- Table des mouvements de caisse stock
      CREATE TABLE IF NOT EXISTS stock_cash_movements (
        id TEXT PRIMARY KEY,
        type TEXT CHECK(type IN ('opening', 'deposit', 'expense', 'withdrawal')) NOT NULL,
        amount REAL NOT NULL,
        balance REAL NOT NULL,
        description TEXT,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        main_cash_movement_id TEXT,
        expense_id TEXT,
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (main_cash_movement_id) REFERENCES cash_movements(id),
        FOREIGN KEY (expense_id) REFERENCES expenses(id)
      );

      -- Table des achats de stock (bons d'achat)
      CREATE TABLE IF NOT EXISTS stock_purchases (
        id TEXT PRIMARY KEY,
        reference TEXT,
        supplier TEXT,
        supplier_contact TEXT,
        notes TEXT,
        total_amount REAL NOT NULL DEFAULT 0,
        status TEXT CHECK(status IN ('pending', 'paid', 'partial', 'cancelled')) DEFAULT 'pending',
        paid_amount REAL DEFAULT 0,
        payment_method TEXT,
        payment_date INTEGER,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        FOREIGN KEY (created_by) REFERENCES users(id)
      );

      -- Table des articles d'un achat
      CREATE TABLE IF NOT EXISTS stock_purchase_items (
        id TEXT PRIMARY KEY,
        purchase_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        ingredient_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        unit_price REAL NOT NULL,
        total_price REAL NOT NULL,
        expiry_date INTEGER,
        batch_number TEXT,
        FOREIGN KEY (purchase_id) REFERENCES stock_purchases(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- Table des sorties de stock (bons de sortie vers cuisine)
      CREATE TABLE IF NOT EXISTS stock_outputs (
        id TEXT PRIMARY KEY,
        reference TEXT,
        destination TEXT DEFAULT 'cuisine',
        recipient_name TEXT,
        reason TEXT,
        notes TEXT,
        status TEXT CHECK(status IN ('pending', 'validated', 'cancelled')) DEFAULT 'pending',
        validated_at INTEGER,
        validated_by TEXT,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (validated_by) REFERENCES users(id)
      );

      -- Table des articles d'une sortie de stock
      CREATE TABLE IF NOT EXISTS stock_output_items (
        id TEXT PRIMARY KEY,
        output_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        ingredient_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        unit_cost REAL DEFAULT 0,
        total_cost REAL DEFAULT 0,
        FOREIGN KEY (output_id) REFERENCES stock_outputs(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- ==================== NOUVELLES TABLES GESTION STOCK AVANCÉE ====================

      -- Table des fournisseurs
      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        contact_name TEXT,
        phone TEXT,
        email TEXT,
        address TEXT,
        payment_terms TEXT,
        delivery_days TEXT,
        lead_time_days INTEGER DEFAULT 1,
        notes TEXT,
        is_active INTEGER DEFAULT 1,
        total_purchases REAL DEFAULT 0,
        total_orders INTEGER DEFAULT 0,
        rating INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      -- Table des catégories d'ingrédients
      CREATE TABLE IF NOT EXISTS ingredient_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        color TEXT DEFAULT '#6366F1',
        icon TEXT,
        sort_order INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL
      );

      -- Table des raisons de perte/gaspillage
      CREATE TABLE IF NOT EXISTS waste_reasons (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        severity TEXT CHECK(severity IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
        requires_approval INTEGER DEFAULT 0,
        sort_order INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL
      );

      -- Table des pertes de stock
      CREATE TABLE IF NOT EXISTS stock_waste (
        id TEXT PRIMARY KEY,
        ingredient_id TEXT NOT NULL,
        waste_reason_id TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        unit_cost REAL DEFAULT 0,
        total_cost REAL DEFAULT 0,
        batch_number TEXT,
        expiry_date INTEGER,
        notes TEXT,
        status TEXT CHECK(status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
        approved_by TEXT,
        approved_at INTEGER,
        rejection_reason TEXT,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
        FOREIGN KEY (waste_reason_id) REFERENCES waste_reasons(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (approved_by) REFERENCES users(id)
      );

      -- Table des sessions d'inventaire
      CREATE TABLE IF NOT EXISTS inventory_sessions (
        id TEXT PRIMARY KEY,
        reference TEXT,
        type TEXT CHECK(type IN ('full', 'partial', 'cycle', 'spot')) DEFAULT 'full',
        status TEXT CHECK(status IN ('draft', 'in_progress', 'completed', 'cancelled')) DEFAULT 'draft',
        scheduled_date INTEGER,
        started_at INTEGER,
        completed_at INTEGER,
        total_items INTEGER DEFAULT 0,
        items_counted INTEGER DEFAULT 0,
        total_variance_value REAL DEFAULT 0,
        notes TEXT,
        created_at INTEGER NOT NULL,
        created_by TEXT,
        completed_by TEXT,
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (completed_by) REFERENCES users(id)
      );

      -- Table des articles d'une session d'inventaire
      CREATE TABLE IF NOT EXISTS inventory_session_items (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        system_quantity REAL NOT NULL,
        counted_quantity REAL,
        variance REAL DEFAULT 0,
        variance_value REAL DEFAULT 0,
        variance_reason TEXT,
        counted_at INTEGER,
        counted_by TEXT,
        FOREIGN KEY (session_id) REFERENCES inventory_sessions(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
        FOREIGN KEY (counted_by) REFERENCES users(id)
      );

      -- Table de l'historique des alertes stock
      CREATE TABLE IF NOT EXISTS stock_alert_history (
        id TEXT PRIMARY KEY,
        ingredient_id TEXT NOT NULL,
        alert_type TEXT CHECK(alert_type IN ('low_stock', 'out_of_stock', 'expiring_soon', 'expired', 'reorder_point', 'overstock')) NOT NULL,
        severity TEXT CHECK(severity IN ('info', 'warning', 'critical')) DEFAULT 'warning',
        message TEXT NOT NULL,
        threshold_value REAL,
        current_value REAL,
        is_resolved INTEGER DEFAULT 0,
        resolved_at INTEGER,
        resolved_by TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
        FOREIGN KEY (resolved_by) REFERENCES users(id)
      );

      -- Table des lots/batches de stock
      CREATE TABLE IF NOT EXISTS stock_batches (
        id TEXT PRIMARY KEY,
        ingredient_id TEXT NOT NULL,
        batch_number TEXT NOT NULL,
        purchase_id TEXT,
        quantity_received REAL NOT NULL,
        quantity_remaining REAL NOT NULL,
        unit_cost REAL DEFAULT 0,
        expiry_date INTEGER,
        received_date INTEGER NOT NULL,
        status TEXT CHECK(status IN ('active', 'depleted', 'expired', 'recalled')) DEFAULT 'active',
        notes TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
        FOREIGN KEY (purchase_id) REFERENCES stock_purchases(id)
      );

      -- Table d'audit détaillé pour le gestionnaire de stock (visible par admin)
      CREATE TABLE IF NOT EXISTS stock_audit_log (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        user_role TEXT NOT NULL,
        action_type TEXT NOT NULL,
        action_category TEXT CHECK(action_category IN ('purchase', 'output', 'waste', 'adjustment', 'inventory', 'supplier', 'ingredient', 'batch', 'cash')) NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        entity_reference TEXT,
        description TEXT NOT NULL,
        old_value TEXT,
        new_value TEXT,
        quantity_change REAL,
        value_change REAL,
        ip_address TEXT,
        device_info TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );

      -- ==================== NOUVELLES TABLES PRO ====================

      -- Table des conversions d'unités
      CREATE TABLE IF NOT EXISTS unit_conversions (
        id TEXT PRIMARY KEY,
        from_unit TEXT NOT NULL,
        to_unit TEXT NOT NULL,
        factor REAL NOT NULL,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        UNIQUE(from_unit, to_unit)
      );

      -- Table des commandes d'achat (workflow complet)
      CREATE TABLE IF NOT EXISTS purchase_orders (
        id TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        supplier_id TEXT,
        supplier_name TEXT,
        status TEXT CHECK(status IN ('draft', 'submitted', 'approved', 'partially_received', 'received', 'invoiced', 'cancelled')) DEFAULT 'draft',
        priority TEXT CHECK(priority IN ('low', 'normal', 'high', 'urgent')) DEFAULT 'normal',
        expected_delivery_date INTEGER,
        actual_delivery_date INTEGER,
        submitted_at INTEGER,
        approved_at INTEGER,
        approved_by TEXT,
        received_at INTEGER,
        received_by TEXT,
        invoiced_at INTEGER,
        invoice_reference TEXT,
        subtotal REAL DEFAULT 0,
        tax_amount REAL DEFAULT 0,
        tax_rate REAL DEFAULT 0,
        total_amount REAL DEFAULT 0,
        discount_amount REAL DEFAULT 0,
        payment_status TEXT CHECK(payment_status IN ('unpaid', 'partial', 'paid')) DEFAULT 'unpaid',
        paid_amount REAL DEFAULT 0,
        payment_due_date INTEGER,
        notes TEXT,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
        FOREIGN KEY (approved_by) REFERENCES users(id),
        FOREIGN KEY (received_by) REFERENCES users(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      );

      -- Articles de la commande d'achat
      CREATE TABLE IF NOT EXISTS purchase_order_items (
        id TEXT PRIMARY KEY,
        purchase_order_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        ordered_quantity REAL NOT NULL,
        received_quantity REAL DEFAULT 0,
        unit_price REAL NOT NULL,
        total_price REAL NOT NULL,
        tax_rate REAL DEFAULT 0,
        tax_amount REAL DEFAULT 0,
        batch_number TEXT,
        expiry_date INTEGER,
        notes TEXT,
        FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- Retours fournisseurs
      CREATE TABLE IF NOT EXISTS supplier_returns (
        id TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        supplier_id TEXT NOT NULL,
        purchase_order_id TEXT,
        status TEXT CHECK(status IN ('draft', 'submitted', 'approved', 'shipped', 'credit_received', 'cancelled')) DEFAULT 'draft',
        return_reason TEXT NOT NULL,
        total_amount REAL DEFAULT 0,
        credit_note_reference TEXT,
        credit_amount REAL DEFAULT 0,
        notes TEXT,
        created_by TEXT,
        approved_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
        FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (approved_by) REFERENCES users(id)
      );

      -- Articles du retour fournisseur
      CREATE TABLE IF NOT EXISTS supplier_return_items (
        id TEXT PRIMARY KEY,
        return_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit_cost REAL NOT NULL,
        total_cost REAL NOT NULL,
        reason TEXT,
        batch_number TEXT,
        FOREIGN KEY (return_id) REFERENCES supplier_returns(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- Évaluations fournisseurs
      CREATE TABLE IF NOT EXISTS supplier_evaluations (
        id TEXT PRIMARY KEY,
        supplier_id TEXT NOT NULL,
        purchase_order_id TEXT,
        quality_score INTEGER CHECK(quality_score BETWEEN 1 AND 5),
        delivery_score INTEGER CHECK(delivery_score BETWEEN 1 AND 5),
        price_score INTEGER CHECK(price_score BETWEEN 1 AND 5),
        service_score INTEGER CHECK(service_score BETWEEN 1 AND 5),
        overall_score REAL,
        delivery_on_time INTEGER DEFAULT 1,
        quantity_correct INTEGER DEFAULT 1,
        quality_issues TEXT,
        comments TEXT,
        evaluated_by TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
        FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id),
        FOREIGN KEY (evaluated_by) REFERENCES users(id)
      );

      -- Photos/pièces jointes stock
      CREATE TABLE IF NOT EXISTS stock_photos (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        photo_type TEXT CHECK(photo_type IN ('delivery', 'damage', 'invoice', 'receipt', 'return', 'other')) DEFAULT 'other',
        file_path TEXT NOT NULL,
        file_name TEXT,
        file_size INTEGER,
        mime_type TEXT,
        description TEXT,
        uploaded_by TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (uploaded_by) REFERENCES users(id)
      );

      -- Budgets stock par période
      CREATE TABLE IF NOT EXISTS stock_budgets (
        id TEXT PRIMARY KEY,
        period_type TEXT CHECK(period_type IN ('weekly', 'monthly', 'quarterly', 'yearly')) NOT NULL,
        period_start INTEGER NOT NULL,
        period_end INTEGER NOT NULL,
        budget_amount REAL NOT NULL,
        spent_amount REAL DEFAULT 0,
        category_id TEXT,
        notes TEXT,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (category_id) REFERENCES ingredient_categories(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      );

      -- Emplacements de stockage
      CREATE TABLE IF NOT EXISTS stock_locations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        type TEXT CHECK(type IN ('warehouse', 'kitchen', 'bar', 'cold_room', 'freezer', 'dry_storage', 'other')) DEFAULT 'warehouse',
        description TEXT,
        address TEXT,
        is_default INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      -- Stock par emplacement
      CREATE TABLE IF NOT EXISTS stock_location_items (
        id TEXT PRIMARY KEY,
        location_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        quantity REAL DEFAULT 0,
        min_quantity REAL DEFAULT 0,
        max_quantity REAL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (location_id) REFERENCES stock_locations(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE,
        UNIQUE(location_id, ingredient_id)
      );

      -- Transferts inter-emplacements
      CREATE TABLE IF NOT EXISTS stock_transfers (
        id TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        from_location_id TEXT NOT NULL,
        to_location_id TEXT NOT NULL,
        status TEXT CHECK(status IN ('draft', 'in_transit', 'received', 'cancelled')) DEFAULT 'draft',
        notes TEXT,
        created_by TEXT,
        received_by TEXT,
        created_at INTEGER NOT NULL,
        received_at INTEGER,
        FOREIGN KEY (from_location_id) REFERENCES stock_locations(id),
        FOREIGN KEY (to_location_id) REFERENCES stock_locations(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (received_by) REFERENCES users(id)
      );

      -- Articles du transfert
      CREATE TABLE IF NOT EXISTS stock_transfer_items (
        id TEXT PRIMARY KEY,
        transfer_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        quantity REAL NOT NULL,
        batch_number TEXT,
        FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id) ON DELETE CASCADE,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- Historique prix ingrédients (pour valorisation FIFO/CMP)
      CREATE TABLE IF NOT EXISTS ingredient_price_history (
        id TEXT PRIMARY KEY,
        ingredient_id TEXT NOT NULL,
        unit_price REAL NOT NULL,
        quantity REAL NOT NULL,
        source TEXT CHECK(source IN ('purchase', 'adjustment', 'opening')) NOT NULL,
        reference_id TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- Profils saisonniers pour min/max dynamiques
      CREATE TABLE IF NOT EXISTS seasonal_profiles (
        id TEXT PRIMARY KEY,
        ingredient_id TEXT NOT NULL,
        month INTEGER CHECK(month BETWEEN 1 AND 12) NOT NULL,
        min_stock_level REAL,
        max_stock_level REAL,
        reorder_point REAL,
        reorder_quantity REAL,
        expected_daily_usage REAL,
        notes TEXT,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
        UNIQUE(ingredient_id, month)
      );

      -- Notifications stock
      CREATE TABLE IF NOT EXISTS stock_notifications (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        severity TEXT CHECK(severity IN ('info', 'warning', 'error', 'critical')) DEFAULT 'info',
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        data TEXT,
        target_role TEXT,
        target_user_id TEXT,
        is_read INTEGER DEFAULT 0,
        read_at INTEGER,
        is_pushed INTEGER DEFAULT 0,
        pushed_at INTEGER,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (target_user_id) REFERENCES users(id)
      );

      -- Table de suivi des changements pour la synchronisation cloud
      CREATE TABLE IF NOT EXISTS sync_changelog (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        action TEXT CHECK(action IN ('create', 'update', 'delete')) NOT NULL,
        data TEXT,
        sync_version INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        pushed INTEGER DEFAULT 0
      );

      -- État de synchronisation local
      CREATE TABLE IF NOT EXISTS sync_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      -- Index pour sync_changelog
      CREATE INDEX IF NOT EXISTS idx_sync_changelog_pushed ON sync_changelog(pushed) WHERE pushed = 0;
      CREATE INDEX IF NOT EXISTS idx_sync_changelog_version ON sync_changelog(sync_version);

      -- Index pour optimiser les requêtes
      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
      CREATE INDEX IF NOT EXISTS idx_orders_table ON orders(table_name);
      CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
      CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
      CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(category);
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
      CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active);
      CREATE INDEX IF NOT EXISTS idx_alerts_type ON alerts(type);
      CREATE INDEX IF NOT EXISTS idx_alerts_read ON alerts(is_read);
      CREATE INDEX IF NOT EXISTS idx_cash_movements_created ON cash_movements(created_at);
      CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

      -- Index pour les nouvelles tables
      CREATE INDEX IF NOT EXISTS idx_modifiers_group ON modifiers(group_id);
      CREATE INDEX IF NOT EXISTS idx_menu_item_modifier_groups_item ON menu_item_modifier_groups(menu_item_id);
      CREATE INDEX IF NOT EXISTS idx_order_item_modifiers_item ON order_item_modifiers(order_item_id);
      CREATE INDEX IF NOT EXISTS idx_menu_item_allergens_item ON menu_item_allergens(menu_item_id);
      CREATE INDEX IF NOT EXISTS idx_reservations_date ON reservations(reservation_date);
      CREATE INDEX IF NOT EXISTS idx_reservations_status ON reservations(status);
      CREATE INDEX IF NOT EXISTS idx_takeaway_orders_status ON takeaway_orders(status);
      CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions(is_active);
      CREATE INDEX IF NOT EXISTS idx_promotions_dates ON promotions(start_date, end_date);
      CREATE INDEX IF NOT EXISTS idx_tips_server ON tips(server_id);
      CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
      CREATE INDEX IF NOT EXISTS idx_ingredients_stock ON ingredients(current_stock);
      CREATE INDEX IF NOT EXISTS idx_ingredient_movements_ingredient ON ingredient_movements(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_purchases_created ON stock_purchases(created_at);
      CREATE INDEX IF NOT EXISTS idx_stock_purchases_supplier ON stock_purchases(supplier);
      CREATE INDEX IF NOT EXISTS idx_stock_purchases_status ON stock_purchases(status);
      CREATE INDEX IF NOT EXISTS idx_stock_purchase_items_purchase ON stock_purchase_items(purchase_id);
      CREATE INDEX IF NOT EXISTS idx_stock_purchase_items_ingredient ON stock_purchase_items(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_outputs_created ON stock_outputs(created_at);
      CREATE INDEX IF NOT EXISTS idx_stock_outputs_status ON stock_outputs(status);
      CREATE INDEX IF NOT EXISTS idx_stock_outputs_destination ON stock_outputs(destination);
      CREATE INDEX IF NOT EXISTS idx_stock_output_items_output ON stock_output_items(output_id);
      CREATE INDEX IF NOT EXISTS idx_stock_output_items_ingredient ON stock_output_items(ingredient_id);

      -- Index pour les nouvelles tables de gestion stock avancée
      CREATE INDEX IF NOT EXISTS idx_suppliers_active ON suppliers(is_active);
      CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(name);
      CREATE INDEX IF NOT EXISTS idx_ingredient_categories_active ON ingredient_categories(is_active);
      CREATE INDEX IF NOT EXISTS idx_waste_reasons_active ON waste_reasons(is_active);
      CREATE INDEX IF NOT EXISTS idx_stock_waste_ingredient ON stock_waste(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_waste_reason ON stock_waste(waste_reason_id);
      CREATE INDEX IF NOT EXISTS idx_stock_waste_status ON stock_waste(status);
      CREATE INDEX IF NOT EXISTS idx_stock_waste_created ON stock_waste(created_at);
      CREATE INDEX IF NOT EXISTS idx_inventory_sessions_status ON inventory_sessions(status);
      CREATE INDEX IF NOT EXISTS idx_inventory_sessions_created ON inventory_sessions(created_at);
      CREATE INDEX IF NOT EXISTS idx_inventory_session_items_session ON inventory_session_items(session_id);
      CREATE INDEX IF NOT EXISTS idx_inventory_session_items_ingredient ON inventory_session_items(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_alert_history_ingredient ON stock_alert_history(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_alert_history_type ON stock_alert_history(alert_type);
      CREATE INDEX IF NOT EXISTS idx_stock_alert_history_resolved ON stock_alert_history(is_resolved);
      CREATE INDEX IF NOT EXISTS idx_stock_batches_ingredient ON stock_batches(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_batches_expiry ON stock_batches(expiry_date);
      CREATE INDEX IF NOT EXISTS idx_stock_batches_status ON stock_batches(status);
      CREATE INDEX IF NOT EXISTS idx_stock_audit_log_user ON stock_audit_log(user_id);
      CREATE INDEX IF NOT EXISTS idx_stock_audit_log_category ON stock_audit_log(action_category);
      CREATE INDEX IF NOT EXISTS idx_stock_audit_log_created ON stock_audit_log(created_at);
      CREATE INDEX IF NOT EXISTS idx_stock_audit_log_entity ON stock_audit_log(entity_type, entity_id);

      -- Index nouvelles tables pro
      CREATE INDEX IF NOT EXISTS idx_unit_conversions_from ON unit_conversions(from_unit);
      CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);
      CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier ON purchase_orders(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_purchase_orders_created ON purchase_orders(created_at);
      CREATE INDEX IF NOT EXISTS idx_purchase_order_items_po ON purchase_order_items(purchase_order_id);
      CREATE INDEX IF NOT EXISTS idx_purchase_order_items_ingredient ON purchase_order_items(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_supplier_returns_supplier ON supplier_returns(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_supplier_returns_status ON supplier_returns(status);
      CREATE INDEX IF NOT EXISTS idx_supplier_evaluations_supplier ON supplier_evaluations(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_stock_photos_entity ON stock_photos(entity_type, entity_id);
      CREATE INDEX IF NOT EXISTS idx_stock_budgets_period ON stock_budgets(period_start, period_end);
      CREATE INDEX IF NOT EXISTS idx_stock_locations_active ON stock_locations(is_active);
      CREATE INDEX IF NOT EXISTS idx_stock_location_items_location ON stock_location_items(location_id);
      CREATE INDEX IF NOT EXISTS idx_stock_location_items_ingredient ON stock_location_items(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_transfers_status ON stock_transfers(status);
      CREATE INDEX IF NOT EXISTS idx_stock_transfers_from ON stock_transfers(from_location_id);
      CREATE INDEX IF NOT EXISTS idx_stock_transfers_to ON stock_transfers(to_location_id);
      CREATE INDEX IF NOT EXISTS idx_ingredient_price_history_ingredient ON ingredient_price_history(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_ingredient_price_history_created ON ingredient_price_history(created_at);
      CREATE INDEX IF NOT EXISTS idx_seasonal_profiles_ingredient ON seasonal_profiles(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_stock_notifications_read ON stock_notifications(is_read);
      CREATE INDEX IF NOT EXISTS idx_stock_notifications_role ON stock_notifications(target_role);
      CREATE INDEX IF NOT EXISTS idx_stock_notifications_created ON stock_notifications(created_at);

      -- ==================== NOUVELLES TABLES V3 ====================

      -- Recettes / Fiches techniques
      CREATE TABLE IF NOT EXISTS recipes (
        id TEXT PRIMARY KEY,
        menu_item_id TEXT,
        name TEXT NOT NULL,
        description TEXT,
        portions INTEGER DEFAULT 1,
        preparation_time INTEGER,
        cost_per_portion REAL DEFAULT 0,
        selling_price REAL DEFAULT 0,
        food_cost_percentage REAL DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS recipe_ingredients (
        id TEXT PRIMARY KEY,
        recipe_id TEXT NOT NULL,
        ingredient_id TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        cost REAL DEFAULT 0,
        notes TEXT,
        FOREIGN KEY (recipe_id) REFERENCES recipes(id),
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- Contrôle qualité réception
      CREATE TABLE IF NOT EXISTS quality_checks (
        id TEXT PRIMARY KEY,
        purchase_order_id TEXT,
        purchase_order_item_id TEXT,
        ingredient_id TEXT NOT NULL,
        batch_number TEXT,
        status TEXT CHECK(status IN ('pending','passed','failed','partial')) DEFAULT 'pending',
        temperature REAL,
        visual_check TEXT CHECK(visual_check IN ('ok','damaged','discolored','other')),
        packaging_check TEXT CHECK(packaging_check IN ('ok','damaged','open','other')),
        expiry_check TEXT CHECK(expiry_check IN ('ok','near_expiry','expired')),
        quantity_ordered REAL,
        quantity_received REAL,
        quantity_accepted REAL,
        quantity_rejected REAL DEFAULT 0,
        rejection_reason TEXT,
        notes TEXT,
        photos TEXT,
        checked_by TEXT,
        checked_at INTEGER,
        created_at INTEGER NOT NULL
      );

      -- Workflow approbation achats
      CREATE TABLE IF NOT EXISTS purchase_approvals (
        id TEXT PRIMARY KEY,
        purchase_order_id TEXT NOT NULL,
        requested_by TEXT NOT NULL,
        requested_by_name TEXT,
        approved_by TEXT,
        approved_by_name TEXT,
        status TEXT CHECK(status IN ('pending','approved','rejected')) DEFAULT 'pending',
        amount REAL NOT NULL,
        threshold_level TEXT CHECK(threshold_level IN ('low','medium','high')) DEFAULT 'low',
        rejection_reason TEXT,
        notes TEXT,
        requested_at INTEGER NOT NULL,
        responded_at INTEGER,
        FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id)
      );

      -- Unités de conditionnement
      CREATE TABLE IF NOT EXISTS packaging_units (
        id TEXT PRIMARY KEY,
        ingredient_id TEXT NOT NULL,
        purchase_unit TEXT NOT NULL,
        purchase_unit_label TEXT,
        consumption_unit TEXT NOT NULL,
        consumption_unit_label TEXT,
        units_per_package REAL NOT NULL,
        cost_per_package REAL DEFAULT 0,
        cost_per_unit REAL DEFAULT 0,
        is_default INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
      );

      -- File d'attente hors-ligne
      CREATE TABLE IF NOT EXISTS offline_queue (
        id TEXT PRIMARY KEY,
        action_type TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        method TEXT NOT NULL,
        payload TEXT,
        status TEXT CHECK(status IN ('pending','syncing','synced','failed')) DEFAULT 'pending',
        retry_count INTEGER DEFAULT 0,
        error_message TEXT,
        created_at INTEGER NOT NULL,
        synced_at INTEGER
      );

      -- Index nouvelles tables V3
      CREATE INDEX IF NOT EXISTS idx_recipes_menu_item ON recipes(menu_item_id);
      CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe ON recipe_ingredients(recipe_id);
      CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_ingredient ON recipe_ingredients(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_quality_checks_po ON quality_checks(purchase_order_id);
      CREATE INDEX IF NOT EXISTS idx_quality_checks_ingredient ON quality_checks(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_quality_checks_status ON quality_checks(status);
      CREATE INDEX IF NOT EXISTS idx_purchase_approvals_po ON purchase_approvals(purchase_order_id);
      CREATE INDEX IF NOT EXISTS idx_purchase_approvals_status ON purchase_approvals(status);
      CREATE INDEX IF NOT EXISTS idx_packaging_units_ingredient ON packaging_units(ingredient_id);
      CREATE INDEX IF NOT EXISTS idx_offline_queue_status ON offline_queue(status);
    `;

    this.db.exec(schema);
    console.log('✅ Schéma de base de données initialisé avec succès');

    // Migrations pour bases de données existantes
    this.runMigrations();
  }

  /**
   * Exécute les migrations pour ajouter les colonnes manquantes
   */
  runMigrations() {
    try {
      // Vérifier si stock_quantity existe dans menu_items
      const columns = this.db.prepare("PRAGMA table_info(menu_items)").all();
      const hasStockQuantity = columns.some(col => col.name === 'stock_quantity');

      if (!hasStockQuantity) {
        this.db.exec('ALTER TABLE menu_items ADD COLUMN stock_quantity INTEGER');
        console.log('✅ Migration: Colonne stock_quantity ajoutée à menu_items');
      }

      // Migration: Ajouter bill_session_id à orders si n'existe pas
      const orderColumns = this.db.prepare("PRAGMA table_info(orders)").all();
      const hasBillSessionId = orderColumns.some(col => col.name === 'bill_session_id');

      if (!hasBillSessionId) {
        this.db.exec('ALTER TABLE orders ADD COLUMN bill_session_id TEXT');
        console.log('✅ Migration: Colonne bill_session_id ajoutée à orders');
      }

      // Migration: Ajouter type à payment_methods si n'existe pas
      const paymentColumns = this.db.prepare("PRAGMA table_info(payment_methods)").all();
      const hasPaymentType = paymentColumns.some(col => col.name === 'type');

      if (!hasPaymentType) {
        this.db.exec("ALTER TABLE payment_methods ADD COLUMN type TEXT DEFAULT 'cash'");
        console.log('✅ Migration: Colonne type ajoutée à payment_methods');
      }

      // Migration: Ajouter colonnes de traçabilité à orders
      const orderColumnsForTracking = this.db.prepare("PRAGMA table_info(orders)").all();
      const existingOrderCols = orderColumnsForTracking.map(c => c.name);

      const newOrderColumns = [
        { name: 'order_type', sql: "ALTER TABLE orders ADD COLUMN order_type TEXT DEFAULT 'dine_in'" },
        { name: 'payment_method_id', sql: "ALTER TABLE orders ADD COLUMN payment_method_id TEXT" },
        { name: 'payment_status', sql: "ALTER TABLE orders ADD COLUMN payment_status TEXT DEFAULT 'pending'" },
        { name: 'customer_name', sql: "ALTER TABLE orders ADD COLUMN customer_name TEXT" },
        { name: 'customer_phone', sql: "ALTER TABLE orders ADD COLUMN customer_phone TEXT" },
        { name: 'delivery_address', sql: "ALTER TABLE orders ADD COLUMN delivery_address TEXT" },
      ];

      for (const col of newOrderColumns) {
        if (!existingOrderCols.includes(col.name)) {
          this.db.exec(col.sql);
          console.log(`✅ Migration: Colonne ${col.name} ajoutée à orders`);
        }
      }

      // Migration: Ajouter color à categories si n'existe pas
      const categoryColumns = this.db.prepare("PRAGMA table_info(categories)").all();
      const hasCategoryColor = categoryColumns.some(col => col.name === 'color');

      if (!hasCategoryColor) {
        this.db.exec("ALTER TABLE categories ADD COLUMN color TEXT DEFAULT '#6366F1'");
        console.log('✅ Migration: Colonne color ajoutée à categories');
      }

      // Migration: Ajouter colonnes de traçabilité à bill_sessions
      const billSessionColumns = this.db.prepare("PRAGMA table_info(bill_sessions)").all();
      const existingBillCols = billSessionColumns.map(c => c.name);

      const newBillSessionColumns = [
        { name: 'payment_method_id', sql: "ALTER TABLE bill_sessions ADD COLUMN payment_method_id TEXT" },
        { name: 'payment_method_name', sql: "ALTER TABLE bill_sessions ADD COLUMN payment_method_name TEXT" },
      ];

      for (const col of newBillSessionColumns) {
        if (!existingBillCols.includes(col.name)) {
          this.db.exec(col.sql);
          console.log(`✅ Migration: Colonne ${col.name} ajoutée à bill_sessions`);
        }
      }

      // Migration: Créer la table bill_session_payments si elle n'existe pas
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS bill_session_payments (
          id TEXT PRIMARY KEY,
          bill_session_id TEXT NOT NULL,
          payment_method_id TEXT NOT NULL,
          amount REAL NOT NULL,
          created_at INTEGER NOT NULL,
          created_by TEXT,
          FOREIGN KEY (bill_session_id) REFERENCES bill_sessions(id) ON DELETE CASCADE,
          FOREIGN KEY (payment_method_id) REFERENCES payment_methods(id),
          FOREIGN KEY (created_by) REFERENCES users(id)
        )
      `);
      console.log('✅ Migration: Table bill_session_payments vérifiée/créée');

      // Créer les index pour bill_sessions (après migration si nécessaire)
      this.db.exec(`
        CREATE INDEX IF NOT EXISTS idx_orders_bill_session ON orders(bill_session_id);
        CREATE INDEX IF NOT EXISTS idx_bill_sessions_table ON bill_sessions(table_name);
        CREATE INDEX IF NOT EXISTS idx_bill_sessions_status ON bill_sessions(status);
        CREATE INDEX IF NOT EXISTS idx_bill_session_payments_session ON bill_session_payments(bill_session_id);
      `);

      // Initialiser les informations du restaurant si elles n'existent pas
      const restaurantInfo = this.db.prepare('SELECT * FROM restaurant_info WHERE id = 1').get();
      if (!restaurantInfo) {
        this.db.prepare(`
          INSERT INTO restaurant_info (id, name, updated_at)
          VALUES (1, 'Mon Restaurant', ?)
        `).run(Date.now());
        console.log('✅ Migration: Informations du restaurant initialisées');
      }

      // Initialiser les modes de paiement par défaut
      const paymentCount = this.db.prepare('SELECT COUNT(*) as count FROM payment_methods').get();
      if (paymentCount.count === 0) {
        const defaultPayments = [
          { id: uuidv4(), name: 'Espèces', type: 'cash', sort_order: 1 },
          { id: uuidv4(), name: 'Carte bancaire', type: 'card', sort_order: 2 },
          { id: uuidv4(), name: 'Mobile Money', type: 'mobile', sort_order: 3 },
          { id: uuidv4(), name: 'Virement', type: 'other', sort_order: 4 },
        ];

        const insertPayment = this.db.prepare(`
          INSERT INTO payment_methods (id, name, type, sort_order, is_active, created_at)
          VALUES (?, ?, ?, ?, 1, ?)
        `);

        for (const payment of defaultPayments) {
          insertPayment.run(payment.id, payment.name, payment.type, payment.sort_order, Date.now());
        }
        console.log('✅ Migration: Modes de paiement par défaut créés');
      }

      // Initialiser les catégories de dépenses par défaut
      const expenseCatCount = this.db.prepare('SELECT COUNT(*) as count FROM expense_categories').get();
      if (expenseCatCount.count === 0) {
        const defaultExpenseCategories = [
          { id: uuidv4(), name: 'Achats alimentaires', icon: '🛒', sort_order: 1 },
          { id: uuidv4(), name: 'Équipement', icon: '🔧', sort_order: 2 },
          { id: uuidv4(), name: 'Entretien', icon: '🧹', sort_order: 3 },
          { id: uuidv4(), name: 'Utilities', icon: '💡', sort_order: 4 },
          { id: uuidv4(), name: 'Salaires', icon: '💰', sort_order: 5 },
          { id: uuidv4(), name: 'Marketing', icon: '📢', sort_order: 6 },
          { id: uuidv4(), name: 'Autres', icon: '📝', sort_order: 7 },
        ];

        const insertExpenseCat = this.db.prepare(`
          INSERT INTO expense_categories (id, name, icon, sort_order, created_at)
          VALUES (?, ?, ?, ?, ?)
        `);

        for (const cat of defaultExpenseCategories) {
          insertExpenseCat.run(cat.id, cat.name, cat.icon, cat.sort_order, Date.now());
        }
        console.log('✅ Migration: Catégories de dépenses par défaut créées');
      }

      // Initialiser les paramètres d'alertes par défaut
      const alertSettingsCount = this.db.prepare('SELECT COUNT(*) as count FROM alert_settings').get();
      if (alertSettingsCount.count === 0) {
        const defaultAlertSettings = [
          { id: uuidv4(), type: 'stock_low', enabled: 1, threshold: 5 },
          { id: uuidv4(), type: 'stock_out', enabled: 1, threshold: 0 },
          { id: uuidv4(), type: 'order_delay', enabled: 1, threshold: 30 }, // minutes
        ];

        const insertAlertSetting = this.db.prepare(`
          INSERT INTO alert_settings (id, type, enabled, threshold)
          VALUES (?, ?, ?, ?)
        `);

        for (const setting of defaultAlertSettings) {
          insertAlertSetting.run(setting.id, setting.type, setting.enabled, setting.threshold);
        }
        console.log('✅ Migration: Paramètres d\'alertes par défaut créés');
      }

      // Créer un utilisateur admin par défaut si aucun n'existe
      const userCount = this.db.prepare('SELECT COUNT(*) as count FROM users').get();
      if (userCount.count === 0) {
        // Mot de passe: admin123 (hashé avec bcrypt)
        const bcrypt = require('bcryptjs');
        const hash = bcrypt.hashSync('admin123', 10);

        this.db.prepare(`
          INSERT INTO users (id, username, password_hash, full_name, role, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(uuidv4(), 'admin', hash, 'Administrateur', 'admin', 1, Date.now(), Date.now());
        console.log('✅ Migration: Utilisateur admin par défaut créé (username: admin, password: admin123)');
      }

      // Initialiser les allergènes par défaut
      const allergenCount = this.db.prepare('SELECT COUNT(*) as count FROM allergens').get();
      if (allergenCount.count === 0) {
        const defaultAllergens = [
          { name: 'Gluten', icon: '🌾', description: 'Blé, seigle, orge, avoine' },
          { name: 'Crustacés', icon: '🦐', description: 'Crevettes, crabes, homards' },
          { name: 'Œufs', icon: '🥚', description: 'Œufs et produits à base d\'œufs' },
          { name: 'Poisson', icon: '🐟', description: 'Poissons et produits à base de poisson' },
          { name: 'Arachides', icon: '🥜', description: 'Cacahuètes et produits à base d\'arachides' },
          { name: 'Soja', icon: '🫘', description: 'Soja et produits à base de soja' },
          { name: 'Lait', icon: '🥛', description: 'Lait et produits laitiers' },
          { name: 'Fruits à coque', icon: '🌰', description: 'Noix, noisettes, amandes' },
          { name: 'Céleri', icon: '🥬', description: 'Céleri et produits à base de céleri' },
          { name: 'Moutarde', icon: '🟡', description: 'Moutarde et produits à base de moutarde' },
          { name: 'Sésame', icon: '⚪', description: 'Graines de sésame' },
          { name: 'Sulfites', icon: '🍷', description: 'Anhydride sulfureux et sulfites' },
          { name: 'Lupin', icon: '🌸', description: 'Lupin et produits à base de lupin' },
          { name: 'Mollusques', icon: '🦪', description: 'Moules, huîtres, calmars' },
        ];

        const insertAllergen = this.db.prepare(`
          INSERT INTO allergens (id, name, icon, description, sort_order, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `);

        defaultAllergens.forEach((allergen, index) => {
          insertAllergen.run(uuidv4(), allergen.name, allergen.icon, allergen.description, index + 1, Date.now());
        });
        console.log('✅ Migration: Allergènes par défaut créés');
      }

      // Initialiser les paramètres sonores par défaut
      const soundCount = this.db.prepare('SELECT COUNT(*) as count FROM sound_settings').get();
      if (soundCount.count === 0) {
        const defaultSounds = [
          { event_type: 'new_order', is_enabled: 1, volume: 1.0, repeat_count: 3, repeat_interval: 5000 },
          { event_type: 'order_ready', is_enabled: 1, volume: 1.0, repeat_count: 2, repeat_interval: 3000 },
          { event_type: 'order_served', is_enabled: 0, volume: 0.5, repeat_count: 1, repeat_interval: 0 },
          { event_type: 'new_reservation', is_enabled: 1, volume: 0.8, repeat_count: 1, repeat_interval: 0 },
          { event_type: 'low_stock', is_enabled: 1, volume: 1.0, repeat_count: 1, repeat_interval: 0 },
        ];

        const insertSound = this.db.prepare(`
          INSERT INTO sound_settings (id, event_type, is_enabled, volume, repeat_count, repeat_interval)
          VALUES (?, ?, ?, ?, ?, ?)
        `);

        defaultSounds.forEach(sound => {
          insertSound.run(uuidv4(), sound.event_type, sound.is_enabled, sound.volume, sound.repeat_count, sound.repeat_interval);
        });
        console.log('✅ Migration: Paramètres sonores par défaut créés');
      }

      // Initialiser quelques groupes de modificateurs par défaut
      const modifierGroupCount = this.db.prepare('SELECT COUNT(*) as count FROM modifier_groups').get();
      if (modifierGroupCount.count === 0) {
        const timestamp = Date.now();

        // Groupe Cuisson
        const cuissonGroupId = uuidv4();
        this.db.prepare(`
          INSERT INTO modifier_groups (id, name, description, min_selections, max_selections, is_required, sort_order, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(cuissonGroupId, 'Cuisson', 'Niveau de cuisson pour les viandes', 1, 1, 1, 1, 1, timestamp);

        const cuissonModifiers = [
          { name: 'Bleu', price: 0, is_default: 0 },
          { name: 'Saignant', price: 0, is_default: 0 },
          { name: 'À point', price: 0, is_default: 1 },
          { name: 'Bien cuit', price: 0, is_default: 0 },
        ];

        const insertModifier = this.db.prepare(`
          INSERT INTO modifiers (id, group_id, name, price_adjustment, is_default, is_available, sort_order, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

        cuissonModifiers.forEach((mod, index) => {
          insertModifier.run(uuidv4(), cuissonGroupId, mod.name, mod.price, mod.is_default, 1, index + 1, timestamp);
        });

        // Groupe Extras
        const extrasGroupId = uuidv4();
        this.db.prepare(`
          INSERT INTO modifier_groups (id, name, description, min_selections, max_selections, is_required, sort_order, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(extrasGroupId, 'Extras', 'Suppléments disponibles', 0, 5, 0, 2, 1, timestamp);

        const extraModifiers = [
          { name: 'Extra fromage', price: 1500 },
          { name: 'Extra bacon', price: 2000 },
          { name: 'Extra sauce', price: 500 },
          { name: 'Oignons caramélisés', price: 1000 },
        ];

        extraModifiers.forEach((mod, index) => {
          insertModifier.run(uuidv4(), extrasGroupId, mod.name, mod.price, 0, 1, index + 1, timestamp);
        });

        // Groupe Sans (pour les allergies/préférences)
        const sansGroupId = uuidv4();
        this.db.prepare(`
          INSERT INTO modifier_groups (id, name, description, min_selections, max_selections, is_required, sort_order, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(sansGroupId, 'Sans', 'Retirer des ingrédients', 0, 10, 0, 3, 1, timestamp);

        const sansModifiers = [
          { name: 'Sans oignon', price: 0 },
          { name: 'Sans tomate', price: 0 },
          { name: 'Sans sauce', price: 0 },
          { name: 'Sans gluten', price: 0 },
          { name: 'Sans lactose', price: 0 },
        ];

        sansModifiers.forEach((mod, index) => {
          insertModifier.run(uuidv4(), sansGroupId, mod.name, mod.price, 0, 1, index + 1, timestamp);
        });

        console.log('✅ Migration: Groupes de modificateurs par défaut créés');
      }

      // Migration: Mettre à jour la contrainte CHECK pour connected_devices (ajouter stock_manager)
      try {
        // Vérifier si la migration est nécessaire en testant l'insertion
        const testStmt = this.db.prepare(`
          SELECT sql FROM sqlite_master WHERE type='table' AND name='connected_devices'
        `);
        const tableInfo = testStmt.get();

        if (tableInfo && tableInfo.sql && !tableInfo.sql.includes('stock_manager')) {
          console.log('🔄 Migration: Mise à jour de connected_devices pour supporter stock_manager...');

          // Créer la nouvelle table avec la bonne contrainte
          this.db.exec(`
            CREATE TABLE IF NOT EXISTS connected_devices_new (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              device_id TEXT UNIQUE NOT NULL,
              device_name TEXT NOT NULL,
              device_type TEXT CHECK(device_type IN ('server', 'kitchen', 'admin', 'stock_manager')) NOT NULL,
              ip_address TEXT,
              last_seen INTEGER NOT NULL,
              is_online INTEGER DEFAULT 0,
              connected_at INTEGER,
              last_seen_at INTEGER
            )
          `);

          // Copier les données existantes
          this.db.exec(`
            INSERT OR IGNORE INTO connected_devices_new (device_id, device_name, device_type, ip_address, last_seen, is_online, connected_at)
            SELECT device_id, device_name, device_type, ip_address, last_seen, is_online, connected_at
            FROM connected_devices
          `);

          // Supprimer l'ancienne table et renommer la nouvelle
          this.db.exec('DROP TABLE connected_devices');
          this.db.exec('ALTER TABLE connected_devices_new RENAME TO connected_devices');

          console.log('✅ Migration: connected_devices mis à jour avec support stock_manager');
        }
      } catch (migrationError) {
        console.log('Migration connected_devices déjà effectuée ou non nécessaire');
      }

      // Migration: Mettre à jour la contrainte CHECK pour users (ajouter stock_manager)
      try {
        const usersTableInfo = this.db.prepare(`
          SELECT sql FROM sqlite_master WHERE type='table' AND name='users'
        `).get();

        if (usersTableInfo && usersTableInfo.sql && !usersTableInfo.sql.includes('stock_manager')) {
          console.log('🔄 Migration: Mise à jour de users pour supporter stock_manager...');

          // Créer la nouvelle table avec la bonne contrainte
          this.db.exec(`
            CREATE TABLE IF NOT EXISTS users_new (
              id TEXT PRIMARY KEY,
              username TEXT NOT NULL UNIQUE,
              password_hash TEXT NOT NULL,
              full_name TEXT NOT NULL,
              role TEXT CHECK(role IN ('admin', 'server', 'kitchen', 'stock_manager')) NOT NULL,
              email TEXT,
              phone TEXT,
              is_active INTEGER DEFAULT 1,
              created_at INTEGER NOT NULL,
              updated_at INTEGER NOT NULL,
              last_login INTEGER
            )
          `);

          // Copier les données existantes
          this.db.exec(`
            INSERT OR IGNORE INTO users_new (id, username, password_hash, full_name, role, email, phone, is_active, created_at, updated_at, last_login)
            SELECT id, username, password_hash, full_name, role, email, phone, is_active, created_at, updated_at, last_login
            FROM users
          `);

          // Supprimer l'ancienne table et renommer la nouvelle
          this.db.exec('DROP TABLE users');
          this.db.exec('ALTER TABLE users_new RENAME TO users');

          // Recréer les index
          this.db.exec('CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)');
          this.db.exec('CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active)');

          console.log('✅ Migration: users mis à jour avec support stock_manager');
        }
      } catch (migrationError) {
        console.log('Migration users déjà effectuée ou non nécessaire:', migrationError.message);
      }

      // Migration: Ajouter 'cancelled' à la contrainte status des orders
      try {
        const orderTableSql = this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'").get();
        if (orderTableSql && orderTableSql.sql && !orderTableSql.sql.includes('cancelled')) {
          console.log('🔄 Migration: Mise à jour contrainte status orders...');

          // Lire les colonnes existantes de la table orders
          const existingCols = this.db.prepare("PRAGMA table_info(orders)").all().map(c => c.name);

          // Colonnes de la nouvelle table
          const newTableCols = [
            'id', 'table_name', 'bill_session_id', 'total_amount', 'general_notes',
            'status', 'priority', 'device_id', 'server_name', 'created_at', 'updated_at',
            'preparation_started_at', 'ready_at', 'served_at', 'synced',
            'order_type', 'payment_method_id', 'payment_status',
            'customer_name', 'customer_phone', 'delivery_address'
          ];

          // Colonnes communes (existent dans les deux)
          const commonCols = newTableCols.filter(c => existingCols.includes(c));
          const colList = commonCols.join(', ');

          this.db.exec('PRAGMA foreign_keys=OFF');
          // Supprimer la table temporaire si elle existe (échec précédent)
          this.db.exec('DROP TABLE IF EXISTS orders_new');
          this.db.exec(`
            CREATE TABLE orders_new (
              id TEXT PRIMARY KEY,
              table_name TEXT NOT NULL,
              bill_session_id TEXT,
              total_amount REAL NOT NULL,
              general_notes TEXT,
              status TEXT CHECK(status IN ('new', 'preparing', 'ready', 'served', 'cancelled')) DEFAULT 'new',
              priority INTEGER DEFAULT 0,
              device_id TEXT NOT NULL,
              server_name TEXT,
              created_at INTEGER NOT NULL,
              updated_at INTEGER NOT NULL,
              preparation_started_at INTEGER,
              ready_at INTEGER,
              served_at INTEGER,
              synced INTEGER DEFAULT 1,
              order_type TEXT DEFAULT 'dine_in',
              payment_method_id TEXT,
              payment_status TEXT DEFAULT 'pending',
              customer_name TEXT,
              customer_phone TEXT,
              delivery_address TEXT,
              FOREIGN KEY (bill_session_id) REFERENCES bill_sessions(id) ON DELETE SET NULL
            )
          `);
          this.db.exec(`INSERT INTO orders_new (${colList}) SELECT ${colList} FROM orders`);
          this.db.exec('DROP TABLE orders');
          this.db.exec('ALTER TABLE orders_new RENAME TO orders');
          this.db.exec('CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)');
          this.db.exec('CREATE INDEX IF NOT EXISTS idx_orders_table ON orders(table_name)');
          this.db.exec('CREATE INDEX IF NOT EXISTS idx_orders_bill_session ON orders(bill_session_id)');
          this.db.exec('PRAGMA foreign_keys=ON');
          console.log('✅ Migration: Contrainte status orders mise à jour (cancelled ajouté)');
        }
      } catch (migrationError) {
        console.log('Migration orders status:', migrationError.message);
        try { this.db.exec('PRAGMA foreign_keys=ON'); } catch(e) {}
      }

      // Migration: Ajouter les colonnes de liaison à stock_cash_movements
      try {
        const stockCashColumns = this.db.prepare("PRAGMA table_info(stock_cash_movements)").all();
        const hasMainCashMovementId = stockCashColumns.some(col => col.name === 'main_cash_movement_id');

        if (!hasMainCashMovementId) {
          this.db.exec("ALTER TABLE stock_cash_movements ADD COLUMN main_cash_movement_id TEXT");
          this.db.exec("ALTER TABLE stock_cash_movements ADD COLUMN expense_id TEXT");
          console.log('✅ Migration: Colonnes de liaison ajoutées à stock_cash_movements');
        }
      } catch (migrationError) {
        console.log('Migration stock_cash_movements colonnes déjà effectuée ou table inexistante');
      }

      // ==================== MIGRATIONS GESTION STOCK AVANCÉE ====================

      // Migration: Ajouter les nouvelles colonnes à ingredients
      try {
        const ingredientColumns = this.db.prepare("PRAGMA table_info(ingredients)").all();
        const existingIngredientCols = ingredientColumns.map(c => c.name);

        const newIngredientColumns = [
          { name: 'category_id', sql: "ALTER TABLE ingredients ADD COLUMN category_id TEXT" },
          { name: 'supplier_id', sql: "ALTER TABLE ingredients ADD COLUMN supplier_id TEXT" },
          { name: 'max_stock_level', sql: "ALTER TABLE ingredients ADD COLUMN max_stock_level REAL DEFAULT 0" },
          { name: 'reorder_point', sql: "ALTER TABLE ingredients ADD COLUMN reorder_point REAL DEFAULT 0" },
          { name: 'reorder_quantity', sql: "ALTER TABLE ingredients ADD COLUMN reorder_quantity REAL DEFAULT 0" },
          { name: 'last_purchase_date', sql: "ALTER TABLE ingredients ADD COLUMN last_purchase_date INTEGER" },
          { name: 'last_purchase_price', sql: "ALTER TABLE ingredients ADD COLUMN last_purchase_price REAL" },
          { name: 'average_daily_usage', sql: "ALTER TABLE ingredients ADD COLUMN average_daily_usage REAL DEFAULT 0" },
          { name: 'storage_location', sql: "ALTER TABLE ingredients ADD COLUMN storage_location TEXT" },
          { name: 'barcode', sql: "ALTER TABLE ingredients ADD COLUMN barcode TEXT" },
        ];

        for (const col of newIngredientColumns) {
          if (!existingIngredientCols.includes(col.name)) {
            this.db.exec(col.sql);
            console.log(`✅ Migration: Colonne ${col.name} ajoutée à ingredients`);
          }
        }
      } catch (migrationError) {
        console.log('Migration ingredients colonnes:', migrationError.message);
      }

      // Migration: Initialiser les catégories d'ingrédients par défaut
      try {
        const ingredientCatCount = this.db.prepare('SELECT COUNT(*) as count FROM ingredient_categories').get();
        if (ingredientCatCount.count === 0) {
          const defaultCategories = [
            { name: 'Viandes', color: '#EF4444', icon: '🥩' },
            { name: 'Poissons & Fruits de mer', color: '#3B82F6', icon: '🐟' },
            { name: 'Légumes', color: '#22C55E', icon: '🥬' },
            { name: 'Fruits', color: '#F97316', icon: '🍎' },
            { name: 'Produits laitiers', color: '#FBBF24', icon: '🧀' },
            { name: 'Céréales & Féculents', color: '#A855F7', icon: '🌾' },
            { name: 'Épices & Condiments', color: '#EC4899', icon: '🌶️' },
            { name: 'Huiles & Graisses', color: '#84CC16', icon: '🫒' },
            { name: 'Boissons', color: '#06B6D4', icon: '🥤' },
            { name: 'Produits secs', color: '#8B5CF6', icon: '📦' },
            { name: 'Surgelés', color: '#0EA5E9', icon: '❄️' },
            { name: 'Autres', color: '#6B7280', icon: '📋' },
          ];

          const insertCat = this.db.prepare(`
            INSERT INTO ingredient_categories (id, name, color, icon, sort_order, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
          `);

          defaultCategories.forEach((cat, index) => {
            insertCat.run(uuidv4(), cat.name, cat.color, cat.icon, index + 1, Date.now());
          });
          console.log('✅ Migration: Catégories d\'ingrédients par défaut créées');
        }
      } catch (migrationError) {
        console.log('Migration catégories ingrédients:', migrationError.message);
      }

      // Migration: Initialiser les raisons de perte par défaut
      try {
        const wasteReasonCount = this.db.prepare('SELECT COUNT(*) as count FROM waste_reasons').get();
        if (wasteReasonCount.count === 0) {
          const defaultReasons = [
            { name: 'Péremption', description: 'Produit périmé ou date limite dépassée', severity: 'medium', requires_approval: 0 },
            { name: 'Détérioration', description: 'Produit abîmé, moisi ou dégradé', severity: 'medium', requires_approval: 0 },
            { name: 'Casse', description: 'Emballage cassé ou produit renversé', severity: 'low', requires_approval: 0 },
            { name: 'Erreur de préparation', description: 'Plat raté ou erreur en cuisine', severity: 'low', requires_approval: 0 },
            { name: 'Retour client', description: 'Plat retourné par le client', severity: 'medium', requires_approval: 0 },
            { name: 'Vol/Disparition', description: 'Stock manquant inexpliqué', severity: 'critical', requires_approval: 1 },
            { name: 'Qualité insuffisante', description: 'Produit ne répondant pas aux standards', severity: 'medium', requires_approval: 0 },
            { name: 'Contamination', description: 'Produit contaminé ou suspect', severity: 'critical', requires_approval: 1 },
            { name: 'Surplus', description: 'Excédent de production non utilisable', severity: 'low', requires_approval: 0 },
            { name: 'Autre', description: 'Autre raison à préciser', severity: 'medium', requires_approval: 0 },
          ];

          const insertReason = this.db.prepare(`
            INSERT INTO waste_reasons (id, name, description, severity, requires_approval, sort_order, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?)
          `);

          defaultReasons.forEach((reason, index) => {
            insertReason.run(uuidv4(), reason.name, reason.description, reason.severity, reason.requires_approval, index + 1, Date.now());
          });
          console.log('✅ Migration: Raisons de perte par défaut créées');
        }
      } catch (migrationError) {
        console.log('Migration raisons de perte:', migrationError.message);
      }

      // ==================== MIGRATIONS PRO V2 ====================

      // Migration: Nouvelles colonnes ingredients pour valorisation, TVA, multi-location
      try {
        const ingredientCols2 = this.db.prepare("PRAGMA table_info(ingredients)").all().map(c => c.name);
        const newIngCols2 = [
          { name: 'valuation_method', sql: "ALTER TABLE ingredients ADD COLUMN valuation_method TEXT DEFAULT 'weighted_average'" },
          { name: 'tax_rate', sql: "ALTER TABLE ingredients ADD COLUMN tax_rate REAL DEFAULT 0" },
          { name: 'default_location_id', sql: "ALTER TABLE ingredients ADD COLUMN default_location_id TEXT" },
          { name: 'photo_url', sql: "ALTER TABLE ingredients ADD COLUMN photo_url TEXT" },
          { name: 'secondary_unit', sql: "ALTER TABLE ingredients ADD COLUMN secondary_unit TEXT" },
          { name: 'conversion_factor', sql: "ALTER TABLE ingredients ADD COLUMN conversion_factor REAL" },
          { name: 'abc_class', sql: "ALTER TABLE ingredients ADD COLUMN abc_class TEXT DEFAULT 'C'" },
          { name: 'last_inventory_date', sql: "ALTER TABLE ingredients ADD COLUMN last_inventory_date INTEGER" },
          { name: 'total_consumed_30d', sql: "ALTER TABLE ingredients ADD COLUMN total_consumed_30d REAL DEFAULT 0" },
          { name: 'turnover_rate', sql: "ALTER TABLE ingredients ADD COLUMN turnover_rate REAL DEFAULT 0" },
        ];
        for (const col of newIngCols2) {
          if (!ingredientCols2.includes(col.name)) {
            this.db.exec(col.sql);
            console.log(`✅ Migration V2: Colonne ${col.name} ajoutée à ingredients`);
          }
        }
      } catch (e) { console.log('Migration V2 ingredients:', e.message); }

      // Migration: Nouvelles colonnes suppliers pour évaluation
      try {
        const supplierCols = this.db.prepare("PRAGMA table_info(suppliers)").all().map(c => c.name);
        const newSupCols = [
          { name: 'quality_score', sql: "ALTER TABLE suppliers ADD COLUMN quality_score REAL DEFAULT 0" },
          { name: 'delivery_score', sql: "ALTER TABLE suppliers ADD COLUMN delivery_score REAL DEFAULT 0" },
          { name: 'price_score', sql: "ALTER TABLE suppliers ADD COLUMN price_score REAL DEFAULT 0" },
          { name: 'overall_score', sql: "ALTER TABLE suppliers ADD COLUMN overall_score REAL DEFAULT 0" },
          { name: 'total_evaluations', sql: "ALTER TABLE suppliers ADD COLUMN total_evaluations INTEGER DEFAULT 0" },
          { name: 'on_time_delivery_rate', sql: "ALTER TABLE suppliers ADD COLUMN on_time_delivery_rate REAL DEFAULT 0" },
          { name: 'tax_id', sql: "ALTER TABLE suppliers ADD COLUMN tax_id TEXT" },
          { name: 'bank_details', sql: "ALTER TABLE suppliers ADD COLUMN bank_details TEXT" },
          { name: 'default_tax_rate', sql: "ALTER TABLE suppliers ADD COLUMN default_tax_rate REAL DEFAULT 0" },
        ];
        for (const col of newSupCols) {
          if (!supplierCols.includes(col.name)) {
            this.db.exec(col.sql);
            console.log(`✅ Migration V2: Colonne ${col.name} ajoutée à suppliers`);
          }
        }
      } catch (e) { console.log('Migration V2 suppliers:', e.message); }

      // Migration: Nouvelles colonnes stock_audit_log pour plus de catégories
      try {
        const auditCols = this.db.prepare("PRAGMA table_info(stock_audit_log)").all().map(c => c.name);
        if (!auditCols.includes('location_id')) {
          this.db.exec("ALTER TABLE stock_audit_log ADD COLUMN location_id TEXT");
          console.log('✅ Migration V2: Colonne location_id ajoutée à stock_audit_log');
        }
      } catch (e) { console.log('Migration V2 audit:', e.message); }

      // Migration: Conversions d'unités par défaut
      try {
        const convCount = this.db.prepare('SELECT COUNT(*) as count FROM unit_conversions').get();
        if (convCount.count === 0) {
          const defaultConversions = [
            { from: 'kg', to: 'g', factor: 1000 },
            { from: 'g', to: 'kg', factor: 0.001 },
            { from: 'L', to: 'ml', factor: 1000 },
            { from: 'ml', to: 'L', factor: 0.001 },
            { from: 'kg', to: 'mg', factor: 1000000 },
            { from: 'L', to: 'cl', factor: 100 },
            { from: 'cl', to: 'L', factor: 0.01 },
            { from: 'carton', to: 'piece', factor: 12 },
            { from: 'douzaine', to: 'piece', factor: 12 },
            { from: 'caisse', to: 'piece', factor: 24 },
          ];
          const insertConv = this.db.prepare(
            'INSERT INTO unit_conversions (id, from_unit, to_unit, factor, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
          );
          for (const c of defaultConversions) {
            insertConv.run(uuidv4(), c.from, c.to, c.factor, Date.now());
          }
          console.log('✅ Migration V2: Conversions d\'unités par défaut créées');
        }
      } catch (e) { console.log('Migration V2 conversions:', e.message); }

      // Migration: Emplacement par défaut
      try {
        const locCount = this.db.prepare('SELECT COUNT(*) as count FROM stock_locations').get();
        if (locCount.count === 0) {
          const defaultLocations = [
            { name: 'Stock principal', type: 'warehouse', is_default: 1 },
            { name: 'Cuisine', type: 'kitchen', is_default: 0 },
            { name: 'Chambre froide', type: 'cold_room', is_default: 0 },
            { name: 'Congelateur', type: 'freezer', is_default: 0 },
            { name: 'Stock sec', type: 'dry_storage', is_default: 0 },
            { name: 'Bar', type: 'bar', is_default: 0 },
          ];
          const insertLoc = this.db.prepare(
            'INSERT INTO stock_locations (id, name, type, is_default, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
          );
          for (const loc of defaultLocations) {
            insertLoc.run(uuidv4(), loc.name, loc.type, loc.is_default, Date.now(), Date.now());
          }
          console.log('✅ Migration V2: Emplacements par défaut créés');
        }
      } catch (e) { console.log('Migration V2 locations:', e.message); }

      // ==================== MIGRATIONS V3 ====================

      // Migration: Colonnes max_stock_level et reorder_point pour ingredients
      try {
        const ingColsV3 = this.db.prepare("PRAGMA table_info(ingredients)").all().map(c => c.name);
        const newIngColsV3 = [
          { name: 'max_stock_level', sql: "ALTER TABLE ingredients ADD COLUMN max_stock_level REAL DEFAULT 0" },
          { name: 'reorder_point', sql: "ALTER TABLE ingredients ADD COLUMN reorder_point REAL DEFAULT 0" },
          { name: 'supplier_id', sql: "ALTER TABLE ingredients ADD COLUMN supplier_id TEXT" },
          { name: 'barcode', sql: "ALTER TABLE ingredients ADD COLUMN barcode TEXT" },
          { name: 'last_purchase_date', sql: "ALTER TABLE ingredients ADD COLUMN last_purchase_date INTEGER" },
          { name: 'last_purchase_price', sql: "ALTER TABLE ingredients ADD COLUMN last_purchase_price REAL" },
        ];
        for (const col of newIngColsV3) {
          if (!ingColsV3.includes(col.name)) {
            this.db.exec(col.sql);
            console.log(`✅ Migration V3: Colonne ${col.name} ajoutée à ingredients`);
          }
        }
      } catch (e) { console.log('Migration V3 ingredients:', e.message); }

      // Migration: Créer les tables V3 pour bases existantes
      try {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY, menu_item_id TEXT, name TEXT NOT NULL, description TEXT, portions INTEGER DEFAULT 1, preparation_time INTEGER, cost_per_portion REAL DEFAULT 0, selling_price REAL DEFAULT 0, food_cost_percentage REAL DEFAULT 0, is_active INTEGER DEFAULT 1, created_by TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS recipe_ingredients (id TEXT PRIMARY KEY, recipe_id TEXT NOT NULL, ingredient_id TEXT NOT NULL, quantity REAL NOT NULL, unit TEXT NOT NULL, cost REAL DEFAULT 0, notes TEXT);
          CREATE TABLE IF NOT EXISTS quality_checks (id TEXT PRIMARY KEY, purchase_order_id TEXT, purchase_order_item_id TEXT, ingredient_id TEXT NOT NULL, batch_number TEXT, status TEXT DEFAULT 'pending', temperature REAL, visual_check TEXT, packaging_check TEXT, expiry_check TEXT, quantity_ordered REAL, quantity_received REAL, quantity_accepted REAL, quantity_rejected REAL DEFAULT 0, rejection_reason TEXT, notes TEXT, photos TEXT, checked_by TEXT, checked_at INTEGER, created_at INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS purchase_approvals (id TEXT PRIMARY KEY, purchase_order_id TEXT NOT NULL, requested_by TEXT NOT NULL, requested_by_name TEXT, approved_by TEXT, approved_by_name TEXT, status TEXT DEFAULT 'pending', amount REAL NOT NULL, threshold_level TEXT DEFAULT 'low', rejection_reason TEXT, notes TEXT, requested_at INTEGER NOT NULL, responded_at INTEGER);
          CREATE TABLE IF NOT EXISTS packaging_units (id TEXT PRIMARY KEY, ingredient_id TEXT NOT NULL, purchase_unit TEXT NOT NULL, purchase_unit_label TEXT, consumption_unit TEXT NOT NULL, consumption_unit_label TEXT, units_per_package REAL NOT NULL, cost_per_package REAL DEFAULT 0, cost_per_unit REAL DEFAULT 0, is_default INTEGER DEFAULT 1, created_at INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS offline_queue (id TEXT PRIMARY KEY, action_type TEXT NOT NULL, endpoint TEXT NOT NULL, method TEXT NOT NULL, payload TEXT, status TEXT DEFAULT 'pending', retry_count INTEGER DEFAULT 0, error_message TEXT, created_at INTEGER NOT NULL, synced_at INTEGER);
        `);
        console.log('✅ Migration V3: Tables V3 créées');
      } catch (e) { console.log('Migration V3 tables:', e.message); }

    } catch (error) {
      console.error('❌ Erreur lors des migrations:', error);
    }
  }

  // ==================== HELPERS BATCH LOADING ====================

  /**
   * Charge les items de plusieurs commandes en une seule requête (évite N+1)
   * @param {string[]} orderIds - Liste des IDs de commandes
   * @returns {Map<string, Array>} Map orderId -> items[]
   */
  _loadOrderItemsBatch(orderIds) {
    if (!orderIds || orderIds.length === 0) {
      return new Map();
    }

    // Utiliser une seule requête avec IN clause
    const placeholders = orderIds.map(() => '?').join(',');
    const items = this.db.prepare(`
      SELECT * FROM order_items
      WHERE order_id IN (${placeholders})
      ORDER BY order_id, id
    `).all(...orderIds);

    // Grouper par order_id
    const itemsMap = new Map();
    for (const item of items) {
      if (!itemsMap.has(item.order_id)) {
        itemsMap.set(item.order_id, []);
      }
      itemsMap.get(item.order_id).push(item);
    }

    return itemsMap;
  }

  /**
   * Attache les items aux commandes de manière optimisée (batch)
   * @param {Array} orders - Liste des commandes
   * @returns {Array} Commandes avec leurs items
   */
  _attachItemsToOrders(orders) {
    if (!orders || orders.length === 0) {
      return [];
    }

    const orderIds = orders.map(o => o.id);
    const itemsMap = this._loadOrderItemsBatch(orderIds);

    return orders.map(order => ({
      ...order,
      items: itemsMap.get(order.id) || []
    }));
  }

  // ==================== COMMANDES ====================

  /**
   * Crée une nouvelle commande
   * Si bill_session_id est fourni, la commande est ajoutée à cette session
   * Sinon, une nouvelle session est créée automatiquement
   */
  createOrder(order) {
    // Generate ID if not provided
    const orderId = order.id || uuidv4();

    // Vérifier si la commande existe déjà (évite les doublons lors de la sync)
    const existingOrder = this.db.prepare('SELECT id FROM orders WHERE id = ?').get(orderId);
    if (existingOrder) {
      console.log(`📋 Commande ${orderId} existe déjà, ignorée`);
      return this.getOrderById(orderId);
    }

    const insertOrder = this.db.prepare(`
      INSERT INTO orders (id, table_name, bill_session_id, total_amount, general_notes, status, priority, device_id, server_name, created_at, updated_at, order_type, payment_method_id, payment_status, customer_name, customer_phone, delivery_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertItem = this.db.prepare(`
      INSERT INTO order_items (id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const timestamp = order.created_at || Date.now();

    let billSessionId = order.bill_session_id;

    const transaction = this.db.transaction(() => {
      // Si pas de session fournie, vérifier s'il y en a une ouverte ou en créer une
      if (!billSessionId) {
        const existingSession = this.getOpenBillSessionByTable(order.table_name);
        if (existingSession) {
          billSessionId = existingSession.id;
        } else {
          // Créer une nouvelle session
          const newSession = this.createBillSession({
            table_name: order.table_name,
            server_name: order.server_name
          });
          billSessionId = newSession.id;
        }
      }

      insertOrder.run(
        orderId,
        order.table_name,
        billSessionId,
        order.total_amount,
        order.general_notes || null,
        order.status || 'new',
        order.priority || 0,
        order.device_id,
        order.server_name || null,
        timestamp,
        order.updated_at || timestamp,
        // Nouveaux champs de traçabilité
        order.order_type || 'dine_in',
        order.payment_method_id || null,
        order.payment_status || 'pending',
        order.customer_name || null,
        order.customer_phone || null,
        order.delivery_address || null
      );

      order.items.forEach(item => {
        insertItem.run(
          item.id || uuidv4(),
          orderId,
          item.menu_item_id,
          item.name,
          item.category,
          item.quantity,
          item.unit_price,
          item.total_price,
          item.notes || null
        );

        // Décrémenter le stock dans la transaction
        this.decrementStock(item.menu_item_id, item.quantity);
      });

      // Mettre à jour le total de la session
      this.updateBillSessionTotal(billSessionId);

      // Mettre à jour le statut de la table
      this.updateTableStatus(order.table_name, 'occupied');
    });

    transaction();

    const createdOrder = this.getOrderById(orderId);
    createdOrder.bill_session_id = billSessionId;
    return createdOrder;
  }

  /**
   * Récupère une commande par son ID avec ses articles
   */
  getOrderById(orderId) {
    const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return null;

    const items = this.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
    return { ...order, items };
  }

  /**
   * Récupère toutes les commandes d'une session de facturation
   */
  getOrdersByBillSession(billSessionId) {
    const orders = this.db.prepare(`
      SELECT * FROM orders
      WHERE bill_session_id = ?
      ORDER BY created_at ASC
    `).all(billSessionId);

    return this._attachItemsToOrders(orders);
  }

  /**
   * Récupère toutes les commandes avec filtrage optionnel par statut
   */
  getOrders(status = null, limit = 100) {
    let query = 'SELECT * FROM orders';
    const params = [];

    if (status) {
      query += ' WHERE status = ?';
      params.push(status);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);

    const orders = this.db.prepare(query).all(...params);

    return this._attachItemsToOrders(orders);
  }

  /**
   * Récupère les commandes actives (non servies)
   */
  getActiveOrders() {
    const orders = this.db.prepare(`
      SELECT * FROM orders
      WHERE status IN ('new', 'preparing', 'ready')
      ORDER BY
        CASE status
          WHEN 'new' THEN 1
          WHEN 'preparing' THEN 2
          WHEN 'ready' THEN 3
        END,
        created_at ASC
    `).all();

    return this._attachItemsToOrders(orders);
  }

  /**
   * Récupère les commandes par statut
   */
  getOrdersByStatus(status) {
    const orders = this.db.prepare(`
      SELECT * FROM orders
      WHERE status = ?
      ORDER BY created_at DESC
    `).all(status);

    return this._attachItemsToOrders(orders);
  }

  /**
   * Récupère les commandes par période
   */
  getOrdersByPeriod(start, end) {
    const orders = this.db.prepare(`
      SELECT * FROM orders
      WHERE created_at >= ? AND created_at <= ?
      ORDER BY created_at DESC
    `).all(start, end);

    return this._attachItemsToOrders(orders);
  }

  /**
   * Récupère toutes les commandes avec une limite
   */
  getAllOrders(limit = 500) {
    const orders = this.db.prepare(`
      SELECT * FROM orders
      ORDER BY created_at DESC
      LIMIT ?
    `).all(limit);

    return this._attachItemsToOrders(orders);
  }

  /**
   * Met à jour le statut d'une commande
   */
  updateOrderStatus(orderId, status, timestamp = null) {
    const updates = { status, updated_at: Date.now() };

    // Mettre à jour les timestamps selon le statut
    if (status === 'preparing') {
      updates.preparation_started_at = timestamp || Date.now();
    } else if (status === 'ready') {
      updates.ready_at = timestamp || Date.now();
    } else if (status === 'served') {
      updates.served_at = timestamp || Date.now();
    }

    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE orders SET ${setClause} WHERE id = ?`);
    stmt.run(...values, orderId);

    // Si la commande est servie, libérer la table
    if (status === 'served') {
      const order = this.getOrderById(orderId);
      if (order) {
        const otherActiveOrders = this.db.prepare(`
          SELECT COUNT(*) as count FROM orders
          WHERE table_name = ? AND status != 'served' AND id != ?
        `).get(order.table_name, orderId);

        if (otherActiveOrders.count === 0) {
          this.updateTableStatus(order.table_name, 'waiting_payment');
        }
      }
    }

    return this.getOrderById(orderId);
  }

  /**
   * Supprime une commande
   */
  deleteOrder(orderId) {
    const stmt = this.db.prepare('DELETE FROM orders WHERE id = ?');
    return stmt.run(orderId);
  }

  /**
   * Met à jour une commande (items, notes, total)
   */
  updateOrder(orderId, updates) {
    const { items, general_notes, total_amount } = updates;

    const transaction = this.db.transaction(() => {
      // Mettre à jour les infos de la commande
      const orderUpdates = {
        updated_at: Date.now(),
      };
      if (general_notes !== undefined) {
        orderUpdates.general_notes = general_notes;
      }
      if (total_amount !== undefined) {
        orderUpdates.total_amount = total_amount;
      }

      const setClause = Object.keys(orderUpdates).map(key => `${key} = ?`).join(', ');
      const values = Object.values(orderUpdates);

      this.db.prepare(`UPDATE orders SET ${setClause} WHERE id = ?`).run(...values, orderId);

      // Si des items sont fournis, remplacer les anciens
      if (items && items.length > 0) {
        // Supprimer les anciens items
        this.db.prepare('DELETE FROM order_items WHERE order_id = ?').run(orderId);

        // Ajouter les nouveaux items
        const insertItem = this.db.prepare(`
          INSERT INTO order_items (id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        items.forEach(item => {
          insertItem.run(
            item.id || require('uuid').v4(),
            orderId,
            item.menu_item_id,
            item.name,
            item.category,
            item.quantity,
            item.unit_price,
            item.total_price,
            item.notes || null
          );
        });

        // Recalculer le total si pas fourni
        if (total_amount === undefined) {
          const newTotal = items.reduce((sum, item) => sum + item.total_price, 0);
          this.db.prepare('UPDATE orders SET total_amount = ? WHERE id = ?').run(newTotal, orderId);
        }
      }

      // Mettre à jour le total de la session si la commande en a une
      const order = this.db.prepare('SELECT bill_session_id FROM orders WHERE id = ?').get(orderId);
      if (order && order.bill_session_id) {
        this.updateBillSessionTotal(order.bill_session_id);
      }
    });

    transaction();

    return this.getOrderById(orderId);
  }

  /**
   * Ajoute des articles à une commande existante (sans supprimer les existants)
   */
  addItemsToOrder(orderId, newItems) {
    const insertItem = this.db.prepare(`
      INSERT INTO order_items (id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const transaction = this.db.transaction(() => {
      // Ajouter les nouveaux items
      newItems.forEach(item => {
        insertItem.run(
          item.id || require('uuid').v4(),
          orderId,
          item.menu_item_id,
          item.name,
          item.category,
          item.quantity,
          item.unit_price,
          item.total_price,
          item.notes || null
        );
      });

      // Recalculer le total de la commande
      const allItems = this.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      const newTotal = allItems.reduce((sum, item) => sum + item.total_price, 0);

      this.db.prepare('UPDATE orders SET total_amount = ?, updated_at = ? WHERE id = ?')
        .run(newTotal, Date.now(), orderId);

      // Mettre à jour le total de la session
      const order = this.db.prepare('SELECT bill_session_id FROM orders WHERE id = ?').get(orderId);
      if (order && order.bill_session_id) {
        this.updateBillSessionTotal(order.bill_session_id);
      }
    });

    transaction();

    return this.getOrderById(orderId);
  }

  // ==================== MENU ====================

  /**
   * Crée un article de menu
   */
  createMenuItem(item) {
    const stmt = this.db.prepare(`
      INSERT INTO menu_items (id, name, category, price, description, image_url, available, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const id = item.id || uuidv4();
    stmt.run(
      id,
      item.name,
      item.category,
      item.price,
      item.description || null,
      item.image_url || null,
      item.available !== undefined ? item.available : 1,
      item.sort_order || 0,
      item.created_at || Date.now(),
      item.updated_at || Date.now()
    );

    const result = this.getMenuItemById(id);
    this.trackChange('menu_item', id, 'create', result);
    return result;
  }

  /**
   * Récupère un article de menu par ID
   */
  getMenuItemById(id) {
    return this.db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
  }

  /**
   * Récupère tous les articles du menu
   */
  getAllMenuItems() {
    return this.db.prepare('SELECT * FROM menu_items ORDER BY category, sort_order, name').all();
  }

  /**
   * Récupère les articles par catégorie
   */
  getMenuItemsByCategory(category) {
    return this.db.prepare('SELECT * FROM menu_items WHERE category = ? ORDER BY sort_order, name').all(category);
  }

  /**
   * Met à jour un article de menu
   */
  updateMenuItem(id, updates) {
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE menu_items SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getMenuItemById(id);
    this.trackChange('menu_item', id, 'update', result);
    return result;
  }

  /**
   * Supprime un article de menu
   */
  deleteMenuItem(id) {
    const stmt = this.db.prepare('DELETE FROM menu_items WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('menu_item', id, 'delete', null);
    return result;
  }

  // ==================== CATÉGORIES ====================

  /**
   * Crée une catégorie
   */
  createCategory(category) {
    const stmt = this.db.prepare(`
      INSERT INTO categories (id, name, sort_order, icon)
      VALUES (?, ?, ?, ?)
    `);

    const id = category.id || uuidv4();
    stmt.run(id, category.name, category.sort_order || 0, category.icon || null);

    const result = this.getCategoryById(id);
    this.trackChange('category', id, 'create', result);
    return result;
  }

  /**
   * Récupère une catégorie par ID
   */
  getCategoryById(id) {
    return this.db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  }

  /**
   * Récupère toutes les catégories
   */
  getAllCategories() {
    return this.db.prepare('SELECT * FROM categories ORDER BY sort_order, name').all();
  }

  /**
   * Met à jour une catégorie
   */
  updateCategory(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE categories SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getCategoryById(id);
    this.trackChange('category', id, 'update', result);
    return result;
  }

  /**
   * Supprime une catégorie
   */
  deleteCategory(id) {
    const stmt = this.db.prepare('DELETE FROM categories WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('category', id, 'delete', null);
    return result;
  }

  // ==================== ZONES ====================

  /**
   * Crée une zone
   */
  createZone(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO zones (id, name, description, color, sort_order, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.name,
      data.description || null,
      data.color || '#3498db',
      data.sort_order || 0,
      data.is_active !== false ? 1 : 0,
      Date.now()
    );

    const result = this.getZoneById(id);
    this.trackChange('zone', id, 'create', result);
    return result;
  }

  /**
   * Récupère une zone par ID
   */
  getZoneById(id) {
    return this.db.prepare('SELECT * FROM zones WHERE id = ?').get(id);
  }

  /**
   * Récupère toutes les zones
   */
  getAllZones() {
    return this.db.prepare('SELECT * FROM zones ORDER BY sort_order, name').all();
  }

  /**
   * Met à jour une zone
   */
  updateZone(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE zones SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getZoneById(id);
    this.trackChange('zone', id, 'update', result);
    return result;
  }

  /**
   * Supprime une zone
   */
  deleteZone(id) {
    const stmt = this.db.prepare('DELETE FROM zones WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('zone', id, 'delete', null);
    return result;
  }

  // ==================== TABLES ====================

  /**
   * Crée une table
   */
  createTable(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO tables (id, table_name, zone_id, status, capacity, last_updated, occupied_since)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.table_name,
      data.zone_id || null,
      data.status || 'free',
      data.capacity || 4,
      Date.now(),
      null
    );

    const result = this.getTableById(id);
    this.trackChange('table', id, 'create', result);
    return result;
  }

  /**
   * Crée ou met à jour une table (compatibilité)
   */
  upsertTable(tableName, status = 'free') {
    // Chercher si la table existe déjà par nom
    let table = this.db.prepare('SELECT * FROM tables WHERE table_name = ?').get(tableName);

    if (table) {
      return this.updateTableStatus(table.id, status);
    } else {
      return this.createTable({ table_name: tableName, status });
    }
  }

  /**
   * Récupère une table par ID
   */
  getTableById(id) {
    return this.db.prepare(`
      SELECT t.*, z.name as zone_name, z.color as zone_color
      FROM tables t
      LEFT JOIN zones z ON t.zone_id = z.id
      WHERE t.id = ?
    `).get(id);
  }

  /**
   * Récupère une table par numéro/nom (compatibilité)
   */
  getTableByNumber(tableName) {
    return this.db.prepare(`
      SELECT t.*, z.name as zone_name, z.color as zone_color
      FROM tables t
      LEFT JOIN zones z ON t.zone_id = z.id
      WHERE t.table_name = ? OR t.id = ?
    `).get(tableName, tableName);
  }

  /**
   * Récupère une table par nom avec zone (alias)
   */
  getTableByNameWithZone(tableName) {
    return this.getTableByNumber(tableName);
  }

  /**
   * Récupère toutes les tables
   */
  getAllTables() {
    return this.db.prepare(`
      SELECT t.*, z.name as zone_name, z.color as zone_color
      FROM tables t
      LEFT JOIN zones z ON t.zone_id = z.id
      ORDER BY z.sort_order, z.name, t.table_name
    `).all();
  }

  /**
   * Récupère les tables par zone
   */
  getTablesByZone(zoneId) {
    return this.db.prepare(`
      SELECT t.*, z.name as zone_name, z.color as zone_color
      FROM tables t
      LEFT JOIN zones z ON t.zone_id = z.id
      WHERE t.zone_id = ?
      ORDER BY t.table_name
    `).all(zoneId);
  }

  /**
   * Récupère les tables sans zone
   */
  getTablesWithoutZone() {
    return this.db.prepare(`
      SELECT * FROM tables WHERE zone_id IS NULL ORDER BY table_name
    `).all();
  }

  /**
   * Met à jour une table
   */
  updateTable(id, updates) {
    const allowedFields = ['table_name', 'zone_id', 'status', 'capacity'];
    const filteredUpdates = {};

    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        filteredUpdates[key] = updates[key];
      }
    }

    filteredUpdates.last_updated = Date.now();

    const setClause = Object.keys(filteredUpdates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(filteredUpdates);

    const stmt = this.db.prepare(`UPDATE tables SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getTableById(id);
    this.trackChange('table', id, 'update', result);
    return result;
  }

  /**
   * Met à jour le statut d'une table
   */
  updateTableStatus(tableId, status) {
    const occupiedSince = status === 'occupied' ? Date.now() : null;
    const stmt = this.db.prepare(`
      UPDATE tables
      SET status = ?, last_updated = ?, occupied_since = ?
      WHERE id = ? OR table_name = ?
    `);

    stmt.run(status, Date.now(), occupiedSince, tableId, tableId);
    return this.getTableByNumber(tableId);
  }

  /**
   * Supprime une table
   */
  deleteTable(id) {
    const stmt = this.db.prepare('DELETE FROM tables WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('table', id, 'delete', null);
    return result;
  }

  /**
   * Réinitialise toutes les tables (fin de service)
   */
  resetAllTables() {
    const stmt = this.db.prepare(`
      UPDATE tables
      SET status = 'free', occupied_since = NULL, last_updated = ?
    `);

    return stmt.run(Date.now());
  }

  // ==================== SESSIONS DE FACTURATION (ADDITIONS) ====================

  /**
   * Crée une nouvelle session de facturation pour une table
   */
  createBillSession(data) {
    const id = uuidv4();
    const timestamp = Date.now();

    const stmt = this.db.prepare(`
      INSERT INTO bill_sessions (id, table_name, status, total_amount, paid_amount, server_name, customers_count, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.table_name,
      'open',
      0,
      0,
      data.server_name || null,
      data.customers_count || 1,
      data.notes || null,
      timestamp,
      timestamp
    );

    // Mettre la table en statut occupé
    this.updateTableStatus(data.table_name, 'occupied');

    return this.getBillSessionById(id);
  }

  /**
   * Récupère une session de facturation par ID avec ses commandes
   */
  getBillSessionById(id) {
    const session = this.db.prepare('SELECT * FROM bill_sessions WHERE id = ?').get(id);
    if (!session) return null;

    // Récupérer toutes les commandes de cette session
    const orders = this.db.prepare(`
      SELECT * FROM orders WHERE bill_session_id = ? ORDER BY created_at ASC
    `).all(id);

    // Récupérer les items avec batch loading (évite N+1)
    const ordersWithItems = this._attachItemsToOrders(orders);

    return { ...session, orders: ordersWithItems };
  }

  /**
   * Récupère la session ouverte pour une table (s'il y en a une)
   */
  getOpenBillSessionByTable(tableName) {
    const session = this.db.prepare(`
      SELECT * FROM bill_sessions
      WHERE table_name = ? AND status = 'open'
      ORDER BY created_at DESC
      LIMIT 1
    `).get(tableName);

    if (!session) return null;

    return this.getBillSessionById(session.id);
  }

  /**
   * Récupère toutes les sessions ouvertes
   */
  getAllOpenBillSessions() {
    const sessions = this.db.prepare(`
      SELECT bs.*, t.zone_id, z.name as zone_name, z.color as zone_color
      FROM bill_sessions bs
      LEFT JOIN tables t ON bs.table_name = t.table_name
      LEFT JOIN zones z ON t.zone_id = z.id
      WHERE bs.status = 'open'
      ORDER BY bs.created_at ASC
    `).all();

    if (sessions.length === 0) {
      return [];
    }

    // Batch load: récupérer toutes les commandes de toutes les sessions ouvertes
    const sessionIds = sessions.map(s => s.id);
    const placeholders = sessionIds.map(() => '?').join(',');
    const allOrders = this.db.prepare(`
      SELECT * FROM orders
      WHERE bill_session_id IN (${placeholders})
      ORDER BY bill_session_id, created_at ASC
    `).all(...sessionIds);

    // Batch load: récupérer tous les items de toutes les commandes
    const ordersWithItems = this._attachItemsToOrders(allOrders);

    // Grouper les commandes par session
    const ordersBySession = new Map();
    for (const order of ordersWithItems) {
      if (!ordersBySession.has(order.bill_session_id)) {
        ordersBySession.set(order.bill_session_id, []);
      }
      ordersBySession.get(order.bill_session_id).push(order);
    }

    // Attacher les commandes aux sessions
    return sessions.map(session => ({
      ...session,
      orders: ordersBySession.get(session.id) || []
    }));
  }

  /**
   * Met à jour le total d'une session (appelé après ajout/suppression de commande)
   */
  updateBillSessionTotal(sessionId) {
    const result = this.db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM orders
      WHERE bill_session_id = ? AND status != 'cancelled'
    `).get(sessionId);

    const stmt = this.db.prepare(`
      UPDATE bill_sessions
      SET total_amount = ?, updated_at = ?
      WHERE id = ?
    `);

    stmt.run(result.total, Date.now(), sessionId);

    return this.getBillSessionById(sessionId);
  }

  /**
   * Ferme une session (passage à l'état "en attente de paiement")
   */
  closeBillSession(sessionId) {
    const stmt = this.db.prepare(`
      UPDATE bill_sessions
      SET status = 'closed', closed_at = ?, updated_at = ?
      WHERE id = ?
    `);

    stmt.run(Date.now(), Date.now(), sessionId);

    // Mettre la table en attente de paiement
    const session = this.getBillSessionById(sessionId);
    if (session) {
      this.updateTableStatus(session.table_name, 'waiting_payment');
    }

    return session;
  }

  /**
   * Marque une session comme payée
   */
  payBillSession(sessionId, paidAmount = null, paymentMethodId = null) {
    const session = this.getBillSessionById(sessionId);
    if (!session) return null;

    const amount = paidAmount !== null ? paidAmount : session.total_amount;
    const timestamp = Date.now();

    // Récupérer le nom du mode de paiement si un ID est fourni
    let paymentMethodName = null;
    if (paymentMethodId) {
      const paymentMethod = this.db.prepare('SELECT name FROM payment_methods WHERE id = ?').get(paymentMethodId);
      paymentMethodName = paymentMethod ? paymentMethod.name : null;
    }

    const stmt = this.db.prepare(`
      UPDATE bill_sessions
      SET status = 'paid', paid_amount = ?, paid_at = ?, updated_at = ?,
          payment_method_id = ?, payment_method_name = ?
      WHERE id = ?
    `);

    stmt.run(amount, timestamp, timestamp, paymentMethodId, paymentMethodName, sessionId);

    // Marquer toutes les commandes de la session comme servies
    const updateOrdersStmt = this.db.prepare(`
      UPDATE orders
      SET status = 'served', served_at = ?, updated_at = ?
      WHERE bill_session_id = ? AND status != 'cancelled' AND status != 'served'
    `);
    updateOrdersStmt.run(timestamp, timestamp, sessionId);

    // Libérer la table
    this.updateTableStatus(session.table_name, 'free');

    return this.getBillSessionById(sessionId);
  }

  /**
   * Ajoute un paiement partiel à une session
   */
  addPaymentToBillSession(sessionId, amount, paymentMethodId, createdBy = null) {
    const session = this.getBillSessionById(sessionId);
    if (!session) return null;

    console.log('💳 addPaymentToBillSession:', { sessionId, amount, paymentMethodId, createdBy });

    // Vérifier que le payment_method existe
    const paymentMethod = this.db.prepare('SELECT id FROM payment_methods WHERE id = ?').get(paymentMethodId);
    if (!paymentMethod) {
      console.error('❌ Payment method not found:', paymentMethodId);
      throw new Error('Mode de paiement introuvable');
    }

    // Si createdBy est fourni, vérifier que l'utilisateur existe
    if (createdBy) {
      const user = this.db.prepare('SELECT id FROM users WHERE id = ?').get(createdBy);
      if (!user) {
        console.log('⚠️ User not found, setting createdBy to null');
        createdBy = null;
      }
    }

    // Créer le paiement dans la table bill_session_payments
    const paymentId = uuidv4();
    const paymentStmt = this.db.prepare(`
      INSERT INTO bill_session_payments (id, bill_session_id, payment_method_id, amount, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    paymentStmt.run(paymentId, sessionId, paymentMethodId, amount, Date.now(), createdBy);

    // Mettre à jour le montant payé
    const newPaidAmount = (session.paid_amount || 0) + amount;
    const updateStmt = this.db.prepare(`
      UPDATE bill_sessions
      SET paid_amount = ?, updated_at = ?
      WHERE id = ?
    `);

    updateStmt.run(newPaidAmount, Date.now(), sessionId);

    // Si tout est payé, marquer comme payé
    if (newPaidAmount >= session.total_amount) {
      return this.payBillSession(sessionId, newPaidAmount);
    }

    return this.getBillSessionById(sessionId);
  }

  /**
   * Récupère les paiements d'une session
   */
  getBillSessionPayments(sessionId) {
    return this.db.prepare(`
      SELECT bsp.*,
             COALESCE(pm.name, 'Mode inconnu') as payment_method_name,
             pm.type
      FROM bill_session_payments bsp
      LEFT JOIN payment_methods pm ON bsp.payment_method_id = pm.id
      WHERE bsp.bill_session_id = ?
      ORDER BY bsp.created_at ASC
    `).all(sessionId);
  }

  /**
   * Récupère l'historique des sessions pour une période
   */
  getBillSessionsByPeriod(startTimestamp, endTimestamp) {
    return this.db.prepare(`
      SELECT * FROM bill_sessions
      WHERE created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(startTimestamp, endTimestamp);
  }

  /**
   * Récupère les sessions payées du jour
   */
  getTodayPaidBillSessions() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = today.getTime();

    return this.db.prepare(`
      SELECT * FROM bill_sessions
      WHERE status = 'paid' AND paid_at >= ?
      ORDER BY paid_at DESC
    `).all(todayTimestamp);
  }

  // ==================== STATISTIQUES ====================

  /**
   * Récupère les statistiques du jour
   */
  getDailyStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = today.getTime();

    const stats = this.db.prepare(`
      SELECT
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as revenue,
        COALESCE(AVG(total_amount), 0) as average_order
      FROM orders
      WHERE created_at >= ?
    `).get(todayTimestamp);

    const topItems = this.db.prepare(`
      SELECT
        oi.name,
        oi.category,
        SUM(oi.quantity) as total_quantity,
        SUM(oi.total_price) as total_revenue
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE o.created_at >= ?
      GROUP BY oi.menu_item_id, oi.name, oi.category
      ORDER BY total_quantity DESC
      LIMIT 10
    `).all(todayTimestamp);

    return {
      orders: stats?.orders || 0,
      revenue: stats?.revenue || 0,
      average_order: stats?.average_order || 0,
      top_items: topItems
    };
  }

  /**
   * Récupère les statistiques du dashboard admin
   */
  getDashboardStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = today.getTime();

    // Stats du jour avec détail par statut
    const todayStats = this.db.prepare(`
      SELECT
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as revenue,
        COALESCE(AVG(total_amount), 0) as average_order,
        SUM(CASE WHEN status = 'served' THEN 1 ELSE 0 END) as served_orders,
        SUM(CASE WHEN status = 'served' THEN total_amount ELSE 0 END) as served_revenue,
        SUM(CASE WHEN status IN ('new', 'preparing', 'ready') THEN 1 ELSE 0 END) as active_orders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
      FROM orders
      WHERE created_at >= ?
    `).get(todayTimestamp);

    // Stats de la semaine
    const weekStart = todayTimestamp - 7 * 24 * 60 * 60 * 1000;
    const weekStats = this.db.prepare(`
      SELECT
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as revenue,
        SUM(CASE WHEN status = 'served' THEN 1 ELSE 0 END) as served_orders,
        SUM(CASE WHEN status = 'served' THEN total_amount ELSE 0 END) as served_revenue
      FROM orders
      WHERE created_at >= ?
    `).get(weekStart);

    // Stats du mois
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
    const monthStats = this.db.prepare(`
      SELECT
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as revenue,
        SUM(CASE WHEN status = 'served' THEN 1 ELSE 0 END) as served_orders,
        SUM(CASE WHEN status = 'served' THEN total_amount ELSE 0 END) as served_revenue
      FROM orders
      WHERE created_at >= ?
    `).get(monthStart);

    // Tables
    const tablesTotal = this.db.prepare(`SELECT COUNT(*) as count FROM tables`).get();
    const tablesOccupied = this.db.prepare(`
      SELECT COUNT(*) as count FROM tables WHERE status = 'occupied'
    `).get();

    // Commandes en cours
    const pendingOrders = this.db.prepare(`
      SELECT COUNT(*) as count FROM orders WHERE status IN ('new', 'preparing')
    `).get();

    // Solde caisse
    const cashBalance = this.getCurrentCashBalance();

    // Alertes non lues
    let unreadAlerts = { count: 0 };
    try {
      unreadAlerts = this.db.prepare(`SELECT COUNT(*) as count FROM alerts WHERE is_read = 0`).get() || { count: 0 };
    } catch (e) {
      // Table alerts might not exist
    }

    // Appareils connectés
    let devicesTotal = { count: 0 };
    let devicesOnline = { count: 0 };
    try {
      devicesTotal = this.db.prepare(`SELECT COUNT(*) as count FROM connected_devices`).get() || { count: 0 };
      devicesOnline = this.db.prepare(`SELECT COUNT(*) as count FROM connected_devices WHERE is_online = 1`).get() || { count: 0 };
    } catch (e) {
      // Table connected_devices might not exist
    }

    return {
      today: {
        orders: todayStats?.orders || 0,
        revenue: todayStats?.revenue || 0,
        average_order: todayStats?.average_order || 0,
        served_orders: todayStats?.served_orders || 0,
        served_revenue: todayStats?.served_revenue || 0,
        active_orders: todayStats?.active_orders || 0,
        cancelled_orders: todayStats?.cancelled_orders || 0,
      },
      week: {
        orders: weekStats?.orders || 0,
        revenue: weekStats?.revenue || 0,
        served_orders: weekStats?.served_orders || 0,
        served_revenue: weekStats?.served_revenue || 0,
      },
      month: {
        orders: monthStats?.orders || 0,
        revenue: monthStats?.revenue || 0,
        served_orders: monthStats?.served_orders || 0,
        served_revenue: monthStats?.served_revenue || 0,
      },
      tables: {
        total: tablesTotal?.count || 0,
        occupied: tablesOccupied?.count || 0,
      },
      cash: {
        balance: cashBalance,
      },
      alerts: {
        unread: unreadAlerts?.count || 0,
      },
      devices: {
        total: devicesTotal?.count || 0,
        online: devicesOnline?.count || 0,
      },
      pendingOrders: pendingOrders?.count || 0,
    };
  }

  /**
   * Récupère les statistiques par période
   */
  getStatsByPeriod(startTimestamp, endTimestamp) {
    const stats = this.db.prepare(`
      SELECT
        COUNT(*) as orders,
        COALESCE(SUM(total_amount), 0) as revenue,
        COALESCE(AVG(total_amount), 0) as average_order,
        COALESCE(MIN(total_amount), 0) as min_order,
        COALESCE(MAX(total_amount), 0) as max_order,
        SUM(CASE WHEN status = 'served' THEN 1 ELSE 0 END) as served_orders,
        SUM(CASE WHEN status = 'served' THEN total_amount ELSE 0 END) as served_revenue,
        SUM(CASE WHEN status IN ('new', 'preparing', 'ready') THEN 1 ELSE 0 END) as active_orders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
      FROM orders
      WHERE created_at BETWEEN ? AND ?
    `).get(startTimestamp, endTimestamp);

    return {
      orders: stats?.orders || 0,
      revenue: stats?.revenue || 0,
      average_order: stats?.average_order || 0,
      min_order: stats?.min_order || 0,
      max_order: stats?.max_order || 0,
      served_orders: stats?.served_orders || 0,
      served_revenue: stats?.served_revenue || 0,
      active_orders: stats?.active_orders || 0,
      cancelled_orders: stats?.cancelled_orders || 0,
    };
  }

  // ==================== INFORMATIONS DU RESTAURANT ====================

  /**
   * Récupère les informations du restaurant
   */
  getRestaurantInfo() {
    return this.db.prepare('SELECT * FROM restaurant_info WHERE id = 1').get();
  }

  /**
   * Met à jour les informations du restaurant
   */
  updateRestaurantInfo(updates) {
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(updates)) {
      if (key !== 'id') {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    fields.push('updated_at = ?');
    values.push(Date.now());

    const stmt = this.db.prepare(`
      UPDATE restaurant_info
      SET ${fields.join(', ')}
      WHERE id = 1
    `);

    stmt.run(...values);

    const result = this.getRestaurantInfo();
    this.trackChange('settings', '1', 'update', result);
    return result;
  }

  // ==================== GESTION DU STOCK ====================

  /**
   * Met à jour le stock d'un article
   */
  updateStock(menuItemId, quantity) {
    const stmt = this.db.prepare(`
      UPDATE menu_items
      SET stock_quantity = ?,
          updated_at = ?,
          available = CASE
            WHEN ? IS NULL THEN available
            WHEN ? <= 0 THEN 0
            ELSE available
          END
      WHERE id = ?
    `);

    stmt.run(quantity, Date.now(), quantity, quantity, menuItemId);

    return this.getMenuItemById(menuItemId);
  }

  /**
   * Décrémente le stock après une vente
   */
  decrementStock(menuItemId, quantity) {
    const item = this.getMenuItemById(menuItemId);

    // Si le stock est illimité (NULL), ne rien faire
    if (item.stock_quantity === null) {
      return item;
    }

    const oldStock = item.stock_quantity;
    const newStock = Math.max(0, oldStock - quantity);

    const updatedItem = this.updateStock(menuItemId, newStock);

    // Vérifier et créer des alertes de stock
    try {
      // Alerte rupture de stock
      const stockOutSetting = this.getAlertSettingByType('stock_out');
      if (stockOutSetting?.enabled && newStock === 0 && oldStock > 0) {
        this.createAlert({
          type: 'stock_out',
          severity: 'critical',
          title: 'Rupture de stock',
          message: `L'article "${item.name}" est en rupture de stock`,
          data: { menu_item_id: menuItemId, item_name: item.name, category: item.category }
        });
      }

      // Alerte stock faible
      const stockLowSetting = this.getAlertSettingByType('stock_low');
      if (stockLowSetting?.enabled && newStock > 0 && newStock <= stockLowSetting.threshold && oldStock > stockLowSetting.threshold) {
        this.createAlert({
          type: 'stock_low',
          severity: 'warning',
          title: 'Stock faible',
          message: `L'article "${item.name}" a un stock faible (${newStock} restants)`,
          data: { menu_item_id: menuItemId, item_name: item.name, category: item.category, stock: newStock, threshold: stockLowSetting.threshold }
        });
      }
    } catch (e) {
      console.error('Erreur création alerte stock:', e);
    }

    return updatedItem;
  }

  /**
   * Restaure le stock après annulation d'une commande
   */
  incrementStock(menuItemId, quantity) {
    const item = this.getMenuItemById(menuItemId);
    if (!item) return null;

    // Si le stock est illimité (NULL), ne rien faire
    if (item.stock_quantity === null) {
      return item;
    }

    const newStock = item.stock_quantity + quantity;
    const updatedItem = this.updateStock(menuItemId, newStock);

    // Remettre l'article disponible si le stock redevient positif
    if (newStock > 0 && !item.available) {
      this.db.prepare('UPDATE menu_items SET available = 1 WHERE id = ?').run(menuItemId);
      return this.getMenuItemById(menuItemId);
    }

    return updatedItem;
  }

  /**
   * Vérifie si un article est en stock
   */
  checkStock(menuItemId, quantity = 1) {
    const item = this.getMenuItemById(menuItemId);

    if (!item) {
      return { available: false, reason: 'Article introuvable' };
    }

    if (!item.available) {
      return { available: false, reason: 'Article non disponible' };
    }

    // Stock illimité
    if (item.stock_quantity === null) {
      return { available: true, stock: null };
    }

    // Vérifier le stock
    if (item.stock_quantity < quantity) {
      return {
        available: false,
        reason: 'Stock insuffisant',
        stock: item.stock_quantity
      };
    }

    return { available: true, stock: item.stock_quantity };
  }

  /**
   * Récupère les articles en rupture de stock
   */
  getLowStockItems(threshold = 5) {
    return this.db.prepare(`
      SELECT *
      FROM menu_items
      WHERE stock_quantity IS NOT NULL
        AND stock_quantity <= ?
      ORDER BY stock_quantity ASC
    `).all(threshold);
  }

  // ==================== CONFIGURATION ====================

  /**
   * Définit une valeur de configuration
   */
  setConfig(key, value) {
    if (value === undefined || value === null) return;
    const stmt = this.db.prepare(`
      INSERT INTO device_config (key, value)
      VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    stmt.run(key, JSON.stringify(value));
  }

  /**
   * Récupère une valeur de configuration
   */
  getConfig(key) {
    const result = this.db.prepare('SELECT value FROM device_config WHERE key = ?').get(key);
    return result ? JSON.parse(result.value) : null;
  }

  /**
   * Supprime une valeur de configuration
   */
  deleteConfig(key) {
    const stmt = this.db.prepare('DELETE FROM device_config WHERE key = ?');
    stmt.run(key);
  }

  /**
   * Supprime toutes les configurations de licence (pour réinitialisation)
   */
  clearLicenseConfig() {
    const licenseKeys = [
      'license_key',
      'license_status',
      'restaurant_id',
      'restaurant_name',
      'max_users',
      'max_tables',
      'plan',
      'activated_at',
      'last_sync_success',
      'last_sync_error',
      'admin_username',
      'establishment_type'
    ];

    const stmt = this.db.prepare('DELETE FROM device_config WHERE key = ?');
    for (const key of licenseKeys) {
      stmt.run(key);
    }
  }

  // ==================== UTILISATEURS ====================

  /**
   * Crée un utilisateur
   */
  createUser(user) {
    const stmt = this.db.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, role, email, phone, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const id = user.id || uuidv4();
    const timestamp = Date.now();

    stmt.run(
      id,
      user.username,
      user.password_hash,
      user.full_name,
      user.role,
      user.email || null,
      user.phone || null,
      user.is_active !== undefined ? user.is_active : 1,
      timestamp,
      timestamp
    );

    const result = this.getUserById(id);
    this.trackChange('user', id, 'create', result);
    return result;
  }

  /**
   * Récupère un utilisateur par ID
   */
  getUserById(id) {
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  }

  /**
   * Récupère un utilisateur par nom d'utilisateur
   */
  getUserByUsername(username) {
    return this.db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  }

  /**
   * Récupère tous les utilisateurs
   */
  getAllUsers() {
    return this.db.prepare('SELECT id, username, full_name, role, email, phone, is_active, created_at, last_login FROM users ORDER BY full_name').all();
  }

  /**
   * Récupère les utilisateurs par rôle
   */
  getUsersByRole(role) {
    return this.db.prepare('SELECT id, username, full_name, role, email, phone, is_active, created_at, last_login FROM users WHERE role = ? ORDER BY full_name').all(role);
  }

  /**
   * Met à jour un utilisateur
   */
  updateUser(id, updates) {
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE users SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getUserById(id);
    this.trackChange('user', id, 'update', result);
    return result;
  }

  /**
   * Supprime un utilisateur
   */
  deleteUser(id) {
    const stmt = this.db.prepare('DELETE FROM users WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('user', id, 'delete', null);
    return result;
  }

  /**
   * Supprime tous les utilisateurs (pour réinitialisation du serveur)
   */
  deleteAllUsers() {
    const stmt = this.db.prepare('DELETE FROM users');
    const result = stmt.run();
    console.log(`🗑️ ${result.changes} utilisateur(s) supprimé(s)`);
    return result.changes;
  }

  /**
   * Met à jour le dernier login
   */
  updateLastLogin(id) {
    const stmt = this.db.prepare('UPDATE users SET last_login = ? WHERE id = ?');
    stmt.run(Date.now(), id);
  }

  // ==================== MODES DE PAIEMENT ====================

  /**
   * Récupère tous les modes de paiement
   * @param {boolean} includeInactive - Si true, inclut les méthodes inactives
   */
  getAllPaymentMethods(includeInactive = false) {
    if (includeInactive) {
      return this.db.prepare('SELECT * FROM payment_methods ORDER BY sort_order, name').all();
    }
    return this.db.prepare('SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY sort_order, name').all();
  }

  /**
   * Crée un mode de paiement
   */
  createPaymentMethod(method) {
    // Vérifier si la colonne type existe
    const columns = this.db.prepare("PRAGMA table_info(payment_methods)").all();
    const hasTypeColumn = columns.some(col => col.name === 'type');

    const id = method.id || uuidv4();

    if (hasTypeColumn) {
      const stmt = this.db.prepare(`
        INSERT INTO payment_methods (id, name, type, is_active, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      stmt.run(id, method.name, method.type || 'cash', method.is_active !== undefined ? method.is_active : 1, method.sort_order || 0, Date.now());
    } else {
      const stmt = this.db.prepare(`
        INSERT INTO payment_methods (id, name, is_active, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      stmt.run(id, method.name, method.is_active !== undefined ? method.is_active : 1, method.sort_order || 0, Date.now());
    }

    const result = this.getPaymentMethodById(id);
    this.trackChange('payment_method', id, 'create', result);
    return result;
  }

  /**
   * Récupère un mode de paiement par ID
   */
  getPaymentMethodById(id) {
    return this.db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id);
  }

  /**
   * Met à jour un mode de paiement
   */
  updatePaymentMethod(id, updates) {
    // Filtrer les colonnes valides pour éviter les erreurs si la migration n'a pas été appliquée
    const validColumns = ['name', 'type', 'is_active', 'sort_order'];
    const columns = this.db.prepare("PRAGMA table_info(payment_methods)").all();
    const existingColumns = columns.map(col => col.name);

    const filteredUpdates = {};
    for (const key of Object.keys(updates)) {
      if (existingColumns.includes(key) && validColumns.includes(key)) {
        filteredUpdates[key] = updates[key];
      }
    }

    if (Object.keys(filteredUpdates).length === 0) {
      return this.getPaymentMethodById(id);
    }

    const setClause = Object.keys(filteredUpdates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(filteredUpdates);

    const stmt = this.db.prepare(`UPDATE payment_methods SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getPaymentMethodById(id);
    this.trackChange('payment_method', id, 'update', result);
    return result;
  }

  /**
   * Supprime un mode de paiement
   */
  deletePaymentMethod(id) {
    const stmt = this.db.prepare('DELETE FROM payment_methods WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('payment_method', id, 'delete', null);
    return result;
  }

  // ==================== PAIEMENTS DE COMMANDES ====================

  /**
   * Enregistre un paiement pour une commande
   */
  createOrderPayment(payment) {
    const stmt = this.db.prepare(`
      INSERT INTO order_payments (id, order_id, payment_method_id, amount, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const id = payment.id || uuidv4();
    stmt.run(id, payment.order_id, payment.payment_method_id, payment.amount, Date.now(), payment.created_by || null);

    return this.getOrderPaymentById(id);
  }

  /**
   * Récupère un paiement par ID
   */
  getOrderPaymentById(id) {
    return this.db.prepare('SELECT * FROM order_payments WHERE id = ?').get(id);
  }

  /**
   * Récupère tous les paiements de commandes
   */
  getAllOrderPayments(limit = 1000) {
    return this.db.prepare(`
      SELECT op.*, COALESCE(pm.name, 'Mode inconnu') as payment_method, pm.type as method_type
      FROM order_payments op
      LEFT JOIN payment_methods pm ON op.payment_method_id = pm.id
      ORDER BY op.created_at DESC
      LIMIT ?
    `).all(limit);
  }

  /**
   * Récupère les paiements de commandes par période
   */
  getOrderPaymentsByPeriod(start, end) {
    return this.db.prepare(`
      SELECT op.*, COALESCE(pm.name, 'Mode inconnu') as payment_method, pm.type as method_type
      FROM order_payments op
      LEFT JOIN payment_methods pm ON op.payment_method_id = pm.id
      WHERE op.created_at >= ? AND op.created_at <= ?
      ORDER BY op.created_at DESC
    `).all(start, end);
  }

  /**
   * Récupère les paiements d'une commande
   */
  getOrderPayments(orderId) {
    // D'abord chercher dans order_payments
    let payments = this.db.prepare(`
      SELECT op.*, COALESCE(pm.name, 'Mode inconnu') as payment_method_name
      FROM order_payments op
      LEFT JOIN payment_methods pm ON op.payment_method_id = pm.id
      WHERE op.order_id = ?
    `).all(orderId);

    // Si pas de paiements directs, chercher via bill_session
    if (payments.length === 0) {
      const order = this.db.prepare('SELECT bill_session_id FROM orders WHERE id = ?').get(orderId);
      if (order && order.bill_session_id) {
        // Chercher dans bill_session_payments
        payments = this.db.prepare(`
          SELECT bsp.*, COALESCE(pm.name, 'Mode inconnu') as payment_method_name
          FROM bill_session_payments bsp
          LEFT JOIN payment_methods pm ON bsp.payment_method_id = pm.id
          WHERE bsp.bill_session_id = ?
          ORDER BY bsp.created_at ASC
        `).all(order.bill_session_id);

        // Si toujours pas de paiements, vérifier le paiement unique sur la session
        if (payments.length === 0) {
          const session = this.db.prepare(`
            SELECT id, payment_method_id, payment_method_name, paid_amount, paid_at, updated_at
            FROM bill_sessions
            WHERE id = ? AND paid_amount > 0
          `).get(order.bill_session_id);

          if (session && session.payment_method_name) {
            payments = [{
              id: 'single_payment',
              bill_session_id: session.id,
              payment_method_id: session.payment_method_id,
              payment_method_name: session.payment_method_name,
              amount: session.paid_amount,
              created_at: session.paid_at || session.updated_at,
            }];
          }
        }
      }
    }

    return payments;
  }

  /**
   * Récupère les statistiques de paiement par période
   * Basé sur les commandes servies dans la période (pas la date du paiement)
   */
  getPaymentStats(startTimestamp, endTimestamp) {
    // Récupérer les commandes servies dans la période
    const orders = this.db.prepare(`
      SELECT id, bill_session_id FROM orders
      WHERE status = 'served' AND created_at BETWEEN ? AND ?
    `).all(startTimestamp, endTimestamp);

    if (orders.length === 0) return [];

    const paymentMap = {};
    const processedSessions = new Set();

    for (const order of orders) {
      // 1. Chercher dans order_payments
      const orderPayments = this.db.prepare(`
        SELECT op.amount, COALESCE(pm.name, 'Mode inconnu') as payment_method
        FROM order_payments op
        LEFT JOIN payment_methods pm ON op.payment_method_id = pm.id
        WHERE op.order_id = ?
      `).all(order.id);

      if (orderPayments.length > 0) {
        for (const p of orderPayments) {
          if (!paymentMap[p.payment_method]) {
            paymentMap[p.payment_method] = { payment_method: p.payment_method, count: 0, total: 0 };
          }
          paymentMap[p.payment_method].count++;
          paymentMap[p.payment_method].total += p.amount || 0;
        }
        continue;
      }

      // 2. Chercher via bill_session (éviter les doublons)
      if (order.bill_session_id && !processedSessions.has(order.bill_session_id)) {
        processedSessions.add(order.bill_session_id);

        const sessionPayments = this.db.prepare(`
          SELECT bsp.amount, COALESCE(pm.name, 'Mode inconnu') as payment_method
          FROM bill_session_payments bsp
          LEFT JOIN payment_methods pm ON bsp.payment_method_id = pm.id
          WHERE bsp.bill_session_id = ?
        `).all(order.bill_session_id);

        if (sessionPayments.length > 0) {
          for (const p of sessionPayments) {
            if (!paymentMap[p.payment_method]) {
              paymentMap[p.payment_method] = { payment_method: p.payment_method, count: 0, total: 0 };
            }
            paymentMap[p.payment_method].count++;
            paymentMap[p.payment_method].total += p.amount || 0;
          }
          continue;
        }

        // 3. Paiement unique sur la session
        const session = this.db.prepare(`
          SELECT payment_method_name, paid_amount
          FROM bill_sessions
          WHERE id = ? AND paid_amount > 0 AND payment_method_name IS NOT NULL
        `).get(order.bill_session_id);

        if (session) {
          const method = session.payment_method_name;
          if (!paymentMap[method]) {
            paymentMap[method] = { payment_method: method, count: 0, total: 0 };
          }
          paymentMap[method].count++;
          paymentMap[method].total += session.paid_amount || 0;
        }
      }
    }

    return Object.values(paymentMap).sort((a, b) => b.total - a.total);
  }

  /**
   * Statistiques par type de commande (sur place, à emporter, livraison)
   */
  getOrderTypeStats(startTimestamp, endTimestamp) {
    return this.db.prepare(`
      SELECT
        COALESCE(order_type, 'dine_in') as order_type,
        COUNT(*) as count,
        SUM(total_amount) as total
      FROM orders
      WHERE created_at BETWEEN ? AND ?
        AND status != 'cancelled'
      GROUP BY order_type
      ORDER BY total DESC
    `).all(startTimestamp, endTimestamp);
  }

  /**
   * Génère un rapport financier complet pour une période
   * Compatible avec le mobile FinanceScreen et le web Finance.jsx
   */
  getFinanceReport(startTimestamp, endTimestamp) {
    const formatDate = (ts) => {
      const d = new Date(ts);
      return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    };

    // Stats de ventes globales
    const sales = this.db.prepare(`
      SELECT
        COUNT(*) as totalOrders,
        COALESCE(SUM(total_amount), 0) as totalRevenue,
        COALESCE(AVG(total_amount), 0) as averageOrder,
        COUNT(DISTINCT table_id) as tablesServed
      FROM orders
      WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'
    `).get(startTimestamp, endTimestamp);

    // Commandes annulées
    const cancelled = this.db.prepare(`
      SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as totalLost
      FROM orders
      WHERE created_at BETWEEN ? AND ? AND status = 'cancelled'
    `).get(startTimestamp, endTimestamp);

    // Ventes par type avec labels
    const salesByType = this.db.prepare(`
      SELECT
        COALESCE(order_type, 'dine_in') as order_type,
        CASE
          WHEN order_type = 'dine_in' OR order_type IS NULL THEN 'Sur place'
          WHEN order_type = 'takeaway' THEN 'A emporter'
          WHEN order_type = 'delivery' THEN 'Livraison'
          ELSE order_type
        END as type_label,
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as total
      FROM orders
      WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'
      GROUP BY order_type
      ORDER BY total DESC
    `).all(startTimestamp, endTimestamp);

    // Top 10 produits vendus
    let topProducts = [];
    try {
      topProducts = this.db.prepare(`
        SELECT
          mi.name,
          mi.price as unit_price,
          c.name as category,
          SUM(oi.quantity) as quantity_sold,
          SUM(oi.quantity * oi.price) as total_revenue
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        JOIN menu_items mi ON oi.menu_item_id = mi.id
        LEFT JOIN categories c ON mi.category_id = c.id
        WHERE o.created_at BETWEEN ? AND ? AND o.status != 'cancelled'
        GROUP BY mi.id, mi.name, mi.price, c.name
        ORDER BY total_revenue DESC
        LIMIT 10
      `).all(startTimestamp, endTimestamp);
    } catch (e) { /* ignore */ }

    // Paiements par méthode (utiliser la fonction existante)
    const paymentsByMethod = this.getPaymentStats(startTimestamp, endTimestamp);

    // Dépenses par catégorie
    let expensesByCategory = [];
    try {
      expensesByCategory = this.db.prepare(`
        SELECT
          ec.name as category_name,
          ec.icon as category_icon,
          COUNT(e.id) as count,
          COALESCE(SUM(e.amount), 0) as total
        FROM expenses e
        LEFT JOIN expense_categories ec ON e.category_id = ec.id
        WHERE e.created_at BETWEEN ? AND ?
        GROUP BY e.category_id, ec.name, ec.icon
        ORDER BY total DESC
      `).all(startTimestamp, endTimestamp);
    } catch (e) { /* ignore */ }

    // Total dépenses
    const totalExpenses = expensesByCategory.reduce((sum, e) => sum + (e.total || 0), 0);

    // Liste des dépenses (dernières 50)
    let expensesList = [];
    try {
      expensesList = this.db.prepare(`
        SELECT
          e.id, e.amount, e.description, e.created_at,
          ec.name as category_name, ec.icon as category_icon,
          u.full_name as created_by_name
        FROM expenses e
        LEFT JOIN expense_categories ec ON e.category_id = ec.id
        LEFT JOIN users u ON e.created_by = u.id
        WHERE e.created_at BETWEEN ? AND ?
        ORDER BY e.created_at DESC
        LIMIT 50
      `).all(startTimestamp, endTimestamp).map(e => ({
        ...e,
        date_formatted: formatDate(e.created_at)
      }));
    } catch (e) { /* ignore */ }

    // Liste des paiements (derniers 50)
    let paymentsList = [];
    try {
      paymentsList = this.db.prepare(`
        SELECT
          op.id, op.amount, op.tip_amount, op.created_at,
          pm.name as payment_method,
          o.table_id,
          t.name as table_name,
          u.full_name as server_name,
          u2.full_name as created_by_name
        FROM order_payments op
        LEFT JOIN payment_methods pm ON op.payment_method_id = pm.id
        LEFT JOIN orders o ON op.order_id = o.id
        LEFT JOIN tables t ON o.table_id = t.id
        LEFT JOIN users u ON o.server_id = u.id
        LEFT JOIN users u2 ON op.created_by = u2.id
        WHERE op.created_at BETWEEN ? AND ?
        ORDER BY op.created_at DESC
        LIMIT 50
      `).all(startTimestamp, endTimestamp).map(p => ({
        ...p,
        date_formatted: formatDate(p.created_at)
      }));
    } catch (e) { /* ignore */ }

    // Pourboires
    let tips = [];
    try {
      tips = this.db.prepare(`
        SELECT
          op.tip_amount as amount, op.created_at,
          pm.name as payment_method,
          u.full_name as server_name
        FROM order_payments op
        LEFT JOIN payment_methods pm ON op.payment_method_id = pm.id
        LEFT JOIN orders o ON op.order_id = o.id
        LEFT JOIN users u ON o.server_id = u.id
        WHERE op.created_at BETWEEN ? AND ? AND op.tip_amount > 0
        ORDER BY op.created_at DESC
      `).all(startTimestamp, endTimestamp).map(t => ({
        ...t,
        date_formatted: formatDate(t.created_at)
      }));
    } catch (e) { /* ignore */ }

    const totalTips = tips.reduce((sum, t) => sum + (t.amount || 0), 0);

    // Ventes par serveur
    let salesByServer = [];
    try {
      salesByServer = this.db.prepare(`
        SELECT
          u.full_name as server_name,
          COUNT(o.id) as orders_count,
          COALESCE(SUM(o.total_amount), 0) as total
        FROM orders o
        LEFT JOIN users u ON o.server_id = u.id
        WHERE o.created_at BETWEEN ? AND ? AND o.status != 'cancelled'
        GROUP BY o.server_id, u.full_name
        ORDER BY total DESC
      `).all(startTimestamp, endTimestamp);
    } catch (e) { /* ignore */ }

    // Ventes par catégorie menu
    let salesByCategory = [];
    try {
      salesByCategory = this.db.prepare(`
        SELECT
          COALESCE(c.name, 'Non categorise') as category,
          COUNT(DISTINCT o.id) as orders_count,
          SUM(oi.quantity) as items_sold,
          COALESCE(SUM(oi.quantity * oi.price), 0) as total
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        LEFT JOIN menu_items mi ON oi.menu_item_id = mi.id
        LEFT JOIN categories c ON mi.category_id = c.id
        WHERE o.created_at BETWEEN ? AND ? AND o.status != 'cancelled'
        GROUP BY c.id, c.name
        ORDER BY total DESC
      `).all(startTimestamp, endTimestamp);
    } catch (e) { /* ignore */ }

    // Ventes par table
    let salesByTable = [];
    try {
      salesByTable = this.db.prepare(`
        SELECT
          COALESCE(t.name, 'Table ' || o.table_id) as table_name,
          COUNT(o.id) as orders_count,
          COALESCE(SUM(o.total_amount), 0) as total
        FROM orders o
        LEFT JOIN tables t ON o.table_id = t.id
        WHERE o.created_at BETWEEN ? AND ? AND o.status != 'cancelled' AND o.table_id IS NOT NULL
        GROUP BY o.table_id, t.name
        ORDER BY total DESC
        LIMIT 20
      `).all(startTimestamp, endTimestamp);
    } catch (e) { /* ignore */ }

    // Ventes par heure
    let salesByHour = [];
    try {
      salesByHour = this.db.prepare(`
        SELECT
          strftime('%H', datetime(created_at/1000, 'unixepoch', 'localtime')) as hour,
          COUNT(*) as orders_count,
          COALESCE(SUM(total_amount), 0) as total
        FROM orders
        WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'
        GROUP BY hour
        ORDER BY hour
      `).all(startTimestamp, endTimestamp).map(h => ({
        ...h,
        hour_label: `${h.hour}h - ${(parseInt(h.hour) + 1) % 24}h`
      }));
    } catch (e) { /* ignore */ }

    // Ventes par jour de la semaine
    let salesByDayOfWeek = [];
    try {
      const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
      salesByDayOfWeek = this.db.prepare(`
        SELECT
          strftime('%w', datetime(created_at/1000, 'unixepoch', 'localtime')) as day_num,
          COUNT(*) as orders_count,
          COALESCE(SUM(total_amount), 0) as total
        FROM orders
        WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'
        GROUP BY day_num
        ORDER BY day_num
      `).all(startTimestamp, endTimestamp).map(d => ({
        ...d,
        day_name: dayNames[parseInt(d.day_num)]
      }));
    } catch (e) { /* ignore */ }

    // Meilleur jour et heure de pic
    const peakHour = salesByHour.length > 0 ? salesByHour.reduce((max, h) => h.total > max.total ? h : max, salesByHour[0]) : null;
    const bestDay = salesByDayOfWeek.length > 0 ? salesByDayOfWeek.reduce((max, d) => d.total > max.total ? d : max, salesByDayOfWeek[0]) : null;

    // Liste des commandes (dernières 50)
    let ordersList = [];
    try {
      ordersList = this.db.prepare(`
        SELECT
          o.id, o.order_type, o.status, o.total_amount, o.created_at, o.customer_name,
          CASE
            WHEN o.order_type = 'dine_in' OR o.order_type IS NULL THEN 'Sur place'
            WHEN o.order_type = 'takeaway' THEN 'A emporter'
            WHEN o.order_type = 'delivery' THEN 'Livraison'
            ELSE o.order_type
          END as type_label,
          t.name as table_name,
          u.full_name as server_name
        FROM orders o
        LEFT JOIN tables t ON o.table_id = t.id
        LEFT JOIN users u ON o.server_id = u.id
        WHERE o.created_at BETWEEN ? AND ?
        ORDER BY o.created_at DESC
        LIMIT 50
      `).all(startTimestamp, endTimestamp).map(o => ({
        ...o,
        date_formatted: formatDate(o.created_at)
      }));
    } catch (e) { /* ignore */ }

    // Mouvements de caisse dans la période
    let cashMovements = [];
    try {
      cashMovements = this.db.prepare(`
        SELECT
          type,
          CASE
            WHEN type = 'opening' THEN 'Ouverture caisse'
            WHEN type = 'sale' THEN 'Vente'
            WHEN type = 'deposit' THEN 'Depot'
            WHEN type = 'withdrawal' THEN 'Retrait'
            WHEN type = 'expense' THEN 'Depense'
            ELSE type
          END as type_label,
          COUNT(*) as count,
          COALESCE(SUM(amount), 0) as total
        FROM cash_movements
        WHERE created_at BETWEEN ? AND ?
        GROUP BY type
      `).all(startTimestamp, endTimestamp);
    } catch (e) { /* ignore */ }

    // Solde caisse actuel
    const cashBalance = this.db.prepare(`
      SELECT COALESCE(SUM(CASE WHEN type IN ('sale', 'deposit', 'opening') THEN amount ELSE -amount END), 0) as balance
      FROM cash_movements
    `).get();

    // Flux de caisse
    let cashInflows = 0, cashOutflows = 0;
    try {
      const flows = this.db.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type IN ('sale', 'deposit', 'opening') THEN amount ELSE 0 END), 0) as inflows,
          COALESCE(SUM(CASE WHEN type IN ('withdrawal', 'expense', 'closing') THEN amount ELSE 0 END), 0) as outflows
        FROM cash_movements
        WHERE created_at BETWEEN ? AND ?
      `).get(startTimestamp, endTimestamp);
      cashInflows = flows?.inflows || 0;
      cashOutflows = flows?.outflows || 0;
    } catch (e) { /* ignore */ }

    // Caisse stock
    let stockCashData = { balance: 0, totalDeposits: 0, totalExpenses: 0, movements: [] };
    try {
      const stockCashBalance = this.db.prepare(`
        SELECT COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount ELSE -amount END), 0) as balance
        FROM stock_cash_movements
      `).get();

      const stockCashFlows = this.db.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount ELSE 0 END), 0) as deposits,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expenses
        FROM stock_cash_movements
        WHERE created_at BETWEEN ? AND ?
      `).get(startTimestamp, endTimestamp);

      const stockCashMovements = this.db.prepare(`
        SELECT
          scm.*, u.full_name as created_by_name,
          CASE WHEN scm.type = 'deposit' THEN 'Approvisionnement' ELSE 'Depense' END as type_label
        FROM stock_cash_movements scm
        LEFT JOIN users u ON scm.created_by = u.id
        WHERE scm.created_at BETWEEN ? AND ?
        ORDER BY scm.created_at DESC
        LIMIT 30
      `).all(startTimestamp, endTimestamp).map(m => ({
        ...m,
        date_formatted: formatDate(m.created_at)
      }));

      stockCashData = {
        balance: stockCashBalance?.balance || 0,
        totalDeposits: stockCashFlows?.deposits || 0,
        totalExpenses: stockCashFlows?.expenses || 0,
        movements: stockCashMovements
      };
    } catch (e) {
      // Table might not exist
    }

    // Stats stock
    let stockStats = null;
    try {
      const stock = this.db.prepare(`
        SELECT
          COUNT(*) as totalIngredients,
          SUM(CASE WHEN current_stock <= min_stock_level AND current_stock > 0 THEN 1 ELSE 0 END) as lowStockCount,
          SUM(CASE WHEN current_stock <= 0 THEN 1 ELSE 0 END) as outOfStockCount,
          COALESCE(SUM(current_stock * cost_per_unit), 0) as totalValue
        FROM stock_ingredients
      `).get();
      stockStats = stock;
    } catch (e) { /* ignore */ }

    // Comparaison avec période précédente
    const periodLength = endTimestamp - startTimestamp;
    const prevStart = startTimestamp - periodLength;
    const prevEnd = startTimestamp;

    let comparison = null;
    try {
      const prevSales = this.db.prepare(`
        SELECT
          COUNT(*) as orders,
          COALESCE(SUM(total_amount), 0) as revenue
        FROM orders
        WHERE created_at BETWEEN ? AND ? AND status != 'cancelled'
      `).get(prevStart, prevEnd);

      const prevExpenses = this.db.prepare(`
        SELECT COALESCE(SUM(amount), 0) as total
        FROM expenses
        WHERE created_at BETWEEN ? AND ?
      `).get(prevStart, prevEnd);

      const currentRevenue = sales?.totalRevenue || 0;
      const previousRevenue = prevSales?.revenue || 0;
      const revenueVariation = previousRevenue > 0 ? Math.round(((currentRevenue - previousRevenue) / previousRevenue) * 100) : 0;

      const currentOrders = sales?.totalOrders || 0;
      const previousOrders = prevSales?.orders || 0;
      const ordersVariation = previousOrders > 0 ? Math.round(((currentOrders - previousOrders) / previousOrders) * 100) : 0;

      const previousExpenses = prevExpenses?.total || 0;
      const expensesVariation = previousExpenses > 0 ? Math.round(((totalExpenses - previousExpenses) / previousExpenses) * 100) : 0;

      comparison = {
        revenue: { current: currentRevenue, previous: previousRevenue, variation: revenueVariation },
        orders: { current: currentOrders, previous: previousOrders, variation: ordersVariation },
        expenses: { current: totalExpenses, previous: previousExpenses, variation: expensesVariation }
      };
    } catch (e) { /* ignore */ }

    const totalRevenue = sales?.totalRevenue || 0;
    const totalPaymentsReceived = paymentsByMethod.reduce((sum, p) => sum + (p.total || 0), 0);

    return {
      summary: {
        totalRevenue,
        totalOrders: sales?.totalOrders || 0,
        averageOrder: Math.round(sales?.averageOrder || 0),
        totalExpenses,
        netProfit: totalRevenue - totalExpenses,
        tablesServed: sales?.tablesServed || 0,
        cashBalance: cashBalance?.balance || 0,
        stockCashBalance: stockCashData.balance,
        totalPaymentsReceived,
        totalTips,
      },
      salesByType,
      topProducts,
      paymentsByMethod,
      expensesByCategory,
      payments: {
        byMethod: paymentsByMethod,
        tips,
        list: paymentsList,
      },
      expenses: {
        total: totalExpenses,
        byCategory: expensesByCategory,
        list: expensesList,
      },
      cashFlow: {
        currentBalance: cashBalance?.balance || 0,
        totalInflows: cashInflows,
        totalOutflows: cashOutflows,
      },
      cashMovements,
      stockCash: stockCashData,
      stockStats,
      revenue: {
        total: totalRevenue,
        salesByServer,
        salesByCategory,
        salesByTable,
        ordersList,
      },
      analytics: {
        salesByHour,
        salesByDayOfWeek,
        peakHour,
        bestDay,
        comparison,
        cancelled: {
          count: cancelled?.count || 0,
          totalLost: cancelled?.totalLost || 0,
          rate: sales?.totalOrders > 0 ? Math.round((cancelled?.count || 0) / (sales?.totalOrders + (cancelled?.count || 0)) * 100) : 0
        }
      }
    };
  }

  // ==================== CAISSE ====================

  /**
   * Crée un mouvement de caisse
   */
  createCashMovement(movement) {
    const stmt = this.db.prepare(`
      INSERT INTO cash_movements (id, type, amount, balance, notes, created_at, created_by, order_id, expense_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const id = movement.id || uuidv4();
    stmt.run(
      id,
      movement.type,
      movement.amount,
      movement.balance,
      movement.notes || null,
      Date.now(),
      movement.created_by || null,
      movement.order_id || null,
      movement.expense_id || null
    );

    return this.getCashMovementById(id);
  }

  /**
   * Récupère un mouvement de caisse par ID
   */
  getCashMovementById(id) {
    return this.db.prepare('SELECT * FROM cash_movements WHERE id = ?').get(id);
  }

  /**
   * Récupère tous les mouvements de caisse
   */
  getAllCashMovements(limit = 100) {
    return this.db.prepare('SELECT * FROM cash_movements ORDER BY created_at DESC LIMIT ?').all(limit);
  }

  /**
   * Récupère le solde actuel de la caisse
   */
  getCurrentCashBalance() {
    const result = this.db.prepare('SELECT balance FROM cash_movements ORDER BY created_at DESC LIMIT 1').get();
    return result ? result.balance : 0;
  }

  /**
   * Récupère les mouvements de caisse par période
   */
  getCashMovementsByPeriod(startTimestamp, endTimestamp) {
    return this.db.prepare(`
      SELECT * FROM cash_movements
      WHERE created_at BETWEEN ? AND ?
      ORDER BY created_at DESC
    `).all(startTimestamp, endTimestamp);
  }

  // ==================== DÉPENSES ====================

  /**
   * Crée une dépense
   */
  createExpense(expense) {
    const stmt = this.db.prepare(`
      INSERT INTO expenses (id, category_id, amount, description, receipt_url, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const id = expense.id || uuidv4();
    stmt.run(
      id,
      expense.category_id,
      expense.amount,
      expense.description || null,
      expense.receipt_url || null,
      Date.now(),
      expense.created_by || null
    );

    const result = this.getExpenseById(id);
    this.trackChange('expense', id, 'create', result);
    return result;
  }

  /**
   * Récupère une dépense par ID
   */
  getExpenseById(id) {
    return this.db.prepare(`
      SELECT e.*, ec.name as category_name, ec.icon as category_icon
      FROM expenses e
      JOIN expense_categories ec ON e.category_id = ec.id
      WHERE e.id = ?
    `).get(id);
  }

  /**
   * Récupère toutes les dépenses
   */
  getAllExpenses(limit = 100) {
    return this.db.prepare(`
      SELECT e.*, ec.name as category_name, ec.icon as category_icon
      FROM expenses e
      JOIN expense_categories ec ON e.category_id = ec.id
      ORDER BY e.created_at DESC
      LIMIT ?
    `).all(limit);
  }

  /**
   * Récupère les dépenses par période
   */
  getExpensesByPeriod(startTimestamp, endTimestamp) {
    return this.db.prepare(`
      SELECT e.*, ec.name as category_name, ec.icon as category_icon
      FROM expenses e
      JOIN expense_categories ec ON e.category_id = ec.id
      WHERE e.created_at BETWEEN ? AND ?
      ORDER BY e.created_at DESC
    `).all(startTimestamp, endTimestamp);
  }

  /**
   * Récupère les statistiques de dépenses par catégorie
   */
  getExpenseStatsByCategory(startTimestamp, endTimestamp) {
    return this.db.prepare(`
      SELECT
        ec.name as category,
        ec.icon,
        COUNT(e.id) as count,
        SUM(e.amount) as total
      FROM expenses e
      JOIN expense_categories ec ON e.category_id = ec.id
      WHERE e.created_at BETWEEN ? AND ?
      GROUP BY ec.id, ec.name, ec.icon
      ORDER BY total DESC
    `).all(startTimestamp, endTimestamp);
  }

  /**
   * Met à jour une dépense
   */
  updateExpense(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE expenses SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getExpenseById(id);
    this.trackChange('expense', id, 'update', result);
    return result;
  }

  /**
   * Supprime une dépense
   */
  deleteExpense(id) {
    const stmt = this.db.prepare('DELETE FROM expenses WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('expense', id, 'delete', null);
    return result;
  }

  // ==================== CATÉGORIES DE DÉPENSES ====================

  /**
   * Récupère toutes les catégories de dépenses
   */
  getAllExpenseCategories() {
    return this.db.prepare('SELECT * FROM expense_categories ORDER BY sort_order, name').all();
  }

  /**
   * Crée une catégorie de dépense
   */
  createExpenseCategory(category) {
    const stmt = this.db.prepare(`
      INSERT INTO expense_categories (id, name, icon, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const id = category.id || uuidv4();
    stmt.run(id, category.name, category.icon || null, category.sort_order || 0, Date.now());

    const result = this.getExpenseCategoryById(id);
    this.trackChange('expense_category', id, 'create', result);
    return result;
  }

  /**
   * Récupère une catégorie de dépense par ID
   */
  getExpenseCategoryById(id) {
    return this.db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(id);
  }

  /**
   * Met à jour une catégorie de dépense
   */
  updateExpenseCategory(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE expense_categories SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getExpenseCategoryById(id);
    this.trackChange('expense_category', id, 'update', result);
    return result;
  }

  /**
   * Supprime une catégorie de dépense
   */
  deleteExpenseCategory(id) {
    const stmt = this.db.prepare('DELETE FROM expense_categories WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('expense_category', id, 'delete', null);
    return result;
  }

  // ==================== ALERTES ====================

  /**
   * Crée une alerte
   */
  createAlert(alert) {
    const stmt = this.db.prepare(`
      INSERT INTO alerts (id, type, severity, title, message, data, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const id = alert.id || uuidv4();
    stmt.run(
      id,
      alert.type,
      alert.severity || 'info',
      alert.title,
      alert.message,
      alert.data ? JSON.stringify(alert.data) : null,
      0,
      Date.now()
    );

    return this.getAlertById(id);
  }

  /**
   * Récupère une alerte par ID
   */
  getAlertById(id) {
    const alert = this.db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
    if (alert && alert.data) {
      alert.data = JSON.parse(alert.data);
    }
    return alert;
  }

  /**
   * Récupère toutes les alertes
   */
  getAllAlerts(limit = 50) {
    const alerts = this.db.prepare('SELECT * FROM alerts ORDER BY created_at DESC LIMIT ?').all(limit);
    return alerts.map(alert => {
      if (alert.data) {
        alert.data = JSON.parse(alert.data);
      }
      return alert;
    });
  }

  /**
   * Récupère les alertes non lues
   */
  getUnreadAlerts() {
    const alerts = this.db.prepare('SELECT * FROM alerts WHERE is_read = 0 ORDER BY created_at DESC').all();
    return alerts.map(alert => {
      if (alert.data) {
        alert.data = JSON.parse(alert.data);
      }
      return alert;
    });
  }

  /**
   * Marque une alerte comme lue
   */
  markAlertAsRead(id) {
    const stmt = this.db.prepare('UPDATE alerts SET is_read = 1, read_at = ? WHERE id = ?');
    stmt.run(Date.now(), id);
    return this.getAlertById(id);
  }

  /**
   * Marque toutes les alertes comme lues
   */
  markAllAlertsAsRead() {
    const stmt = this.db.prepare('UPDATE alerts SET is_read = 1, read_at = ? WHERE is_read = 0');
    return stmt.run(Date.now());
  }

  /**
   * Supprime les anciennes alertes
   */
  deleteOldAlerts(daysOld = 30) {
    const timestamp = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
    const stmt = this.db.prepare('DELETE FROM alerts WHERE created_at < ? AND is_read = 1');
    return stmt.run(timestamp);
  }

  /**
   * Vérifie les commandes en retard et crée des alertes
   */
  checkDelayedOrders() {
    try {
      const delaySetting = this.getAlertSettingByType('order_delay');
      if (!delaySetting?.enabled) return [];

      const thresholdMs = (delaySetting.threshold || 30) * 60 * 1000; // minutes en ms
      const now = Date.now();

      // Récupérer les commandes en préparation depuis trop longtemps
      const delayedOrders = this.db.prepare(`
        SELECT * FROM orders
        WHERE status = 'preparing'
        AND preparation_started_at IS NOT NULL
        AND (? - preparation_started_at) > ?
      `).all(now, thresholdMs);

      const createdAlerts = [];

      for (const order of delayedOrders) {
        // Vérifier si une alerte existe déjà pour cette commande (non lue)
        const existingAlert = this.db.prepare(`
          SELECT id FROM alerts
          WHERE type = 'order_delay'
          AND is_read = 0
          AND data LIKE ?
        `).get(`%"order_id":"${order.id}"%`);

        if (!existingAlert) {
          const delayMinutes = Math.floor((now - order.preparation_started_at) / 60000);
          const alert = this.createAlert({
            type: 'order_delay',
            severity: 'warning',
            title: 'Commande en retard',
            message: `La commande pour "${order.table_name}" est en préparation depuis ${delayMinutes} minutes`,
            data: {
              order_id: order.id,
              table_name: order.table_name,
              delay_minutes: delayMinutes,
              threshold: delaySetting.threshold
            }
          });
          createdAlerts.push(alert);
        }
      }

      return createdAlerts;
    } catch (e) {
      console.error('Erreur vérification commandes en retard:', e);
      return [];
    }
  }

  // ==================== PARAMÈTRES D'ALERTES ====================

  /**
   * Récupère tous les paramètres d'alertes
   */
  getAllAlertSettings() {
    const settings = this.db.prepare('SELECT * FROM alert_settings').all();
    return settings.map(setting => {
      if (setting.config) {
        setting.config = JSON.parse(setting.config);
      }
      return setting;
    });
  }

  /**
   * Récupère un paramètre d'alerte par type
   */
  getAlertSettingByType(type) {
    const setting = this.db.prepare('SELECT * FROM alert_settings WHERE type = ?').get(type);
    if (setting && setting.config) {
      setting.config = JSON.parse(setting.config);
    }
    return setting;
  }

  /**
   * Met à jour un paramètre d'alerte
   */
  updateAlertSetting(type, updates) {
    if (updates.config) {
      updates.config = JSON.stringify(updates.config);
    }

    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE alert_settings SET ${setClause} WHERE type = ?`);
    stmt.run(...values, type);

    return this.getAlertSettingByType(type);
  }

  // ==================== LOGS D'AUDIT ====================

  /**
   * Crée un log d'audit
   */
  createAuditLog(log) {
    const stmt = this.db.prepare(`
      INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, old_value, new_value, ip_address, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const id = log.id || uuidv4();
    stmt.run(
      id,
      log.user_id || null,
      log.action,
      log.entity_type,
      log.entity_id || null,
      log.old_value ? JSON.stringify(log.old_value) : null,
      log.new_value ? JSON.stringify(log.new_value) : null,
      log.ip_address || null,
      Date.now()
    );

    return this.getAuditLogById(id);
  }

  /**
   * Récupère un log d'audit par ID
   */
  getAuditLogById(id) {
    const log = this.db.prepare('SELECT * FROM audit_logs WHERE id = ?').get(id);
    if (log) {
      if (log.old_value) log.old_value = JSON.parse(log.old_value);
      if (log.new_value) log.new_value = JSON.parse(log.new_value);
    }
    return log;
  }

  /**
   * Récupère les logs d'audit
   */
  getAllAuditLogs(limit = 100) {
    const logs = this.db.prepare(`
      SELECT al.*, u.full_name as user_name
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ORDER BY al.created_at DESC
      LIMIT ?
    `).all(limit);

    return logs.map(log => {
      if (log.old_value) log.old_value = JSON.parse(log.old_value);
      if (log.new_value) log.new_value = JSON.parse(log.new_value);
      return log;
    });
  }

  /**
   * Récupère les logs d'audit par entité
   */
  getAuditLogsByEntity(entityType, entityId) {
    const logs = this.db.prepare(`
      SELECT al.*, u.full_name as user_name
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.entity_type = ? AND al.entity_id = ?
      ORDER BY al.created_at DESC
    `).all(entityType, entityId);

    return logs.map(log => {
      if (log.old_value) log.old_value = JSON.parse(log.old_value);
      if (log.new_value) log.new_value = JSON.parse(log.new_value);
      return log;
    });
  }

  // ==================== APPAREILS CONNECTÉS ====================

  /**
   * Enregistre ou met à jour un appareil connecté
   * Évite les doublons en vérifiant le nom + type de l'appareil
   */
  upsertConnectedDevice(device) {
    const timestamp = Date.now();

    // Vérifier si un appareil avec le même nom et type existe déjà
    const existingDevice = this.db.prepare(
      'SELECT * FROM connected_devices WHERE device_name = ? AND device_type = ?'
    ).get(device.device_name, device.device_type);

    if (existingDevice) {
      // Mettre à jour l'appareil existant
      const updateStmt = this.db.prepare(`
        UPDATE connected_devices
        SET device_id = ?, ip_address = ?, last_seen = ?, is_online = ?
        WHERE device_name = ? AND device_type = ?
      `);
      updateStmt.run(
        device.device_id,
        device.ip_address || null,
        timestamp,
        device.is_online !== undefined ? device.is_online : 1,
        device.device_name,
        device.device_type
      );
    } else {
      // Créer un nouvel appareil
      const insertStmt = this.db.prepare(`
        INSERT INTO connected_devices (device_id, device_name, device_type, ip_address, last_seen, is_online, connected_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertStmt.run(
        device.device_id,
        device.device_name,
        device.device_type,
        device.ip_address || null,
        timestamp,
        device.is_online !== undefined ? device.is_online : 1,
        timestamp
      );
    }

    return this.getConnectedDevice(device.device_id);
  }

  /**
   * Récupère un appareil connecté
   */
  getConnectedDevice(deviceId) {
    return this.db.prepare('SELECT * FROM connected_devices WHERE device_id = ?').get(deviceId);
  }

  /**
   * Récupère tous les appareils connectés
   */
  getAllConnectedDevices() {
    return this.db.prepare('SELECT * FROM connected_devices ORDER BY last_seen DESC').all();
  }

  /**
   * Récupère les appareils en ligne
   */
  getOnlineDevices() {
    return this.db.prepare('SELECT * FROM connected_devices WHERE is_online = 1 ORDER BY device_name').all();
  }

  /**
   * Marque un appareil comme déconnecté
   */
  markDeviceOffline(deviceId) {
    const stmt = this.db.prepare('UPDATE connected_devices SET is_online = 0, last_seen = ? WHERE device_id = ?');
    stmt.run(Date.now(), deviceId);
    return this.getConnectedDevice(deviceId);
  }

  /**
   * Met à jour un appareil connecté par son ID interne
   */
  updateConnectedDevice(id, updates) {
    const device = this.db.prepare('SELECT * FROM connected_devices WHERE id = ?').get(id);
    if (!device) return null;

    const allowedFields = ['device_name', 'device_type', 'ip_address', 'is_online'];
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return device;

    fields.push('last_seen = ?');
    values.push(Date.now());
    values.push(id);

    const stmt = this.db.prepare(`UPDATE connected_devices SET ${fields.join(', ')} WHERE id = ?`);
    stmt.run(...values);

    return this.db.prepare('SELECT * FROM connected_devices WHERE id = ?').get(id);
  }

  /**
   * Supprime un appareil connecté
   */
  deleteConnectedDevice(id) {
    const stmt = this.db.prepare('DELETE FROM connected_devices WHERE id = ?');
    return stmt.run(id);
  }

  // ==================== LOGS D'ACTIVITÉ ====================

  /**
   * Crée un log d'activité
   */
  createActivityLog(log) {
    const stmt = this.db.prepare(`
      INSERT INTO activity_logs (id, user_id, device_id, action, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const id = log.id || uuidv4();
    stmt.run(
      id,
      log.user_id || null,
      log.device_id || null,
      log.action,
      log.details || null,
      Date.now()
    );

    return this.getActivityLogById(id);
  }

  /**
   * Récupère un log d'activité par ID
   */
  getActivityLogById(id) {
    return this.db.prepare('SELECT * FROM activity_logs WHERE id = ?').get(id);
  }

  /**
   * Récupère les logs d'activité
   */
  getAllActivityLogs(limit = 100) {
    return this.db.prepare(`
      SELECT al.*, u.full_name as user_name, cd.device_name
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      LEFT JOIN connected_devices cd ON al.device_id = cd.device_id
      ORDER BY al.created_at DESC
      LIMIT ?
    `).all(limit);
  }

  // ==================== SAUVEGARDES ====================

  /**
   * Enregistre une sauvegarde
   */
  createBackup(backup) {
    const stmt = this.db.prepare(`
      INSERT INTO backups (id, filename, file_path, size_bytes, created_at, created_by, type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const id = backup.id || uuidv4();
    stmt.run(
      id,
      backup.filename,
      backup.file_path,
      backup.size_bytes,
      Date.now(),
      backup.created_by || null,
      backup.type || 'manual'
    );

    return this.getBackupById(id);
  }

  /**
   * Récupère une sauvegarde par ID
   */
  getBackupById(id) {
    return this.db.prepare('SELECT * FROM backups WHERE id = ?').get(id);
  }

  /**
   * Récupère toutes les sauvegardes
   */
  getAllBackups() {
    return this.db.prepare(`
      SELECT b.*, u.full_name as created_by_name
      FROM backups b
      LEFT JOIN users u ON b.created_by = u.id
      ORDER BY b.created_at DESC
    `).all();
  }

  /**
   * Supprime une sauvegarde
   */
  deleteBackup(id) {
    const stmt = this.db.prepare('DELETE FROM backups WHERE id = ?');
    return stmt.run(id);
  }

  // ==================== GROUPES DE MODIFICATEURS ====================

  /**
   * Crée un groupe de modificateurs
   */
  createModifierGroup(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO modifier_groups (id, name, description, min_selections, max_selections, is_required, sort_order, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.name,
      data.description || null,
      data.min_selections || 0,
      data.max_selections || 1,
      data.is_required ? 1 : 0,
      data.sort_order || 0,
      data.is_active !== false ? 1 : 0,
      Date.now()
    );

    const result = this.getModifierGroupById(id);
    this.trackChange('modifier_group', id, 'create', result);
    return result;
  }

  /**
   * Récupère un groupe de modificateurs par ID
   */
  getModifierGroupById(id) {
    const group = this.db.prepare('SELECT * FROM modifier_groups WHERE id = ?').get(id);
    if (group) {
      group.modifiers = this.getModifiersByGroup(id);
    }
    return group;
  }

  /**
   * Récupère tous les groupes de modificateurs
   */
  getAllModifierGroups() {
    const groups = this.db.prepare('SELECT * FROM modifier_groups WHERE is_active = 1 ORDER BY sort_order, name').all();
    return groups.map(group => {
      group.modifiers = this.getModifiersByGroup(group.id);
      return group;
    });
  }

  /**
   * Récupère tous les modificateurs
   */
  getAllModifiers() {
    return this.db.prepare('SELECT * FROM modifiers ORDER BY group_id, sort_order, name').all();
  }

  /**
   * Met à jour un groupe de modificateurs
   */
  updateModifierGroup(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE modifier_groups SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getModifierGroupById(id);
    this.trackChange('modifier_group', id, 'update', result);
    return result;
  }

  /**
   * Supprime un groupe de modificateurs
   */
  deleteModifierGroup(id) {
    const stmt = this.db.prepare('DELETE FROM modifier_groups WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('modifier_group', id, 'delete', null);
    return result;
  }

  // ==================== MODIFICATEURS ====================

  /**
   * Crée un modificateur
   */
  createModifier(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO modifiers (id, group_id, name, price_adjustment, is_default, is_available, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.group_id,
      data.name,
      data.price_adjustment || 0,
      data.is_default ? 1 : 0,
      data.is_available !== false ? 1 : 0,
      data.sort_order || 0,
      Date.now()
    );

    const result = this.getModifierById(id);
    this.trackChange('modifier', id, 'create', result);
    return result;
  }

  /**
   * Récupère un modificateur par ID
   */
  getModifierById(id) {
    return this.db.prepare('SELECT * FROM modifiers WHERE id = ?').get(id);
  }

  /**
   * Récupère les modificateurs d'un groupe
   */
  getModifiersByGroup(groupId) {
    return this.db.prepare('SELECT * FROM modifiers WHERE group_id = ? AND is_available = 1 ORDER BY sort_order, name').all(groupId);
  }

  /**
   * Met à jour un modificateur
   */
  updateModifier(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE modifiers SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getModifierById(id);
    this.trackChange('modifier', id, 'update', result);
    return result;
  }

  /**
   * Supprime un modificateur
   */
  deleteModifier(id) {
    const stmt = this.db.prepare('DELETE FROM modifiers WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('modifier', id, 'delete', null);
    return result;
  }

  /**
   * Associe un groupe de modificateurs à un article du menu
   */
  addModifierGroupToMenuItem(menuItemId, modifierGroupId, sortOrder = 0) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO menu_item_modifier_groups (id, menu_item_id, modifier_group_id, sort_order)
      VALUES (?, ?, ?, ?)
    `);

    stmt.run(id, menuItemId, modifierGroupId, sortOrder);
    return { menu_item_id: menuItemId, modifier_group_id: modifierGroupId };
  }

  /**
   * Retire un groupe de modificateurs d'un article du menu
   */
  removeModifierGroupFromMenuItem(menuItemId, modifierGroupId) {
    const stmt = this.db.prepare('DELETE FROM menu_item_modifier_groups WHERE menu_item_id = ? AND modifier_group_id = ?');
    return stmt.run(menuItemId, modifierGroupId);
  }

  /**
   * Récupère les groupes de modificateurs d'un article du menu
   */
  getModifierGroupsForMenuItem(menuItemId) {
    const groups = this.db.prepare(`
      SELECT mg.*, mimg.sort_order as item_sort_order
      FROM modifier_groups mg
      JOIN menu_item_modifier_groups mimg ON mg.id = mimg.modifier_group_id
      WHERE mimg.menu_item_id = ? AND mg.is_active = 1
      ORDER BY mimg.sort_order, mg.sort_order, mg.name
    `).all(menuItemId);

    return groups.map(group => {
      group.modifiers = this.getModifiersByGroup(group.id);
      return group;
    });
  }

  /**
   * Récupère un article du menu avec ses modificateurs
   */
  getMenuItemWithModifiers(menuItemId) {
    const item = this.getMenuItemById(menuItemId);
    if (item) {
      item.modifier_groups = this.getModifierGroupsForMenuItem(menuItemId);
      item.allergens = this.getAllergensForMenuItem(menuItemId);
    }
    return item;
  }

  /**
   * Récupère tous les articles du menu avec leurs modificateurs
   */
  getAllMenuItemsWithModifiers() {
    const items = this.getAllMenuItems();
    return items.map(item => {
      item.modifier_groups = this.getModifierGroupsForMenuItem(item.id);
      item.allergens = this.getAllergensForMenuItem(item.id);
      return item;
    });
  }

  // ==================== ALLERGÈNES ====================

  /**
   * Crée un allergène
   */
  createAllergen(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO allergens (id, name, icon, description, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    stmt.run(id, data.name, data.icon || null, data.description || null, data.sort_order || 0, Date.now());
    const result = this.getAllergenById(id);
    this.trackChange('allergen', id, 'create', result);
    return result;
  }

  /**
   * Récupère un allergène par ID
   */
  getAllergenById(id) {
    return this.db.prepare('SELECT * FROM allergens WHERE id = ?').get(id);
  }

  /**
   * Récupère tous les allergènes
   */
  getAllAllergens() {
    return this.db.prepare('SELECT * FROM allergens ORDER BY sort_order, name').all();
  }

  /**
   * Met à jour un allergène
   */
  updateAllergen(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE allergens SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getAllergenById(id);
    this.trackChange('allergen', id, 'update', result);
    return result;
  }

  /**
   * Supprime un allergène
   */
  deleteAllergen(id) {
    const stmt = this.db.prepare('DELETE FROM allergens WHERE id = ?');
    const result = stmt.run(id);
    this.trackChange('allergen', id, 'delete', null);
    return result;
  }

  /**
   * Associe un allergène à un article du menu
   */
  addAllergenToMenuItem(menuItemId, allergenId) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO menu_item_allergens (id, menu_item_id, allergen_id)
      VALUES (?, ?, ?)
    `);

    stmt.run(id, menuItemId, allergenId);
    return { menu_item_id: menuItemId, allergen_id: allergenId };
  }

  /**
   * Retire un allergène d'un article du menu
   */
  removeAllergenFromMenuItem(menuItemId, allergenId) {
    const stmt = this.db.prepare('DELETE FROM menu_item_allergens WHERE menu_item_id = ? AND allergen_id = ?');
    return stmt.run(menuItemId, allergenId);
  }

  /**
   * Récupère les allergènes d'un article du menu
   */
  getAllergensForMenuItem(menuItemId) {
    return this.db.prepare(`
      SELECT a.*
      FROM allergens a
      JOIN menu_item_allergens mia ON a.id = mia.allergen_id
      WHERE mia.menu_item_id = ?
      ORDER BY a.sort_order, a.name
    `).all(menuItemId);
  }

  // ==================== RÉSERVATIONS ====================

  /**
   * Crée une réservation
   */
  createReservation(data) {
    const id = uuidv4();
    const timestamp = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO reservations (id, customer_name, customer_phone, customer_email, party_size, table_id, reservation_date, reservation_time, duration_minutes, status, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.customer_name,
      data.customer_phone || null,
      data.customer_email || null,
      data.party_size || 2,
      data.table_id || null,
      data.reservation_date,
      data.reservation_time,
      data.duration_minutes || 120,
      data.status || 'pending',
      data.notes || null,
      timestamp,
      timestamp
    );

    return this.getReservationById(id);
  }

  /**
   * Récupère une réservation par ID
   */
  getReservationById(id) {
    return this.db.prepare(`
      SELECT r.*, t.table_name, z.name as zone_name
      FROM reservations r
      LEFT JOIN tables t ON r.table_id = t.id
      LEFT JOIN zones z ON t.zone_id = z.id
      WHERE r.id = ?
    `).get(id);
  }

  /**
   * Récupère les réservations par date
   */
  getReservationsByDate(dateTimestamp) {
    const startOfDay = new Date(dateTimestamp);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(dateTimestamp);
    endOfDay.setHours(23, 59, 59, 999);

    return this.db.prepare(`
      SELECT r.*, t.table_name, z.name as zone_name
      FROM reservations r
      LEFT JOIN tables t ON r.table_id = t.id
      LEFT JOIN zones z ON t.zone_id = z.id
      WHERE r.reservation_date BETWEEN ? AND ?
      ORDER BY r.reservation_time ASC
    `).all(startOfDay.getTime(), endOfDay.getTime());
  }

  /**
   * Récupère les réservations à venir
   */
  getUpcomingReservations(limit = 50) {
    return this.db.prepare(`
      SELECT r.*, t.table_name, z.name as zone_name
      FROM reservations r
      LEFT JOIN tables t ON r.table_id = t.id
      LEFT JOIN zones z ON t.zone_id = z.id
      WHERE r.reservation_date >= ? AND r.status IN ('pending', 'confirmed')
      ORDER BY r.reservation_date ASC, r.reservation_time ASC
      LIMIT ?
    `).all(Date.now(), limit);
  }

  /**
   * Met à jour une réservation
   */
  updateReservation(id, updates) {
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE reservations SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    return this.getReservationById(id);
  }

  /**
   * Confirme une réservation
   */
  confirmReservation(id) {
    return this.updateReservation(id, { status: 'confirmed', confirmed_at: Date.now() });
  }

  /**
   * Annule une réservation
   */
  cancelReservation(id) {
    return this.updateReservation(id, { status: 'cancelled' });
  }

  /**
   * Supprime une réservation
   */
  deleteReservation(id) {
    const stmt = this.db.prepare('DELETE FROM reservations WHERE id = ?');
    return stmt.run(id);
  }

  // ==================== COMMANDES À EMPORTER ====================

  /**
   * Crée une commande à emporter
   */
  createTakeawayOrder(data) {
    const id = uuidv4();
    const timestamp = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO takeaway_orders (id, order_id, customer_name, customer_phone, pickup_time, delivery_address, delivery_fee, order_type, status, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.order_id,
      data.customer_name,
      data.customer_phone || null,
      data.pickup_time || null,
      data.delivery_address || null,
      data.delivery_fee || 0,
      data.order_type || 'pickup',
      data.status || 'pending',
      data.notes || null,
      timestamp,
      timestamp
    );

    return this.getTakeawayOrderById(id);
  }

  /**
   * Récupère une commande à emporter par ID
   */
  getTakeawayOrderById(id) {
    const takeaway = this.db.prepare('SELECT * FROM takeaway_orders WHERE id = ?').get(id);
    if (takeaway) {
      takeaway.order = this.getOrderById(takeaway.order_id);
    }
    return takeaway;
  }

  /**
   * Récupère les commandes à emporter actives
   */
  getActiveTakeawayOrders() {
    const takeaways = this.db.prepare(`
      SELECT * FROM takeaway_orders
      WHERE status IN ('pending', 'preparing', 'ready', 'out_for_delivery')
      ORDER BY pickup_time ASC, created_at ASC
    `).all();

    return takeaways.map(t => {
      t.order = this.getOrderById(t.order_id);
      return t;
    });
  }

  /**
   * Met à jour une commande à emporter
   */
  updateTakeawayOrder(id, updates) {
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE takeaway_orders SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    return this.getTakeawayOrderById(id);
  }

  // ==================== PROMOTIONS ====================

  /**
   * Crée une promotion
   */
  createPromotion(data) {
    const id = uuidv4();
    const timestamp = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO promotions (id, name, description, discount_type, discount_value, min_order_amount, max_discount_amount, start_date, end_date, is_active, usage_limit, applies_to, applies_to_ids, promo_code, auto_apply, happy_hour_start, happy_hour_end, happy_hour_days, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.name,
      data.description || null,
      data.discount_type,
      data.discount_value,
      data.min_order_amount || 0,
      data.max_discount_amount || null,
      data.start_date,
      data.end_date || null,
      data.is_active !== false ? 1 : 0,
      data.usage_limit || null,
      data.applies_to || 'all',
      data.applies_to_ids ? JSON.stringify(data.applies_to_ids) : null,
      data.promo_code || null,
      data.auto_apply ? 1 : 0,
      data.happy_hour_start || null,
      data.happy_hour_end || null,
      data.happy_hour_days ? JSON.stringify(data.happy_hour_days) : null,
      timestamp,
      timestamp
    );

    return this.getPromotionById(id);
  }

  /**
   * Récupère une promotion par ID
   */
  getPromotionById(id) {
    const promo = this.db.prepare('SELECT * FROM promotions WHERE id = ?').get(id);
    if (promo) {
      if (promo.applies_to_ids) promo.applies_to_ids = JSON.parse(promo.applies_to_ids);
      if (promo.happy_hour_days) promo.happy_hour_days = JSON.parse(promo.happy_hour_days);
    }
    return promo;
  }

  /**
   * Récupère toutes les promotions actives
   */
  getActivePromotions() {
    const now = Date.now();
    const promos = this.db.prepare(`
      SELECT * FROM promotions
      WHERE is_active = 1 AND start_date <= ? AND (end_date IS NULL OR end_date >= ?)
      ORDER BY created_at DESC
    `).all(now, now);

    return promos.map(promo => {
      if (promo.applies_to_ids) promo.applies_to_ids = JSON.parse(promo.applies_to_ids);
      if (promo.happy_hour_days) promo.happy_hour_days = JSON.parse(promo.happy_hour_days);
      return promo;
    });
  }

  /**
   * Récupère une promotion par code promo
   */
  getPromotionByCode(code) {
    const promo = this.db.prepare('SELECT * FROM promotions WHERE promo_code = ? AND is_active = 1').get(code);
    if (promo) {
      if (promo.applies_to_ids) promo.applies_to_ids = JSON.parse(promo.applies_to_ids);
      if (promo.happy_hour_days) promo.happy_hour_days = JSON.parse(promo.happy_hour_days);
    }
    return promo;
  }

  /**
   * Met à jour une promotion
   */
  updatePromotion(id, updates) {
    if (updates.applies_to_ids) updates.applies_to_ids = JSON.stringify(updates.applies_to_ids);
    if (updates.happy_hour_days) updates.happy_hour_days = JSON.stringify(updates.happy_hour_days);
    updates.updated_at = Date.now();

    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE promotions SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    return this.getPromotionById(id);
  }

  /**
   * Supprime une promotion
   */
  deletePromotion(id) {
    const stmt = this.db.prepare('DELETE FROM promotions WHERE id = ?');
    return stmt.run(id);
  }

  /**
   * Applique une promotion à une commande
   */
  applyPromotionToOrder(orderId, promotionId, discountAmount) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO order_promotions (id, order_id, promotion_id, discount_amount, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    stmt.run(id, orderId, promotionId, discountAmount, Date.now());

    // Incrémenter le compteur d'utilisation
    this.db.prepare('UPDATE promotions SET usage_count = usage_count + 1 WHERE id = ?').run(promotionId);

    return { id, order_id: orderId, promotion_id: promotionId, discount_amount: discountAmount };
  }

  // ==================== POURBOIRES ====================

  /**
   * Crée un pourboire
   */
  createTip(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO tips (id, bill_session_id, order_id, server_id, amount, payment_method_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.bill_session_id || null,
      data.order_id || null,
      data.server_id || null,
      data.amount,
      data.payment_method_id || null,
      Date.now()
    );

    return this.getTipById(id);
  }

  /**
   * Récupère un pourboire par ID
   */
  getTipById(id) {
    return this.db.prepare(`
      SELECT t.*, u.full_name as server_name, pm.name as payment_method_name
      FROM tips t
      LEFT JOIN users u ON t.server_id = u.id
      LEFT JOIN payment_methods pm ON t.payment_method_id = pm.id
      WHERE t.id = ?
    `).get(id);
  }

  /**
   * Récupère les pourboires par serveur
   */
  getTipsByServer(serverId, startDate = null, endDate = null) {
    let query = `
      SELECT t.*, pm.name as payment_method_name
      FROM tips t
      LEFT JOIN payment_methods pm ON t.payment_method_id = pm.id
      WHERE t.server_id = ?
    `;
    const params = [serverId];

    if (startDate && endDate) {
      query += ' AND t.created_at BETWEEN ? AND ?';
      params.push(startDate, endDate);
    }

    query += ' ORDER BY t.created_at DESC';
    return this.db.prepare(query).all(...params);
  }

  /**
   * Récupère les statistiques de pourboires
   */
  getTipStats(startDate, endDate) {
    return this.db.prepare(`
      SELECT
        u.id as server_id,
        u.full_name as server_name,
        COUNT(t.id) as tip_count,
        SUM(t.amount) as total_tips,
        AVG(t.amount) as average_tip
      FROM tips t
      JOIN users u ON t.server_id = u.id
      WHERE t.created_at BETWEEN ? AND ?
      GROUP BY u.id, u.full_name
      ORDER BY total_tips DESC
    `).all(startDate, endDate);
  }

  // ==================== TRANSFERT DE TABLE ====================

  /**
   * Transfère une session de facturation vers une autre table
   */
  transferTable(billSessionId, toTable, transferredBy = null, reason = null) {
    const session = this.getBillSessionById(billSessionId);
    if (!session) return null;

    const fromTable = session.table_name;

    // Enregistrer le transfert
    const transferId = uuidv4();
    this.db.prepare(`
      INSERT INTO table_transfers (id, bill_session_id, from_table, to_table, transferred_by, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(transferId, billSessionId, fromTable, toTable, transferredBy, reason, Date.now());

    // Mettre à jour la session
    this.db.prepare('UPDATE bill_sessions SET table_name = ?, updated_at = ? WHERE id = ?')
      .run(toTable, Date.now(), billSessionId);

    // Mettre à jour les commandes
    this.db.prepare('UPDATE orders SET table_name = ?, updated_at = ? WHERE bill_session_id = ?')
      .run(toTable, Date.now(), billSessionId);

    // Libérer l'ancienne table
    this.updateTableStatus(fromTable, 'free');

    // Occuper la nouvelle table
    this.updateTableStatus(toTable, 'occupied');

    return this.getBillSessionById(billSessionId);
  }

  /**
   * Récupère l'historique des transferts d'une session
   */
  getTransferHistory(billSessionId) {
    return this.db.prepare(`
      SELECT tt.*, u.full_name as transferred_by_name
      FROM table_transfers tt
      LEFT JOIN users u ON tt.transferred_by = u.id
      WHERE tt.bill_session_id = ?
      ORDER BY tt.created_at DESC
    `).all(billSessionId);
  }

  // ==================== CLIENTS ====================

  /**
   * Crée un client
   */
  createCustomer(data) {
    const id = uuidv4();
    const timestamp = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO customers (id, name, phone, email, address, notes, total_visits, total_spent, loyalty_points, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.name,
      data.phone || null,
      data.email || null,
      data.address || null,
      data.notes || null,
      0,
      0,
      0,
      timestamp,
      timestamp
    );

    return this.getCustomerById(id);
  }

  /**
   * Récupère un client par ID
   */
  getCustomerById(id) {
    return this.db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  }

  /**
   * Récupère un client par téléphone
   */
  getCustomerByPhone(phone) {
    return this.db.prepare('SELECT * FROM customers WHERE phone = ?').get(phone);
  }

  /**
   * Récupère tous les clients
   */
  getAllCustomers(limit = 100) {
    return this.db.prepare('SELECT * FROM customers ORDER BY last_visit DESC, name ASC LIMIT ?').all(limit);
  }

  /**
   * Met à jour un client
   */
  updateCustomer(id, updates) {
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE customers SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    return this.getCustomerById(id);
  }

  /**
   * Enregistre une visite client
   */
  recordCustomerVisit(customerId, amountSpent, pointsEarned = 0) {
    const customer = this.getCustomerById(customerId);
    if (!customer) return null;

    return this.updateCustomer(customerId, {
      total_visits: customer.total_visits + 1,
      total_spent: customer.total_spent + amountSpent,
      loyalty_points: customer.loyalty_points + pointsEarned,
      last_visit: Date.now()
    });
  }

  /**
   * Supprime un client
   */
  deleteCustomer(id) {
    const stmt = this.db.prepare('DELETE FROM customers WHERE id = ?');
    return stmt.run(id);
  }

  // ==================== PROGRAMME DE FIDÉLITÉ ====================

  /**
   * Crée une récompense de fidélité
   */
  createLoyaltyReward(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO loyalty_rewards (id, name, description, points_required, reward_type, reward_value, menu_item_id, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.name,
      data.description || null,
      data.points_required,
      data.reward_type,
      data.reward_value,
      data.menu_item_id || null,
      data.is_active !== false ? 1 : 0,
      Date.now()
    );

    return this.getLoyaltyRewardById(id);
  }

  /**
   * Récupère une récompense par ID
   */
  getLoyaltyRewardById(id) {
    return this.db.prepare(`
      SELECT lr.*, mi.name as menu_item_name
      FROM loyalty_rewards lr
      LEFT JOIN menu_items mi ON lr.menu_item_id = mi.id
      WHERE lr.id = ?
    `).get(id);
  }

  /**
   * Récupère toutes les récompenses actives
   */
  getActiveLoyaltyRewards() {
    return this.db.prepare(`
      SELECT lr.*, mi.name as menu_item_name
      FROM loyalty_rewards lr
      LEFT JOIN menu_items mi ON lr.menu_item_id = mi.id
      WHERE lr.is_active = 1
      ORDER BY lr.points_required ASC
    `).all();
  }

  /**
   * Réclame une récompense
   */
  claimLoyaltyReward(customerId, rewardId) {
    const customer = this.getCustomerById(customerId);
    const reward = this.getLoyaltyRewardById(rewardId);

    if (!customer || !reward) return null;
    if (customer.loyalty_points < reward.points_required) return null;

    const id = uuidv4();
    const expiresAt = Date.now() + (30 * 24 * 60 * 60 * 1000); // 30 jours

    this.db.prepare(`
      INSERT INTO loyalty_claims (id, customer_id, reward_id, points_used, status, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, customerId, rewardId, reward.points_required, 'pending', Date.now(), expiresAt);

    // Déduire les points
    this.updateCustomer(customerId, {
      loyalty_points: customer.loyalty_points - reward.points_required
    });

    return this.getLoyaltyClaimById(id);
  }

  /**
   * Récupère une réclamation par ID
   */
  getLoyaltyClaimById(id) {
    return this.db.prepare(`
      SELECT lc.*, lr.name as reward_name, lr.reward_type, lr.reward_value, c.name as customer_name
      FROM loyalty_claims lc
      JOIN loyalty_rewards lr ON lc.reward_id = lr.id
      JOIN customers c ON lc.customer_id = c.id
      WHERE lc.id = ?
    `).get(id);
  }

  /**
   * Récupère les récompenses en attente d'un client
   */
  getPendingClaimsForCustomer(customerId) {
    return this.db.prepare(`
      SELECT lc.*, lr.name as reward_name, lr.reward_type, lr.reward_value
      FROM loyalty_claims lc
      JOIN loyalty_rewards lr ON lc.reward_id = lr.id
      WHERE lc.customer_id = ? AND lc.status = 'pending' AND lc.expires_at > ?
      ORDER BY lc.created_at DESC
    `).all(customerId, Date.now());
  }

  // ==================== INGRÉDIENTS ====================

  /**
   * Crée un ingrédient
   */
  createIngredient(data) {
    const id = uuidv4();
    const timestamp = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO ingredients (id, name, unit, current_stock, min_stock_level, cost_per_unit, supplier, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.name,
      data.unit,
      data.current_stock || 0,
      data.min_stock_level || 0,
      data.cost_per_unit || 0,
      data.supplier || null,
      data.is_active !== false ? 1 : 0,
      timestamp,
      timestamp
    );

    const result = this.getIngredientById(id);
    this.trackChange('ingredient', id, 'create', result);
    return result;
  }

  /**
   * Récupère un ingrédient par ID
   */
  getIngredientById(id) {
    return this.db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
  }

  /**
   * Récupère tous les ingrédients
   */
  getAllIngredients() {
    return this.db.prepare('SELECT * FROM ingredients WHERE is_active = 1 ORDER BY name').all();
  }

  /**
   * Récupère les ingrédients en rupture de stock
   */
  getLowStockIngredients() {
    return this.db.prepare(`
      SELECT * FROM ingredients
      WHERE is_active = 1 AND current_stock <= min_stock_level
      ORDER BY current_stock ASC
    `).all();
  }

  /**
   * Met à jour un ingrédient
   */
  updateIngredient(id, updates) {
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    const stmt = this.db.prepare(`UPDATE ingredients SET ${setClause} WHERE id = ?`);
    stmt.run(...values, id);

    const result = this.getIngredientById(id);
    this.trackChange('ingredient', id, 'update', result);
    return result;
  }

  /**
   * Enregistre un mouvement de stock d'ingrédient
   */
  recordIngredientMovement(ingredientId, type, quantity, notes = null, referenceId = null, createdBy = null) {
    const ingredient = this.getIngredientById(ingredientId);
    if (!ingredient) return null;

    let newStock;
    if (type === 'purchase' || type === 'adjustment') {
      newStock = ingredient.current_stock + quantity;
    } else {
      newStock = ingredient.current_stock - quantity;
    }

    const id = uuidv4();
    this.db.prepare(`
      INSERT INTO ingredient_movements (id, ingredient_id, type, quantity, balance, notes, reference_id, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, ingredientId, type, quantity, newStock, notes, referenceId, Date.now(), createdBy);

    // Mettre à jour le stock
    this.updateIngredient(ingredientId, { current_stock: newStock });

    return this.getIngredientMovementById(id);
  }

  /**
   * Récupère un mouvement par ID
   */
  getIngredientMovementById(id) {
    return this.db.prepare(`
      SELECT im.*, i.name as ingredient_name, i.unit
      FROM ingredient_movements im
      JOIN ingredients i ON im.ingredient_id = i.id
      WHERE im.id = ?
    `).get(id);
  }

  /**
   * Récupère l'historique des mouvements d'un ingrédient
   */
  getIngredientMovements(ingredientId, limit = 50) {
    return this.db.prepare(`
      SELECT im.*, u.full_name as created_by_name
      FROM ingredient_movements im
      LEFT JOIN users u ON im.created_by = u.id
      WHERE im.ingredient_id = ?
      ORDER BY im.created_at DESC
      LIMIT ?
    `).all(ingredientId, limit);
  }

  /**
   * Associe un ingrédient à un article du menu
   */
  addIngredientToMenuItem(menuItemId, ingredientId, quantityUsed) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO menu_item_ingredients (id, menu_item_id, ingredient_id, quantity_used)
      VALUES (?, ?, ?, ?)
    `);

    stmt.run(id, menuItemId, ingredientId, quantityUsed);
    return { menu_item_id: menuItemId, ingredient_id: ingredientId, quantity_used: quantityUsed };
  }

  /**
   * Récupère les ingrédients d'un article du menu
   */
  getIngredientsForMenuItem(menuItemId) {
    return this.db.prepare(`
      SELECT i.*, mii.quantity_used
      FROM ingredients i
      JOIN menu_item_ingredients mii ON i.id = mii.ingredient_id
      WHERE mii.menu_item_id = ?
      ORDER BY i.name
    `).all(menuItemId);
  }

  // ==================== CAISSE STOCK ====================

  /**
   * Récupère les données de caisse stock (solde, totaux)
   */
  getStockCashData() {
    const movements = this.db.prepare(`
      SELECT type, amount FROM stock_cash_movements
    `).all();

    let balance = 0;
    let totalDeposits = 0;
    let totalExpenses = 0;

    for (const mov of movements) {
      if (mov.type === 'opening' || mov.type === 'deposit') {
        balance += mov.amount;
        totalDeposits += mov.amount;
      } else if (mov.type === 'expense' || mov.type === 'withdrawal') {
        balance -= mov.amount;
        totalExpenses += mov.amount;
      }
    }

    return {
      balance,
      totalDeposits,
      totalExpenses,
      movementCount: movements.length,
    };
  }

  /**
   * Récupère les mouvements de caisse stock avec les liaisons
   */
  getStockCashMovements(limit = 50) {
    return this.db.prepare(`
      SELECT
        scm.*,
        u.full_name as created_by_name,
        cm.type as main_cash_type,
        cm.notes as main_cash_notes,
        e.description as expense_description,
        ec.name as expense_category_name
      FROM stock_cash_movements scm
      LEFT JOIN users u ON scm.created_by = u.id
      LEFT JOIN cash_movements cm ON scm.main_cash_movement_id = cm.id
      LEFT JOIN expenses e ON scm.expense_id = e.id
      LEFT JOIN expense_categories ec ON e.category_id = ec.id
      ORDER BY scm.created_at DESC
      LIMIT ?
    `).all(limit);
  }

  /**
   * Récupère la catégorie de dépense "Achats alimentaires" ou la crée si elle n'existe pas
   */
  getOrCreateStockExpenseCategory() {
    let category = this.db.prepare(`
      SELECT * FROM expense_categories WHERE name = 'Achats alimentaires'
    `).get();

    if (!category) {
      const id = uuidv4();
      this.db.prepare(`
        INSERT INTO expense_categories (id, name, icon, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(id, 'Achats alimentaires', '🛒', 0, Date.now());
      category = this.db.prepare(`SELECT * FROM expense_categories WHERE id = ?`).get(id);
    }

    return category;
  }

  /**
   * Enregistre un mouvement de caisse stock
   *
   * FLUX COMPTABLE:
   * - Dépôt (deposit): Crédit depuis l'admin (transfert déjà géré par l'endpoint admin)
   * - Dépense (expense): Retrait de la caisse stock + création dépense
   *
   * @param {string} type - Type de mouvement (deposit, expense, withdrawal)
   * @param {number} amount - Montant
   * @param {string} description - Description
   * @param {string} createdBy - ID de l'utilisateur
   * @param {string} mainCashMovementIdParam - ID du mouvement caisse admin (si déjà créé)
   */
  recordStockCashMovement(type, amount, description = null, createdBy = null, mainCashMovementIdParam = null) {
    const id = uuidv4();
    const timestamp = Date.now();

    // Calculer le nouveau solde de la caisse stock
    const stockCashData = this.getStockCashData();
    let newStockBalance;
    let mainCashMovementId = mainCashMovementIdParam;
    let expenseId = null;

    if (type === 'deposit') {
      // === DÉPÔT (Crédit depuis admin) ===
      // Le retrait de la caisse admin est déjà géré par l'endpoint de transfert
      newStockBalance = stockCashData.balance + amount;

    } else if (type === 'expense') {
      // === DÉPENSE STOCK ===
      // 1. Retirer de la caisse stock
      newStockBalance = stockCashData.balance - amount;

      // 2. Créer une dépense dans le registre des dépenses
      const stockCategory = this.getOrCreateStockExpenseCategory();
      const expense = this.createExpense({
        category_id: stockCategory.id,
        amount: amount,
        description: description || 'Achat stock',
        created_by: createdBy,
      });
      expenseId = expense.id;

    } else {
      // Withdrawal simple
      newStockBalance = stockCashData.balance - amount;
    }

    // Enregistrer le mouvement dans la caisse stock
    this.db.prepare(`
      INSERT INTO stock_cash_movements (id, type, amount, balance, description, created_at, created_by, main_cash_movement_id, expense_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, type, amount, newStockBalance, description, timestamp, createdBy, mainCashMovementId, expenseId);

    return this.db.prepare(`SELECT * FROM stock_cash_movements WHERE id = ?`).get(id);
  }

  // ==================== ACHATS DE STOCK ====================

  /**
   * Crée un nouvel achat de stock (bon d'achat)
   */
  createStockPurchase(data) {
    const id = data.id || uuidv4();
    const timestamp = Date.now();

    this.db.prepare(`
      INSERT INTO stock_purchases (id, reference, supplier, supplier_contact, notes, total_amount, status, paid_amount, payment_method, payment_date, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.reference || null,
      data.supplier || null,
      data.supplier_contact || null,
      data.notes || null,
      data.total_amount || 0,
      data.status || 'pending',
      data.paid_amount || 0,
      data.payment_method || null,
      data.payment_date || null,
      timestamp,
      data.created_by || null
    );

    return this.getStockPurchaseById(id);
  }

  /**
   * Ajoute un article à un achat
   */
  addStockPurchaseItem(purchaseId, item) {
    const id = uuidv4();
    const ingredient = this.getIngredientById(item.ingredient_id);

    this.db.prepare(`
      INSERT INTO stock_purchase_items (id, purchase_id, ingredient_id, ingredient_name, quantity, unit, unit_price, total_price, expiry_date, batch_number)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      purchaseId,
      item.ingredient_id,
      ingredient?.name || item.ingredient_name || 'Inconnu',
      item.quantity,
      ingredient?.unit || item.unit || 'unité',
      item.unit_price,
      item.quantity * item.unit_price,
      item.expiry_date || null,
      item.batch_number || null
    );

    // Ajouter à l'historique des prix pour la comparaison fournisseurs
    if (item.unit_price && item.quantity > 0) {
      this.addPriceHistoryEntry(item.ingredient_id, item.unit_price, item.quantity, 'purchase', purchaseId);
    }

    return this.db.prepare('SELECT * FROM stock_purchase_items WHERE id = ?').get(id);
  }

  /**
   * Récupère un achat par ID avec ses articles
   */
  getStockPurchaseById(id) {
    const purchase = this.db.prepare(`
      SELECT sp.*, u.full_name as created_by_name
      FROM stock_purchases sp
      LEFT JOIN users u ON sp.created_by = u.id
      WHERE sp.id = ?
    `).get(id);

    if (purchase) {
      purchase.items = this.db.prepare(`
        SELECT spi.*, i.current_stock as ingredient_current_stock
        FROM stock_purchase_items spi
        LEFT JOIN ingredients i ON spi.ingredient_id = i.id
        WHERE spi.purchase_id = ?
      `).all(id);
    }

    return purchase;
  }

  /**
   * Récupère tous les achats avec filtres et pagination
   * @param {Object} filters - Filtres et options de pagination
   * @param {boolean} filters.paginate - Si true, retourne { data, pagination }
   * @param {number} filters.page - Numéro de page (1-indexed)
   * @param {number} filters.limit - Nombre d'éléments par page
   */
  getAllStockPurchases(filters = {}) {
    const baseQuery = `
      FROM stock_purchases sp
      LEFT JOIN users u ON sp.created_by = u.id
      WHERE 1=1
    `;
    let whereClause = '';
    const params = [];

    if (filters.supplier) {
      whereClause += ' AND sp.supplier LIKE ?';
      params.push(`%${filters.supplier}%`);
    }

    if (filters.status) {
      whereClause += ' AND sp.status = ?';
      params.push(filters.status);
    }

    if (filters.start_date) {
      whereClause += ' AND sp.created_at >= ?';
      params.push(filters.start_date);
    }

    if (filters.end_date) {
      whereClause += ' AND sp.created_at <= ?';
      params.push(filters.end_date);
    }

    // Mode paginé
    if (filters.paginate) {
      const page = Math.max(1, parseInt(filters.page) || 1);
      const limit = Math.min(500, Math.max(1, parseInt(filters.limit) || 50));
      const offset = (page - 1) * limit;

      // Compter le total
      const countQuery = `SELECT COUNT(*) as total ${baseQuery} ${whereClause}`;
      const { total } = this.db.prepare(countQuery).get(...params);

      // Récupérer les données paginées
      const dataQuery = `
        SELECT sp.*, u.full_name as created_by_name,
          (SELECT COUNT(*) FROM stock_purchase_items WHERE purchase_id = sp.id) as items_count
        ${baseQuery} ${whereClause}
        ORDER BY sp.created_at DESC
        LIMIT ? OFFSET ?
      `;
      const data = this.db.prepare(dataQuery).all(...params, limit, offset);

      const totalPages = Math.ceil(total / limit);

      return {
        data,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
          from: total > 0 ? offset + 1 : 0,
          to: Math.min(offset + limit, total)
        }
      };
    }

    // Mode classique (compatibilité)
    let query = `
      SELECT sp.*, u.full_name as created_by_name,
        (SELECT COUNT(*) FROM stock_purchase_items WHERE purchase_id = sp.id) as items_count
      ${baseQuery} ${whereClause}
      ORDER BY sp.created_at DESC
    `;

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    return this.db.prepare(query).all(...params);
  }

  /**
   * Met à jour un achat
   */
  updateStockPurchase(id, updates) {
    const allowedFields = ['reference', 'supplier', 'supplier_contact', 'notes', 'status', 'paid_amount', 'payment_method', 'payment_date'];
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return this.getStockPurchaseById(id);

    values.push(id);
    this.db.prepare(`UPDATE stock_purchases SET ${fields.join(', ')} WHERE id = ?`).run(...values);

    return this.getStockPurchaseById(id);
  }

  /**
   * Marque un achat comme payé
   */
  markPurchaseAsPaid(id, paymentMethod = null) {
    const purchase = this.getStockPurchaseById(id);
    if (!purchase) return null;

    const timestamp = Date.now();
    this.db.prepare(`
      UPDATE stock_purchases
      SET status = 'paid', paid_amount = total_amount, payment_method = ?, payment_date = ?
      WHERE id = ?
    `).run(paymentMethod, timestamp, id);

    return this.getStockPurchaseById(id);
  }

  /**
   * Supprime un achat (et ses articles via CASCADE)
   */
  deleteStockPurchase(id) {
    return this.db.prepare('DELETE FROM stock_purchases WHERE id = ?').run(id);
  }

  /**
   * Récupère les statistiques des achats
   */
  getStockPurchaseStats(startDate = null, endDate = null) {
    let dateFilter = '';
    const params = [];

    if (startDate) {
      dateFilter += ' AND created_at >= ?';
      params.push(startDate);
    }
    if (endDate) {
      dateFilter += ' AND created_at <= ?';
      params.push(endDate);
    }

    const stats = this.db.prepare(`
      SELECT
        COUNT(*) as total_purchases,
        COALESCE(SUM(total_amount), 0) as total_amount,
        COALESCE(SUM(paid_amount), 0) as total_paid,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN total_amount ELSE 0 END), 0) as pending_amount,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count,
        COUNT(CASE WHEN status = 'paid' THEN 1 END) as paid_count
      FROM stock_purchases
      WHERE 1=1 ${dateFilter}
    `).get(...params);

    // Top fournisseurs
    const topSuppliers = this.db.prepare(`
      SELECT supplier, COUNT(*) as purchase_count, SUM(total_amount) as total_spent
      FROM stock_purchases
      WHERE supplier IS NOT NULL ${dateFilter}
      GROUP BY supplier
      ORDER BY total_spent DESC
      LIMIT 5
    `).all(...params);

    // Top ingrédients achetés
    const topIngredients = this.db.prepare(`
      SELECT spi.ingredient_id, spi.ingredient_name, SUM(spi.quantity) as total_quantity, spi.unit, SUM(spi.total_price) as total_spent
      FROM stock_purchase_items spi
      JOIN stock_purchases sp ON spi.purchase_id = sp.id
      WHERE 1=1 ${dateFilter.replace(/created_at/g, 'sp.created_at')}
      GROUP BY spi.ingredient_id
      ORDER BY total_spent DESC
      LIMIT 10
    `).all(...params);

    return { ...stats, topSuppliers, topIngredients };
  }

  /**
   * Récupère l'historique des achats d'un ingrédient
   */
  getIngredientPurchaseHistory(ingredientId, limit = 20) {
    return this.db.prepare(`
      SELECT spi.*, sp.reference, sp.supplier, sp.created_at as purchase_date, sp.status as purchase_status
      FROM stock_purchase_items spi
      JOIN stock_purchases sp ON spi.purchase_id = sp.id
      WHERE spi.ingredient_id = ?
      ORDER BY sp.created_at DESC
      LIMIT ?
    `).all(ingredientId, limit);
  }

  // ==================== SORTIES DE STOCK ====================

  /**
   * Crée une nouvelle sortie de stock (bon de sortie)
   */
  createStockOutput(data) {
    const id = data.id || uuidv4();
    const timestamp = Date.now();

    // Générer une référence automatique si non fournie
    const reference = data.reference || `BS-${timestamp.toString().slice(-8)}`;

    this.db.prepare(`
      INSERT INTO stock_outputs (id, reference, destination, recipient_name, reason, notes, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      reference,
      data.destination || 'cuisine',
      data.recipient_name || null,
      data.reason || null,
      data.notes || null,
      data.status || 'validated',
      timestamp,
      data.created_by || null
    );

    return this.getStockOutputById(id);
  }

  /**
   * Ajoute un article à une sortie de stock et décrémente le stock
   */
  addStockOutputItem(outputId, item) {
    const id = uuidv4();
    const ingredient = this.getIngredientById(item.ingredient_id);

    if (!ingredient) {
      throw new Error(`Ingrédient ${item.ingredient_id} introuvable`);
    }

    const unitCost = ingredient.cost_per_unit || 0;
    const totalCost = item.quantity * unitCost;

    // Ajouter l'article au bon de sortie
    this.db.prepare(`
      INSERT INTO stock_output_items (id, output_id, ingredient_id, ingredient_name, quantity, unit, unit_cost, total_cost)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      outputId,
      item.ingredient_id,
      ingredient.name,
      item.quantity,
      ingredient.unit,
      unitCost,
      totalCost
    );

    // Décrémenter le stock de l'ingrédient
    const output = this.getStockOutputById(outputId);
    this.recordIngredientMovement(
      item.ingredient_id,
      'usage',
      item.quantity,
      `Sortie #${output?.reference || outputId.substring(0, 8)} - ${output?.destination || 'Cuisine'}`,
      outputId,
      output?.created_by
    );

    return this.db.prepare('SELECT * FROM stock_output_items WHERE id = ?').get(id);
  }

  /**
   * Récupère une sortie de stock par ID avec ses articles
   */
  getStockOutputById(id) {
    const output = this.db.prepare(`
      SELECT so.*,
        u1.full_name as created_by_name,
        u2.full_name as validated_by_name
      FROM stock_outputs so
      LEFT JOIN users u1 ON so.created_by = u1.id
      LEFT JOIN users u2 ON so.validated_by = u2.id
      WHERE so.id = ?
    `).get(id);

    if (output) {
      output.items = this.db.prepare(`
        SELECT soi.*, i.current_stock as ingredient_current_stock
        FROM stock_output_items soi
        LEFT JOIN ingredients i ON soi.ingredient_id = i.id
        WHERE soi.output_id = ?
      `).all(id);

      // Calculer le total
      output.total_cost = output.items.reduce((sum, item) => sum + (item.total_cost || 0), 0);
    }

    return output;
  }

  /**
   * Récupère toutes les sorties de stock avec filtres
   */
  /**
   * Récupère toutes les sorties de stock avec filtres et pagination
   */
  getAllStockOutputs(filters = {}) {
    const baseQuery = `
      FROM stock_outputs so
      LEFT JOIN users u ON so.created_by = u.id
      WHERE 1=1
    `;
    let whereClause = '';
    const params = [];

    if (filters.destination) {
      whereClause += ' AND so.destination = ?';
      params.push(filters.destination);
    }

    if (filters.status) {
      whereClause += ' AND so.status = ?';
      params.push(filters.status);
    }

    if (filters.start_date) {
      whereClause += ' AND so.created_at >= ?';
      params.push(filters.start_date);
    }

    if (filters.end_date) {
      whereClause += ' AND so.created_at <= ?';
      params.push(filters.end_date);
    }

    // Mode paginé
    if (filters.paginate) {
      const page = Math.max(1, parseInt(filters.page) || 1);
      const limit = Math.min(500, Math.max(1, parseInt(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countQuery = `SELECT COUNT(*) as total ${baseQuery} ${whereClause}`;
      const { total } = this.db.prepare(countQuery).get(...params);

      const dataQuery = `
        SELECT so.*, u.full_name as created_by_name,
          (SELECT COUNT(*) FROM stock_output_items WHERE output_id = so.id) as items_count,
          (SELECT COALESCE(SUM(total_cost), 0) FROM stock_output_items WHERE output_id = so.id) as total_cost
        ${baseQuery} ${whereClause}
        ORDER BY so.created_at DESC
        LIMIT ? OFFSET ?
      `;
      const data = this.db.prepare(dataQuery).all(...params, limit, offset);

      const totalPages = Math.ceil(total / limit);

      return {
        data,
        pagination: {
          page, limit, total, totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
          from: total > 0 ? offset + 1 : 0,
          to: Math.min(offset + limit, total)
        }
      };
    }

    // Mode classique
    let query = `
      SELECT so.*, u.full_name as created_by_name,
        (SELECT COUNT(*) FROM stock_output_items WHERE output_id = so.id) as items_count,
        (SELECT COALESCE(SUM(total_cost), 0) FROM stock_output_items WHERE output_id = so.id) as total_cost
      ${baseQuery} ${whereClause}
      ORDER BY so.created_at DESC
    `;

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    return this.db.prepare(query).all(...params);
  }

  /**
   * Met à jour une sortie de stock
   */
  updateStockOutput(id, updates) {
    const allowedFields = ['reference', 'destination', 'recipient_name', 'reason', 'notes', 'status', 'validated_at', 'validated_by'];
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return this.getStockOutputById(id);

    values.push(id);
    this.db.prepare(`UPDATE stock_outputs SET ${fields.join(', ')} WHERE id = ?`).run(...values);

    return this.getStockOutputById(id);
  }

  /**
   * Annule une sortie de stock et restaure le stock
   */
  cancelStockOutput(id, cancelledBy = null) {
    const output = this.getStockOutputById(id);
    if (!output) return null;

    if (output.status === 'cancelled') {
      throw new Error('Cette sortie est déjà annulée');
    }

    // Restaurer le stock pour chaque article
    for (const item of output.items) {
      this.recordIngredientMovement(
        item.ingredient_id,
        'adjustment',
        item.quantity, // Positif pour ajouter
        `Annulation sortie #${output.reference} - Stock restauré`,
        id,
        cancelledBy
      );
    }

    // Marquer comme annulée
    this.db.prepare(`
      UPDATE stock_outputs SET status = 'cancelled', validated_at = ?, validated_by = ?
      WHERE id = ?
    `).run(Date.now(), cancelledBy, id);

    return this.getStockOutputById(id);
  }

  /**
   * Supprime une sortie de stock (seulement si annulée)
   */
  deleteStockOutput(id) {
    const output = this.getStockOutputById(id);
    if (output && output.status !== 'cancelled') {
      throw new Error('Impossible de supprimer une sortie non annulée. Annulez-la d\'abord.');
    }
    return this.db.prepare('DELETE FROM stock_outputs WHERE id = ?').run(id);
  }

  /**
   * Récupère les statistiques des sorties de stock
   */
  getStockOutputStats(startDate = null, endDate = null) {
    let dateFilter = '';
    const params = [];

    if (startDate) {
      dateFilter += ' AND created_at >= ?';
      params.push(startDate);
    }
    if (endDate) {
      dateFilter += ' AND created_at <= ?';
      params.push(endDate);
    }

    const stats = this.db.prepare(`
      SELECT
        COUNT(*) as total_outputs,
        COUNT(CASE WHEN status = 'validated' THEN 1 END) as validated_count,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_count,
        (SELECT COALESCE(SUM(soi.total_cost), 0) FROM stock_output_items soi JOIN stock_outputs so ON soi.output_id = so.id WHERE so.status = 'validated' ${dateFilter.replace(/created_at/g, 'so.created_at')}) as total_cost
      FROM stock_outputs
      WHERE 1=1 ${dateFilter}
    `).get(...params, ...params);

    // Par destination
    const byDestination = this.db.prepare(`
      SELECT destination, COUNT(*) as output_count,
        (SELECT COALESCE(SUM(soi.total_cost), 0) FROM stock_output_items soi WHERE soi.output_id IN (SELECT id FROM stock_outputs WHERE destination = so.destination AND status = 'validated' ${dateFilter.replace(/created_at/g, 'created_at')})) as total_cost
      FROM stock_outputs so
      WHERE status = 'validated' ${dateFilter}
      GROUP BY destination
      ORDER BY output_count DESC
    `).all(...params);

    // Top ingrédients sortis
    const topIngredients = this.db.prepare(`
      SELECT soi.ingredient_id, soi.ingredient_name, SUM(soi.quantity) as total_quantity, soi.unit, SUM(soi.total_cost) as total_cost
      FROM stock_output_items soi
      JOIN stock_outputs so ON soi.output_id = so.id
      WHERE so.status = 'validated' ${dateFilter.replace(/created_at/g, 'so.created_at')}
      GROUP BY soi.ingredient_id
      ORDER BY total_quantity DESC
      LIMIT 10
    `).all(...params);

    return { ...stats, byDestination, topIngredients };
  }

  /**
   * Récupère l'historique des sorties d'un ingrédient
   */
  getIngredientOutputHistory(ingredientId, limit = 20) {
    return this.db.prepare(`
      SELECT soi.*, so.reference, so.destination, so.recipient_name, so.created_at as output_date, so.status as output_status
      FROM stock_output_items soi
      JOIN stock_outputs so ON soi.output_id = so.id
      WHERE soi.ingredient_id = ?
      ORDER BY so.created_at DESC
      LIMIT ?
    `).all(ingredientId, limit);
  }

  // ==================== GESTION AVANCÉE DU STOCK ====================

  // ========== FOURNISSEURS ==========

  /**
   * Crée un nouveau fournisseur
   */
  createSupplier(data) {
    const id = uuidv4();
    const timestamp = Date.now();

    this.db.prepare(`
      INSERT INTO suppliers (id, name, contact_name, phone, email, address, payment_terms, delivery_days, lead_time_days, notes, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      data.name,
      data.contact_name || null,
      data.phone || null,
      data.email || null,
      data.address || null,
      data.payment_terms || null,
      data.delivery_days || null,
      data.lead_time_days || 1,
      data.notes || null,
      timestamp,
      timestamp
    );

    const result = this.getSupplierById(id);
    this.logStockAudit(data.created_by, 'create', 'supplier', 'supplier', id, null, `Fournisseur créé: ${data.name}`, null, result);
    return result;
  }

  /**
   * Récupère un fournisseur par ID
   */
  getSupplierById(id) {
    return this.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  }

  /**
   * Récupère tous les fournisseurs actifs
   */
  getAllSuppliers(includeInactive = false) {
    if (includeInactive) {
      return this.db.prepare('SELECT * FROM suppliers ORDER BY name').all();
    }
    return this.db.prepare('SELECT * FROM suppliers WHERE is_active = 1 ORDER BY name').all();
  }

  /**
   * Met à jour un fournisseur
   */
  updateSupplier(id, updates, userId = null) {
    const oldSupplier = this.getSupplierById(id);
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);

    this.db.prepare(`UPDATE suppliers SET ${setClause} WHERE id = ?`).run(...values, id);

    const result = this.getSupplierById(id);
    this.logStockAudit(userId, 'update', 'supplier', 'supplier', id, oldSupplier?.name, `Fournisseur modifié: ${result?.name}`, oldSupplier, result);
    return result;
  }

  /**
   * Récupère les statistiques d'un fournisseur
   */
  getSupplierStats(supplierId) {
    const purchases = this.db.prepare(`
      SELECT COUNT(*) as total_orders, SUM(total_amount) as total_spent, AVG(total_amount) as avg_order_value
      FROM stock_purchases WHERE supplier = (SELECT name FROM suppliers WHERE id = ?)
    `).get(supplierId);

    const lastPurchase = this.db.prepare(`
      SELECT * FROM stock_purchases WHERE supplier = (SELECT name FROM suppliers WHERE id = ?) ORDER BY created_at DESC LIMIT 1
    `).get(supplierId);

    const topIngredients = this.db.prepare(`
      SELECT spi.ingredient_name, SUM(spi.quantity) as total_quantity, SUM(spi.total_price) as total_value
      FROM stock_purchase_items spi
      JOIN stock_purchases sp ON spi.purchase_id = sp.id
      WHERE sp.supplier = (SELECT name FROM suppliers WHERE id = ?)
      GROUP BY spi.ingredient_id
      ORDER BY total_value DESC
      LIMIT 5
    `).all(supplierId);

    return { ...purchases, lastPurchase, topIngredients };
  }

  // ========== CATÉGORIES D'INGRÉDIENTS ==========

  /**
   * Récupère toutes les catégories d'ingrédients
   */
  getAllIngredientCategories() {
    return this.db.prepare('SELECT * FROM ingredient_categories WHERE is_active = 1 ORDER BY sort_order, name').all();
  }

  /**
   * Crée une catégorie d'ingrédient
   */
  createIngredientCategory(data) {
    const id = uuidv4();
    this.db.prepare(`
      INSERT INTO ingredient_categories (id, name, description, color, icon, sort_order, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, data.name, data.description || null, data.color || '#6366F1', data.icon || null, data.sort_order || 0, Date.now());

    return this.db.prepare('SELECT * FROM ingredient_categories WHERE id = ?').get(id);
  }

  /**
   * Met à jour une catégorie d'ingrédient
   */
  updateIngredientCategory(id, updates) {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);
    this.db.prepare(`UPDATE ingredient_categories SET ${setClause} WHERE id = ?`).run(...values, id);
    return this.db.prepare('SELECT * FROM ingredient_categories WHERE id = ?').get(id);
  }

  // ========== RAISONS DE PERTE ==========

  /**
   * Récupère toutes les raisons de perte
   */
  getAllWasteReasons() {
    return this.db.prepare('SELECT * FROM waste_reasons WHERE is_active = 1 ORDER BY sort_order, name').all();
  }

  /**
   * Crée une raison de perte
   */
  createWasteReason(data) {
    const id = uuidv4();
    this.db.prepare(`
      INSERT INTO waste_reasons (id, name, description, severity, requires_approval, sort_order, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, data.name, data.description || null, data.severity || 'medium', data.requires_approval || 0, data.sort_order || 0, Date.now());

    return this.db.prepare('SELECT * FROM waste_reasons WHERE id = ?').get(id);
  }

  // ========== GESTION DES PERTES ==========

  /**
   * Enregistre une perte de stock
   */
  createStockWaste(data, userId = null) {
    const id = uuidv4();
    const timestamp = Date.now();
    const ingredient = this.getIngredientById(data.ingredient_id);
    const wasteReason = this.db.prepare('SELECT * FROM waste_reasons WHERE id = ?').get(data.waste_reason_id);

    if (!ingredient) throw new Error('Ingrédient introuvable');
    if (!wasteReason) throw new Error('Raison de perte introuvable');

    const unitCost = ingredient.cost_per_unit || 0;
    const totalCost = data.quantity * unitCost;
    const status = wasteReason.requires_approval ? 'pending' : 'approved';

    this.db.prepare(`
      INSERT INTO stock_waste (id, ingredient_id, waste_reason_id, quantity, unit, unit_cost, total_cost, batch_number, expiry_date, notes, status, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.ingredient_id,
      data.waste_reason_id,
      data.quantity,
      ingredient.unit,
      unitCost,
      totalCost,
      data.batch_number || null,
      data.expiry_date || null,
      data.notes || null,
      status,
      timestamp,
      userId
    );

    // Si approuvé automatiquement, décrémenter le stock
    if (status === 'approved') {
      this.recordIngredientMovement(
        data.ingredient_id,
        'waste',
        data.quantity,
        `Perte: ${wasteReason.name}${data.notes ? ' - ' + data.notes : ''}`,
        id,
        userId
      );
    }

    const result = this.getStockWasteById(id);
    this.logStockAudit(userId, 'create', 'waste', 'stock_waste', id, null,
      `Perte enregistrée: ${data.quantity} ${ingredient.unit} de ${ingredient.name} - ${wasteReason.name}`,
      null, result, -data.quantity, -totalCost);

    return result;
  }

  /**
   * Récupère une perte par ID
   */
  getStockWasteById(id) {
    return this.db.prepare(`
      SELECT sw.*, i.name as ingredient_name, i.unit as ingredient_unit, wr.name as waste_reason_name, wr.severity,
             u.full_name as created_by_name, ua.full_name as approved_by_name
      FROM stock_waste sw
      JOIN ingredients i ON sw.ingredient_id = i.id
      JOIN waste_reasons wr ON sw.waste_reason_id = wr.id
      LEFT JOIN users u ON sw.created_by = u.id
      LEFT JOIN users ua ON sw.approved_by = ua.id
      WHERE sw.id = ?
    `).get(id);
  }

  /**
   * Récupère toutes les pertes avec filtres
   */
  /**
   * Récupère toutes les pertes de stock avec filtres et pagination
   */
  getAllStockWaste(filters = {}) {
    const baseQuery = `
      FROM stock_waste sw
      JOIN ingredients i ON sw.ingredient_id = i.id
      JOIN waste_reasons wr ON sw.waste_reason_id = wr.id
      LEFT JOIN users u ON sw.created_by = u.id
      WHERE 1=1
    `;
    let whereClause = '';
    const params = [];

    if (filters.ingredient_id) {
      whereClause += ' AND sw.ingredient_id = ?';
      params.push(filters.ingredient_id);
    }

    if (filters.waste_reason_id) {
      whereClause += ' AND sw.waste_reason_id = ?';
      params.push(filters.waste_reason_id);
    }

    if (filters.status) {
      whereClause += ' AND sw.status = ?';
      params.push(filters.status);
    }

    if (filters.start_date) {
      whereClause += ' AND sw.created_at >= ?';
      params.push(filters.start_date);
    }

    if (filters.end_date) {
      whereClause += ' AND sw.created_at <= ?';
      params.push(filters.end_date);
    }

    // Mode paginé
    if (filters.paginate) {
      const page = Math.max(1, parseInt(filters.page) || 1);
      const limit = Math.min(500, Math.max(1, parseInt(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countQuery = `SELECT COUNT(*) as total ${baseQuery} ${whereClause}`;
      const { total } = this.db.prepare(countQuery).get(...params);

      const dataQuery = `
        SELECT sw.*, i.name as ingredient_name, i.unit as ingredient_unit, wr.name as waste_reason_name, wr.severity,
               u.full_name as created_by_name
        ${baseQuery} ${whereClause}
        ORDER BY sw.created_at DESC
        LIMIT ? OFFSET ?
      `;
      const data = this.db.prepare(dataQuery).all(...params, limit, offset);

      const totalPages = Math.ceil(total / limit);

      return {
        data,
        pagination: {
          page, limit, total, totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
          from: total > 0 ? offset + 1 : 0,
          to: Math.min(offset + limit, total)
        }
      };
    }

    // Mode classique
    let query = `
      SELECT sw.*, i.name as ingredient_name, i.unit as ingredient_unit, wr.name as waste_reason_name, wr.severity,
             u.full_name as created_by_name
      ${baseQuery} ${whereClause}
      ORDER BY sw.created_at DESC
    `;

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    return this.db.prepare(query).all(...params);
  }

  /**
   * Approuve une perte en attente
   */
  approveStockWaste(id, userId) {
    const waste = this.getStockWasteById(id);
    if (!waste) throw new Error('Perte introuvable');
    if (waste.status !== 'pending') throw new Error('Cette perte a déjà été traitée');

    this.db.prepare(`
      UPDATE stock_waste SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?
    `).run(userId, Date.now(), id);

    // Décrémenter le stock
    this.recordIngredientMovement(
      waste.ingredient_id,
      'waste',
      waste.quantity,
      `Perte approuvée: ${waste.waste_reason_name}${waste.notes ? ' - ' + waste.notes : ''}`,
      id,
      userId
    );

    const result = this.getStockWasteById(id);
    this.logStockAudit(userId, 'approve', 'waste', 'stock_waste', id, waste.ingredient_name,
      `Perte approuvée: ${waste.quantity} ${waste.ingredient_unit} de ${waste.ingredient_name}`,
      { status: 'pending' }, { status: 'approved' }, -waste.quantity, -waste.total_cost);

    return result;
  }

  /**
   * Rejette une perte en attente
   */
  rejectStockWaste(id, userId, rejectionReason) {
    const waste = this.getStockWasteById(id);
    if (!waste) throw new Error('Perte introuvable');
    if (waste.status !== 'pending') throw new Error('Cette perte a déjà été traitée');

    this.db.prepare(`
      UPDATE stock_waste SET status = 'rejected', approved_by = ?, approved_at = ?, rejection_reason = ? WHERE id = ?
    `).run(userId, Date.now(), rejectionReason, id);

    const result = this.getStockWasteById(id);
    this.logStockAudit(userId, 'reject', 'waste', 'stock_waste', id, waste.ingredient_name,
      `Perte rejetée: ${waste.quantity} ${waste.ingredient_unit} de ${waste.ingredient_name} - ${rejectionReason}`,
      { status: 'pending' }, { status: 'rejected', rejection_reason: rejectionReason });

    return result;
  }

  /**
   * Récupère les statistiques de pertes
   */
  getWasteStats(startDate = null, endDate = null) {
    let dateFilter = '';
    const params = [];

    if (startDate) {
      dateFilter += ' AND sw.created_at >= ?';
      params.push(startDate);
    }
    if (endDate) {
      dateFilter += ' AND sw.created_at <= ?';
      params.push(endDate);
    }

    const totalStats = this.db.prepare(`
      SELECT COUNT(*) as total_count, SUM(total_cost) as total_value, SUM(quantity) as total_quantity
      FROM stock_waste sw WHERE status = 'approved' ${dateFilter}
    `).get(...params);

    const byReason = this.db.prepare(`
      SELECT wr.name as reason, wr.severity, COUNT(*) as count, SUM(sw.total_cost) as value
      FROM stock_waste sw
      JOIN waste_reasons wr ON sw.waste_reason_id = wr.id
      WHERE sw.status = 'approved' ${dateFilter}
      GROUP BY sw.waste_reason_id
      ORDER BY value DESC
    `).all(...params);

    const byIngredient = this.db.prepare(`
      SELECT i.name as ingredient, SUM(sw.quantity) as quantity, i.unit, SUM(sw.total_cost) as value
      FROM stock_waste sw
      JOIN ingredients i ON sw.ingredient_id = i.id
      WHERE sw.status = 'approved' ${dateFilter}
      GROUP BY sw.ingredient_id
      ORDER BY value DESC
      LIMIT 10
    `).all(...params);

    const pendingCount = this.db.prepare('SELECT COUNT(*) as count FROM stock_waste WHERE status = ?').get('pending');

    return { ...totalStats, byReason, byIngredient, pendingCount: pendingCount.count };
  }

  // ========== SESSIONS D'INVENTAIRE ==========

  /**
   * Crée une nouvelle session d'inventaire
   */
  createInventorySession(data, userId = null) {
    const id = uuidv4();
    const timestamp = Date.now();
    const reference = `INV-${Date.now().toString(36).toUpperCase()}`;

    this.db.prepare(`
      INSERT INTO inventory_sessions (id, reference, type, status, scheduled_date, notes, total_items, created_at, created_by)
      VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?)
    `).run(
      id,
      reference,
      data.type || 'full',
      data.scheduled_date || null,
      data.notes || null,
      0,
      timestamp,
      userId
    );

    // Si inventaire complet, ajouter tous les ingrédients actifs
    if (data.type === 'full' || !data.ingredient_ids) {
      const ingredients = this.getAllIngredients();
      const insertItem = this.db.prepare(`
        INSERT INTO inventory_session_items (id, session_id, ingredient_id, system_quantity)
        VALUES (?, ?, ?, ?)
      `);

      for (const ingredient of ingredients) {
        insertItem.run(uuidv4(), id, ingredient.id, ingredient.current_stock);
      }

      this.db.prepare('UPDATE inventory_sessions SET total_items = ? WHERE id = ?').run(ingredients.length, id);
    } else if (data.ingredient_ids && data.ingredient_ids.length > 0) {
      // Inventaire partiel
      const insertItem = this.db.prepare(`
        INSERT INTO inventory_session_items (id, session_id, ingredient_id, system_quantity)
        VALUES (?, ?, ?, ?)
      `);

      for (const ingredientId of data.ingredient_ids) {
        const ingredient = this.getIngredientById(ingredientId);
        if (ingredient) {
          insertItem.run(uuidv4(), id, ingredientId, ingredient.current_stock);
        }
      }

      this.db.prepare('UPDATE inventory_sessions SET total_items = ? WHERE id = ?').run(data.ingredient_ids.length, id);
    }

    const result = this.getInventorySessionById(id);
    this.logStockAudit(userId, 'create', 'inventory', 'inventory_session', id, reference,
      `Session d'inventaire créée: ${reference} (${data.type || 'full'})`, null, result);

    return result;
  }

  /**
   * Récupère une session d'inventaire par ID
   */
  getInventorySessionById(id) {
    const session = this.db.prepare(`
      SELECT is_sess.*, u.full_name as created_by_name, uc.full_name as completed_by_name
      FROM inventory_sessions is_sess
      LEFT JOIN users u ON is_sess.created_by = u.id
      LEFT JOIN users uc ON is_sess.completed_by = uc.id
      WHERE is_sess.id = ?
    `).get(id);

    if (session) {
      session.items = this.db.prepare(`
        SELECT isi.*, i.name as ingredient_name, i.unit, i.current_stock as actual_current_stock, ic.name as category_name
        FROM inventory_session_items isi
        JOIN ingredients i ON isi.ingredient_id = i.id
        LEFT JOIN ingredient_categories ic ON i.category_id = ic.id
        ORDER BY i.name
      `).all();
    }

    return session;
  }

  /**
   * Récupère toutes les sessions d'inventaire
   */
  getAllInventorySessions(filters = {}) {
    let query = `
      SELECT is_sess.*, u.full_name as created_by_name,
        (SELECT COUNT(*) FROM inventory_session_items WHERE session_id = is_sess.id AND counted_quantity IS NOT NULL) as items_counted
      FROM inventory_sessions is_sess
      LEFT JOIN users u ON is_sess.created_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.status) {
      query += ' AND is_sess.status = ?';
      params.push(filters.status);
    }

    if (filters.type) {
      query += ' AND is_sess.type = ?';
      params.push(filters.type);
    }

    query += ' ORDER BY is_sess.created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    return this.db.prepare(query).all(...params);
  }

  /**
   * Démarre une session d'inventaire
   */
  startInventorySession(id, userId) {
    this.db.prepare(`
      UPDATE inventory_sessions SET status = 'in_progress', started_at = ? WHERE id = ? AND status = 'draft'
    `).run(Date.now(), id);

    const result = this.getInventorySessionById(id);
    this.logStockAudit(userId, 'start', 'inventory', 'inventory_session', id, result?.reference,
      `Session d'inventaire démarrée: ${result?.reference}`);

    return result;
  }

  /**
   * Enregistre le comptage d'un article d'inventaire
   */
  recordInventoryCount(sessionId, ingredientId, countedQuantity, varianceReason = null, userId = null) {
    const item = this.db.prepare(`
      SELECT * FROM inventory_session_items WHERE session_id = ? AND ingredient_id = ?
    `).get(sessionId, ingredientId);

    if (!item) throw new Error('Article non trouvé dans cette session');

    const variance = countedQuantity - item.system_quantity;
    const ingredient = this.getIngredientById(ingredientId);
    const varianceValue = variance * (ingredient?.cost_per_unit || 0);

    this.db.prepare(`
      UPDATE inventory_session_items
      SET counted_quantity = ?, variance = ?, variance_value = ?, variance_reason = ?, counted_at = ?, counted_by = ?
      WHERE id = ?
    `).run(countedQuantity, variance, varianceValue, varianceReason, Date.now(), userId, item.id);

    // Mettre à jour le compteur de la session
    const counted = this.db.prepare(`
      SELECT COUNT(*) as count FROM inventory_session_items WHERE session_id = ? AND counted_quantity IS NOT NULL
    `).get(sessionId);

    this.db.prepare('UPDATE inventory_sessions SET items_counted = ? WHERE id = ?').run(counted.count, sessionId);

    return this.db.prepare('SELECT * FROM inventory_session_items WHERE id = ?').get(item.id);
  }

  /**
   * Termine et valide une session d'inventaire
   */
  completeInventorySession(id, userId, applyAdjustments = true) {
    const session = this.getInventorySessionById(id);
    if (!session) throw new Error('Session introuvable');
    if (session.status !== 'in_progress') throw new Error('La session doit être en cours pour être terminée');

    // Calculer la variance totale
    const totalVariance = this.db.prepare(`
      SELECT SUM(variance_value) as total FROM inventory_session_items WHERE session_id = ?
    `).get(id);

    this.db.prepare(`
      UPDATE inventory_sessions SET status = 'completed', completed_at = ?, completed_by = ?, total_variance_value = ?
      WHERE id = ?
    `).run(Date.now(), userId, totalVariance.total || 0, id);

    // Appliquer les ajustements si demandé
    if (applyAdjustments) {
      const items = this.db.prepare(`
        SELECT * FROM inventory_session_items WHERE session_id = ? AND variance != 0
      `).all(id);

      for (const item of items) {
        this.recordIngredientMovement(
          item.ingredient_id,
          'adjustment',
          item.variance,
          `Inventaire ${session.reference}: Écart de ${item.variance > 0 ? '+' : ''}${item.variance}${item.variance_reason ? ' - ' + item.variance_reason : ''}`,
          id,
          userId
        );
      }
    }

    const result = this.getInventorySessionById(id);
    this.logStockAudit(userId, 'complete', 'inventory', 'inventory_session', id, session.reference,
      `Session d'inventaire terminée: ${session.reference} - Écart total: ${totalVariance.total || 0}`,
      { status: 'in_progress' }, { status: 'completed' }, null, totalVariance.total);

    return result;
  }

  // ========== GESTION DES LOTS/BATCHES ==========

  /**
   * Crée un nouveau lot de stock
   */
  createStockBatch(data, userId = null) {
    const id = uuidv4();
    const timestamp = Date.now();

    this.db.prepare(`
      INSERT INTO stock_batches (id, ingredient_id, batch_number, purchase_id, quantity_received, quantity_remaining, unit_cost, expiry_date, received_date, status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(
      id,
      data.ingredient_id,
      data.batch_number,
      data.purchase_id || null,
      data.quantity_received,
      data.quantity_remaining || data.quantity_received,
      data.unit_cost || 0,
      data.expiry_date || null,
      data.received_date || timestamp,
      data.notes || null,
      timestamp
    );

    return this.getStockBatchById(id);
  }

  /**
   * Récupère un lot par ID
   */
  getStockBatchById(id) {
    return this.db.prepare(`
      SELECT sb.*, i.name as ingredient_name, i.unit
      FROM stock_batches sb
      JOIN ingredients i ON sb.ingredient_id = i.id
      WHERE sb.id = ?
    `).get(id);
  }

  /**
   * Récupère tous les lots avec filtres optionnels
   */
  getAllStockBatches({ status, limit = 100 } = {}) {
    let query = `
      SELECT sb.*, i.name as ingredient_name, i.unit,
        CASE WHEN sb.expiry_date IS NOT NULL
          THEN CAST((sb.expiry_date - ${Date.now()}) / 86400000 AS INTEGER)
          ELSE NULL
        END as days_until_expiry
      FROM stock_batches sb
      JOIN ingredients i ON sb.ingredient_id = i.id
    `;
    const params = [];

    if (status && status !== 'all') {
      query += ' WHERE sb.status = ?';
      params.push(status);
    }

    query += ' ORDER BY sb.created_at DESC LIMIT ?';
    params.push(limit);

    return this.db.prepare(query).all(...params);
  }

  /**
   * Récupère tous les lots d'un ingrédient
   */
  getStockBatchesByIngredient(ingredientId, includeExpired = false) {
    let query = `
      SELECT sb.*, i.name as ingredient_name, i.unit
      FROM stock_batches sb
      JOIN ingredients i ON sb.ingredient_id = i.id
      WHERE sb.ingredient_id = ? AND sb.quantity_remaining > 0
    `;

    if (!includeExpired) {
      query += ` AND (sb.expiry_date IS NULL OR sb.expiry_date > ${Date.now()})`;
    }

    query += ' ORDER BY sb.expiry_date ASC NULLS LAST, sb.received_date ASC';

    return this.db.prepare(query).all(ingredientId);
  }

  /**
   * Récupère les lots qui expirent bientôt
   */
  getExpiringBatches(daysAhead = 7) {
    const expiryThreshold = Date.now() + (daysAhead * 24 * 60 * 60 * 1000);

    return this.db.prepare(`
      SELECT sb.*, i.name as ingredient_name, i.unit,
        CAST((sb.expiry_date - ?) / 86400000 AS INTEGER) as days_until_expiry
      FROM stock_batches sb
      JOIN ingredients i ON sb.ingredient_id = i.id
      WHERE sb.status = 'active'
        AND sb.quantity_remaining > 0
        AND sb.expiry_date IS NOT NULL
        AND sb.expiry_date <= ?
      ORDER BY sb.expiry_date ASC
    `).all(Date.now(), expiryThreshold);
  }

  /**
   * Récupère les lots déjà expirés
   */
  getExpiredBatches() {
    return this.db.prepare(`
      SELECT sb.*, i.name as ingredient_name, i.unit
      FROM stock_batches sb
      JOIN ingredients i ON sb.ingredient_id = i.id
      WHERE sb.status = 'active'
        AND sb.quantity_remaining > 0
        AND sb.expiry_date IS NOT NULL
        AND sb.expiry_date < ?
      ORDER BY sb.expiry_date ASC
    `).all(Date.now());
  }

  /**
   * Met à jour le statut d'un lot
   */
  updateBatchStatus(id, status, userId = null) {
    this.db.prepare('UPDATE stock_batches SET status = ? WHERE id = ?').run(status, id);
    return this.getStockBatchById(id);
  }

  // ========== ALERTES STOCK ==========

  /**
   * Crée une alerte stock
   */
  createStockAlert(data) {
    const id = uuidv4();
    this.db.prepare(`
      INSERT INTO stock_alert_history (id, ingredient_id, alert_type, severity, message, threshold_value, current_value, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.ingredient_id,
      data.alert_type,
      data.severity || 'warning',
      data.message,
      data.threshold_value || null,
      data.current_value || null,
      Date.now()
    );

    return this.db.prepare('SELECT * FROM stock_alert_history WHERE id = ?').get(id);
  }

  /**
   * Récupère les alertes actives
   */
  getActiveStockAlerts() {
    return this.db.prepare(`
      SELECT sah.*, i.name as ingredient_name, i.unit, i.current_stock
      FROM stock_alert_history sah
      JOIN ingredients i ON sah.ingredient_id = i.id
      WHERE sah.is_resolved = 0
      ORDER BY
        CASE sah.severity WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 ELSE 3 END,
        sah.created_at DESC
    `).all();
  }

  /**
   * Résout une alerte
   */
  resolveStockAlert(id, userId) {
    this.db.prepare(`
      UPDATE stock_alert_history SET is_resolved = 1, resolved_at = ?, resolved_by = ? WHERE id = ?
    `).run(Date.now(), userId, id);

    return this.db.prepare('SELECT * FROM stock_alert_history WHERE id = ?').get(id);
  }

  /**
   * Vérifie et génère les alertes de stock
   */
  checkAndGenerateStockAlerts() {
    const alerts = [];

    // Alertes de stock bas
    const lowStockItems = this.db.prepare(`
      SELECT * FROM ingredients
      WHERE is_active = 1 AND current_stock <= min_stock_level AND current_stock > 0
    `).all();

    for (const item of lowStockItems) {
      // Vérifier si une alerte existe déjà
      const existingAlert = this.db.prepare(`
        SELECT * FROM stock_alert_history
        WHERE ingredient_id = ? AND alert_type = 'low_stock' AND is_resolved = 0
      `).get(item.id);

      if (!existingAlert) {
        const alert = this.createStockAlert({
          ingredient_id: item.id,
          alert_type: 'low_stock',
          severity: 'warning',
          message: `Stock bas: ${item.name} (${item.current_stock} ${item.unit} restants, minimum: ${item.min_stock_level})`,
          threshold_value: item.min_stock_level,
          current_value: item.current_stock
        });
        alerts.push(alert);
      }
    }

    // Alertes de rupture de stock
    const outOfStockItems = this.db.prepare(`
      SELECT * FROM ingredients WHERE is_active = 1 AND current_stock <= 0
    `).all();

    for (const item of outOfStockItems) {
      const existingAlert = this.db.prepare(`
        SELECT * FROM stock_alert_history
        WHERE ingredient_id = ? AND alert_type = 'out_of_stock' AND is_resolved = 0
      `).get(item.id);

      if (!existingAlert) {
        const alert = this.createStockAlert({
          ingredient_id: item.id,
          alert_type: 'out_of_stock',
          severity: 'critical',
          message: `Rupture de stock: ${item.name}`,
          threshold_value: 0,
          current_value: item.current_stock
        });
        alerts.push(alert);
      }
    }

    // Alertes de produits expirant bientôt
    const expiringBatches = this.getExpiringBatches(7);
    for (const batch of expiringBatches) {
      const existingAlert = this.db.prepare(`
        SELECT * FROM stock_alert_history
        WHERE ingredient_id = ? AND alert_type = 'expiring_soon' AND is_resolved = 0
      `).get(batch.ingredient_id);

      if (!existingAlert) {
        const alert = this.createStockAlert({
          ingredient_id: batch.ingredient_id,
          alert_type: 'expiring_soon',
          severity: batch.days_until_expiry <= 2 ? 'critical' : 'warning',
          message: `Lot ${batch.batch_number} de ${batch.ingredient_name} expire dans ${batch.days_until_expiry} jour(s)`,
          threshold_value: 7,
          current_value: batch.days_until_expiry
        });
        alerts.push(alert);
      }
    }

    return alerts;
  }

  // ========== POINTS DE RÉAPPROVISIONNEMENT ==========

  /**
   * Calcule les suggestions de réapprovisionnement
   */
  getReorderSuggestions() {
    const suggestions = this.db.prepare(`
      SELECT i.*,
        ic.name as category_name,
        s.name as supplier_name,
        s.lead_time_days,
        CASE
          WHEN i.current_stock <= 0 THEN 'critical'
          WHEN i.current_stock <= i.reorder_point THEN 'urgent'
          WHEN i.current_stock <= i.min_stock_level THEN 'warning'
          ELSE 'normal'
        END as urgency,
        CASE
          WHEN i.reorder_quantity > 0 THEN i.reorder_quantity
          WHEN i.max_stock_level > 0 THEN i.max_stock_level - i.current_stock
          ELSE i.min_stock_level * 2
        END as suggested_quantity
      FROM ingredients i
      LEFT JOIN ingredient_categories ic ON i.category_id = ic.id
      LEFT JOIN suppliers s ON i.supplier_id = s.id
      WHERE i.is_active = 1
        AND (i.current_stock <= i.reorder_point OR i.current_stock <= i.min_stock_level)
      ORDER BY
        CASE
          WHEN i.current_stock <= 0 THEN 1
          WHEN i.current_stock <= i.reorder_point THEN 2
          ELSE 3
        END,
        i.name
    `).all();

    return suggestions;
  }

  /**
   * Met à jour les paramètres de réapprovisionnement d'un ingrédient
   */
  updateReorderSettings(ingredientId, settings, userId = null) {
    const oldIngredient = this.getIngredientById(ingredientId);
    const validFields = ['min_stock_level', 'max_stock_level', 'reorder_point', 'reorder_quantity'];
    const updates = {};

    for (const field of validFields) {
      if (settings[field] !== undefined) {
        updates[field] = settings[field];
      }
    }

    if (Object.keys(updates).length > 0) {
      const result = this.updateIngredient(ingredientId, updates);
      this.logStockAudit(userId, 'update', 'ingredient', 'ingredient', ingredientId, oldIngredient?.name,
        `Paramètres de réappro modifiés: ${oldIngredient?.name}`, oldIngredient, result);
      return result;
    }

    return oldIngredient;
  }

  // ========== AUDIT STOCK POUR ADMIN ==========

  /**
   * Enregistre une action dans le log d'audit stock
   */
  logStockAudit(userId, actionType, actionCategory, entityType, entityId, entityReference, description, oldValue = null, newValue = null, quantityChange = null, valueChange = null, ipAddress = null, deviceInfo = null) {
    try {
      const user = userId ? this.db.prepare('SELECT full_name, role FROM users WHERE id = ?').get(userId) : null;

      const id = uuidv4();
      this.db.prepare(`
        INSERT INTO stock_audit_log (id, user_id, user_name, user_role, action_type, action_category, entity_type, entity_id, entity_reference, description, old_value, new_value, quantity_change, value_change, ip_address, device_info, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        userId,
        user?.full_name || 'Système',
        user?.role || 'system',
        actionType,
        actionCategory,
        entityType,
        entityId,
        entityReference,
        description,
        oldValue ? JSON.stringify(oldValue) : null,
        newValue ? JSON.stringify(newValue) : null,
        quantityChange,
        valueChange,
        ipAddress,
        deviceInfo,
        Date.now()
      );
    } catch (error) {
      console.error('Erreur lors de l\'enregistrement de l\'audit stock:', error);
    }
  }

  /**
   * Récupère les logs d'audit stock avec pagination
   */
  getStockAuditLogs(filters = {}) {
    const baseQuery = 'FROM stock_audit_log WHERE 1=1';
    let whereClause = '';
    const params = [];

    if (filters.user_id) {
      whereClause += ' AND user_id = ?';
      params.push(filters.user_id);
    }

    if (filters.action_category) {
      whereClause += ' AND action_category = ?';
      params.push(filters.action_category);
    }

    if (filters.action_type) {
      whereClause += ' AND action_type = ?';
      params.push(filters.action_type);
    }

    if (filters.entity_type) {
      whereClause += ' AND entity_type = ?';
      params.push(filters.entity_type);
    }

    if (filters.start_date) {
      whereClause += ' AND created_at >= ?';
      params.push(filters.start_date);
    }

    if (filters.end_date) {
      whereClause += ' AND created_at <= ?';
      params.push(filters.end_date);
    }

    // Mode paginé
    if (filters.paginate) {
      const page = Math.max(1, parseInt(filters.page) || 1);
      const limit = Math.min(500, Math.max(1, parseInt(filters.limit) || 50));
      const offset = (page - 1) * limit;

      const countQuery = `SELECT COUNT(*) as total ${baseQuery} ${whereClause}`;
      const { total } = this.db.prepare(countQuery).get(...params);

      const dataQuery = `SELECT * ${baseQuery} ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
      const data = this.db.prepare(dataQuery).all(...params, limit, offset);

      const totalPages = Math.ceil(total / limit);

      return {
        data,
        pagination: {
          page, limit, total, totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
          from: total > 0 ? offset + 1 : 0,
          to: Math.min(offset + limit, total)
        }
      };
    }

    // Mode classique
    let query = `SELECT * ${baseQuery} ${whereClause} ORDER BY created_at DESC`;

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    if (filters.offset) {
      query += ' OFFSET ?';
      params.push(filters.offset);
    }

    return this.db.prepare(query).all(...params);
  }

  /**
   * Récupère les statistiques d'audit pour l'admin
   */
  getStockAuditStats(startDate = null, endDate = null) {
    let dateFilter = '';
    const params = [];

    if (startDate) {
      dateFilter += ' AND created_at >= ?';
      params.push(startDate);
    }
    if (endDate) {
      dateFilter += ' AND created_at <= ?';
      params.push(endDate);
    }

    const byUser = this.db.prepare(`
      SELECT user_id, user_name, user_role, COUNT(*) as action_count
      FROM stock_audit_log WHERE 1=1 ${dateFilter}
      GROUP BY user_id
      ORDER BY action_count DESC
    `).all(...params);

    const byCategory = this.db.prepare(`
      SELECT action_category, COUNT(*) as count
      FROM stock_audit_log WHERE 1=1 ${dateFilter}
      GROUP BY action_category
      ORDER BY count DESC
    `).all(...params);

    const byType = this.db.prepare(`
      SELECT action_type, COUNT(*) as count
      FROM stock_audit_log WHERE 1=1 ${dateFilter}
      GROUP BY action_type
      ORDER BY count DESC
    `).all(...params);

    const totalValueChange = this.db.prepare(`
      SELECT SUM(value_change) as total FROM stock_audit_log WHERE 1=1 ${dateFilter}
    `).get(...params);

    const recentActivity = this.db.prepare(`
      SELECT * FROM stock_audit_log WHERE 1=1 ${dateFilter}
      ORDER BY created_at DESC LIMIT 20
    `).all(...params);

    return {
      byUser,
      byCategory,
      byType,
      totalValueChange: totalValueChange?.total || 0,
      recentActivity
    };
  }

  /**
   * Récupère un résumé complet pour l'admin sur les activités du gestionnaire de stock
   */
  getStockManagerActivitySummary(userId = null, startDate = null, endDate = null) {
    let userFilter = '';
    let dateFilter = '';
    const params = [];

    if (userId) {
      userFilter = ' AND user_id = ?';
      params.push(userId);
    } else {
      userFilter = " AND user_role = 'stock_manager'";
    }

    if (startDate) {
      dateFilter += ' AND created_at >= ?';
      params.push(startDate);
    }
    if (endDate) {
      dateFilter += ' AND created_at <= ?';
      params.push(endDate);
    }

    const summary = this.db.prepare(`
      SELECT
        COUNT(*) as total_actions,
        SUM(CASE WHEN action_category = 'purchase' THEN 1 ELSE 0 END) as purchases,
        SUM(CASE WHEN action_category = 'output' THEN 1 ELSE 0 END) as outputs,
        SUM(CASE WHEN action_category = 'waste' THEN 1 ELSE 0 END) as waste_records,
        SUM(CASE WHEN action_category = 'inventory' THEN 1 ELSE 0 END) as inventory_counts,
        SUM(CASE WHEN action_category = 'adjustment' THEN 1 ELSE 0 END) as adjustments,
        SUM(CASE WHEN action_category = 'cash' THEN 1 ELSE 0 END) as cash_movements,
        SUM(COALESCE(value_change, 0)) as total_value_impact
      FROM stock_audit_log WHERE 1=1 ${userFilter} ${dateFilter}
    `).get(...params);

    const detailedActions = this.db.prepare(`
      SELECT * FROM stock_audit_log WHERE 1=1 ${userFilter} ${dateFilter}
      ORDER BY created_at DESC LIMIT 100
    `).all(...params);

    const dailyActivity = this.db.prepare(`
      SELECT
        DATE(created_at/1000, 'unixepoch') as date,
        COUNT(*) as count
      FROM stock_audit_log WHERE 1=1 ${userFilter} ${dateFilter}
      GROUP BY DATE(created_at/1000, 'unixepoch')
      ORDER BY date DESC
      LIMIT 30
    `).all(...params);

    return {
      summary,
      detailedActions,
      dailyActivity
    };
  }

  // ==================== TEMPS DE PRÉPARATION ====================

  /**
   * Définit le temps de préparation pour un article ou une catégorie
   */
  setPreparationTime(data) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO preparation_times (id, menu_item_id, category, average_time_minutes, rush_hour_multiplier, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      data.menu_item_id || null,
      data.category || null,
      data.average_time_minutes,
      data.rush_hour_multiplier || 1.5,
      Date.now()
    );

    return this.getPreparationTimeById(id);
  }

  /**
   * Récupère un temps de préparation par ID
   */
  getPreparationTimeById(id) {
    return this.db.prepare('SELECT * FROM preparation_times WHERE id = ?').get(id);
  }

  /**
   * Récupère le temps de préparation estimé pour un article
   */
  getEstimatedPrepTime(menuItemId, category = null) {
    // D'abord chercher par article
    let prepTime = this.db.prepare('SELECT * FROM preparation_times WHERE menu_item_id = ?').get(menuItemId);

    // Sinon chercher par catégorie
    if (!prepTime && category) {
      prepTime = this.db.prepare('SELECT * FROM preparation_times WHERE category = ? AND menu_item_id IS NULL').get(category);
    }

    return prepTime ? prepTime.average_time_minutes : 15; // 15 minutes par défaut
  }

  /**
   * Récupère tous les temps de préparation configurés
   */
  getAllPreparationTimes() {
    return this.db.prepare(`
      SELECT pt.*, mi.name as menu_item_name
      FROM preparation_times pt
      LEFT JOIN menu_items mi ON pt.menu_item_id = mi.id
      ORDER BY pt.category, mi.name
    `).all();
  }

  // ==================== PARAMÈTRES SONORES ====================

  /**
   * Définit les paramètres sonores pour un type d'événement
   */
  setSoundSetting(eventType, settings) {
    const id = uuidv4();
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO sound_settings (id, event_type, sound_file, is_enabled, volume, repeat_count, repeat_interval)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      eventType,
      settings.sound_file || null,
      settings.is_enabled !== false ? 1 : 0,
      settings.volume || 1.0,
      settings.repeat_count || 1,
      settings.repeat_interval || 5000
    );

    return this.getSoundSetting(eventType);
  }

  /**
   * Récupère les paramètres sonores d'un type d'événement
   */
  getSoundSetting(eventType) {
    return this.db.prepare('SELECT * FROM sound_settings WHERE event_type = ?').get(eventType);
  }

  /**
   * Récupère tous les paramètres sonores
   */
  getAllSoundSettings() {
    return this.db.prepare('SELECT * FROM sound_settings ORDER BY event_type').all();
  }

  // ==================== RAPPORTS FINANCIERS COMPLETS ====================

  /**
   * Génère un rapport financier COMPLET pour une période donnée
   * Inclut TOUTES les données financières du restaurant
   */
  generateFinanceReport(startDate, endDate) {
    const formatDate = (ts) => new Date(ts).toLocaleDateString('fr-FR');
    const formatDateTime = (ts) => new Date(ts).toLocaleString('fr-FR');

    // ==================== 1. RÉSUMÉ DES VENTES ====================
    const salesSummary = this.db.prepare(`
      SELECT
        COUNT(*) as total_orders,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(AVG(total_amount), 0) as average_order,
        COUNT(DISTINCT table_name) as tables_served
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
    `).get(startDate, endDate);

    // ==================== 2. LISTE DÉTAILLÉE DES COMMANDES ====================
    const ordersList = this.db.prepare(`
      SELECT
        o.id,
        o.table_name,
        o.server_name,
        o.total_amount,
        o.status,
        COALESCE(o.order_type, 'dine_in') as order_type,
        o.customer_name,
        o.created_at
      FROM orders o
      WHERE o.created_at >= ? AND o.created_at <= ?
        AND o.status != 'cancelled'
      ORDER BY o.created_at DESC
    `).all(startDate, endDate);

    // Ajouter la date formatée
    ordersList.forEach(order => {
      order.date_formatted = formatDateTime(order.created_at);
      order.type_label = { 'dine_in': 'Sur place', 'takeaway': 'A emporter', 'delivery': 'Livraison' }[order.order_type] || order.order_type;
    });

    // ==================== 3. VENTES PAR TYPE DE COMMANDE ====================
    const salesByType = this.db.prepare(`
      SELECT
        COALESCE(order_type, 'dine_in') as order_type,
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as total
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
      GROUP BY order_type
      ORDER BY total DESC
    `).all(startDate, endDate);

    salesByType.forEach(item => {
      item.type_label = { 'dine_in': 'Sur place', 'takeaway': 'A emporter', 'delivery': 'Livraison' }[item.order_type] || item.order_type;
    });

    // ==================== 4. VENTES PAR CATÉGORIE DE MENU ====================
    const salesByCategory = this.db.prepare(`
      SELECT
        oi.category,
        COUNT(DISTINCT o.id) as orders_count,
        SUM(oi.quantity) as items_sold,
        SUM(oi.total_price) as total
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE o.created_at >= ? AND o.created_at <= ?
        AND o.status != 'cancelled'
      GROUP BY oi.category
      ORDER BY total DESC
    `).all(startDate, endDate);

    // ==================== 5. VENTES PAR PRODUIT (TOUS) ====================
    const salesByProduct = this.db.prepare(`
      SELECT
        oi.menu_item_id,
        oi.name,
        oi.category,
        oi.unit_price,
        SUM(oi.quantity) as quantity_sold,
        SUM(oi.total_price) as total_revenue
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE o.created_at >= ? AND o.created_at <= ?
        AND o.status != 'cancelled'
      GROUP BY oi.menu_item_id, oi.name
      ORDER BY total_revenue DESC
    `).all(startDate, endDate);

    // ==================== 6. VENTES PAR SERVEUR ====================
    const salesByServer = this.db.prepare(`
      SELECT
        COALESCE(server_name, 'Non attribue') as server_name,
        COUNT(*) as orders_count,
        COALESCE(SUM(total_amount), 0) as total
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
      GROUP BY server_name
      ORDER BY total DESC
    `).all(startDate, endDate);

    // ==================== 7. VENTES PAR TABLE ====================
    const salesByTable = this.db.prepare(`
      SELECT
        table_name,
        COUNT(*) as orders_count,
        COALESCE(SUM(total_amount), 0) as total
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
        AND order_type = 'dine_in'
      GROUP BY table_name
      ORDER BY total DESC
    `).all(startDate, endDate);

    // ==================== 8. PAIEMENTS PAR MODE (RÉSUMÉ) ====================
    const paymentsByMethod = this.db.prepare(`
      SELECT
        pm.name as payment_method,
        pm.type as payment_type,
        COUNT(*) as count,
        COALESCE(SUM(op.amount), 0) as total
      FROM order_payments op
      JOIN payment_methods pm ON op.payment_method_id = pm.id
      WHERE op.created_at >= ? AND op.created_at <= ?
      GROUP BY pm.name
      ORDER BY total DESC
    `).all(startDate, endDate);

    // ==================== 9. LISTE DÉTAILLÉE DES PAIEMENTS ====================
    const paymentsList = this.db.prepare(`
      SELECT
        op.id,
        op.amount,
        op.created_at,
        pm.name as payment_method,
        o.table_name,
        o.server_name,
        u.full_name as created_by_name
      FROM order_payments op
      JOIN payment_methods pm ON op.payment_method_id = pm.id
      LEFT JOIN orders o ON op.order_id = o.id
      LEFT JOIN users u ON op.created_by = u.id
      WHERE op.created_at >= ? AND op.created_at <= ?
      ORDER BY op.created_at DESC
    `).all(startDate, endDate);

    paymentsList.forEach(p => {
      p.date_formatted = formatDateTime(p.created_at);
    });

    // ==================== 10. DÉPENSES PAR CATÉGORIE ====================
    const expensesByCategory = this.db.prepare(`
      SELECT
        ec.name as category_name,
        ec.icon as category_icon,
        COUNT(*) as count,
        COALESCE(SUM(e.amount), 0) as total
      FROM expenses e
      JOIN expense_categories ec ON e.category_id = ec.id
      WHERE e.created_at >= ? AND e.created_at <= ?
      GROUP BY ec.name
      ORDER BY total DESC
    `).all(startDate, endDate);

    const totalExpenses = expensesByCategory.reduce((sum, e) => sum + e.total, 0);

    // ==================== 11. LISTE DÉTAILLÉE DES DÉPENSES ====================
    const expensesList = this.db.prepare(`
      SELECT
        e.id,
        e.amount,
        e.description,
        e.created_at,
        ec.name as category_name,
        ec.icon as category_icon,
        u.full_name as created_by_name
      FROM expenses e
      JOIN expense_categories ec ON e.category_id = ec.id
      LEFT JOIN users u ON e.created_by = u.id
      WHERE e.created_at >= ? AND e.created_at <= ?
      ORDER BY e.created_at DESC
    `).all(startDate, endDate);

    expensesList.forEach(e => {
      e.date_formatted = formatDateTime(e.created_at);
    });

    // ==================== 12. MOUVEMENTS DE CAISSE (RÉSUMÉ) ====================
    const cashMovementsSummary = this.db.prepare(`
      SELECT
        type,
        COUNT(*) as count,
        COALESCE(SUM(amount), 0) as total
      FROM cash_movements
      WHERE created_at >= ? AND created_at <= ?
      GROUP BY type
    `).all(startDate, endDate);

    const cashTypeLabels = {
      'opening': 'Ouverture de caisse',
      'closing': 'Fermeture de caisse',
      'deposit': 'Depot',
      'withdrawal': 'Retrait',
      'sale': 'Vente',
      'expense': 'Depense'
    };
    cashMovementsSummary.forEach(item => {
      item.type_label = cashTypeLabels[item.type] || item.type;
    });

    // ==================== 13. LISTE DÉTAILLÉE DES MOUVEMENTS DE CAISSE ====================
    const cashMovementsList = this.db.prepare(`
      SELECT
        cm.id,
        cm.type,
        cm.amount,
        cm.balance,
        cm.notes,
        cm.created_at,
        u.full_name as created_by_name
      FROM cash_movements cm
      LEFT JOIN users u ON cm.created_by = u.id
      WHERE cm.created_at >= ? AND cm.created_at <= ?
      ORDER BY cm.created_at DESC
    `).all(startDate, endDate);

    cashMovementsList.forEach(cm => {
      cm.type_label = cashTypeLabels[cm.type] || cm.type;
      cm.date_formatted = formatDateTime(cm.created_at);
    });

    // Calcul des entrées et sorties de caisse
    let cashInflows = 0;
    let cashOutflows = 0;
    cashMovementsList.forEach(cm => {
      if (['opening', 'deposit', 'sale'].includes(cm.type)) {
        cashInflows += cm.amount;
      } else {
        cashOutflows += cm.amount;
      }
    });

    // ==================== 14. CAISSE STOCK ====================
    const stockCash = this.getStockCashData();

    // Mouvements de caisse stock détaillés
    const stockCashMovements = this.db.prepare(`
      SELECT
        scm.id,
        scm.type,
        scm.amount,
        scm.balance,
        scm.description,
        scm.created_at,
        u.full_name as created_by_name
      FROM stock_cash_movements scm
      LEFT JOIN users u ON scm.created_by = u.id
      WHERE scm.created_at >= ? AND scm.created_at <= ?
      ORDER BY scm.created_at DESC
    `).all(startDate, endDate);

    const stockCashTypeLabels = {
      'opening': 'Ouverture',
      'deposit': 'Approvisionnement',
      'expense': 'Depense/Achat',
      'withdrawal': 'Retrait'
    };
    stockCashMovements.forEach(scm => {
      scm.type_label = stockCashTypeLabels[scm.type] || scm.type;
      scm.date_formatted = formatDateTime(scm.created_at);
    });

    // ==================== 15. STOCK ====================
    const stockStats = this.getStockStats();

    // Mouvements de stock (ingrédients)
    const stockMovements = this.db.prepare(`
      SELECT
        im.id,
        im.type,
        im.quantity,
        im.balance,
        im.notes,
        im.created_at,
        i.name as ingredient_name,
        i.unit
      FROM ingredient_movements im
      JOIN ingredients i ON im.ingredient_id = i.id
      WHERE im.created_at >= ? AND im.created_at <= ?
      ORDER BY im.created_at DESC
      LIMIT 100
    `).all(startDate, endDate);

    const stockMovementTypeLabels = {
      'purchase': 'Achat',
      'usage': 'Utilisation',
      'waste': 'Perte',
      'adjustment': 'Ajustement'
    };
    stockMovements.forEach(sm => {
      sm.type_label = stockMovementTypeLabels[sm.type] || sm.type;
      sm.date_formatted = formatDateTime(sm.created_at);
    });

    // ==================== 16. SESSIONS DE FACTURATION ====================
    const billSessions = this.db.prepare(`
      SELECT
        bs.id,
        bs.table_name,
        bs.status,
        bs.total_amount,
        bs.paid_amount,
        bs.server_name,
        bs.customers_count,
        bs.created_at,
        bs.closed_at,
        bs.paid_at
      FROM bill_sessions bs
      WHERE bs.created_at >= ? AND bs.created_at <= ?
      ORDER BY bs.created_at DESC
    `).all(startDate, endDate);

    billSessions.forEach(bs => {
      bs.date_formatted = formatDateTime(bs.created_at);
      bs.status_label = { 'open': 'Ouverte', 'closed': 'Fermee', 'paid': 'Payee' }[bs.status] || bs.status;
    });

    // ==================== 17. POURBOIRES ====================
    const tips = this.db.prepare(`
      SELECT
        t.id,
        t.amount,
        t.created_at,
        u.full_name as server_name,
        pm.name as payment_method
      FROM tips t
      LEFT JOIN users u ON t.server_id = u.id
      LEFT JOIN payment_methods pm ON t.payment_method_id = pm.id
      WHERE t.created_at >= ? AND t.created_at <= ?
      ORDER BY t.created_at DESC
    `).all(startDate, endDate);

    tips.forEach(t => {
      t.date_formatted = formatDateTime(t.created_at);
    });

    const totalTips = tips.reduce((sum, t) => sum + t.amount, 0);

    // ==================== 18. ANALYSE PAR HEURE (HEURES DE POINTE) ====================
    const salesByHour = this.db.prepare(`
      SELECT
        strftime('%H', datetime(created_at/1000, 'unixepoch', 'localtime')) as hour,
        COUNT(*) as orders_count,
        COALESCE(SUM(total_amount), 0) as total
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
      GROUP BY hour
      ORDER BY hour
    `).all(startDate, endDate);

    // Formater les heures
    salesByHour.forEach(item => {
      item.hour_label = `${item.hour}h - ${(parseInt(item.hour) + 1) % 24}h`;
    });

    // ==================== 19. ANALYSE PAR JOUR DE SEMAINE ====================
    const salesByDayOfWeek = this.db.prepare(`
      SELECT
        strftime('%w', datetime(created_at/1000, 'unixepoch', 'localtime')) as day_num,
        COUNT(*) as orders_count,
        COALESCE(SUM(total_amount), 0) as total
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
      GROUP BY day_num
      ORDER BY day_num
    `).all(startDate, endDate);

    const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    salesByDayOfWeek.forEach(item => {
      item.day_name = dayNames[parseInt(item.day_num)];
    });

    // ==================== 20. COMMANDES ANNULÉES ====================
    const cancelledOrders = this.db.prepare(`
      SELECT
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as total_lost
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status = 'cancelled'
    `).get(startDate, endDate);

    const totalOrdersIncludingCancelled = (salesSummary.total_orders || 0) + (cancelledOrders.count || 0);
    const cancellationRate = totalOrdersIncludingCancelled > 0
      ? ((cancelledOrders.count || 0) / totalOrdersIncludingCancelled * 100).toFixed(1)
      : 0;

    // ==================== 21. COMPARAISON AVEC PÉRIODE PRÉCÉDENTE ====================
    // Calculer la durée de la période actuelle
    const periodDuration = endDate - startDate;
    const previousStart = startDate - periodDuration;
    const previousEnd = startDate - 1;

    const previousSales = this.db.prepare(`
      SELECT
        COUNT(*) as total_orders,
        COALESCE(SUM(total_amount), 0) as total_revenue
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
    `).get(previousStart, previousEnd);

    const previousExpenses = this.db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM expenses
      WHERE created_at >= ? AND created_at <= ?
    `).get(previousStart, previousEnd);

    // Calcul des variations
    const calcVariation = (current, previous) => {
      if (!previous || previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous * 100).toFixed(1);
    };

    const comparison = {
      previousPeriod: {
        start: previousStart,
        end: previousEnd,
        startFormatted: formatDate(previousStart),
        endFormatted: formatDate(previousEnd)
      },
      revenue: {
        current: salesSummary.total_revenue || 0,
        previous: previousSales.total_revenue || 0,
        variation: calcVariation(salesSummary.total_revenue || 0, previousSales.total_revenue || 0)
      },
      orders: {
        current: salesSummary.total_orders || 0,
        previous: previousSales.total_orders || 0,
        variation: calcVariation(salesSummary.total_orders || 0, previousSales.total_orders || 0)
      },
      expenses: {
        current: totalExpenses,
        previous: previousExpenses.total || 0,
        variation: calcVariation(totalExpenses, previousExpenses.total || 0)
      }
    };

    // ==================== 22. CALCULS FINAUX ====================
    const totalRevenue = salesSummary.total_revenue || 0;
    const totalPaymentsReceived = paymentsByMethod.reduce((sum, p) => sum + p.total, 0);
    const grossProfit = totalRevenue - totalExpenses;
    const netProfit = grossProfit; // Peut être ajusté avec d'autres charges

    // Soldes actuels
    const currentCashBalance = this.getCurrentCashBalance();

    return {
      // Métadonnées
      generatedAt: Date.now(),
      period: {
        start: startDate,
        end: endDate,
        startFormatted: formatDate(startDate),
        endFormatted: formatDate(endDate)
      },

      // RÉSUMÉ EXÉCUTIF
      summary: {
        // Recettes
        totalRevenue: totalRevenue,
        totalOrders: salesSummary.total_orders || 0,
        averageOrder: salesSummary.average_order || 0,
        tablesServed: salesSummary.tables_served || 0,
        totalPaymentsReceived: totalPaymentsReceived,
        totalTips: totalTips,

        // Dépenses
        totalExpenses: totalExpenses,
        stockExpenses: stockCash?.totalExpenses || 0,

        // Bénéfices
        grossProfit: grossProfit,
        netProfit: netProfit,

        // Caisses
        cashBalance: currentCashBalance,
        stockCashBalance: stockCash?.balance || 0
      },

      // DÉTAILS RECETTES
      revenue: {
        ordersList: ordersList,
        salesByType: salesByType,
        salesByCategory: salesByCategory,
        salesByProduct: salesByProduct,
        salesByServer: salesByServer,
        salesByTable: salesByTable,
        billSessions: billSessions
      },

      // DÉTAILS PAIEMENTS
      payments: {
        byMethod: paymentsByMethod,
        list: paymentsList,
        tips: tips
      },

      // DÉTAILS DÉPENSES
      expenses: {
        byCategory: expensesByCategory,
        list: expensesList
      },

      // MOUVEMENTS DE CAISSE
      cashFlow: {
        summary: cashMovementsSummary,
        list: cashMovementsList,
        totalInflows: cashInflows,
        totalOutflows: cashOutflows,
        currentBalance: currentCashBalance
      },

      // CAISSE STOCK
      stockCash: {
        ...stockCash,
        movements: stockCashMovements
      },

      // STOCK
      stock: {
        stats: stockStats,
        movements: stockMovements
      },

      // TOP PRODUITS (pour compatibilité)
      topProducts: salesByProduct.slice(0, 10),
      paymentsByMethod: paymentsByMethod,
      expensesByCategory: expensesByCategory,
      cashMovements: cashMovementsSummary,
      currentCashBalance: currentCashBalance,
      stockStats: stockStats,

      // NOUVELLES ANALYSES
      analytics: {
        // Analyse par heure
        salesByHour: salesByHour,
        peakHour: salesByHour.length > 0
          ? salesByHour.reduce((max, h) => h.total > max.total ? h : max, salesByHour[0])
          : null,

        // Analyse par jour de semaine
        salesByDayOfWeek: salesByDayOfWeek,
        bestDay: salesByDayOfWeek.length > 0
          ? salesByDayOfWeek.reduce((max, d) => d.total > max.total ? d : max, salesByDayOfWeek[0])
          : null,

        // Commandes annulées
        cancelled: {
          count: cancelledOrders.count || 0,
          totalLost: cancelledOrders.total_lost || 0,
          rate: parseFloat(cancellationRate)
        },

        // Comparaison avec période précédente
        comparison: comparison
      }
    };
  }

  /**
   * Génère un fichier Excel COMPLET avec le rapport financier
   */
  generateExcelReport(report, startDate, endDate) {
    const workbook = XLSX.utils.book_new();
    const formatCurrency = (val) => val || 0;

    // ==================== FEUILLE 1: RÉSUMÉ EXÉCUTIF ====================
    const summaryData = [
      ['RAPPORT FINANCIER COMPLET'],
      ['Restaurant Orders Management System'],
      [''],
      ['PERIODE:', report.period.startFormatted + ' au ' + report.period.endFormatted],
      ['Genere le:', new Date().toLocaleString('fr-FR')],
      [''],
      ['═══════════════════════════════════════════════════════════════'],
      ['RÉSUMÉ EXÉCUTIF'],
      ['═══════════════════════════════════════════════════════════════'],
      [''],
      ['RECETTES'],
      ['Chiffre d\'Affaires Total', formatCurrency(report.summary.totalRevenue)],
      ['Nombre de Commandes', report.summary.totalOrders],
      ['Panier Moyen', formatCurrency(report.summary.averageOrder)],
      ['Tables Servies', report.summary.tablesServed],
      ['Total Paiements Recus', formatCurrency(report.summary.totalPaymentsReceived)],
      ['Total Pourboires', formatCurrency(report.summary.totalTips)],
      [''],
      ['DÉPENSES'],
      ['Total Depenses', formatCurrency(report.summary.totalExpenses)],
      ['Depenses Stock', formatCurrency(report.summary.stockExpenses)],
      [''],
      ['BÉNÉFICES'],
      ['Benefice Brut', formatCurrency(report.summary.grossProfit)],
      ['Benefice Net', formatCurrency(report.summary.netProfit)],
      [''],
      ['SOLDES ACTUELS'],
      ['Caisse Principale', formatCurrency(report.summary.cashBalance)],
      ['Caisse Stock', formatCurrency(report.summary.stockCashBalance)],
    ];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
    summarySheet['!cols'] = [{ wch: 30 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resume');

    // ==================== FEUILLE 2: LISTE DES COMMANDES ====================
    const ordersData = [
      ['LISTE DÉTAILLÉE DES COMMANDES'],
      [''],
      ['Date', 'Table', 'Serveur', 'Type', 'Client', 'Montant', 'Statut'],
      ...(report.revenue.ordersList || []).map(o => [
        o.date_formatted,
        o.table_name,
        o.server_name || '-',
        o.type_label,
        o.customer_name || '-',
        o.total_amount,
        o.status
      ]),
      [''],
      ['TOTAL', '', '', '', '', report.summary.totalRevenue, '']
    ];
    const ordersSheet = XLSX.utils.aoa_to_sheet(ordersData);
    ordersSheet['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 15 }, { wch: 12 }, { wch: 15 }, { wch: 15 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(workbook, ordersSheet, 'Commandes');

    // ==================== FEUILLE 3: VENTES PAR TYPE ====================
    const salesTypeData = [
      ['VENTES PAR TYPE DE COMMANDE'],
      [''],
      ['Type', 'Nombre', 'Montant', '% du CA'],
      ...(report.revenue.salesByType || []).map(item => [
        item.type_label,
        item.count,
        item.total,
        report.summary.totalRevenue > 0 ? ((item.total / report.summary.totalRevenue) * 100).toFixed(1) + '%' : '0%'
      ]),
      [''],
      ['TOTAL', report.summary.totalOrders, report.summary.totalRevenue, '100%']
    ];
    const salesTypeSheet = XLSX.utils.aoa_to_sheet(salesTypeData);
    XLSX.utils.book_append_sheet(workbook, salesTypeSheet, 'Ventes par Type');

    // ==================== FEUILLE 4: VENTES PAR CATÉGORIE ====================
    const salesCategoryData = [
      ['VENTES PAR CATÉGORIE DE MENU'],
      [''],
      ['Categorie', 'Commandes', 'Articles Vendus', 'Montant', '% du CA'],
      ...(report.revenue.salesByCategory || []).map(item => [
        item.category,
        item.orders_count,
        item.items_sold,
        item.total,
        report.summary.totalRevenue > 0 ? ((item.total / report.summary.totalRevenue) * 100).toFixed(1) + '%' : '0%'
      ])
    ];
    const salesCategorySheet = XLSX.utils.aoa_to_sheet(salesCategoryData);
    XLSX.utils.book_append_sheet(workbook, salesCategorySheet, 'Ventes par Categorie');

    // ==================== FEUILLE 5: VENTES PAR PRODUIT ====================
    const salesProductData = [
      ['VENTES PAR PRODUIT'],
      [''],
      ['Rang', 'Produit', 'Categorie', 'Prix Unit.', 'Qte Vendue', 'CA', '% du CA'],
      ...(report.revenue.salesByProduct || []).map((item, idx) => [
        idx + 1,
        item.name,
        item.category,
        item.unit_price,
        item.quantity_sold,
        item.total_revenue,
        report.summary.totalRevenue > 0 ? ((item.total_revenue / report.summary.totalRevenue) * 100).toFixed(1) + '%' : '0%'
      ])
    ];
    const salesProductSheet = XLSX.utils.aoa_to_sheet(salesProductData);
    XLSX.utils.book_append_sheet(workbook, salesProductSheet, 'Ventes par Produit');

    // ==================== FEUILLE 6: VENTES PAR SERVEUR ====================
    const salesServerData = [
      ['VENTES PAR SERVEUR'],
      [''],
      ['Serveur', 'Commandes', 'Montant', '% du CA'],
      ...(report.revenue.salesByServer || []).map(item => [
        item.server_name,
        item.orders_count,
        item.total,
        report.summary.totalRevenue > 0 ? ((item.total / report.summary.totalRevenue) * 100).toFixed(1) + '%' : '0%'
      ])
    ];
    const salesServerSheet = XLSX.utils.aoa_to_sheet(salesServerData);
    XLSX.utils.book_append_sheet(workbook, salesServerSheet, 'Ventes par Serveur');

    // ==================== FEUILLE 7: VENTES PAR TABLE ====================
    const salesTableData = [
      ['VENTES PAR TABLE (Sur place uniquement)'],
      [''],
      ['Table', 'Commandes', 'Montant'],
      ...(report.revenue.salesByTable || []).map(item => [
        item.table_name,
        item.orders_count,
        item.total
      ])
    ];
    const salesTableSheet = XLSX.utils.aoa_to_sheet(salesTableData);
    XLSX.utils.book_append_sheet(workbook, salesTableSheet, 'Ventes par Table');

    // ==================== FEUILLE 8: PAIEMENTS PAR MODE ====================
    const paymentMethodData = [
      ['PAIEMENTS PAR MODE'],
      [''],
      ['Mode de Paiement', 'Transactions', 'Montant', '% du Total'],
      ...(report.payments.byMethod || []).map(item => [
        item.payment_method,
        item.count,
        item.total,
        report.summary.totalPaymentsReceived > 0 ? ((item.total / report.summary.totalPaymentsReceived) * 100).toFixed(1) + '%' : '0%'
      ]),
      [''],
      ['TOTAL', (report.payments.byMethod || []).reduce((s, p) => s + p.count, 0), report.summary.totalPaymentsReceived, '100%']
    ];
    const paymentMethodSheet = XLSX.utils.aoa_to_sheet(paymentMethodData);
    XLSX.utils.book_append_sheet(workbook, paymentMethodSheet, 'Paiements Resume');

    // ==================== FEUILLE 9: LISTE DES PAIEMENTS ====================
    const paymentsListData = [
      ['LISTE DÉTAILLÉE DES PAIEMENTS'],
      [''],
      ['Date', 'Mode', 'Table', 'Serveur', 'Encaisse par', 'Montant'],
      ...(report.payments.list || []).map(p => [
        p.date_formatted,
        p.payment_method,
        p.table_name || '-',
        p.server_name || '-',
        p.created_by_name || '-',
        p.amount
      ]),
      [''],
      ['TOTAL', '', '', '', '', report.summary.totalPaymentsReceived]
    ];
    const paymentsListSheet = XLSX.utils.aoa_to_sheet(paymentsListData);
    XLSX.utils.book_append_sheet(workbook, paymentsListSheet, 'Paiements Detail');

    // ==================== FEUILLE 10: DÉPENSES PAR CATÉGORIE ====================
    const expensesCategoryData = [
      ['DÉPENSES PAR CATÉGORIE'],
      [''],
      ['Categorie', 'Nombre', 'Montant', '% du Total'],
      ...(report.expenses.byCategory || []).map(item => [
        item.category_name,
        item.count,
        item.total,
        report.summary.totalExpenses > 0 ? ((item.total / report.summary.totalExpenses) * 100).toFixed(1) + '%' : '0%'
      ]),
      [''],
      ['TOTAL', (report.expenses.byCategory || []).reduce((s, e) => s + e.count, 0), report.summary.totalExpenses, '100%']
    ];
    const expensesCategorySheet = XLSX.utils.aoa_to_sheet(expensesCategoryData);
    XLSX.utils.book_append_sheet(workbook, expensesCategorySheet, 'Depenses Resume');

    // ==================== FEUILLE 11: LISTE DES DÉPENSES ====================
    const expensesListData = [
      ['LISTE DÉTAILLÉE DES DÉPENSES'],
      [''],
      ['Date', 'Categorie', 'Description', 'Enregistre par', 'Montant'],
      ...(report.expenses.list || []).map(e => [
        e.date_formatted,
        e.category_name,
        e.description || '-',
        e.created_by_name || '-',
        e.amount
      ]),
      [''],
      ['TOTAL', '', '', '', report.summary.totalExpenses]
    ];
    const expensesListSheet = XLSX.utils.aoa_to_sheet(expensesListData);
    XLSX.utils.book_append_sheet(workbook, expensesListSheet, 'Depenses Detail');

    // ==================== FEUILLE 12: MOUVEMENTS DE CAISSE ====================
    const cashFlowData = [
      ['MOUVEMENTS DE CAISSE'],
      [''],
      ['RÉSUMÉ'],
      ['Type', 'Nombre', 'Montant'],
      ...(report.cashFlow.summary || []).map(item => [item.type_label, item.count, item.total]),
      [''],
      ['Total Entrees', '', report.cashFlow.totalInflows],
      ['Total Sorties', '', report.cashFlow.totalOutflows],
      ['Solde Actuel', '', report.cashFlow.currentBalance],
      [''],
      ['DÉTAIL DES MOUVEMENTS'],
      ['Date', 'Type', 'Notes', 'Montant', 'Solde'],
      ...(report.cashFlow.list || []).map(cm => [
        cm.date_formatted,
        cm.type_label,
        cm.notes || '-',
        cm.amount,
        cm.balance
      ])
    ];
    const cashFlowSheet = XLSX.utils.aoa_to_sheet(cashFlowData);
    XLSX.utils.book_append_sheet(workbook, cashFlowSheet, 'Caisse Principale');

    // ==================== FEUILLE 13: CAISSE STOCK ====================
    const stockCashData = [
      ['CAISSE STOCK'],
      [''],
      ['RÉSUMÉ'],
      ['Total Approvisionnements', report.stockCash?.totalDeposits || 0],
      ['Total Depenses Stock', report.stockCash?.totalExpenses || 0],
      ['Solde Actuel', report.stockCash?.balance || 0],
      [''],
      ['DÉTAIL DES MOUVEMENTS'],
      ['Date', 'Type', 'Description', 'Montant', 'Solde'],
      ...(report.stockCash?.movements || []).map(scm => [
        scm.date_formatted,
        scm.type_label,
        scm.description || '-',
        scm.amount,
        scm.balance
      ])
    ];
    const stockCashSheet = XLSX.utils.aoa_to_sheet(stockCashData);
    XLSX.utils.book_append_sheet(workbook, stockCashSheet, 'Caisse Stock');

    // ==================== FEUILLE 14: ÉTAT DU STOCK ====================
    const stockData = [
      ['ÉTAT DU STOCK'],
      [''],
      ['Total Ingredients', report.stock?.stats?.totalIngredients || 0],
      ['Stock Bas', report.stock?.stats?.lowStockCount || 0],
      ['Rupture de Stock', report.stock?.stats?.outOfStockCount || 0],
      ['Valeur Totale du Stock', report.stock?.stats?.totalValue || 0],
      [''],
      ['DERNIERS MOUVEMENTS DE STOCK'],
      ['Date', 'Ingredient', 'Type', 'Quantite', 'Solde', 'Notes'],
      ...(report.stock?.movements || []).map(sm => [
        sm.date_formatted,
        sm.ingredient_name,
        sm.type_label,
        sm.quantity + ' ' + sm.unit,
        sm.balance + ' ' + sm.unit,
        sm.notes || '-'
      ])
    ];
    const stockSheet = XLSX.utils.aoa_to_sheet(stockData);
    XLSX.utils.book_append_sheet(workbook, stockSheet, 'Stock');

    // ==================== FEUILLE 15: SESSIONS DE FACTURATION ====================
    const billSessionsData = [
      ['SESSIONS DE FACTURATION'],
      [''],
      ['Date', 'Table', 'Serveur', 'Clients', 'Total', 'Paye', 'Statut'],
      ...(report.revenue.billSessions || []).map(bs => [
        bs.date_formatted,
        bs.table_name,
        bs.server_name || '-',
        bs.customers_count,
        bs.total_amount,
        bs.paid_amount,
        bs.status_label
      ])
    ];
    const billSessionsSheet = XLSX.utils.aoa_to_sheet(billSessionsData);
    XLSX.utils.book_append_sheet(workbook, billSessionsSheet, 'Sessions');

    // ==================== FEUILLE 16: POURBOIRES ====================
    if ((report.payments.tips || []).length > 0) {
      const tipsData = [
        ['POURBOIRES'],
        [''],
        ['Date', 'Serveur', 'Mode Paiement', 'Montant'],
        ...(report.payments.tips || []).map(t => [
          t.date_formatted,
          t.server_name || '-',
          t.payment_method || '-',
          t.amount
        ]),
        [''],
        ['TOTAL', '', '', report.summary.totalTips]
      ];
      const tipsSheet = XLSX.utils.aoa_to_sheet(tipsData);
      XLSX.utils.book_append_sheet(workbook, tipsSheet, 'Pourboires');
    }

    // Générer le buffer
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    return buffer;
  }

  /**
   * Récupère les statistiques de stock
   */
  getStockStats() {
    const stats = this.db.prepare(`
      SELECT
        COUNT(*) as totalIngredients,
        SUM(CASE WHEN current_stock <= min_stock_level AND current_stock > 0 THEN 1 ELSE 0 END) as lowStockCount,
        SUM(CASE WHEN current_stock <= 0 THEN 1 ELSE 0 END) as outOfStockCount,
        SUM(current_stock * cost_per_unit) as totalValue
      FROM ingredients
      WHERE is_active = 1
    `).get();

    return stats;
  }

  /**
   * Récupère le solde de la caisse stock
   */
  getStockCashBalance() {
    const data = this.getStockCashData();
    return data.balance;
  }

  /**
   * Récupère la performance du personnel par période
   */
  getStaffPerformance(startTimestamp, endTimestamp) {
    const rows = this.db.prepare(`
      SELECT
        server_name,
        COUNT(*) as total_orders,
        SUM(total_amount) as total_revenue,
        AVG(total_amount) as average_order,
        SUM(CASE WHEN status = 'served' THEN 1 ELSE 0 END) as completed_orders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
      FROM orders
      WHERE created_at >= ? AND created_at <= ?
        AND server_name IS NOT NULL AND server_name != ''
      GROUP BY server_name
      ORDER BY total_revenue DESC
    `).all(startTimestamp || 0, endTimestamp || Date.now());

    return rows.map(row => ({
      user_id: row.server_name,
      name: row.server_name,
      total_orders: row.total_orders,
      total_revenue: row.total_revenue || 0,
      average_order: row.average_order || 0,
      completed_orders: row.completed_orders || 0,
      cancelled_orders: row.cancelled_orders || 0
    }));
  }

  /**
   * Récupère les détails de performance d'un serveur spécifique
   */
  getStaffDetail(serverName, startTimestamp, endTimestamp) {
    const start = startTimestamp || 0;
    const end = endTimestamp || Date.now();

    // Stats globales
    const stats = this.db.prepare(`
      SELECT
        COUNT(*) as total_orders,
        SUM(total_amount) as total_revenue,
        AVG(total_amount) as average_order,
        SUM(CASE WHEN status = 'served' THEN 1 ELSE 0 END) as completed_orders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders
      FROM orders
      WHERE server_name = ? AND created_at >= ? AND created_at <= ?
    `).get(serverName, start, end);

    // Ventes par jour
    const daily = this.db.prepare(`
      SELECT
        date(created_at / 1000, 'unixepoch', 'localtime') as date,
        COUNT(*) as orders,
        SUM(total_amount) as sales
      FROM orders
      WHERE server_name = ? AND created_at >= ? AND created_at <= ?
        AND status != 'cancelled'
      GROUP BY date(created_at / 1000, 'unixepoch', 'localtime')
      ORDER BY date DESC
      LIMIT 30
    `).all(serverName, start, end);

    // Articles les plus vendus par ce serveur
    const topItems = this.db.prepare(`
      SELECT
        oi.name,
        SUM(oi.quantity) as total_quantity,
        SUM(oi.total_price) as total_revenue
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE o.server_name = ? AND o.created_at >= ? AND o.created_at <= ?
        AND o.status != 'cancelled'
      GROUP BY oi.name
      ORDER BY total_quantity DESC
      LIMIT 10
    `).all(serverName, start, end);

    return {
      name: serverName,
      stats: {
        total_orders: stats.total_orders || 0,
        total_sales: stats.total_revenue || 0,
        average_order: stats.average_order || 0,
        completed_orders: stats.completed_orders || 0,
        cancelled_orders: stats.cancelled_orders || 0,
      },
      daily,
      top_items: topItems,
    };
  }

  /**
   * Récupère les articles les plus vendus
   */
  getTopSellingItems(limit = 10, startTimestamp, endTimestamp) {
    return this.db.prepare(`
      SELECT
        oi.menu_item_id,
        oi.name,
        oi.category,
        SUM(oi.quantity) as total_quantity,
        SUM(oi.total_price) as total_revenue,
        COUNT(DISTINCT oi.order_id) as order_count
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE o.created_at >= ? AND o.created_at <= ?
        AND o.status != 'cancelled'
      GROUP BY oi.menu_item_id
      ORDER BY total_quantity DESC
      LIMIT ?
    `).all(startTimestamp || 0, endTimestamp || Date.now(), limit);
  }

  // ==================== SYNCHRONISATION CLOUD ====================

  /**
   * Obtient la prochaine version de sync locale
   */
  getNextSyncVersion() {
    const row = this.db.prepare('SELECT MAX(sync_version) as maxVersion FROM sync_changelog').get();
    return (row.maxVersion || 0) + 1;
  }

  /**
   * Enregistre un changement local pour synchronisation vers le cloud
   */
  trackChange(entityType, entityId, action, data) {
    const version = this.getNextSyncVersion();
    this.db.prepare(
      `INSERT INTO sync_changelog (entity_type, entity_id, action, data, sync_version, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(entityType, entityId, action, data ? JSON.stringify(data) : null, version, Date.now());
    return version;
  }

  /**
   * Récupère les changements non encore poussés vers le cloud
   */
  getUnpushedChanges() {
    return this.db.prepare(
      `SELECT id, entity_type AS entityType, entity_id AS entityId, action, data, sync_version AS version
       FROM sync_changelog WHERE pushed = 0 ORDER BY sync_version ASC`
    ).all().map(c => ({
      ...c,
      data: c.data ? JSON.parse(c.data) : null
    }));
  }

  /**
   * Marque des changements comme poussés vers le cloud
   */
  markChangesPushed(ids) {
    if (!ids || ids.length === 0) return;
    const placeholders = ids.map(() => '?').join(', ');
    this.db.prepare(`UPDATE sync_changelog SET pushed = 1 WHERE id IN (${placeholders})`).run(...ids);
  }

  /**
   * Récupère une valeur de sync_state
   */
  getSyncState(key) {
    const row = this.db.prepare('SELECT value FROM sync_state WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  /**
   * Définit une valeur dans sync_state
   */
  setSyncState(key, value) {
    this.db.prepare('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)').run(key, String(value));
  }

  /**
   * Collecte un snapshot complet de toutes les données admin pour sync initiale
   * Inclut les données de configuration ET les données opérationnelles
   */
  collectAdminSnapshot() {
    return {
      // Données de configuration (lecture/écriture depuis portail)
      menu_item: this.getAllMenuItems ? this.getAllMenuItems() : [],
      category: this.getAllCategories ? this.getAllCategories() : [],
      user: this.getAllUsers ? this.getAllUsers() : [],
      zone: this.getAllZones ? this.getAllZones() : [],
      table: this.getAllTables ? this.getAllTables() : [],
      payment_method: this.getAllPaymentMethods ? this.getAllPaymentMethods() : [],
      expense_category: this.getAllExpenseCategories ? this.getAllExpenseCategories() : [],
      expense: this.getAllExpenses ? this.getAllExpenses() : [],
      ingredient: this.getAllIngredients ? this.getAllIngredients() : [],
      modifier_group: this.getAllModifierGroups ? this.getAllModifierGroups() : [],
      modifier: this.getAllModifiers ? this.getAllModifiers() : [],
      allergen: this.getAllAllergens ? this.getAllAllergens() : [],
      settings: this.getRestaurantInfo ? this.getRestaurantInfo() : {},

      // Données opérationnelles (lecture seule depuis portail)
      order: this.getRecentOrdersForSync ? this.getRecentOrdersForSync(500) : [],
      order_item: this.getRecentOrderItemsForSync ? this.getRecentOrderItemsForSync(2000) : [],
      bill_session: this.getRecentBillSessionsForSync ? this.getRecentBillSessionsForSync(200) : [],
      order_payment: this.getRecentOrderPaymentsForSync ? this.getRecentOrderPaymentsForSync(500) : [],
      bill_session_payment: this.getRecentBillSessionPaymentsForSync ? this.getRecentBillSessionPaymentsForSync(500) : [],
      reservation: this.getRecentReservationsForSync ? this.getRecentReservationsForSync(200) : [],
      takeaway_order: this.getRecentTakeawayOrdersForSync ? this.getRecentTakeawayOrdersForSync(200) : [],
      tip: this.getRecentTipsForSync ? this.getRecentTipsForSync(500) : [],
      alert: this.getRecentAlertsForSync ? this.getRecentAlertsForSync(100) : [],
      connected_device: this.getAllConnectedDevices ? this.getAllConnectedDevices() : [],

      // Logs et audit
      audit_log: this.getAuditLogs ? this.getAuditLogs(100) : [],
      cash_movement: this.getRecentCashMovements ? this.getRecentCashMovements(100) : [],

      // Stock
      stock_purchase: this.getRecentStockPurchases ? this.getRecentStockPurchases(200) : [],
      stock_purchase_item: this.getAllStockPurchaseItems ? this.getAllStockPurchaseItems() : [],
      stock_output: this.getRecentStockOutputs ? this.getRecentStockOutputs(200) : [],
      stock_output_item: this.getAllStockOutputItems ? this.getAllStockOutputItems() : []
    };
  }

  /**
   * Récupère les mouvements de caisse récents
   */
  getRecentCashMovements(limit = 100) {
    return this.db.prepare('SELECT * FROM cash_movements ORDER BY created_at DESC LIMIT ?').all(limit);
  }

  /**
   * Récupère tous les achats de stock récents pour sync
   */
  getRecentStockPurchases(limit = 200) {
    return this.db.prepare('SELECT * FROM stock_purchases ORDER BY created_at DESC LIMIT ?').all(limit);
  }

  /**
   * Récupère tous les articles d'achats de stock pour sync
   */
  getAllStockPurchaseItems() {
    return this.db.prepare('SELECT * FROM stock_purchase_items').all();
  }

  /**
   * Récupère toutes les sorties de stock récentes pour sync
   */
  getRecentStockOutputs(limit = 200) {
    return this.db.prepare('SELECT * FROM stock_outputs ORDER BY created_at DESC LIMIT ?').all(limit);
  }

  /**
   * Récupère tous les articles de sorties de stock pour sync
   */
  getAllStockOutputItems() {
    return this.db.prepare('SELECT * FROM stock_output_items').all();
  }

  // ==================== MÉTHODES SYNC DONNÉES OPÉRATIONNELLES ====================

  /**
   * Récupère les commandes récentes pour sync
   */
  getRecentOrdersForSync(limit = 500) {
    return this.db.prepare(`
      SELECT * FROM orders
      ORDER BY created_at DESC
      LIMIT ?
    `).all(limit);
  }

  /**
   * Récupère les articles de commande récents pour sync
   */
  getRecentOrderItemsForSync(limit = 2000) {
    return this.db.prepare(`
      SELECT oi.* FROM order_items oi
      INNER JOIN orders o ON oi.order_id = o.id
      ORDER BY o.created_at DESC
      LIMIT ?
    `).all(limit);
  }

  /**
   * Récupère les sessions de facturation récentes pour sync
   */
  getRecentBillSessionsForSync(limit = 200) {
    return this.db.prepare(`
      SELECT * FROM bill_sessions
      ORDER BY created_at DESC
      LIMIT ?
    `).all(limit);
  }

  /**
   * Récupère les paiements de commande récents pour sync
   */
  getRecentOrderPaymentsForSync(limit = 500) {
    try {
      // Inclure le nom de la méthode de paiement pour la synchronisation cloud
      return this.db.prepare(`
        SELECT op.*, pm.name as payment_method_name, pm.type as payment_method_type
        FROM order_payments op
        LEFT JOIN payment_methods pm ON op.payment_method_id = pm.id
        ORDER BY op.created_at DESC
        LIMIT ?
      `).all(limit);
    } catch (e) {
      // Table might not exist
      return [];
    }
  }

  /**
   * Récupère les paiements de session récents pour sync
   */
  getRecentBillSessionPaymentsForSync(limit = 500) {
    try {
      // Inclure le nom de la méthode de paiement pour la synchronisation cloud
      return this.db.prepare(`
        SELECT bsp.*, pm.name as payment_method_name, pm.type as payment_method_type
        FROM bill_session_payments bsp
        LEFT JOIN payment_methods pm ON bsp.payment_method_id = pm.id
        ORDER BY bsp.created_at DESC
        LIMIT ?
      `).all(limit);
    } catch (e) {
      // Table might not exist
      return [];
    }
  }

  /**
   * Récupère les réservations récentes pour sync
   */
  getRecentReservationsForSync(limit = 200) {
    return this.db.prepare(`
      SELECT * FROM reservations
      ORDER BY created_at DESC
      LIMIT ?
    `).all(limit);
  }

  /**
   * Récupère les commandes à emporter récentes pour sync
   */
  getRecentTakeawayOrdersForSync(limit = 200) {
    try {
      return this.db.prepare(`
        SELECT * FROM takeaway_orders
        ORDER BY created_at DESC
        LIMIT ?
      `).all(limit);
    } catch (e) {
      // Table might not exist
      return [];
    }
  }

  /**
   * Récupère les pourboires récents pour sync
   */
  getRecentTipsForSync(limit = 500) {
    try {
      return this.db.prepare(`
        SELECT * FROM tips
        ORDER BY created_at DESC
        LIMIT ?
      `).all(limit);
    } catch (e) {
      // Table might not exist
      return [];
    }
  }

  /**
   * Récupère les alertes récentes pour sync
   */
  getRecentAlertsForSync(limit = 100) {
    return this.db.prepare(`
      SELECT * FROM alerts
      ORDER BY created_at DESC
      LIMIT ?
    `).all(limit);
  }

  // ==================== CONVERSION D'UNITÉS ====================

  getAllUnitConversions() {
    return this.db.prepare('SELECT * FROM unit_conversions WHERE is_active = 1 ORDER BY from_unit').all();
  }

  getConversionFactor(fromUnit, toUnit) {
    if (fromUnit === toUnit) return 1;
    const conv = this.db.prepare('SELECT factor FROM unit_conversions WHERE from_unit = ? AND to_unit = ? AND is_active = 1').get(fromUnit, toUnit);
    return conv ? conv.factor : null;
  }

  createUnitConversion(data) {
    const id = uuidv4();
    this.db.prepare(
      'INSERT INTO unit_conversions (id, from_unit, to_unit, factor, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    ).run(id, data.from_unit, data.to_unit, data.factor, Date.now());
    // Auto-create inverse
    try {
      const invId = uuidv4();
      this.db.prepare(
        'INSERT OR IGNORE INTO unit_conversions (id, from_unit, to_unit, factor, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
      ).run(invId, data.to_unit, data.from_unit, 1 / data.factor, Date.now());
    } catch (e) { /* inverse may already exist */ }
    return { id, ...data };
  }

  deleteUnitConversion(id) {
    return this.db.prepare('UPDATE unit_conversions SET is_active = 0 WHERE id = ?').run(id);
  }

  convertQuantity(quantity, fromUnit, toUnit) {
    const factor = this.getConversionFactor(fromUnit, toUnit);
    if (factor === null) return null;
    return quantity * factor;
  }

  // ==================== VALORISATION STOCK ====================

  getIngredientPriceHistory(ingredientId, limit = 50) {
    return this.db.prepare(`
      SELECT * FROM ingredient_price_history
      WHERE ingredient_id = ? ORDER BY created_at DESC LIMIT ?
    `).all(ingredientId, limit);
  }

  addPriceHistoryEntry(ingredientId, unitPrice, quantity, source, referenceId) {
    const id = uuidv4();
    this.db.prepare(
      'INSERT INTO ingredient_price_history (id, ingredient_id, unit_price, quantity, source, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, ingredientId, unitPrice, quantity, source, referenceId, Date.now());
    return id;
  }

  calculateWeightedAverageCost(ingredientId) {
    const rows = this.db.prepare(`
      SELECT unit_price, quantity FROM ingredient_price_history
      WHERE ingredient_id = ? AND quantity > 0
      ORDER BY created_at DESC LIMIT 20
    `).all(ingredientId);
    if (rows.length === 0) return 0;
    let totalCost = 0, totalQty = 0;
    for (const r of rows) {
      totalCost += r.unit_price * r.quantity;
      totalQty += r.quantity;
    }
    return totalQty > 0 ? totalCost / totalQty : 0;
  }

  calculateFIFOCost(ingredientId, quantity) {
    const batches = this.db.prepare(`
      SELECT unit_cost, quantity_remaining FROM stock_batches
      WHERE ingredient_id = ? AND status = 'active' AND quantity_remaining > 0
      ORDER BY received_date ASC
    `).all(ingredientId);
    let remaining = quantity, totalCost = 0;
    for (const batch of batches) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, batch.quantity_remaining);
      totalCost += take * batch.unit_cost;
      remaining -= take;
    }
    return { total_cost: totalCost, unit_cost: quantity > 0 ? totalCost / quantity : 0 };
  }

  getStockValuationReport() {
    const ingredients = this.db.prepare(`
      SELECT id, name, unit, current_stock, cost_per_unit, valuation_method, abc_class
      FROM ingredients WHERE is_active = 1 AND current_stock > 0
      ORDER BY (current_stock * cost_per_unit) DESC
    `).all();

    let totalValue = 0;
    const items = ingredients.map(ing => {
      let value = ing.current_stock * ing.cost_per_unit;
      if (ing.valuation_method === 'fifo') {
        const fifo = this.calculateFIFOCost(ing.id, ing.current_stock);
        value = fifo.total_cost;
      } else if (ing.valuation_method === 'weighted_average') {
        const avg = this.calculateWeightedAverageCost(ing.id);
        if (avg > 0) value = ing.current_stock * avg;
      }
      totalValue += value;
      return { ...ing, stock_value: value };
    });

    return { items, total_value: totalValue, count: items.length };
  }

  // ==================== COMMANDES D'ACHAT (WORKFLOW) ====================

  createPurchaseOrder(data) {
    const id = uuidv4();
    const now = Date.now();
    const ref = 'PO-' + now.toString(36).toUpperCase();

    this.db.prepare(`
      INSERT INTO purchase_orders (id, reference, supplier_id, supplier_name, status, priority,
        expected_delivery_date, tax_rate, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?)
    `).run(id, ref, data.supplier_id || null, data.supplier_name || null,
      data.priority || 'normal', data.expected_delivery_date || null,
      data.tax_rate || 0, data.notes || null, data.created_by || null, now, now);

    if (data.items && data.items.length > 0) {
      const insertItem = this.db.prepare(`
        INSERT INTO purchase_order_items (id, purchase_order_id, ingredient_id, ordered_quantity, unit_price, total_price, tax_rate, tax_amount, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      let subtotal = 0, taxTotal = 0;
      for (const item of data.items) {
        const itemTotal = item.quantity * item.unit_price;
        const itemTax = itemTotal * ((item.tax_rate || data.tax_rate || 0) / 100);
        insertItem.run(uuidv4(), id, item.ingredient_id, item.quantity, item.unit_price, itemTotal, item.tax_rate || 0, itemTax, item.notes || null);
        subtotal += itemTotal;
        taxTotal += itemTax;
      }
      this.db.prepare('UPDATE purchase_orders SET subtotal = ?, tax_amount = ?, total_amount = ? WHERE id = ?')
        .run(subtotal, taxTotal, subtotal + taxTotal - (data.discount_amount || 0), id);
    }
    return this.getPurchaseOrderById(id);
  }

  getPurchaseOrderById(id) {
    const po = this.db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!po) return null;
    po.items = this.db.prepare(`
      SELECT poi.*, i.name as ingredient_name, i.unit
      FROM purchase_order_items poi
      JOIN ingredients i ON poi.ingredient_id = i.id
      WHERE poi.purchase_order_id = ?
    `).all(id);
    return po;
  }

  getAllPurchaseOrders(filters = {}) {
    let sql = 'SELECT * FROM purchase_orders WHERE 1=1';
    const params = [];
    if (filters.status) { sql += ' AND status = ?'; params.push(filters.status); }
    if (filters.supplier_id) { sql += ' AND supplier_id = ?'; params.push(filters.supplier_id); }
    sql += ' ORDER BY created_at DESC';
    if (filters.limit) { sql += ' LIMIT ?'; params.push(filters.limit); }
    return this.db.prepare(sql).all(...params);
  }

  updatePurchaseOrderStatus(id, status, userId) {
    const now = Date.now();
    const updates = { status, updated_at: now };

    if (status === 'submitted') updates.submitted_at = now;
    if (status === 'approved') { updates.approved_at = now; updates.approved_by = userId; }
    if (status === 'received') { updates.received_at = now; updates.received_by = userId; }
    if (status === 'invoiced') updates.invoiced_at = now;

    const sets = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    this.db.prepare(`UPDATE purchase_orders SET ${sets} WHERE id = ?`).run(...Object.values(updates), id);
    return this.getPurchaseOrderById(id);
  }

  receivePurchaseOrder(id, receivedItems, userId) {
    const po = this.getPurchaseOrderById(id);
    if (!po) return null;

    const updateItem = this.db.prepare('UPDATE purchase_order_items SET received_quantity = ? WHERE id = ?');
    const now = Date.now();

    for (const ri of receivedItems) {
      updateItem.run(ri.received_quantity, ri.item_id);

      // Update ingredient stock
      const poItem = po.items.find(i => i.id === ri.item_id);
      if (poItem && ri.received_quantity > 0) {
        this.db.prepare('UPDATE ingredients SET current_stock = current_stock + ?, last_purchase_date = ?, last_purchase_price = ?, updated_at = ? WHERE id = ?')
          .run(ri.received_quantity, now, poItem.unit_price, now, poItem.ingredient_id);

        // Record movement
        const ing = this.db.prepare('SELECT current_stock FROM ingredients WHERE id = ?').get(poItem.ingredient_id);
        this.db.prepare('INSERT INTO ingredient_movements (id, ingredient_id, type, quantity, balance, notes, reference_id, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(uuidv4(), poItem.ingredient_id, 'purchase', ri.received_quantity, ing.current_stock, `Reception PO ${po.reference}`, id, now, userId);

        // Price history
        this.addPriceHistoryEntry(poItem.ingredient_id, poItem.unit_price, ri.received_quantity, 'purchase', id);

        // Create batch if expiry date
        if (ri.batch_number || ri.expiry_date) {
          this.db.prepare(`INSERT INTO stock_batches (id, ingredient_id, batch_number, purchase_id, quantity_received, quantity_remaining, unit_cost, expiry_date, received_date, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`).run(
            uuidv4(), poItem.ingredient_id, ri.batch_number || `LOT-${now}`, id,
            ri.received_quantity, ri.received_quantity, poItem.unit_price,
            ri.expiry_date || null, now, now
          );
        }
      }
    }

    // Check if fully received
    const items = this.db.prepare('SELECT ordered_quantity, received_quantity FROM purchase_order_items WHERE purchase_order_id = ?').all(id);
    const allReceived = items.every(i => i.received_quantity >= i.ordered_quantity);
    const someReceived = items.some(i => i.received_quantity > 0);

    const newStatus = allReceived ? 'received' : (someReceived ? 'partially_received' : po.status);
    return this.updatePurchaseOrderStatus(id, newStatus, userId);
  }

  updatePurchaseOrder(id, data) {
    const now = Date.now();
    const fields = [];
    const values = [];

    for (const [key, val] of Object.entries(data)) {
      if (['supplier_id', 'supplier_name', 'priority', 'expected_delivery_date', 'tax_rate', 'discount_amount', 'invoice_reference', 'notes', 'payment_status', 'paid_amount', 'payment_due_date'].includes(key)) {
        fields.push(`${key} = ?`);
        values.push(val);
      }
    }
    fields.push('updated_at = ?');
    values.push(now);
    values.push(id);

    this.db.prepare(`UPDATE purchase_orders SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    return this.getPurchaseOrderById(id);
  }

  getPurchaseOrderStats() {
    return this.db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft_count,
        SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted_count,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_count,
        SUM(CASE WHEN status IN ('received', 'partially_received') THEN 1 ELSE 0 END) as received_count,
        SUM(CASE WHEN status = 'invoiced' THEN 1 ELSE 0 END) as invoiced_count,
        SUM(CASE WHEN payment_status = 'unpaid' THEN total_amount ELSE 0 END) as unpaid_total,
        SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END) as paid_total,
        SUM(total_amount) as grand_total
      FROM purchase_orders WHERE status != 'cancelled'
    `).get();
  }

  // ==================== RETOURS FOURNISSEURS ====================

  createSupplierReturn(data) {
    const id = uuidv4();
    const now = Date.now();
    const ref = 'RET-' + now.toString(36).toUpperCase();

    this.db.prepare(`
      INSERT INTO supplier_returns (id, reference, supplier_id, purchase_order_id, status, return_reason, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)
    `).run(id, ref, data.supplier_id, data.purchase_order_id || null, data.return_reason, data.notes || null, data.created_by || null, now, now);

    let totalAmount = 0;
    if (data.items) {
      const insertItem = this.db.prepare('INSERT INTO supplier_return_items (id, return_id, ingredient_id, quantity, unit_cost, total_cost, reason, batch_number) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const item of data.items) {
        const total = item.quantity * item.unit_cost;
        insertItem.run(uuidv4(), id, item.ingredient_id, item.quantity, item.unit_cost, total, item.reason || null, item.batch_number || null);
        totalAmount += total;
      }
    }
    this.db.prepare('UPDATE supplier_returns SET total_amount = ? WHERE id = ?').run(totalAmount, id);
    return this.getSupplierReturnById(id);
  }

  getSupplierReturnById(id) {
    const ret = this.db.prepare('SELECT * FROM supplier_returns WHERE id = ?').get(id);
    if (!ret) return null;
    ret.items = this.db.prepare(`
      SELECT sri.*, i.name as ingredient_name, i.unit
      FROM supplier_return_items sri JOIN ingredients i ON sri.ingredient_id = i.id
      WHERE sri.return_id = ?
    `).all(id);
    return ret;
  }

  getAllSupplierReturns(filters = {}) {
    let sql = 'SELECT * FROM supplier_returns WHERE 1=1';
    const params = [];
    if (filters.status) { sql += ' AND status = ?'; params.push(filters.status); }
    if (filters.supplier_id) { sql += ' AND supplier_id = ?'; params.push(filters.supplier_id); }
    sql += ' ORDER BY created_at DESC';
    return this.db.prepare(sql).all(...params);
  }

  updateSupplierReturnStatus(id, status, userId) {
    const now = Date.now();
    this.db.prepare('UPDATE supplier_returns SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);

    if (status === 'approved') {
      this.db.prepare('UPDATE supplier_returns SET approved_by = ? WHERE id = ?').run(userId, id);
      // Deduct stock for returned items
      const ret = this.getSupplierReturnById(id);
      if (ret && ret.items) {
        for (const item of ret.items) {
          this.db.prepare('UPDATE ingredients SET current_stock = MAX(0, current_stock - ?), updated_at = ? WHERE id = ?')
            .run(item.quantity, now, item.ingredient_id);
          const ing = this.db.prepare('SELECT current_stock FROM ingredients WHERE id = ?').get(item.ingredient_id);
          this.db.prepare('INSERT INTO ingredient_movements (id, ingredient_id, type, quantity, balance, notes, reference_id, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .run(uuidv4(), item.ingredient_id, 'adjustment', -item.quantity, ing.current_stock, `Retour fournisseur ${ret.reference}`, id, now, userId);
        }
      }
    }

    if (status === 'credit_received') {
      // Nothing to deduct, just status update
    }

    return this.getSupplierReturnById(id);
  }

  // ==================== ÉVALUATIONS FOURNISSEURS ====================

  createSupplierEvaluation(data) {
    const id = uuidv4();
    const overall = ((data.quality_score || 0) + (data.delivery_score || 0) + (data.price_score || 0) + (data.service_score || 0)) / 4;

    this.db.prepare(`
      INSERT INTO supplier_evaluations (id, supplier_id, purchase_order_id, quality_score, delivery_score, price_score, service_score, overall_score, delivery_on_time, quantity_correct, quality_issues, comments, evaluated_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.supplier_id, data.purchase_order_id || null,
      data.quality_score || 0, data.delivery_score || 0, data.price_score || 0, data.service_score || 0,
      overall, data.delivery_on_time ? 1 : 0, data.quantity_correct ? 1 : 0,
      data.quality_issues || null, data.comments || null, data.evaluated_by || null, Date.now());

    // Update supplier average scores
    this.updateSupplierScores(data.supplier_id);
    return { id, overall_score: overall };
  }

  updateSupplierScores(supplierId) {
    const stats = this.db.prepare(`
      SELECT
        AVG(quality_score) as avg_quality,
        AVG(delivery_score) as avg_delivery,
        AVG(price_score) as avg_price,
        AVG(service_score) as avg_service,
        AVG(overall_score) as avg_overall,
        COUNT(*) as total,
        AVG(CASE WHEN delivery_on_time = 1 THEN 100 ELSE 0 END) as on_time_rate
      FROM supplier_evaluations WHERE supplier_id = ?
    `).get(supplierId);

    if (stats) {
      this.db.prepare(`
        UPDATE suppliers SET quality_score = ?, delivery_score = ?, price_score = ?,
        overall_score = ?, total_evaluations = ?, on_time_delivery_rate = ?, rating = ?
        WHERE id = ?
      `).run(stats.avg_quality, stats.avg_delivery, stats.avg_price,
        stats.avg_overall, stats.total, stats.on_time_rate, Math.round(stats.avg_overall), supplierId);
    }
  }

  getSupplierEvaluations(supplierId, limit = 20) {
    return this.db.prepare(`
      SELECT se.*, u.name as evaluator_name
      FROM supplier_evaluations se
      LEFT JOIN users u ON se.evaluated_by = u.id
      WHERE se.supplier_id = ?
      ORDER BY se.created_at DESC LIMIT ?
    `).all(supplierId, limit);
  }

  getSupplierScorecard(supplierId) {
    const supplier = this.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplierId);
    const evaluations = this.getSupplierEvaluations(supplierId, 50);
    const priceHistory = this.db.prepare(`
      SELECT poi.ingredient_id, i.name, poi.unit_price, po.created_at
      FROM purchase_order_items poi
      JOIN purchase_orders po ON poi.purchase_order_id = po.id
      JOIN ingredients i ON poi.ingredient_id = i.id
      WHERE po.supplier_id = ?
      ORDER BY po.created_at DESC LIMIT 100
    `).all(supplierId);

    return { supplier, evaluations, price_history: priceHistory };
  }

  // ==================== ANALYTICS & ABC ====================

  calculateABCClassification() {
    const ingredients = this.db.prepare(`
      SELECT id, name, current_stock, cost_per_unit, (current_stock * cost_per_unit) as total_value
      FROM ingredients WHERE is_active = 1 AND current_stock > 0
      ORDER BY total_value DESC
    `).all();

    const totalValue = ingredients.reduce((sum, i) => sum + i.total_value, 0);
    let cumulativeValue = 0;

    const classified = ingredients.map(ing => {
      cumulativeValue += ing.total_value;
      const percentage = totalValue > 0 ? (cumulativeValue / totalValue) * 100 : 0;
      let abc_class = 'C';
      if (percentage <= 80) abc_class = 'A';
      else if (percentage <= 95) abc_class = 'B';

      this.db.prepare('UPDATE ingredients SET abc_class = ? WHERE id = ?').run(abc_class, ing.id);
      return { ...ing, abc_class, cumulative_percentage: percentage };
    });

    return {
      items: classified,
      summary: {
        A: { count: classified.filter(i => i.abc_class === 'A').length, value: classified.filter(i => i.abc_class === 'A').reduce((s, i) => s + i.total_value, 0) },
        B: { count: classified.filter(i => i.abc_class === 'B').length, value: classified.filter(i => i.abc_class === 'B').reduce((s, i) => s + i.total_value, 0) },
        C: { count: classified.filter(i => i.abc_class === 'C').length, value: classified.filter(i => i.abc_class === 'C').reduce((s, i) => s + i.total_value, 0) },
      },
      total_value: totalValue,
    };
  }

  getConsumptionAnalytics(days = 30) {
    const since = Date.now() - (days * 24 * 60 * 60 * 1000);
    const consumption = this.db.prepare(`
      SELECT
        im.ingredient_id, i.name, i.unit, i.cost_per_unit,
        SUM(CASE WHEN im.quantity < 0 THEN ABS(im.quantity) ELSE 0 END) as total_consumed,
        SUM(CASE WHEN im.quantity > 0 THEN im.quantity ELSE 0 END) as total_received,
        COUNT(CASE WHEN im.quantity < 0 THEN 1 END) as consumption_count,
        AVG(CASE WHEN im.quantity < 0 THEN ABS(im.quantity) END) as avg_consumption
      FROM ingredient_movements im
      JOIN ingredients i ON im.ingredient_id = i.id
      WHERE im.created_at >= ?
      GROUP BY im.ingredient_id
      ORDER BY total_consumed DESC
    `).all(since);

    // Update average daily usage
    for (const item of consumption) {
      const dailyUsage = item.total_consumed / days;
      this.db.prepare('UPDATE ingredients SET average_daily_usage = ?, total_consumed_30d = ? WHERE id = ?')
        .run(dailyUsage, item.total_consumed, item.ingredient_id);
    }

    return consumption.map(c => ({
      ...c,
      daily_average: c.total_consumed / days,
      total_cost: c.total_consumed * c.cost_per_unit,
      days_of_stock: c.total_consumed > 0
        ? Math.round((this.db.prepare('SELECT current_stock FROM ingredients WHERE id = ?').get(c.ingredient_id)?.current_stock || 0) / (c.total_consumed / days))
        : null,
    }));
  }

  getConsumptionTrends(ingredientId, months = 6) {
    const results = [];
    for (let i = 0; i < months; i++) {
      const end = new Date();
      end.setMonth(end.getMonth() - i);
      end.setDate(1);
      if (i === 0) end.setDate(new Date().getDate());
      const endTs = end.getTime();

      const start = new Date();
      start.setMonth(start.getMonth() - i);
      start.setDate(1);
      const startTs = start.getTime();

      const data = this.db.prepare(`
        SELECT
          SUM(CASE WHEN quantity < 0 THEN ABS(quantity) ELSE 0 END) as consumed,
          SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END) as received,
          SUM(CASE WHEN type = 'waste' THEN ABS(quantity) ELSE 0 END) as wasted,
          COUNT(*) as movements
        FROM ingredient_movements
        WHERE ingredient_id = ? AND created_at >= ? AND created_at < ?
      `).get(ingredientId, startTs, endTs);

      results.push({
        month: start.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }),
        month_num: start.getMonth() + 1,
        year: start.getFullYear(),
        ...data,
      });
    }
    return results.reverse();
  }

  getStockTurnoverReport() {
    const ingredients = this.db.prepare(`
      SELECT i.id, i.name, i.unit, i.current_stock, i.cost_per_unit, i.average_daily_usage,
             i.abc_class, i.total_consumed_30d
      FROM ingredients i WHERE i.is_active = 1
      ORDER BY i.total_consumed_30d DESC
    `).all();

    return ingredients.map(ing => {
      const stockValue = ing.current_stock * ing.cost_per_unit;
      const monthlyUsageValue = (ing.total_consumed_30d || 0) * ing.cost_per_unit;
      const turnoverRate = monthlyUsageValue > 0 && stockValue > 0 ? monthlyUsageValue / stockValue : 0;
      const daysOfStock = ing.average_daily_usage > 0 ? Math.round(ing.current_stock / ing.average_daily_usage) : null;

      this.db.prepare('UPDATE ingredients SET turnover_rate = ? WHERE id = ?').run(turnoverRate, ing.id);

      return {
        ...ing,
        stock_value: stockValue,
        monthly_usage_value: monthlyUsageValue,
        turnover_rate: turnoverRate,
        days_of_stock: daysOfStock,
        status: daysOfStock === null ? 'no_usage' : daysOfStock > 90 ? 'slow_moving' : daysOfStock > 30 ? 'normal' : 'fast_moving',
      };
    });
  }

  getDemandForecast(ingredientId, forecastDays = 30) {
    const trends = this.getConsumptionTrends(ingredientId, 6);
    const recentMonths = trends.slice(-3);
    const avgConsumption = recentMonths.reduce((s, m) => s + (m.consumed || 0), 0) / Math.max(recentMonths.length, 1);
    const dailyForecast = avgConsumption / 30;

    const ingredient = this.db.prepare('SELECT * FROM ingredients WHERE id = ?').get(ingredientId);
    const currentStock = ingredient?.current_stock || 0;
    const daysUntilStockout = dailyForecast > 0 ? Math.round(currentStock / dailyForecast) : null;

    return {
      ingredient_id: ingredientId,
      name: ingredient?.name,
      current_stock: currentStock,
      avg_monthly_consumption: avgConsumption,
      avg_daily_consumption: dailyForecast,
      forecast_quantity: dailyForecast * forecastDays,
      days_until_stockout: daysUntilStockout,
      recommended_order_quantity: Math.max(0, (dailyForecast * forecastDays) - currentStock),
      trends,
    };
  }

  getStockAgingReport() {
    const batches = this.db.prepare(`
      SELECT sb.*, i.name as ingredient_name, i.unit, i.cost_per_unit
      FROM stock_batches sb
      JOIN ingredients i ON sb.ingredient_id = i.id
      WHERE sb.status = 'active' AND sb.quantity_remaining > 0
      ORDER BY sb.received_date ASC
    `).all();

    const now = Date.now();
    return batches.map(b => {
      const ageMs = now - b.received_date;
      const ageDays = Math.floor(ageMs / (24 * 60 * 60 * 1000));
      const daysUntilExpiry = b.expiry_date ? Math.floor((b.expiry_date - now) / (24 * 60 * 60 * 1000)) : null;
      const value = b.quantity_remaining * b.unit_cost;

      return {
        ...b,
        age_days: ageDays,
        days_until_expiry: daysUntilExpiry,
        value,
        age_category: ageDays <= 7 ? 'fresh' : ageDays <= 30 ? 'recent' : ageDays <= 90 ? 'aging' : 'old',
        expiry_status: daysUntilExpiry === null ? 'no_expiry' : daysUntilExpiry <= 0 ? 'expired' : daysUntilExpiry <= 7 ? 'critical' : daysUntilExpiry <= 30 ? 'warning' : 'ok',
      };
    });
  }

  // ==================== BUDGETS ====================

  createStockBudget(data) {
    const id = uuidv4();
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO stock_budgets (id, period_type, period_start, period_end, budget_amount, category_id, notes, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.period_type, data.period_start, data.period_end, data.budget_amount, data.category_id || null, data.notes || null, data.created_by || null, now, now);
    return this.getStockBudgetById(id);
  }

  getStockBudgetById(id) {
    return this.db.prepare('SELECT * FROM stock_budgets WHERE id = ?').get(id);
  }

  getAllStockBudgets(filters = {}) {
    let sql = 'SELECT * FROM stock_budgets WHERE 1=1';
    const params = [];
    if (filters.period_type) { sql += ' AND period_type = ?'; params.push(filters.period_type); }
    if (filters.active) {
      sql += ' AND period_start <= ? AND period_end >= ?';
      params.push(Date.now(), Date.now());
    }
    sql += ' ORDER BY period_start DESC';
    return this.db.prepare(sql).all(...params);
  }

  updateStockBudgetSpent(budgetId) {
    const budget = this.getStockBudgetById(budgetId);
    if (!budget) return;
    // Sum all purchases in this period
    const spent = this.db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM stock_purchases WHERE created_at >= ? AND created_at <= ?
    `).get(budget.period_start, budget.period_end);

    this.db.prepare('UPDATE stock_budgets SET spent_amount = ?, updated_at = ? WHERE id = ?')
      .run(spent.total, Date.now(), budgetId);
  }

  getBudgetVsActual() {
    const now = Date.now();
    const budgets = this.db.prepare('SELECT * FROM stock_budgets WHERE period_start <= ? AND period_end >= ?').all(now, now);

    return budgets.map(b => {
      const spent = this.db.prepare(
        'SELECT COALESCE(SUM(total_amount), 0) as total FROM stock_purchases WHERE created_at >= ? AND created_at <= ?'
      ).get(b.period_start, b.period_end);

      const spentAmount = spent.total;
      const remaining = b.budget_amount - spentAmount;
      const usagePercent = b.budget_amount > 0 ? (spentAmount / b.budget_amount) * 100 : 0;

      return { ...b, spent_amount: spentAmount, remaining, usage_percent: usagePercent,
        status: usagePercent >= 100 ? 'exceeded' : usagePercent >= 80 ? 'warning' : 'ok' };
    });
  }

  // ==================== MULTI-EMPLACEMENT ====================

  getAllStockLocations() {
    return this.db.prepare('SELECT * FROM stock_locations WHERE is_active = 1 ORDER BY is_default DESC, name').all();
  }

  createStockLocation(data) {
    const id = uuidv4();
    const now = Date.now();
    this.db.prepare('INSERT INTO stock_locations (id, name, type, description, address, is_default, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .run(id, data.name, data.type || 'warehouse', data.description || null, data.address || null, data.is_default ? 1 : 0, now, now);
    return this.db.prepare('SELECT * FROM stock_locations WHERE id = ?').get(id);
  }

  updateStockLocation(id, data) {
    const now = Date.now();
    const fields = [];
    const values = [];
    for (const [k, v] of Object.entries(data)) {
      if (['name', 'type', 'description', 'address', 'is_default', 'is_active'].includes(k)) {
        fields.push(`${k} = ?`);
        values.push(v);
      }
    }
    fields.push('updated_at = ?');
    values.push(now, id);
    this.db.prepare(`UPDATE stock_locations SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    return this.db.prepare('SELECT * FROM stock_locations WHERE id = ?').get(id);
  }

  getStockByLocation(locationId) {
    return this.db.prepare(`
      SELECT sli.*, i.name, i.unit, i.cost_per_unit, i.current_stock as total_stock
      FROM stock_location_items sli
      JOIN ingredients i ON sli.ingredient_id = i.id
      WHERE sli.location_id = ?
      ORDER BY i.name
    `).all(locationId);
  }

  updateLocationStock(locationId, ingredientId, quantity) {
    const now = Date.now();
    const existing = this.db.prepare('SELECT id FROM stock_location_items WHERE location_id = ? AND ingredient_id = ?').get(locationId, ingredientId);
    if (existing) {
      this.db.prepare('UPDATE stock_location_items SET quantity = ?, updated_at = ? WHERE id = ?').run(quantity, now, existing.id);
    } else {
      this.db.prepare('INSERT INTO stock_location_items (id, location_id, ingredient_id, quantity, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(uuidv4(), locationId, ingredientId, quantity, now);
    }
  }

  createStockTransfer(data) {
    const id = uuidv4();
    const now = Date.now();
    const ref = 'TRF-' + now.toString(36).toUpperCase();

    this.db.prepare('INSERT INTO stock_transfers (id, reference, from_location_id, to_location_id, status, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, ref, data.from_location_id, data.to_location_id, 'draft', data.notes || null, data.created_by || null, now);

    if (data.items) {
      const ins = this.db.prepare('INSERT INTO stock_transfer_items (id, transfer_id, ingredient_id, quantity, batch_number) VALUES (?, ?, ?, ?, ?)');
      for (const item of data.items) {
        ins.run(uuidv4(), id, item.ingredient_id, item.quantity, item.batch_number || null);
      }
    }
    return this.getStockTransferById(id);
  }

  getStockTransferById(id) {
    const transfer = this.db.prepare('SELECT * FROM stock_transfers WHERE id = ?').get(id);
    if (!transfer) return null;
    transfer.items = this.db.prepare(`
      SELECT sti.*, i.name as ingredient_name, i.unit
      FROM stock_transfer_items sti JOIN ingredients i ON sti.ingredient_id = i.id
      WHERE sti.transfer_id = ?
    `).all(id);
    transfer.from_location = this.db.prepare('SELECT name FROM stock_locations WHERE id = ?').get(transfer.from_location_id);
    transfer.to_location = this.db.prepare('SELECT name FROM stock_locations WHERE id = ?').get(transfer.to_location_id);
    return transfer;
  }

  getAllStockTransfers(filters = {}) {
    let sql = 'SELECT st.*, fl.name as from_name, tl.name as to_name FROM stock_transfers st LEFT JOIN stock_locations fl ON st.from_location_id = fl.id LEFT JOIN stock_locations tl ON st.to_location_id = tl.id WHERE 1=1';
    const params = [];
    if (filters.status) { sql += ' AND st.status = ?'; params.push(filters.status); }
    sql += ' ORDER BY st.created_at DESC';
    return this.db.prepare(sql).all(...params);
  }

  executeStockTransfer(id, userId) {
    const transfer = this.getStockTransferById(id);
    if (!transfer) return null;
    const now = Date.now();

    for (const item of transfer.items) {
      // Deduct from source
      const src = this.db.prepare('SELECT quantity FROM stock_location_items WHERE location_id = ? AND ingredient_id = ?').get(transfer.from_location_id, item.ingredient_id);
      if (src) {
        this.db.prepare('UPDATE stock_location_items SET quantity = MAX(0, quantity - ?), updated_at = ? WHERE location_id = ? AND ingredient_id = ?')
          .run(item.quantity, now, transfer.from_location_id, item.ingredient_id);
      }
      // Add to destination
      this.updateLocationStock(transfer.to_location_id, item.ingredient_id, (this.db.prepare('SELECT quantity FROM stock_location_items WHERE location_id = ? AND ingredient_id = ?').get(transfer.to_location_id, item.ingredient_id)?.quantity || 0) + item.quantity);
    }

    this.db.prepare('UPDATE stock_transfers SET status = ?, received_by = ?, received_at = ? WHERE id = ?').run('received', userId, now, id);
    return this.getStockTransferById(id);
  }

  // ==================== PROFILS SAISONNIERS ====================

  getSeasonalProfiles(ingredientId) {
    return this.db.prepare('SELECT * FROM seasonal_profiles WHERE ingredient_id = ? ORDER BY month').all(ingredientId);
  }

  setSeasonalProfile(data) {
    const id = uuidv4();
    this.db.prepare(`
      INSERT OR REPLACE INTO seasonal_profiles (id, ingredient_id, month, min_stock_level, max_stock_level, reorder_point, reorder_quantity, expected_daily_usage, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.ingredient_id, data.month, data.min_stock_level || null, data.max_stock_level || null,
      data.reorder_point || null, data.reorder_quantity || null, data.expected_daily_usage || null, data.notes || null);
    return { id, ...data };
  }

  applySeasonalAdjustments() {
    const currentMonth = new Date().getMonth() + 1;
    const profiles = this.db.prepare('SELECT * FROM seasonal_profiles WHERE month = ?').all(currentMonth);

    for (const p of profiles) {
      const updates = [];
      const values = [];
      if (p.min_stock_level !== null) { updates.push('min_stock_level = ?'); values.push(p.min_stock_level); }
      if (p.max_stock_level !== null) { updates.push('max_stock_level = ?'); values.push(p.max_stock_level); }
      if (p.reorder_point !== null) { updates.push('reorder_point = ?'); values.push(p.reorder_point); }
      if (p.reorder_quantity !== null) { updates.push('reorder_quantity = ?'); values.push(p.reorder_quantity); }

      if (updates.length > 0) {
        values.push(Date.now(), p.ingredient_id);
        this.db.prepare(`UPDATE ingredients SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`).run(...values);
      }
    }
    return { applied: profiles.length, month: currentMonth };
  }

  // ==================== NOTIFICATIONS STOCK ====================

  createStockNotification(data) {
    const id = uuidv4();
    this.db.prepare(`
      INSERT INTO stock_notifications (id, type, severity, title, message, data, target_role, target_user_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.type, data.severity || 'info', data.title, data.message,
      data.data ? JSON.stringify(data.data) : null, data.target_role || null, data.target_user_id || null, Date.now());
    return id;
  }

  getStockNotifications(filters = {}) {
    let sql = 'SELECT * FROM stock_notifications WHERE 1=1';
    const params = [];
    if (filters.target_role) { sql += ' AND (target_role = ? OR target_role IS NULL)'; params.push(filters.target_role); }
    if (filters.target_user_id) { sql += ' AND (target_user_id = ? OR target_user_id IS NULL)'; params.push(filters.target_user_id); }
    if (filters.unread_only) { sql += ' AND is_read = 0'; }
    sql += ' ORDER BY created_at DESC';
    if (filters.limit) { sql += ' LIMIT ?'; params.push(filters.limit); }
    return this.db.prepare(sql).all(...params);
  }

  markNotificationRead(id) {
    this.db.prepare('UPDATE stock_notifications SET is_read = 1, read_at = ? WHERE id = ?').run(Date.now(), id);
  }

  markAllNotificationsRead(role, userId) {
    this.db.prepare('UPDATE stock_notifications SET is_read = 1, read_at = ? WHERE is_read = 0 AND (target_role = ? OR target_user_id = ? OR (target_role IS NULL AND target_user_id IS NULL))')
      .run(Date.now(), role, userId);
  }

  getUnreadNotificationCount(role, userId) {
    return this.db.prepare(
      'SELECT COUNT(*) as count FROM stock_notifications WHERE is_read = 0 AND (target_role = ? OR target_user_id = ? OR (target_role IS NULL AND target_user_id IS NULL))'
    ).get(role, userId)?.count || 0;
  }

  checkAndGenerateStockNotifications() {
    const now = Date.now();
    const generated = [];

    // Low stock alerts
    const lowStock = this.db.prepare('SELECT * FROM ingredients WHERE is_active = 1 AND current_stock <= min_stock_level AND current_stock > 0 AND min_stock_level > 0').all();
    for (const ing of lowStock) {
      const existing = this.db.prepare("SELECT id FROM stock_notifications WHERE type = 'low_stock' AND JSON_EXTRACT(data, '$.ingredient_id') = ? AND is_read = 0").get(ing.id);
      if (!existing) {
        this.createStockNotification({
          type: 'low_stock', severity: 'warning', title: 'Stock bas',
          message: `${ing.name}: ${ing.current_stock} ${ing.unit} (min: ${ing.min_stock_level})`,
          data: { ingredient_id: ing.id, current_stock: ing.current_stock, min_level: ing.min_stock_level },
          target_role: 'stock_manager',
        });
        generated.push({ type: 'low_stock', ingredient: ing.name });
      }
    }

    // Out of stock
    const outOfStock = this.db.prepare('SELECT * FROM ingredients WHERE is_active = 1 AND current_stock = 0 AND min_stock_level > 0').all();
    for (const ing of outOfStock) {
      const existing = this.db.prepare("SELECT id FROM stock_notifications WHERE type = 'out_of_stock' AND JSON_EXTRACT(data, '$.ingredient_id') = ? AND is_read = 0").get(ing.id);
      if (!existing) {
        this.createStockNotification({
          type: 'out_of_stock', severity: 'critical', title: 'Rupture de stock',
          message: `${ing.name} est en rupture de stock!`,
          data: { ingredient_id: ing.id },
          target_role: 'stock_manager',
        });
        generated.push({ type: 'out_of_stock', ingredient: ing.name });
      }
    }

    // Expiring batches (next 7 days)
    const sevenDays = now + (7 * 24 * 60 * 60 * 1000);
    const expiring = this.db.prepare('SELECT sb.*, i.name FROM stock_batches sb JOIN ingredients i ON sb.ingredient_id = i.id WHERE sb.status = ? AND sb.expiry_date IS NOT NULL AND sb.expiry_date <= ? AND sb.expiry_date > ?')
      .all('active', sevenDays, now);
    for (const batch of expiring) {
      const existing = this.db.prepare("SELECT id FROM stock_notifications WHERE type = 'expiring_batch' AND JSON_EXTRACT(data, '$.batch_id') = ? AND is_read = 0").get(batch.id);
      if (!existing) {
        const daysLeft = Math.ceil((batch.expiry_date - now) / (24 * 60 * 60 * 1000));
        this.createStockNotification({
          type: 'expiring_batch', severity: daysLeft <= 2 ? 'critical' : 'warning',
          title: 'Lot bientot expire',
          message: `${batch.name} - Lot ${batch.batch_number}: expire dans ${daysLeft} jour(s)`,
          data: { batch_id: batch.id, ingredient_id: batch.ingredient_id, days_left: daysLeft },
          target_role: 'stock_manager',
        });
        generated.push({ type: 'expiring_batch', batch: batch.batch_number });
      }
    }

    // Budget alerts
    const budgetAlerts = this.getBudgetVsActual();
    for (const b of budgetAlerts) {
      if (b.status === 'exceeded' || b.status === 'warning') {
        const existing = this.db.prepare("SELECT id FROM stock_notifications WHERE type = 'budget_alert' AND JSON_EXTRACT(data, '$.budget_id') = ? AND is_read = 0").get(b.id);
        if (!existing) {
          this.createStockNotification({
            type: 'budget_alert', severity: b.status === 'exceeded' ? 'critical' : 'warning',
            title: b.status === 'exceeded' ? 'Budget depasse!' : 'Budget bientot atteint',
            message: `Budget ${b.period_type}: ${Math.round(b.usage_percent)}% utilise`,
            data: { budget_id: b.id, usage_percent: b.usage_percent },
            target_role: 'admin',
          });
          generated.push({ type: 'budget_alert', budget: b.id });
        }
      }
    }

    return { generated: generated.length, details: generated };
  }

  // ==================== PHOTOS/PIECES JOINTES ====================

  addStockPhoto(data) {
    const id = uuidv4();
    this.db.prepare(`
      INSERT INTO stock_photos (id, entity_type, entity_id, photo_type, file_path, file_name, file_size, mime_type, description, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.entity_type, data.entity_id, data.photo_type || 'other',
      data.file_path, data.file_name || null, data.file_size || null,
      data.mime_type || null, data.description || null, data.uploaded_by || null, Date.now());
    return id;
  }

  getStockPhotos(entityType, entityId) {
    return this.db.prepare('SELECT * FROM stock_photos WHERE entity_type = ? AND entity_id = ? ORDER BY created_at DESC').all(entityType, entityId);
  }

  deleteStockPhoto(id) {
    return this.db.prepare('DELETE FROM stock_photos WHERE id = ?').run(id);
  }

  // ==================== RAPPORTS ====================

  getStockDashboardReport() {
    const now = Date.now();
    const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);

    return {
      overview: this.db.prepare(`
        SELECT
          COUNT(*) as total_ingredients,
          SUM(CASE WHEN current_stock = 0 AND min_stock_level > 0 THEN 1 ELSE 0 END) as out_of_stock,
          SUM(CASE WHEN current_stock > 0 AND current_stock <= min_stock_level THEN 1 ELSE 0 END) as low_stock,
          SUM(current_stock * cost_per_unit) as total_value,
          AVG(turnover_rate) as avg_turnover
        FROM ingredients WHERE is_active = 1
      `).get(),

      purchases_30d: this.db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
        FROM stock_purchases WHERE created_at >= ?
      `).get(thirtyDaysAgo),

      waste_30d: this.db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(total_cost), 0) as total
        FROM stock_waste WHERE created_at >= ? AND status = 'approved'
      `).get(thirtyDaysAgo),

      outputs_30d: this.db.prepare(`
        SELECT COUNT(*) as count
        FROM stock_outputs WHERE created_at >= ? AND status = 'validated'
      `).get(thirtyDaysAgo),

      expiring_soon: this.db.prepare(`
        SELECT COUNT(*) as count FROM stock_batches
        WHERE status = 'active' AND expiry_date IS NOT NULL AND expiry_date <= ? AND expiry_date > ?
      `).get(now + (7 * 24 * 60 * 60 * 1000), now),

      pending_orders: this.db.prepare(`
        SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
        FROM purchase_orders WHERE status IN ('draft', 'submitted', 'approved')
      `).get(),

      budget_status: this.getBudgetVsActual(),
    };
  }

  getStockMovementsSummary(startDate, endDate) {
    return this.db.prepare(`
      SELECT
        type,
        COUNT(*) as count,
        SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END) as total_in,
        SUM(CASE WHEN quantity < 0 THEN ABS(quantity) ELSE 0 END) as total_out,
        SUM(ABS(quantity) * COALESCE((SELECT cost_per_unit FROM ingredients WHERE id = ingredient_id), 0)) as total_value
      FROM ingredient_movements
      WHERE created_at >= ? AND created_at <= ?
      GROUP BY type
    `).all(startDate, endDate);
  }

  /**
   * Ferme la connexion à la base de données
   */
  close() {
    this.db.close();
  }

  // ==================== RECETTES / FICHES TECHNIQUES ====================

  createRecipe(data) {
    const id = uuidv4();
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO recipes (id, menu_item_id, name, description, portions, preparation_time, selling_price, is_active, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `).run(id, data.menu_item_id || null, data.name, data.description || null, data.portions || 1, data.preparation_time || null, data.selling_price || 0, data.created_by || null, now, now);

    if (data.ingredients && data.ingredients.length > 0) {
      const insertIng = this.db.prepare('INSERT INTO recipe_ingredients (id, recipe_id, ingredient_id, quantity, unit, cost, notes) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const ing of data.ingredients) {
        const ingredient = this.db.prepare('SELECT cost_per_unit FROM ingredients WHERE id = ?').get(ing.ingredient_id);
        const cost = (ingredient?.cost_per_unit || 0) * ing.quantity;
        insertIng.run(uuidv4(), id, ing.ingredient_id, ing.quantity, ing.unit, cost, ing.notes || null);
      }
      this.updateRecipeCost(id);
    }
    return this.getRecipeById(id);
  }

  getRecipeById(id) {
    const recipe = this.db.prepare('SELECT * FROM recipes WHERE id = ?').get(id);
    if (!recipe) return null;
    recipe.ingredients = this.db.prepare(`
      SELECT ri.*, i.name as ingredient_name, i.unit as ingredient_unit, i.current_stock, i.cost_per_unit as current_cost_per_unit
      FROM recipe_ingredients ri JOIN ingredients i ON ri.ingredient_id = i.id WHERE ri.recipe_id = ?
    `).all(id);
    return recipe;
  }

  getAllRecipes(filters = {}) {
    let sql = 'SELECT * FROM recipes WHERE 1=1';
    const params = [];
    if (filters.is_active !== undefined) { sql += ' AND is_active = ?'; params.push(filters.is_active); }
    if (filters.menu_item_id) { sql += ' AND menu_item_id = ?'; params.push(filters.menu_item_id); }
    sql += ' ORDER BY name ASC';
    const recipes = this.db.prepare(sql).all(...params);
    for (const r of recipes) {
      r.ingredients = this.db.prepare('SELECT ri.*, i.name as ingredient_name, i.unit as ingredient_unit FROM recipe_ingredients ri JOIN ingredients i ON ri.ingredient_id = i.id WHERE ri.recipe_id = ?').all(r.id);
    }
    return recipes;
  }

  updateRecipe(id, data) {
    const now = Date.now();
    const fields = [], values = [];
    for (const [key, val] of Object.entries(data)) {
      if (['name', 'description', 'portions', 'preparation_time', 'selling_price', 'menu_item_id', 'is_active'].includes(key)) {
        fields.push(`${key} = ?`); values.push(val);
      }
    }
    if (fields.length > 0) {
      fields.push('updated_at = ?'); values.push(now);
      this.db.prepare(`UPDATE recipes SET ${fields.join(', ')} WHERE id = ?`).run(...values, id);
    }
    if (data.ingredients) {
      this.db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id = ?').run(id);
      const insertIng = this.db.prepare('INSERT INTO recipe_ingredients (id, recipe_id, ingredient_id, quantity, unit, cost, notes) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const ing of data.ingredients) {
        const ingredient = this.db.prepare('SELECT cost_per_unit FROM ingredients WHERE id = ?').get(ing.ingredient_id);
        insertIng.run(uuidv4(), id, ing.ingredient_id, ing.quantity, ing.unit, (ingredient?.cost_per_unit || 0) * ing.quantity, ing.notes || null);
      }
      this.updateRecipeCost(id);
    }
    return this.getRecipeById(id);
  }

  deleteRecipe(id) {
    this.db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id = ?').run(id);
    return this.db.prepare('DELETE FROM recipes WHERE id = ?').run(id);
  }

  updateRecipeCost(id) {
    const ingredients = this.db.prepare('SELECT ri.quantity, i.cost_per_unit FROM recipe_ingredients ri JOIN ingredients i ON ri.ingredient_id = i.id WHERE ri.recipe_id = ?').all(id);
    const totalCost = ingredients.reduce((sum, i) => sum + (i.quantity * (i.cost_per_unit || 0)), 0);
    const recipe = this.db.prepare('SELECT portions, selling_price FROM recipes WHERE id = ?').get(id);
    const costPerPortion = recipe ? totalCost / (recipe.portions || 1) : totalCost;
    const foodCostPct = recipe && recipe.selling_price > 0 ? (costPerPortion / recipe.selling_price) * 100 : 0;
    this.db.prepare('UPDATE recipes SET cost_per_portion = ?, food_cost_percentage = ?, updated_at = ? WHERE id = ?').run(costPerPortion, foodCostPct, Date.now(), id);
  }

  destockRecipe(recipeId, portions = 1, userId = null) {
    const recipe = this.getRecipeById(recipeId);
    if (!recipe) return null;
    const movements = [];
    for (const ing of recipe.ingredients) {
      const qty = ing.quantity * portions;
      const movement = this.recordIngredientMovement(ing.ingredient_id, 'usage', -qty, `Déstockage recette: ${recipe.name} x${portions}`, recipeId, userId);
      movements.push(movement);
    }
    return movements;
  }

  // ==================== FOOD COST ====================

  getFoodCostReport() {
    const recipes = this.db.prepare('SELECT * FROM recipes WHERE is_active = 1').all();
    const result = [];
    for (const r of recipes) {
      const ings = this.db.prepare('SELECT ri.quantity, i.cost_per_unit, i.name as ingredient_name FROM recipe_ingredients ri JOIN ingredients i ON ri.ingredient_id = i.id WHERE ri.recipe_id = ?').all(r.id);
      const totalCost = ings.reduce((s, i) => s + (i.quantity * (i.cost_per_unit || 0)), 0);
      const costPerPortion = totalCost / (r.portions || 1);
      const foodCostPct = r.selling_price > 0 ? (costPerPortion / r.selling_price) * 100 : 0;
      result.push({ ...r, ingredients: ings, total_ingredient_cost: totalCost, cost_per_portion: costPerPortion, food_cost_percentage: foodCostPct, margin_per_portion: r.selling_price - costPerPortion });
    }
    const avgFoodCost = result.length > 0 ? result.reduce((s, r) => s + r.food_cost_percentage, 0) / result.length : 0;
    const highCost = result.filter(r => r.food_cost_percentage > 35);
    return { recipes: result, stats: { total_recipes: result.length, average_food_cost: avgFoodCost, high_cost_count: highCost.length, high_cost_recipes: highCost.map(r => r.name) } };
  }

  // ==================== QUALITY CHECKS ====================

  createQualityCheck(data, userId) {
    const id = uuidv4();
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO quality_checks (id, purchase_order_id, purchase_order_item_id, ingredient_id, batch_number, status, temperature, visual_check, packaging_check, expiry_check, quantity_ordered, quantity_received, quantity_accepted, quantity_rejected, rejection_reason, notes, photos, checked_by, checked_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.purchase_order_id || null, data.purchase_order_item_id || null, data.ingredient_id, data.batch_number || null, data.status || 'pending', data.temperature || null, data.visual_check || null, data.packaging_check || null, data.expiry_check || null, data.quantity_ordered || 0, data.quantity_received || 0, data.quantity_accepted || 0, data.quantity_rejected || 0, data.rejection_reason || null, data.notes || null, data.photos ? JSON.stringify(data.photos) : null, userId, now, now);
    return this.db.prepare('SELECT * FROM quality_checks WHERE id = ?').get(id);
  }

  getQualityChecks(filters = {}) {
    let sql = 'SELECT qc.*, i.name as ingredient_name, i.unit FROM quality_checks qc JOIN ingredients i ON qc.ingredient_id = i.id WHERE 1=1';
    const params = [];
    if (filters.purchase_order_id) { sql += ' AND qc.purchase_order_id = ?'; params.push(filters.purchase_order_id); }
    if (filters.status) { sql += ' AND qc.status = ?'; params.push(filters.status); }
    if (filters.ingredient_id) { sql += ' AND qc.ingredient_id = ?'; params.push(filters.ingredient_id); }
    sql += ' ORDER BY qc.created_at DESC';
    if (filters.limit) { sql += ' LIMIT ?'; params.push(parseInt(filters.limit)); }
    return this.db.prepare(sql).all(...params);
  }

  updateQualityCheck(id, data, userId) {
    const now = Date.now();
    const fields = [], values = [];
    for (const [key, val] of Object.entries(data)) {
      if (['status', 'temperature', 'visual_check', 'packaging_check', 'expiry_check', 'quantity_received', 'quantity_accepted', 'quantity_rejected', 'rejection_reason', 'notes'].includes(key)) {
        fields.push(`${key} = ?`); values.push(val);
      }
    }
    if (data.status && data.status !== 'pending') {
      fields.push('checked_by = ?', 'checked_at = ?'); values.push(userId, now);
    }
    if (fields.length > 0) this.db.prepare(`UPDATE quality_checks SET ${fields.join(', ')} WHERE id = ?`).run(...values, id);
    return this.db.prepare('SELECT * FROM quality_checks WHERE id = ?').get(id);
  }

  // ==================== PURCHASE APPROVALS ====================

  createPurchaseApproval(data) {
    const id = uuidv4();
    const now = Date.now();
    let threshold = 'low';
    if (data.amount >= 500000) threshold = 'high';
    else if (data.amount >= 100000) threshold = 'medium';
    this.db.prepare('INSERT INTO purchase_approvals (id, purchase_order_id, requested_by, requested_by_name, status, amount, threshold_level, notes, requested_at) VALUES (?, ?, ?, ?, \'pending\', ?, ?, ?, ?)').run(id, data.purchase_order_id, data.requested_by, data.requested_by_name || null, data.amount, threshold, data.notes || null, now);
    return this.db.prepare('SELECT * FROM purchase_approvals WHERE id = ?').get(id);
  }

  getPurchaseApprovals(filters = {}) {
    let sql = 'SELECT pa.*, po.reference as po_reference, po.supplier_name FROM purchase_approvals pa LEFT JOIN purchase_orders po ON pa.purchase_order_id = po.id WHERE 1=1';
    const params = [];
    if (filters.status) { sql += ' AND pa.status = ?'; params.push(filters.status); }
    if (filters.requested_by) { sql += ' AND pa.requested_by = ?'; params.push(filters.requested_by); }
    sql += ' ORDER BY pa.requested_at DESC';
    if (filters.limit) { sql += ' LIMIT ?'; params.push(parseInt(filters.limit)); }
    return this.db.prepare(sql).all(...params);
  }

  respondToPurchaseApproval(id, approved, userId, userName, reason) {
    const now = Date.now();
    this.db.prepare('UPDATE purchase_approvals SET status = ?, approved_by = ?, approved_by_name = ?, rejection_reason = ?, responded_at = ? WHERE id = ?').run(approved ? 'approved' : 'rejected', userId, userName, reason || null, now, id);
    const approval = this.db.prepare('SELECT * FROM purchase_approvals WHERE id = ?').get(id);
    if (approval && approved) this.updatePurchaseOrderStatus(approval.purchase_order_id, 'approved', userId);
    return approval;
  }

  // ==================== AUTO PURCHASE ORDERS ====================

  generateAutoPurchaseOrders(userId) {
    const ingredients = this.db.prepare(`
      SELECT i.*, s.id as sid, s.name as supplier_name
      FROM ingredients i LEFT JOIN suppliers s ON i.supplier = s.name OR i.supplier_id = s.id
      WHERE i.is_active = 1 AND i.current_stock <= i.min_stock_level AND i.min_stock_level > 0
    `).all();
    if (ingredients.length === 0) return [];
    const bySupplier = {};
    for (const ing of ingredients) {
      const key = ing.sid || ing.supplier || 'unknown';
      if (!bySupplier[key]) bySupplier[key] = { supplier_id: ing.sid, supplier_name: ing.supplier_name || ing.supplier || 'Non assigné', items: [] };
      const reorderQty = (ing.max_stock_level || ing.min_stock_level * 3) - ing.current_stock;
      bySupplier[key].items.push({ ingredient_id: ing.id, quantity: Math.max(reorderQty, 1), unit_price: ing.cost_per_unit || 0 });
    }
    const orders = [];
    for (const group of Object.values(bySupplier)) {
      const po = this.createPurchaseOrder({ supplier_id: group.supplier_id, supplier_name: group.supplier_name, items: group.items, notes: 'Commande automatique - réapprovisionnement', created_by: userId, priority: 'high' });
      orders.push(po);
    }
    return orders;
  }

  // ==================== PACKAGING UNITS ====================

  getPackagingUnits(ingredientId) {
    return this.db.prepare('SELECT * FROM packaging_units WHERE ingredient_id = ? ORDER BY is_default DESC').all(ingredientId);
  }

  getAllPackagingUnits() {
    return this.db.prepare('SELECT pu.*, i.name as ingredient_name FROM packaging_units pu JOIN ingredients i ON pu.ingredient_id = i.id ORDER BY i.name').all();
  }

  createPackagingUnit(data) {
    const id = uuidv4();
    const costPerUnit = data.units_per_package > 0 ? (data.cost_per_package || 0) / data.units_per_package : 0;
    this.db.prepare('INSERT INTO packaging_units (id, ingredient_id, purchase_unit, purchase_unit_label, consumption_unit, consumption_unit_label, units_per_package, cost_per_package, cost_per_unit, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, data.ingredient_id, data.purchase_unit, data.purchase_unit_label || null, data.consumption_unit, data.consumption_unit_label || null, data.units_per_package, data.cost_per_package || 0, costPerUnit, data.is_default ? 1 : 0, Date.now());
    return this.db.prepare('SELECT * FROM packaging_units WHERE id = ?').get(id);
  }

  updatePackagingUnit(id, data) {
    const fields = [], values = [];
    for (const [key, val] of Object.entries(data)) {
      if (['purchase_unit', 'purchase_unit_label', 'consumption_unit', 'consumption_unit_label', 'units_per_package', 'cost_per_package', 'is_default'].includes(key)) {
        fields.push(`${key} = ?`); values.push(val);
      }
    }
    if (data.units_per_package && data.cost_per_package !== undefined) {
      fields.push('cost_per_unit = ?'); values.push(data.units_per_package > 0 ? data.cost_per_package / data.units_per_package : 0);
    }
    if (fields.length > 0) this.db.prepare(`UPDATE packaging_units SET ${fields.join(', ')} WHERE id = ?`).run(...values, id);
    return this.db.prepare('SELECT * FROM packaging_units WHERE id = ?').get(id);
  }

  deletePackagingUnit(id) {
    return this.db.prepare('DELETE FROM packaging_units WHERE id = ?').run(id);
  }

  // ==================== SUPPLIER PRICE COMPARISON ====================

  getSupplierPriceComparison(ingredientId) {
    const history = this.db.prepare(`
      SELECT iph.*, sp.supplier as supplier_name FROM ingredient_price_history iph
      LEFT JOIN stock_purchases sp ON iph.reference_id = sp.id
      WHERE iph.ingredient_id = ? ORDER BY iph.created_at DESC
    `).all(ingredientId);
    const bySupplier = {};
    for (const h of history) {
      const key = h.supplier_name || 'Inconnu';
      if (!bySupplier[key]) bySupplier[key] = { supplier_name: key, prices: [], avg_price: 0, min_price: Infinity, max_price: 0, last_price: 0, purchase_count: 0 };
      bySupplier[key].prices.push({ price: h.unit_price, date: h.created_at, quantity: h.quantity });
      bySupplier[key].purchase_count++;
      if (h.unit_price < bySupplier[key].min_price) bySupplier[key].min_price = h.unit_price;
      if (h.unit_price > bySupplier[key].max_price) bySupplier[key].max_price = h.unit_price;
    }
    for (const s of Object.values(bySupplier)) {
      s.avg_price = s.prices.reduce((sum, p) => sum + p.price, 0) / s.prices.length;
      s.last_price = s.prices[0]?.price || 0;
      if (s.min_price === Infinity) s.min_price = 0;
    }
    const suppliers = Object.values(bySupplier).sort((a, b) => a.avg_price - b.avg_price);
    return { ingredient_id: ingredientId, suppliers, best_supplier: suppliers[0] || null };
  }

  getGlobalPriceComparison() {
    const ingredients = this.db.prepare('SELECT id, name, unit, cost_per_unit FROM ingredients WHERE is_active = 1').all();
    return ingredients.map(ing => ({ ...ing, ...this.getSupplierPriceComparison(ing.id) })).filter(r => r.suppliers.length > 0);
  }

  // ==================== DYNAMIC THRESHOLDS ====================

  /**
   * Récupère les suggestions de seuils dynamiques sans les appliquer
   */
  getDynamicThresholdSuggestions() {
    const ingredients = this.db.prepare('SELECT * FROM ingredients WHERE is_active = 1').all();
    const suggestions = [];
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    for (const ing of ingredients) {
      const consumption = this.db.prepare(`
        SELECT COALESCE(SUM(ABS(quantity)), 0) as total
        FROM ingredient_movements
        WHERE ingredient_id = ? AND type IN ('usage', 'waste', 'output') AND created_at >= ?
      `).get(ing.id, thirtyDaysAgo);

      const dailyConsumption = consumption.total / 30;
      const leadTime = ing.lead_time_days || 3;
      const safetyFactor = ing.safety_factor || 1.5;
      const suggestedMin = Math.ceil(dailyConsumption * leadTime * safetyFactor);
      const suggestedMax = Math.ceil(dailyConsumption * 30);

      // Récupérer la catégorie si elle existe
      let categoryName = null;
      if (ing.category_id) {
        const cat = this.db.prepare('SELECT name FROM ingredient_categories WHERE id = ?').get(ing.category_id);
        categoryName = cat?.name;
      }

      suggestions.push({
        id: ing.id,
        name: ing.name,
        unit: ing.unit,
        category: categoryName,
        current_stock: ing.current_stock,
        current_min: ing.min_stock_level || 0,
        current_max: ing.max_stock_level || 0,
        suggested_min: suggestedMin,
        suggested_max: suggestedMax,
        daily_consumption: dailyConsumption,
        lead_time_days: leadTime,
        safety_factor: safetyFactor
      });
    }

    return suggestions;
  }

  calculateDynamicThresholds() {
    const ingredients = this.db.prepare('SELECT * FROM ingredients WHERE is_active = 1').all();
    const results = [];
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    for (const ing of ingredients) {
      const consumption = this.db.prepare('SELECT COALESCE(SUM(ABS(quantity)), 0) as total FROM ingredient_movements WHERE ingredient_id = ? AND type IN (\'usage\', \'waste\') AND created_at >= ?').get(ing.id, thirtyDaysAgo);
      const dailyConsumption = consumption.total / 30;
      const leadTime = 3;
      const safetyFactor = 1.5;
      const newMinStock = Math.ceil(dailyConsumption * leadTime * safetyFactor);
      const newMaxStock = Math.ceil(dailyConsumption * 30);
      const newReorderPoint = Math.ceil(dailyConsumption * leadTime);
      if (newMinStock > 0 && newMinStock !== ing.min_stock_level) {
        this.db.prepare('UPDATE ingredients SET min_stock_level = ?, max_stock_level = ?, reorder_point = ?, total_consumed_30d = ?, updated_at = ? WHERE id = ?').run(newMinStock, newMaxStock, newReorderPoint, consumption.total, now, ing.id);
        results.push({ ingredient_id: ing.id, name: ing.name, old_min: ing.min_stock_level, new_min: newMinStock, new_max: newMaxStock, daily_consumption: dailyConsumption });
      }
    }
    return results;
  }

  // ==================== KPI DASHBOARD ====================

  getAdvancedKPIs(startDate, endDate) {
    const now = Date.now();
    const start = startDate || (now - 30 * 24 * 60 * 60 * 1000);
    const end = endDate || now;
    const ingredients = this.db.prepare('SELECT * FROM ingredients WHERE is_active = 1').all();
    let totalTurnover = 0, activeCount = 0;
    for (const ing of ingredients) {
      const consumed = this.db.prepare('SELECT COALESCE(SUM(ABS(quantity)), 0) as total FROM ingredient_movements WHERE ingredient_id = ? AND type = \'usage\' AND created_at BETWEEN ? AND ?').get(ing.id, start, end);
      totalTurnover += consumed.total / (ing.current_stock > 0 ? ing.current_stock : 1);
      activeCount++;
    }
    const totalWasteCost = this.db.prepare('SELECT COALESCE(SUM(total_cost), 0) as total FROM stock_waste WHERE status = \'approved\' AND created_at BETWEEN ? AND ?').get(start, end);
    const totalPurchaseCost = this.db.prepare('SELECT COALESCE(SUM(total_amount), 0) as total FROM stock_purchases WHERE created_at BETWEEN ? AND ?').get(start, end);
    const wasteRate = totalPurchaseCost.total > 0 ? (totalWasteCost.total / totalPurchaseCost.total) * 100 : 0;
    const sessions = this.db.prepare('SELECT COALESCE(SUM(ABS(total_variance_value)), 0) as total_variance, COUNT(*) as session_count FROM inventory_sessions WHERE status = \'completed\' AND completed_at BETWEEN ? AND ?').get(start, end);
    const avgDelivery = this.db.prepare('SELECT COALESCE(AVG(actual_delivery_date - created_at), 0) as avg_time FROM purchase_orders WHERE actual_delivery_date IS NOT NULL AND created_at BETWEEN ? AND ?').get(start, end);
    const foodCostReport = this.getFoodCostReport();
    return {
      turnover_rate: activeCount > 0 ? totalTurnover / activeCount : 0,
      waste_rate: wasteRate, waste_cost: totalWasteCost.total, purchase_cost: totalPurchaseCost.total,
      inventory_variance: sessions.total_variance, inventory_sessions_count: sessions.session_count,
      avg_supplier_delivery_days: avgDelivery.avg_time / (24 * 60 * 60 * 1000),
      avg_food_cost_percentage: foodCostReport.stats.average_food_cost,
      total_stock_value: ingredients.reduce((s, i) => s + (i.current_stock * (i.cost_per_unit || 0)), 0),
      low_stock_count: ingredients.filter(i => i.current_stock <= i.min_stock_level && i.current_stock > 0).length,
      out_of_stock_count: ingredients.filter(i => i.current_stock <= 0).length,
      total_ingredients: ingredients.length, period: { start, end }
    };
  }

  // ==================== PERIOD COMPARISON ====================

  getComparativeDashboard(p1Start, p1End, p2Start, p2End) {
    const kpi1 = this.getAdvancedKPIs(p1Start, p1End);
    const kpi2 = this.getAdvancedKPIs(p2Start, p2End);
    const cmp = (v1, v2) => ({ current: v1, previous: v2, change: v2 > 0 ? ((v1 - v2) / v2) * 100 : 0 });
    return {
      period1: { start: p1Start, end: p1End }, period2: { start: p2Start, end: p2End },
      comparison: {
        purchase_cost: cmp(kpi1.purchase_cost, kpi2.purchase_cost), waste_cost: cmp(kpi1.waste_cost, kpi2.waste_cost),
        waste_rate: cmp(kpi1.waste_rate, kpi2.waste_rate), turnover_rate: cmp(kpi1.turnover_rate, kpi2.turnover_rate),
        avg_food_cost: cmp(kpi1.avg_food_cost_percentage, kpi2.avg_food_cost_percentage),
        stock_value: cmp(kpi1.total_stock_value, kpi2.total_stock_value), inventory_variance: cmp(kpi1.inventory_variance, kpi2.inventory_variance),
      }
    };
  }

  // ==================== SUPPLIER RETURN CREDIT ====================

  processSupplierReturnCredit(returnId, userId) {
    const ret = this.db.prepare('SELECT * FROM supplier_returns WHERE id = ?').get(returnId);
    if (!ret || ret.status !== 'credit_received') return null;
    this.recordStockCashMovement('deposit', ret.total_amount, `Avoir fournisseur #${ret.reference} - ${ret.credit_note_reference || ''}`, userId);
    return ret;
  }

  // ==================== OFFLINE QUEUE ====================

  addToOfflineQueue(action) {
    const id = uuidv4();
    this.db.prepare('INSERT INTO offline_queue (id, action_type, endpoint, method, payload, status, created_at) VALUES (?, ?, ?, ?, ?, \'pending\', ?)').run(id, action.action_type, action.endpoint, action.method, JSON.stringify(action.payload), Date.now());
    return id;
  }

  getOfflineQueue() {
    return this.db.prepare("SELECT * FROM offline_queue WHERE status IN ('pending', 'failed') ORDER BY created_at ASC").all();
  }

  updateOfflineQueueItem(id, status, errorMessage) {
    this.db.prepare('UPDATE offline_queue SET status = ?, error_message = ?, synced_at = ?, retry_count = retry_count + 1 WHERE id = ?').run(status, errorMessage || null, status === 'synced' ? Date.now() : null, id);
  }

  clearSyncedOfflineQueue() {
    return this.db.prepare("DELETE FROM offline_queue WHERE status = 'synced'").run();
  }
}

module.exports = DatabaseService;
