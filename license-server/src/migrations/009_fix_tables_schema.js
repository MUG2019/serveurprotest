/**
 * Migration: Corriger les schémas de toutes les tables restaurant_*
 * - restaurant_tables: ajouter table_number, name, position_x, position_y, created_at
 * - restaurant_categories: ajouter created_at
 */

module.exports = {
  name: '009_fix_tables_schema',

  up: (db) => {
    console.log('[Migration] Correction des schémas des tables restaurant_*...');

    // Helper pour ajouter une colonne
    const addColumn = (table, column, type, defaultValue = null) => {
      try {
        const defaultClause = defaultValue !== null ? ` DEFAULT ${defaultValue}` : '';
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}${defaultClause}`);
        console.log(`[Migration] ${table}.${column} ajoutée`);
        return true;
      } catch (e) {
        if (e.message.includes('duplicate column')) {
          console.log(`[Migration] ${table}.${column} existe déjà`);
        } else {
          console.log(`[Migration] Erreur ${table}.${column}:`, e.message);
        }
        return false;
      }
    };

    // ============================================
    // restaurant_tables
    // ============================================
    console.log('[Migration] --- restaurant_tables ---');

    addColumn('restaurant_tables', 'table_number', 'INTEGER', 1);
    addColumn('restaurant_tables', 'name', 'TEXT');
    addColumn('restaurant_tables', 'position_x', 'REAL', 0);
    addColumn('restaurant_tables', 'position_y', 'REAL', 0);
    addColumn('restaurant_tables', 'created_at', 'INTEGER');

    // Copier table_name vers name pour les entrées existantes
    try {
      db.exec(`UPDATE restaurant_tables SET name = table_name WHERE name IS NULL`);
      console.log('[Migration] Copié table_name vers name');
    } catch (e) {
      console.log('[Migration] Erreur copie table_name:', e.message);
    }

    // ============================================
    // restaurant_categories
    // ============================================
    console.log('[Migration] --- restaurant_categories ---');

    addColumn('restaurant_categories', 'created_at', 'INTEGER');
    addColumn('restaurant_categories', 'updated_at', 'INTEGER');
    addColumn('restaurant_categories', 'is_active', 'INTEGER', 1);
    addColumn('restaurant_categories', 'description', 'TEXT');

    // ============================================
    // restaurant_zones
    // ============================================
    console.log('[Migration] --- restaurant_zones ---');

    addColumn('restaurant_zones', 'updated_at', 'INTEGER');

    // ============================================
    // restaurant_menu_items
    // ============================================
    console.log('[Migration] --- restaurant_menu_items ---');

    addColumn('restaurant_menu_items', 'is_active', 'INTEGER', 1);
    addColumn('restaurant_menu_items', 'category_id', 'TEXT');
    addColumn('restaurant_menu_items', 'preparation_time', 'INTEGER');
    addColumn('restaurant_menu_items', 'allergens', 'TEXT');

    // ============================================
    // restaurant_orders
    // ============================================
    console.log('[Migration] --- restaurant_orders ---');

    addColumn('restaurant_orders', 'discount_amount', 'REAL', 0);
    addColumn('restaurant_orders', 'tax_amount', 'REAL', 0);
    addColumn('restaurant_orders', 'subtotal', 'REAL');
    addColumn('restaurant_orders', 'payment_status', 'TEXT', "'unpaid'");

    // ============================================
    // restaurant_order_items
    // ============================================
    console.log('[Migration] --- restaurant_order_items ---');

    addColumn('restaurant_order_items', 'status', 'TEXT', "'pending'");
    addColumn('restaurant_order_items', 'updated_at', 'INTEGER');
    addColumn('restaurant_order_items', 'sent_to_kitchen', 'INTEGER', 0);

    console.log('[Migration] Tous les schémas corrigés avec succès');
    return true;
  },

  down: (db) => {
    console.log('[Migration] Rollback - colonnes ne peuvent pas être supprimées en SQLite');
    return true;
  },
};
