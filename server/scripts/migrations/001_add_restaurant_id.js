/**
 * Migration: Ajout de restaurant_id pour le support multi-tenant
 *
 * Cette migration ajoute la colonne restaurant_id à toutes les tables
 * nécessaires pour supporter plusieurs restaurants sur une même instance.
 *
 * Usage: node scripts/migrations/001_add_restaurant_id.js
 */

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../database.sqlite');

// Tables qui nécessitent restaurant_id
const TABLES_TO_MIGRATE = [
  'orders',
  'order_items',
  'bill_sessions',
  'bill_session_payments',
  'order_payments',
  'menu_items',
  'categories',
  'tables',
  'zones',
  'users',
  'expenses',
  'expense_categories',
  'payment_methods',
  'stock_purchases',
  'stock_purchase_items',
  'stock_outputs',
  'stock_output_items',
  'suppliers',
  'reservations',
  'takeaway_orders',
  'connected_devices',
  'alerts',
  'audit_logs',
  'cash_movements',
  'tips'
];

function migrate() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     Migration: Ajout restaurant_id pour multi-tenant       ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`Base de données: ${DB_PATH}`);
  console.log('');

  const db = new Database(DB_PATH);

  // Activer les foreign keys
  db.pragma('foreign_keys = ON');

  // Obtenir l'ID du restaurant actuel (ou en créer un par défaut)
  let restaurantId = null;
  try {
    const config = db.prepare("SELECT value FROM config WHERE key = 'restaurant_id'").get();
    restaurantId = config ? config.value : 'default-restaurant';
  } catch (e) {
    restaurantId = 'default-restaurant';
  }

  console.log(`Restaurant ID actuel: ${restaurantId}`);
  console.log('');

  let migratedCount = 0;
  let skippedCount = 0;

  for (const tableName of TABLES_TO_MIGRATE) {
    try {
      // Vérifier si la table existe
      const tableExists = db.prepare(`
        SELECT name FROM sqlite_master
        WHERE type='table' AND name=?
      `).get(tableName);

      if (!tableExists) {
        console.log(`⏭️  Table ${tableName} n'existe pas, ignorée`);
        skippedCount++;
        continue;
      }

      // Vérifier si la colonne restaurant_id existe déjà
      const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
      const hasRestaurantId = columns.some(col => col.name === 'restaurant_id');

      if (hasRestaurantId) {
        console.log(`✓  Table ${tableName} a déjà restaurant_id`);
        skippedCount++;
        continue;
      }

      // Ajouter la colonne restaurant_id
      console.log(`➕ Ajout de restaurant_id à ${tableName}...`);

      db.exec(`ALTER TABLE ${tableName} ADD COLUMN restaurant_id TEXT`);

      // Mettre à jour les lignes existantes avec le restaurant_id actuel
      const updateResult = db.prepare(`
        UPDATE ${tableName} SET restaurant_id = ? WHERE restaurant_id IS NULL
      `).run(restaurantId);

      console.log(`   ✅ ${updateResult.changes} lignes mises à jour`);

      // Créer un index sur restaurant_id pour les performances
      try {
        db.exec(`CREATE INDEX IF NOT EXISTS idx_${tableName}_restaurant ON ${tableName}(restaurant_id)`);
        console.log(`   ✅ Index créé`);
      } catch (e) {
        // Index peut déjà exister
      }

      migratedCount++;
    } catch (error) {
      console.error(`❌ Erreur sur ${tableName}:`, error.message);
    }
  }

  // Créer des index composés pour les requêtes courantes
  console.log('');
  console.log('Création des index composés...');

  const compositeIndexes = [
    'CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status ON orders(restaurant_id, status)',
    'CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON orders(restaurant_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_bill_sessions_restaurant_status ON bill_sessions(restaurant_id, status)',
    'CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_category ON menu_items(restaurant_id, category)',
    'CREATE INDEX IF NOT EXISTS idx_reservations_restaurant_date ON reservations(restaurant_id, date)',
    'CREATE INDEX IF NOT EXISTS idx_audit_logs_restaurant_created ON audit_logs(restaurant_id, created_at)'
  ];

  for (const indexSql of compositeIndexes) {
    try {
      db.exec(indexSql);
      console.log(`✅ ${indexSql.split(' ')[5]}`);
    } catch (e) {
      // Index peut déjà exister
    }
  }

  db.close();

  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log(`║     Migration terminée: ${migratedCount} tables migrées, ${skippedCount} ignorées     `);
  console.log('╚════════════════════════════════════════════════════════════╝');
}

// Exécuter si appelé directement
if (require.main === module) {
  migrate();
}

module.exports = { migrate };
