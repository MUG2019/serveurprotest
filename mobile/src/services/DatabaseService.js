/**
 * Service de gestion de la base de données locale SQLite
 * Permet le fonctionnement hors ligne avec synchronisation
 * Supporte également le mode cloud (utilise l'API au lieu de SQLite)
 */

import * as SQLite from 'expo-sqlite';
import { generateId } from '../utils/helpers';
import { resolveConflict, SyncQueueManager } from '../utils/syncUtils';
import { fetchFromServer } from '../utils/api';
import ConnectionManager from './ConnectionManager';

class DatabaseService {
  constructor() {
    this.db = null;
    this.initialized = false;
    this.syncQueueManager = new SyncQueueManager(3, 2000);
    this.conflictLog = []; // Historique des conflits pour debug

    // Cache mémoire pour chargement instantané
    this._menuCache = null;
    this._categoriesCache = null;
    this._cacheTimestamp = 0;
    this._cacheMaxAge = 5 * 60 * 1000; // 5 minutes
  }

  /**
   * Invalide le cache mémoire
   */
  invalidateCache() {
    this._menuCache = null;
    this._categoriesCache = null;
    this._cacheTimestamp = 0;
  }

  /**
   * Vérifie si le cache est valide
   */
  isCacheValid() {
    return this._menuCache !== null &&
           (Date.now() - this._cacheTimestamp) < this._cacheMaxAge;
  }

  /**
   * Vérifie si on est en mode cloud
   */
  isCloudMode() {
    return ConnectionManager.isCloudMode() || !this.db;
  }

  /**
   * Initialise la base de données
   */
  async init() {
    if (this.initialized) return;

    try {
      this.db = await SQLite.openDatabaseAsync('restaurant_orders.db');
      await this.createTables();
      await this.runMigrations();
      this.initialized = true;
      console.log('✅ Base de données locale initialisée');
    } catch (error) {
      console.error('❌ Erreur lors de l\'initialisation de la base de données:', error);
      throw error;
    }
  }

