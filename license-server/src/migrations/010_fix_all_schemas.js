/**
 * Migration: Corriger TOUS les schémas manquants pour compatibilité mobile
 * Cette migration ajoute toutes les colonnes manquantes pour:
 * - restaurant_tables
 * - restaurant_expense_categories
 * - restaurant_expenses
 * - restaurant_categories
 * - restaurant_zones
 */

module.exports = {
  name: '010_fix_all_schemas',

  up: (db) => {
    console.log('[Migration 010] Correction complète des schémas...');

    // Helper pour ajouter une colonne de façon sécurisée
    const addColumn = (table, column, type, defaultValue = null) => {
      try {
        const defaultClause = defaultValue !== null ? ` DEFAULT ${defaultValue}` : '';
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}${defaultClause}`);
        console.log(`[Migration 010] ✓ ${table}.${column} ajoutée`);
        return true;
      } catch (e) {
        if (e.message.includes('duplicate column')) {
          console.log(`[Migration 010] - ${table}.${column} existe déjà`);
        } else {
          console.log(`[Migration 010] ✗ ${table}.${column}: ${e.message}`);
        }
        return false;
      }
    };

    // ============================================
    // restaurant_tables - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_tables ===');
    addColumn('restaurant_tables', 'name', 'TEXT');
    addColumn('restaurant_tables', 'table_number', 'INTEGER', 1);
    addColumn('restaurant_tables', 'position_x', 'REAL', 0);
    addColumn('restaurant_tables', 'position_y', 'REAL', 0);
    addColumn('restaurant_tables', 'created_at', 'INTEGER');

    // Copier table_name vers name si name est null
    try {
      db.exec(`UPDATE restaurant_tables SET name = table_name WHERE name IS NULL`);
      console.log('[Migration 010] ✓ Copié table_name vers name');
    } catch (e) {
      console.log('[Migration 010] - Copie table_name:', e.message);
    }

    // ============================================
    // restaurant_expense_categories - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_expense_categories ===');
    addColumn('restaurant_expense_categories', 'description', 'TEXT');
    addColumn('restaurant_expense_categories', 'color', 'TEXT', "'#6B7280'");
    addColumn('restaurant_expense_categories', 'updated_at', 'TEXT');

    // ============================================
    // restaurant_expenses - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_expenses ===');
    addColumn('restaurant_expenses', 'expense_date', 'INTEGER');
    addColumn('restaurant_expenses', 'payment_method', 'TEXT', "'cash'");

    // ============================================
    // restaurant_categories - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_categories ===');
    addColumn('restaurant_categories', 'created_at', 'INTEGER');
    addColumn('restaurant_categories', 'updated_at', 'INTEGER');
    addColumn('restaurant_categories', 'is_active', 'INTEGER', 1);
    addColumn('restaurant_categories', 'description', 'TEXT');

    // ============================================
    // restaurant_zones - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_zones ===');
    addColumn('restaurant_zones', 'updated_at', 'INTEGER');

    // ============================================
    // restaurant_menu_items - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_menu_items ===');
    addColumn('restaurant_menu_items', 'is_active', 'INTEGER', 1);
    addColumn('restaurant_menu_items', 'category_id', 'TEXT');
    addColumn('restaurant_menu_items', 'preparation_time', 'INTEGER');
    addColumn('restaurant_menu_items', 'allergens', 'TEXT');

    // ============================================
    // restaurant_orders - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_orders ===');
    addColumn('restaurant_orders', 'discount_amount', 'REAL', 0);
    addColumn('restaurant_orders', 'tax_amount', 'REAL', 0);
    addColumn('restaurant_orders', 'subtotal', 'REAL');
    addColumn('restaurant_orders', 'payment_status', 'TEXT', "'unpaid'");

    // ============================================
    // restaurant_order_items - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_order_items ===');
    addColumn('restaurant_order_items', 'status', 'TEXT', "'pending'");
    addColumn('restaurant_order_items', 'updated_at', 'INTEGER');
    addColumn('restaurant_order_items', 'sent_to_kitchen', 'INTEGER', 0);

    // ============================================
    // restaurant_users - colonnes manquantes
    // ============================================
    console.log('\n[Migration 010] === restaurant_users ===');
    addColumn('restaurant_users', 'pin_hash', 'TEXT');

    console.log('\n[Migration 010] ✓ Migration terminée avec succès');
    return true;
  },

  down: (db) => {
    console.log('[Migration 010] Rollback - Les colonnes SQLite ne peuvent pas être supprimées');
    return true;
  },
};
