/**
 * Migration: Peupler les mouvements de stock depuis les achats existants
 * - Crée des mouvements 'in' pour chaque article d'achat validé
 * - Évite les doublons si les mouvements existent déjà
 */

const { v4: uuidv4 } = require('uuid');

module.exports = {
  name: '005_populate_stock_movements',

  up: (db) => {
    console.log('[Migration] Peuplement des mouvements de stock depuis les achats existants...');

    // Créer la table restaurant_stock_movements si elle n'existe pas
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
          PRIMARY KEY (id, restaurant_id)
        );
        CREATE INDEX IF NOT EXISTS idx_restaurant_stock_movements_rid ON restaurant_stock_movements(restaurant_id);
        CREATE INDEX IF NOT EXISTS idx_restaurant_stock_movements_ingredient ON restaurant_stock_movements(ingredient_id);
        CREATE INDEX IF NOT EXISTS idx_restaurant_stock_movements_type ON restaurant_stock_movements(type);
      `);
    } catch (e) {
      // Table existe déjà
    }

    // Créer la table restaurant_stock_purchase_items si elle n'existe pas
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS restaurant_stock_purchase_items (
          id TEXT NOT NULL,
          restaurant_id TEXT NOT NULL,
          purchase_id TEXT NOT NULL,
          ingredient_id TEXT,
          ingredient_name TEXT,
          quantity REAL NOT NULL,
          unit TEXT,
          unit_price REAL DEFAULT 0,
          total_price REAL DEFAULT 0,
          batch_number TEXT,
          expiry_date TEXT,
          created_at INTEGER,
          PRIMARY KEY (id, restaurant_id)
        );
      `);
    } catch (e) {
      // Table existe déjà
    }

    let movementsCreated = 0;

    // 1. Créer des mouvements depuis les articles d'achat (stock purchases)
    try {
      const purchaseItems = db.prepare(`
        SELECT pi.*, p.restaurant_id, p.reference as purchase_reference, p.created_at as purchase_date, p.created_by
        FROM restaurant_stock_purchase_items pi
        JOIN restaurant_stock_purchases p ON pi.purchase_id = p.id AND pi.restaurant_id = p.restaurant_id
        WHERE pi.ingredient_id IS NOT NULL
      `).all();

      console.log(`[Migration] ${purchaseItems.length} articles d'achat trouvés`);

      const insertMovement = db.prepare(`
        INSERT OR IGNORE INTO restaurant_stock_movements
        (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at, created_by)
        VALUES (?, ?, ?, 'in', ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of purchaseItems) {
        // Vérifier si un mouvement existe déjà pour cet achat
        const existingMovement = db.prepare(`
          SELECT id FROM restaurant_stock_movements
          WHERE restaurant_id = ? AND ingredient_id = ? AND reference = ? AND type = 'in'
        `).get(item.restaurant_id, item.ingredient_id, item.purchase_id);

        if (!existingMovement) {
          const movementId = uuidv4();
          insertMovement.run(
            movementId,
            item.restaurant_id,
            item.ingredient_id,
            item.quantity || 0,
            item.unit_price || 0,
            item.total_price || (item.quantity * item.unit_price) || 0,
            item.purchase_id,
            `Entrée stock - ${item.purchase_reference || item.ingredient_name || ''}`,
            item.purchase_date || Date.now(),
            item.created_by || 'migration'
          );
          movementsCreated++;
        }
      }
    } catch (e) {
      console.log('[Migration] Erreur traitement achats:', e.message);
    }

    // 2. Créer des mouvements depuis les sorties de stock (stock outputs)
    try {
      const outputItems = db.prepare(`
        SELECT oi.*, o.restaurant_id, o.reference as output_reference, o.created_at as output_date, o.created_by, o.reason
        FROM restaurant_stock_output_items oi
        JOIN restaurant_stock_outputs o ON oi.output_id = o.id AND oi.restaurant_id = o.restaurant_id
        WHERE oi.ingredient_id IS NOT NULL
      `).all();

      console.log(`[Migration] ${outputItems.length} articles de sortie trouvés`);

      const insertMovement = db.prepare(`
        INSERT OR IGNORE INTO restaurant_stock_movements
        (id, restaurant_id, ingredient_id, type, quantity, cost_per_unit, total_cost, reference, notes, created_at, created_by)
        VALUES (?, ?, ?, 'out', ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of outputItems) {
        // Vérifier si un mouvement existe déjà pour cette sortie
        const existingMovement = db.prepare(`
          SELECT id FROM restaurant_stock_movements
          WHERE restaurant_id = ? AND ingredient_id = ? AND reference = ? AND type = 'out'
        `).get(item.restaurant_id, item.ingredient_id, item.output_id);

        if (!existingMovement) {
          const movementId = uuidv4();
          insertMovement.run(
            movementId,
            item.restaurant_id,
            item.ingredient_id,
            item.quantity || 0,
            item.unit_cost || 0,
            item.total_cost || 0,
            item.output_id,
            item.reason || `Sortie stock - ${item.output_reference || ''}`,
            item.output_date || Date.now(),
            item.created_by || 'migration'
          );
          movementsCreated++;
        }
      }
    } catch (e) {
      console.log('[Migration] Erreur traitement sorties:', e.message);
    }

    // 3. Créer des mouvements depuis les ajustements d'inventaire (si table existe)
    try {
      const adjustments = db.prepare(`
        SELECT * FROM restaurant_stock_adjustments
        WHERE ingredient_id IS NOT NULL
      `).all();

      console.log(`[Migration] ${adjustments.length} ajustements trouvés`);

      const insertMovement = db.prepare(`
        INSERT OR IGNORE INTO restaurant_stock_movements
        (id, restaurant_id, ingredient_id, type, quantity, reason, notes, created_at, created_by)
        VALUES (?, ?, ?, 'adjustment', ?, ?, ?, ?, ?)
      `);

      for (const adj of adjustments) {
        // Vérifier si un mouvement existe déjà pour cet ajustement
        const existingMovement = db.prepare(`
          SELECT id FROM restaurant_stock_movements
          WHERE restaurant_id = ? AND ingredient_id = ? AND reference = ? AND type = 'adjustment'
        `).get(adj.restaurant_id, adj.ingredient_id, adj.id);

        if (!existingMovement) {
          const movementId = uuidv4();
          insertMovement.run(
            movementId,
            adj.restaurant_id,
            adj.ingredient_id,
            adj.quantity_diff || adj.new_quantity || 0,
            adj.reason || 'Ajustement inventaire',
            adj.notes || '',
            adj.created_at || Date.now(),
            adj.created_by || 'migration'
          );
          movementsCreated++;
        }
      }
    } catch (e) {
      // Table n'existe pas, ignorer
    }

    console.log(`[Migration] ${movementsCreated} mouvements de stock créés`);
    console.log('[Migration] Peuplement des mouvements terminé');
    return true;
  },

  down: (db) => {
    console.log('[Migration] Rollback - suppression des mouvements créés par migration...');
    // On ne supprime pas les mouvements car ils sont valides
    // On pourrait ajouter une colonne 'migrated' pour les identifier
    console.log('[Migration] Note: les mouvements créés par migration sont conservés');
    return true;
  },
};