  /**
   * Exécute les migrations pour les bases de données existantes
   */
  async runMigrations() {
    try {
      // Migration 1: Vérifier si la colonne stock_quantity existe
      const menuInfo = await this.db.getAllAsync('PRAGMA table_info(menu_items)');
      const hasStockQuantity = menuInfo.some(col => col.name === 'stock_quantity');

      if (!hasStockQuantity) {
        await this.db.runAsync('ALTER TABLE menu_items ADD COLUMN stock_quantity INTEGER');
        console.log('✅ Migration: Colonne stock_quantity ajoutée');
      }

      // Migration 2: Vérifier si la table tables a le nouveau schéma (avec id TEXT)
      const tablesInfo = await this.db.getAllAsync('PRAGMA table_info(tables)');
      const hasIdColumn = tablesInfo.some(col => col.name === 'id');
      const hasTableName = tablesInfo.some(col => col.name === 'table_name');

      if (!hasIdColumn || !hasTableName) {
        // Supprimer l'ancienne table et la recréer (les données seront resynchronisées)
        await this.db.runAsync('DROP TABLE IF EXISTS tables');
        await this.db.runAsync(`
          CREATE TABLE tables (
            id TEXT PRIMARY KEY,
            table_name TEXT NOT NULL,
            zone_id TEXT,
            status TEXT DEFAULT 'free',
            capacity INTEGER DEFAULT 4,
            occupied_since INTEGER,
            last_updated INTEGER NOT NULL
          )
        `);
        console.log('✅ Migration: Table tables recréée avec nouveau schéma');
      }

      // Migration 3: Vérifier si la table zones existe
      const zonesExists = await this.db.getFirstAsync(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='zones'"
      );

      if (!zonesExists) {
        await this.db.runAsync(`
          CREATE TABLE zones (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT,
            color TEXT DEFAULT '#3498db',
            sort_order INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1
          )
        `);
        console.log('✅ Migration: Table zones créée');
      }

      // Migration 4: Vérifier si bill_session_id existe dans orders
      const orderColumns = await this.db.getAllAsync('PRAGMA table_info(orders)');
      const hasBillSessionId = orderColumns.some(col => col.name === 'bill_session_id');

      if (!hasBillSessionId) {
        await this.db.runAsync('ALTER TABLE orders ADD COLUMN bill_session_id TEXT');
        console.log('✅ Migration: Colonne bill_session_id ajoutée à orders');
      }

      // Migration 5: Vérifier si la table bill_sessions existe
      const billSessionsExists = await this.db.getFirstAsync(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='bill_sessions'"
      );

      if (!billSessionsExists) {
        await this.db.runAsync(`
          CREATE TABLE bill_sessions (
            id TEXT PRIMARY KEY,
            table_name TEXT NOT NULL,
            status TEXT DEFAULT 'open',
            total_amount REAL DEFAULT 0,
            paid_amount REAL DEFAULT 0,
            server_name TEXT,
            customers_count INTEGER DEFAULT 1,
            notes TEXT,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            closed_at INTEGER,
            paid_at INTEGER
          )
        `);
        console.log('✅ Migration: Table bill_sessions créée');
      }

      // Migration 6: Corriger le type de table_number dans orders (INTEGER -> TEXT)
      const ordersInfo = await this.db.getAllAsync('PRAGMA table_info(orders)');
      const tableNumberCol = ordersInfo.find(col => col.name === 'table_number');

      // Vérifier si le type n'est pas TEXT (peut être INTEGER, INT, etc.)
      if (tableNumberCol && tableNumberCol.type.toUpperCase() !== 'TEXT') {
        // Sauvegarder les données existantes
        const existingOrders = await this.db.getAllAsync('SELECT * FROM orders');
        const existingItems = await this.db.getAllAsync('SELECT * FROM order_items');

        // Supprimer et recréer la table orders
        await this.db.runAsync('DROP TABLE IF EXISTS order_items');
        await this.db.runAsync('DROP TABLE IF EXISTS orders');

        await this.db.runAsync(`
          CREATE TABLE orders (
            id TEXT PRIMARY KEY,
            table_number TEXT NOT NULL,
            bill_session_id TEXT,
            total_amount REAL NOT NULL,
            general_notes TEXT,
            status TEXT DEFAULT 'new',
            priority INTEGER DEFAULT 0,
            device_id TEXT NOT NULL,
            server_name TEXT,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            preparation_started_at INTEGER,
            ready_at INTEGER,
            served_at INTEGER,
            synced INTEGER DEFAULT 0
          )
        `);

        await this.db.runAsync(`
          CREATE TABLE order_items (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            menu_item_id TEXT NOT NULL,
            name TEXT NOT NULL,
            category TEXT,
            quantity INTEGER NOT NULL,
            unit_price REAL NOT NULL,
            total_price REAL NOT NULL,
            notes TEXT,
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
          )
        `);

        // Restaurer les données
        for (const order of existingOrders) {
          await this.db.runAsync(
            `INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [order.id, String(order.table_number || '0'), order.bill_session_id, order.total_amount,
             order.general_notes, order.status, order.priority, order.device_id, order.server_name,
             order.created_at, order.updated_at, order.preparation_started_at, order.ready_at,
             order.served_at, order.synced]
          );
        }

        for (const item of existingItems) {
          await this.db.runAsync(
            `INSERT INTO order_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [item.id, item.order_id, item.menu_item_id, item.name, item.category,
             item.quantity, item.unit_price, item.total_price, item.notes]
          );
        }

        console.log('✅ Migration: Table orders corrigée (table_number TEXT)');
      }
    } catch (error) {
      // Ignorer les erreurs de migration
      console.log('ℹ️ Migration ignorée:', error.message);
    }
  }

