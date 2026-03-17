/**
 * Migration: Corriger la table payments
 * - Permettre license_id NULL (système sans licences maintenant)
 */

module.exports = {
  name: '006_fix_payments_table',

  up: (db) => {
    console.log('[Migration] Correction de la table payments...');

    try {
      // SQLite ne supporte pas ALTER COLUMN, il faut recréer la table

      // 1. Sauvegarder les données existantes
      let existingPayments = [];
      try {
        existingPayments = db.prepare('SELECT * FROM payments').all();
        console.log(`[Migration] ${existingPayments.length} paiements existants sauvegardés`);
      } catch (e) {
        console.log('[Migration] Pas de paiements existants ou table inexistante');
      }

      // 2. Supprimer l'ancienne table
      db.exec('DROP TABLE IF EXISTS payments');

      // 3. Créer la nouvelle table avec license_id nullable
      db.exec(`
        CREATE TABLE payments (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL,
          license_id TEXT,
          amount REAL NOT NULL,
          currency TEXT DEFAULT 'EUR',
          payment_method TEXT,
          payment_reference TEXT,
          status TEXT CHECK(status IN ('pending', 'completed', 'failed', 'refunded')) DEFAULT 'pending',
          notes TEXT,
          created_at INTEGER NOT NULL,
          completed_at INTEGER,
          FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_payments_restaurant ON payments(restaurant_id);
        CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
        CREATE INDEX IF NOT EXISTS idx_payments_created ON payments(created_at);
      `);

      console.log('[Migration] Table payments recréée avec license_id nullable');

      // 4. Restaurer les données
      if (existingPayments.length > 0) {
        const insertPayment = db.prepare(`
          INSERT INTO payments (id, restaurant_id, license_id, amount, currency, payment_method, payment_reference, status, notes, created_at, completed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const payment of existingPayments) {
          try {
            insertPayment.run(
              payment.id,
              payment.restaurant_id,
              payment.license_id || null,
              payment.amount,
              payment.currency || 'EUR',
              payment.payment_method,
              payment.payment_reference,
              payment.status || 'pending',
              payment.notes,
              payment.created_at,
              payment.completed_at
            );
          } catch (e) {
            console.log('[Migration] Erreur restauration paiement:', e.message);
          }
        }
        console.log('[Migration] Paiements restaurés');
      }

      console.log('[Migration] Correction payments terminée avec succès');
      return true;
    } catch (error) {
      console.error('[Migration] Erreur:', error.message);
      throw error;
    }
  },

  down: (db) => {
    console.log('[Migration] Rollback - pas de changement (license_id reste nullable)');
    return true;
  },
};