  /**
   * Crée toutes les tables nécessaires
   */
  async createTables() {
    const schema = `
      CREATE TABLE IF NOT EXISTS bill_sessions (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        status TEXT DEFAULT 'open',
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

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        table_number TEXT NOT NULL,
        bill_session_id TEXT,
        total_amount REAL NOT NULL,
        general_notes TEXT,
        status TEXT DEFAULT 'new',
        priority INTEGER DEFAULT 0,
        device_id TEXT NOT NULL,
        server_name TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        preparation_started_at INTEGER,
        ready_at INTEGER,
        served_at INTEGER,
        synced INTEGER DEFAULT 0,
        FOREIGN KEY (bill_session_id) REFERENCES bill_sessions(id) ON DELETE SET NULL
      );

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

      CREATE TABLE IF NOT EXISTS menu_items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price REAL NOT NULL,
        description TEXT,
        image_url TEXT,
        available INTEGER DEFAULT 1,
        stock_quantity INTEGER,
        sort_order INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        sort_order INTEGER DEFAULT 0,
        icon TEXT
      );

      CREATE TABLE IF NOT EXISTS tables (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        zone_id TEXT,
        status TEXT DEFAULT 'free',
        capacity INTEGER DEFAULT 4,
        occupied_since INTEGER,
        last_updated INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS zones (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        color TEXT DEFAULT '#3498db',
        sort_order INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action_type TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        retries INTEGER DEFAULT 0,
        last_retry_at INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
      CREATE INDEX IF NOT EXISTS idx_orders_table ON orders(table_number);
      CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
      CREATE INDEX IF NOT EXISTS idx_orders_bill_session ON orders(bill_session_id);
      CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
      CREATE INDEX IF NOT EXISTS idx_menu_category ON menu_items(category);
      CREATE INDEX IF NOT EXISTS idx_bill_sessions_table ON bill_sessions(table_name);
      CREATE INDEX IF NOT EXISTS idx_bill_sessions_status ON bill_sessions(status);
    `;

    await this.db.execAsync(schema);
  }

  // ==================== COMMANDES ====================

  /**
   * Crée une commande localement
   */
  async createOrder(order) {
    const orderId = order.id || generateId();
    const now = Date.now();
    // S'assurer que table_number a une valeur (peut venir de table_number ou table_name)
    const tableNumber = order.table_number || order.table_name || '0';

    await this.db.runAsync(
      `INSERT INTO orders (id, table_number, bill_session_id, total_amount, general_notes, status, priority, device_id, server_name, created_at, updated_at, synced)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        String(tableNumber),
        order.bill_session_id || null,
        order.total_amount || 0,
        order.general_notes || null,
        order.status || 'new',
        order.priority || 0,
        order.device_id || 'unknown',
        order.server_name || null,
        order.created_at || now,
        order.updated_at || now,
        order.synced || 0
      ]
    );

    // Insérer les articles
    for (const item of order.items) {
      await this.db.runAsync(
        `INSERT INTO order_items (id, order_id, menu_item_id, name, category, quantity, unit_price, total_price, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id || generateId(),
          orderId,
          item.menu_item_id,
          item.name,
          item.category,
          item.quantity,
          item.unit_price,
          item.total_price,
          item.notes || null
        ]
      );
    }

    return this.getOrderById(orderId);
  }

  /**
   * Récupère une commande par ID
   */
  async getOrderById(orderId) {
    const order = await this.db.getFirstAsync('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!order) return null;

    const items = await this.db.getAllAsync('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
    return { ...order, items };
  }

  /**
   * Récupère toutes les commandes actives
   */
  async getActiveOrders() {
    const orders = await this.db.getAllAsync(
      `SELECT * FROM orders
       WHERE status IN ('new', 'preparing', 'ready')
       ORDER BY created_at ASC`
    );

    const ordersWithItems = await Promise.all(
      orders.map(async (order) => {
        const items = await this.db.getAllAsync('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
        return { ...order, items };
      })
    );

    return ordersWithItems;
  }

  /**
   * Met à jour le statut d'une commande
   */
  async updateOrderStatus(orderId, status, timestamp = null) {
    const updates = { status, updated_at: Date.now() };

    if (status === 'preparing') {
      updates.preparation_started_at = timestamp || Date.now();
    } else if (status === 'ready') {
      updates.ready_at = timestamp || Date.now();
    } else if (status === 'served') {
      updates.served_at = timestamp || Date.now();
    }

    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = [...Object.values(updates), orderId];

    await this.db.runAsync(`UPDATE orders SET ${setClause} WHERE id = ?`, values);

    return this.getOrderById(orderId);
  }

  // ==================== MENU ====================

  /**
   * Crée ou met à jour un article de menu
   */
  async createMenuItem(item) {
    const id = item.id || generateId();
    const now = Date.now();

    await this.db.runAsync(
      `INSERT OR REPLACE INTO menu_items (id, name, category, price, description, image_url, available, stock_quantity, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        item.name,
        item.category,
        item.price,
        item.description || null,
        item.image_url || null,
        item.available !== undefined ? item.available : 1,
        item.stock_quantity !== undefined ? item.stock_quantity : null,
        item.sort_order || 0,
        item.created_at || now,
        now
      ]
    );

    return this.getMenuItemById(id);
  }

  /**
   * Récupère un article de menu
   */
  async getMenuItemById(id) {
    return await this.db.getFirstAsync('SELECT * FROM menu_items WHERE id = ?', [id]);
  }

  /**
   * Récupère tous les articles du menu
   */
  async getAllMenuItems() {
    try {
      // Retourner le cache si valide (chargement instantané)
      if (this.isCacheValid() && this._menuCache) {
        console.log('📋 getAllMenuItems - Depuis cache (' + this._menuCache.length + ' items)');
        return this._menuCache;
      }

      // En mode cloud, utiliser l'API
      if (this.isCloudMode()) {
        console.log('📋 getAllMenuItems - Mode cloud (fetch)');
        const response = await fetchFromServer('/api/menu');
        const data = await response.json();
        if (data.success) {
          const items = data.data || [];
          // Mettre en cache
          this._menuCache = items;
          this._cacheTimestamp = Date.now();
          console.log('📋 getAllMenuItems (cloud) - Nombre d\'articles:', items.length);
          return items;
        }
        return this._menuCache || [];
      }

      // Mode local
      const items = await this.db.getAllAsync('SELECT * FROM menu_items ORDER BY category, sort_order, name');
      // Mettre en cache
      this._menuCache = items || [];
      this._cacheTimestamp = Date.now();
      console.log('📋 getAllMenuItems - Nombre d\'articles:', items?.length || 0);
      return items || [];
    } catch (error) {
      console.error('❌ Erreur getAllMenuItems:', error.message);
      // Retourner le cache en cas d'erreur
      return this._menuCache || [];
    }
  }

  /**
   * Debug: Affiche l'état de la base de données
   */
  async debugDatabase() {
    try {
      const menuCount = await this.db.getFirstAsync('SELECT COUNT(*) as count FROM menu_items');
      const catCount = await this.db.getFirstAsync('SELECT COUNT(*) as count FROM categories');
      const tableCount = await this.db.getFirstAsync('SELECT COUNT(*) as count FROM tables');

      const debug = {
        menuItems: menuCount?.count || 0,
        categories: catCount?.count || 0,
        tables: tableCount?.count || 0,
        dbReady: !!this.db,
      };

      console.log('🔍 DEBUG DATABASE:', JSON.stringify(debug, null, 2));
      return debug;
    } catch (error) {
      console.error('❌ Erreur debug database:', error.message);
      return { error: error.message };
    }
  }

  /**
   * Récupère les articles par catégorie
   */
  async getMenuItemsByCategory(category) {
    return await this.db.getAllAsync(
      'SELECT * FROM menu_items WHERE category = ? ORDER BY sort_order, name',
      [category]
    );
  }

  /**
   * Met à jour un article de menu
   */
  async updateMenuItem(id, updates) {
    updates.updated_at = Date.now();
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = [...Object.values(updates), id];

    await this.db.runAsync(`UPDATE menu_items SET ${setClause} WHERE id = ?`, values);

    return this.getMenuItemById(id);
  }

  /**
   * Supprime un article de menu
   */
  async deleteMenuItem(id) {
    await this.db.runAsync('DELETE FROM menu_items WHERE id = ?', [id]);
  }

  // ==================== CATÉGORIES ====================

  /**
   * Récupère toutes les catégories
   */
  async getAllCategories() {
    try {
      // Retourner le cache si valide
      if (this.isCacheValid() && this._categoriesCache) {
        console.log('📋 getAllCategories - Depuis cache (' + this._categoriesCache.length + ' items)');
        return this._categoriesCache;
      }

      // En mode cloud, utiliser l'API
      if (this.isCloudMode()) {
        console.log('📋 getAllCategories - Mode cloud (fetch)');
        const response = await fetchFromServer('/api/categories');
        const data = await response.json();
        if (data.success) {
          const cats = data.data || [];
          this._categoriesCache = cats;
          return cats;
        }
        return this._categoriesCache || [];
      }

      const cats = await this.db.getAllAsync('SELECT * FROM categories ORDER BY sort_order, name');
      this._categoriesCache = cats || [];
      return cats || [];
    } catch (error) {
      console.error('❌ Erreur getAllCategories:', error.message);
      return this._categoriesCache || [];
    }
  }

  // ==================== TABLES ====================

  /**
   * Récupère toutes les tables
   */
  async getAllTables() {
    try {
      // En mode cloud, utiliser l'API
      if (this.isCloudMode()) {
        console.log('📋 getAllTables - Mode cloud');
        const response = await fetchFromServer('/api/tables');
        const data = await response.json();
        if (data.success) {
          return data.data || [];
        }
        return [];
      }

      return await this.db.getAllAsync('SELECT * FROM tables ORDER BY table_name');
    } catch (error) {
      console.error('❌ Erreur getAllTables:', error.message);
      return [];
    }
  }

  /**
   * Récupère une table par ID
   */
  async getTableById(id) {
    return await this.db.getFirstAsync('SELECT * FROM tables WHERE id = ?', [id]);
  }

  /**
   * Récupère une table par nom
   */
  async getTableByName(tableName) {
    return await this.db.getFirstAsync('SELECT * FROM tables WHERE table_name = ?', [tableName]);
  }

  /**
   * Met à jour le statut d'une table
   */
  async updateTableStatus(tableIdOrName, status) {
    const occupiedSince = status === 'occupied' ? Date.now() : null;

    // Essayer par ID d'abord, puis par nom
    let table = await this.getTableById(tableIdOrName);
    if (!table) {
      table = await this.getTableByName(tableIdOrName);
    }

    if (table) {
      await this.db.runAsync(
        'UPDATE tables SET status = ?, last_updated = ?, occupied_since = ? WHERE id = ?',
        [status, Date.now(), occupiedSince, table.id]
      );
      return this.getTableById(table.id);
    }
    return null;
  }

  /**
   * Crée ou met à jour une table (utilisé pour la synchronisation)
   */
  async upsertTable(table) {
    await this.db.runAsync(
      'INSERT OR REPLACE INTO tables (id, table_name, zone_id, status, capacity, last_updated, occupied_since) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [table.id, table.table_name, table.zone_id || null, table.status || 'free', table.capacity || 4, Date.now(), table.occupied_since || null]
    );
    return this.getTableById(table.id);
  }

  /**
   * Réinitialise toutes les tables au statut "libre"
   */
  async resetAllTables() {
    await this.db.runAsync(
      'UPDATE tables SET status = ?, occupied_since = NULL, last_updated = ?',
      ['free', Date.now()]
    );

    return this.getAllTables();
  }

  // ==================== SESSIONS DE FACTURATION (ADDITIONS) ====================

  /**
   * Récupère une session par ID avec ses commandes
   */
  async getBillSessionById(sessionId) {
    const session = await this.db.getFirstAsync('SELECT * FROM bill_sessions WHERE id = ?', [sessionId]);
    if (!session) return null;

    const orders = await this.db.getAllAsync(
      'SELECT * FROM orders WHERE bill_session_id = ? ORDER BY created_at ASC',
      [sessionId]
    );

    const ordersWithItems = await Promise.all(
      orders.map(async (order) => {
        const items = await this.db.getAllAsync('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
        return { ...order, items };
      })
    );

    return { ...session, orders: ordersWithItems };
  }

  /**
   * Récupère la session ouverte pour une table
   */
  async getOpenBillSessionByTable(tableName) {
    const session = await this.db.getFirstAsync(
      `SELECT * FROM bill_sessions
       WHERE table_name = ? AND status = 'open'
       ORDER BY created_at DESC
       LIMIT 1`,
      [tableName]
    );

    if (!session) return null;

    return this.getBillSessionById(session.id);
  }

  /**
   * Récupère toutes les sessions ouvertes
   */
  async getAllOpenBillSessions() {
    const sessions = await this.db.getAllAsync(
      `SELECT * FROM bill_sessions WHERE status = 'open' ORDER BY created_at ASC`
    );

    return Promise.all(
      sessions.map(session => this.getBillSessionById(session.id))
    );
  }

  /**
   * Crée ou met à jour une session (pour la synchronisation)
   */
  async upsertBillSession(session) {
    const existing = await this.db.getFirstAsync('SELECT * FROM bill_sessions WHERE id = ?', [session.id]);

    if (existing) {
      await this.db.runAsync(
        `UPDATE bill_sessions SET
          table_name = ?, status = ?, total_amount = ?, paid_amount = ?,
          server_name = ?, customers_count = ?, notes = ?,
          updated_at = ?, closed_at = ?, paid_at = ?
         WHERE id = ?`,
        [
          session.table_name,
          session.status || 'open',
          session.total_amount || 0,
          session.paid_amount || 0,
          session.server_name || null,
          session.customers_count || 1,
          session.notes || null,
          Date.now(),
          session.closed_at || null,
          session.paid_at || null,
          session.id
        ]
      );
    } else {
      await this.db.runAsync(
        `INSERT INTO bill_sessions (id, table_name, status, total_amount, paid_amount, server_name, customers_count, notes, created_at, updated_at, closed_at, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          session.id,
          session.table_name,
          session.status || 'open',
          session.total_amount || 0,
          session.paid_amount || 0,
          session.server_name || null,
          session.customers_count || 1,
          session.notes || null,
          session.created_at || Date.now(),
          Date.now(),
          session.closed_at || null,
          session.paid_at || null
        ]
      );
    }

    return this.getBillSessionById(session.id);
  }

  /**
   * Supprime une session
   */
  async deleteBillSession(sessionId) {
    await this.db.runAsync('DELETE FROM bill_sessions WHERE id = ?', [sessionId]);
  }

  // ==================== MÉTHODES GÉNÉRIQUES POUR SYNC ====================

  /**
   * Mapping des entités vers les tables
   */
  getTableName(entity) {
    const mapping = {
      'users': 'users',
      'menu': 'menu_items',
      'menu_items': 'menu_items',
      'categories': 'categories',
      'tables': 'tables',
      'zones': 'zones',
      'orders': 'orders',
      'order_items': 'order_items',
      'bill_sessions': 'bill_sessions',
      'payments': 'payments',
      'expenses': 'expenses',
      'expense_categories': 'expense_categories',
      'reservations': 'reservations',
      'ingredients': 'ingredients',
      'stock': 'ingredients',
    };
    return mapping[entity] || entity;
  }

  /**
   * Récupère un item par son cloud_id (ou id si pas de cloud_id)
   */
  async getByCloudId(entity, cloudId) {
    try {
      // En mode cloud, pas de base locale donc pas de conflit possible
      if (this.isCloudMode()) {
        return null;
      }

      const tableName = this.getTableName(entity);

      // Vérifier si la table existe
      const tableExists = await this.db.getFirstAsync(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
        [tableName]
      );

      if (!tableExists) {
        return null;
      }

      // Vérifier si la colonne cloud_id existe
      const columns = await this.db.getAllAsync(`PRAGMA table_info(${tableName})`);
      const hasCloudId = columns.some(col => col.name === 'cloud_id');

      if (hasCloudId) {
        return await this.db.getFirstAsync(
          `SELECT * FROM ${tableName} WHERE cloud_id = ?`,
          [cloudId]
        );
      } else {
        // Utiliser l'id directement
        return await this.db.getFirstAsync(
          `SELECT * FROM ${tableName} WHERE id = ?`,
          [cloudId]
        );
      }
    } catch (error) {
      console.error(`[DatabaseService] Erreur getByCloudId(${entity}, ${cloudId}):`, error.message);
      return null;
    }
  }

  /**
   * Insère ou met à jour un item générique
   */
  async upsert(entity, data) {
    try {
      // En mode cloud, pas besoin de sauvegarder localement
      if (this.isCloudMode()) {
        console.log(`[DatabaseService] Mode cloud - upsert ignoré pour ${entity}`);
        return data;
      }

      const tableName = this.getTableName(entity);

      // Vérifier si la table existe
      const tableExists = await this.db.getFirstAsync(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
        [tableName]
      );

      if (!tableExists) {
        console.warn(`[DatabaseService] Table ${tableName} n'existe pas, upsert ignoré`);
        return data;
      }

      // Obtenir les colonnes de la table
      const columns = await this.db.getAllAsync(`PRAGMA table_info(${tableName})`);
      const columnNames = columns.map(col => col.name);

      // Filtrer les données pour ne garder que les colonnes existantes
      const filteredData = {};
      for (const key of Object.keys(data)) {
        if (columnNames.includes(key)) {
          filteredData[key] = data[key];
        }
      }

      // S'assurer qu'on a un id
      if (!filteredData.id && data.cloud_id) {
        filteredData.id = data.cloud_id;
      }

      if (!filteredData.id) {
        console.warn(`[DatabaseService] Pas d'id pour upsert dans ${tableName}`);
        return data;
      }

      // Construire la requête INSERT OR REPLACE
      const keys = Object.keys(filteredData);
      const placeholders = keys.map(() => '?').join(', ');
      const values = keys.map(k => filteredData[k]);

      await this.db.runAsync(
        `INSERT OR REPLACE INTO ${tableName} (${keys.join(', ')}) VALUES (${placeholders})`,
        values
      );

      return filteredData;
    } catch (error) {
      console.error(`[DatabaseService] Erreur upsert(${entity}):`, error.message);
      return data;
    }
  }

  /**
   * Supprime un item par son cloud_id
   */
  async deleteByCloudId(entity, cloudId) {
    try {
      // En mode cloud, pas de base locale
      if (this.isCloudMode()) {
        return true;
      }

      const tableName = this.getTableName(entity);

      // Vérifier si la table existe
      const tableExists = await this.db.getFirstAsync(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
        [tableName]
      );

      if (!tableExists) {
        return true;
      }

      // Vérifier si la colonne cloud_id existe
      const columns = await this.db.getAllAsync(`PRAGMA table_info(${tableName})`);
      const hasCloudId = columns.some(col => col.name === 'cloud_id');

      if (hasCloudId) {
        await this.db.runAsync(
          `DELETE FROM ${tableName} WHERE cloud_id = ?`,
          [cloudId]
        );
      } else {
        await this.db.runAsync(
          `DELETE FROM ${tableName} WHERE id = ?`,
          [cloudId]
        );
      }

      return true;
    } catch (error) {
      console.error(`[DatabaseService] Erreur deleteByCloudId(${entity}, ${cloudId}):`, error.message);
      return false;
    }
  }

  // ==================== SYNCHRONISATION ====================

  /**
   * Ajoute une action à la file de synchronisation
   */
  async addToSyncQueue(actionType, payload) {
    await this.db.runAsync(
      'INSERT INTO sync_queue (action_type, payload, created_at) VALUES (?, ?, ?)',
      [actionType, JSON.stringify(payload), Date.now()]
    );
  }

  /**
   * Récupère la file de synchronisation
   */
  async getSyncQueue() {
    return await this.db.getAllAsync('SELECT * FROM sync_queue ORDER BY created_at ASC');
  }

  /**
   * Supprime un élément de la file de synchronisation
   */
  async removeFromSyncQueue(id) {
    await this.db.runAsync('DELETE FROM sync_queue WHERE id = ?', [id]);
  }

  /**
   * Vide la file de synchronisation
   */
  async clearSyncQueue() {
    await this.db.runAsync('DELETE FROM sync_queue');
  }

  /**
   * Synchronise les données depuis le serveur avec résolution de conflits
   */
  async syncFromServer(data) {
    const syncResult = {
      success: true,
      conflicts: [],
      synced: {
        menuItems: 0,
        categories: 0,
        tables: 0,
        zones: 0,
        billSessions: 0,
        orders: 0
      }
    };

    try {
      console.log('📦 syncFromServer - données reçues:', {
        menuItems: data.menuItems?.length || 0,
        categories: data.categories?.length || 0,
        tables: data.tables?.length || 0,
        zones: data.zones?.length || 0,
      });

      // Synchroniser les articles du menu (INSERT OR REPLACE pour éviter les conflits)
      if (data.menuItems) {
        for (const item of data.menuItems) {
          try {
            await this.createMenuItem(item);
            syncResult.synced.menuItems++;
          } catch (itemError) {
            console.error('❌ Erreur insertion menu item:', item.name, itemError.message);
          }
        }
        console.log('✅ Menu synchronisé:', syncResult.synced.menuItems, 'items');
      } else {
        console.warn('⚠️ Pas de menuItems dans les données de sync');
      }

      // Synchroniser les catégories (remplacement complet - données de référence)
      if (data.categories) {
        for (const cat of data.categories) {
          await this.db.runAsync(
            'INSERT OR REPLACE INTO categories (id, name, sort_order, icon) VALUES (?, ?, ?, ?)',
            [cat.id, cat.name, cat.sort_order || 0, cat.icon || null]
          );
          syncResult.synced.categories++;
        }
      }

      // Synchroniser les tables (remplacement complet - données de référence)
      if (data.tables) {
        for (const table of data.tables) {
          await this.upsertTable(table);
          syncResult.synced.tables++;
        }
      }

      // Synchroniser les zones (remplacement complet - données de référence)
      if (data.zones) {
        for (const zone of data.zones) {
          await this.db.runAsync(
            'INSERT OR REPLACE INTO zones (id, name, description, color, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)',
            [zone.id, zone.name, zone.description || null, zone.color || '#3498db', zone.sort_order || 0, zone.is_active !== 0 ? 1 : 0]
          );
          syncResult.synced.zones++;
        }
      }

      // Synchroniser les sessions de facturation avec résolution de conflits
      if (data.billSessions) {
        // Supprimer les sessions fermées/payées localement
        await this.db.runAsync("DELETE FROM bill_sessions WHERE status != 'open'");

        for (const remoteSession of data.billSessions) {
          const localSession = await this.db.getFirstAsync(
            'SELECT * FROM bill_sessions WHERE id = ?',
            [remoteSession.id]
          );

          const resolution = resolveConflict(localSession, remoteSession);

          if (resolution.hasConflict) {
            syncResult.conflicts.push({
              type: 'bill_session',
              id: remoteSession.id,
              resolution: resolution
            });
            this.conflictLog.push(resolution);
          }

          await this.upsertBillSession(resolution.merged);
          syncResult.synced.billSessions++;
        }
      }

      // Synchroniser les commandes actives avec résolution de conflits
      if (data.orders) {
        for (const remoteOrder of data.orders) {
          const localOrder = await this.getOrderById(remoteOrder.id);

          // Si la commande locale n'est pas synchronisée, résoudre le conflit
          if (localOrder && localOrder.synced === 0) {
            const resolution = resolveConflict(localOrder, remoteOrder);

            if (resolution.hasConflict) {
              syncResult.conflicts.push({
                type: 'order',
                id: remoteOrder.id,
                resolution: resolution
              });
              this.conflictLog.push(resolution);
            }

            // Si la version locale gagne, ne pas écraser
            if (resolution.winner === 'local') {
              continue;
            }
          }

          // Supprimer l'ancienne version si elle existe
          if (localOrder) {
            await this.db.runAsync('DELETE FROM order_items WHERE order_id = ?', [remoteOrder.id]);
            await this.db.runAsync('DELETE FROM orders WHERE id = ?', [remoteOrder.id]);
          }

          // Créer la nouvelle version
          await this.createOrder({ ...remoteOrder, synced: 1 });
          syncResult.synced.orders++;
        }
      }

      console.log('✅ Synchronisation terminée:', syncResult.synced);

      if (syncResult.conflicts.length > 0) {
        console.warn(`⚠️ ${syncResult.conflicts.length} conflits résolus`);
      }

      return syncResult;
    } catch (error) {
      console.error('❌ Erreur lors de la synchronisation:', error);
      syncResult.success = false;
      syncResult.error = error.message;
      throw error;
    }
  }

  /**
   * Récupère l'historique des conflits (pour debug)
   */
  getConflictLog() {
    return this.conflictLog;
  }

  /**
   * Vide l'historique des conflits
   */
  clearConflictLog() {
    this.conflictLog = [];
  }

  /**
   * Récupère les items de la file de sync prêts à être envoyés
   */
  async getReadySyncItems() {
    const queue = await this.getSyncQueue();
    return this.syncQueueManager.getReadyItems(queue);
  }

  /**
   * Marque un item de sync comme échoué (pour retry)
   */
  async markSyncItemFailed(itemId) {
    const item = await this.db.getFirstAsync('SELECT * FROM sync_queue WHERE id = ?', [itemId]);
    if (item && this.syncQueueManager.shouldRetry(item)) {
      const updated = this.syncQueueManager.prepareForRetry(item);
      await this.db.runAsync(
        'UPDATE sync_queue SET retries = ?, last_retry_at = ? WHERE id = ?',
        [updated.retries, updated.last_retry_at, itemId]
      );
      return true;
    }
    // Trop de retries, supprimer de la queue
    await this.removeFromSyncQueue(itemId);
    return false;
  }

  /**
   * Ferme la connexion à la base de données
   */
  async close() {
    if (this.db) {
      await this.db.closeAsync();
      this.initialized = false;
    }
  }
}

// Export singleton
export default new DatabaseService();
