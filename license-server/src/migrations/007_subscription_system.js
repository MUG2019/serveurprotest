/**
 * Migration: Système d'abonnement pour les restaurants
 * - Ajouter subscription_type, subscription_start, subscription_end à payments
 * - Ajouter subscription_status à restaurants (calculé)
 */

module.exports = {
  name: '007_subscription_system',

  up: (db) => {
    console.log('[Migration] Mise en place du système d\'abonnement...');

    // 1. Ajouter les colonnes d'abonnement à la table payments
    const columnsToAdd = [
      { name: 'subscription_type', def: "TEXT CHECK(subscription_type IN ('monthly', 'semi_annual', 'annual')) DEFAULT 'monthly'" },
      { name: 'subscription_start', def: 'INTEGER' },
      { name: 'subscription_end', def: 'INTEGER' },
    ];

    for (const col of columnsToAdd) {
      try {
        db.exec(`ALTER TABLE payments ADD COLUMN ${col.name} ${col.def}`);
        console.log(`[Migration] Colonne ${col.name} ajoutée à payments`);
      } catch (e) {
        console.log(`[Migration] Colonne ${col.name} existe déjà ou erreur:`, e.message);
      }
    }

    // 2. Mettre à jour les paiements existants avec des dates d'abonnement
    try {
      // Pour les paiements existants sans dates, on assume 1 an à partir de la date de création
      db.exec(`
        UPDATE payments
        SET
          subscription_type = 'annual',
          subscription_start = created_at,
          subscription_end = created_at + (365 * 24 * 60 * 60 * 1000)
        WHERE subscription_start IS NULL AND status = 'completed'
      `);
      console.log('[Migration] Paiements existants mis à jour avec abonnement annuel par défaut');
    } catch (e) {
      console.log('[Migration] Erreur mise à jour paiements existants:', e.message);
    }

    // 3. Créer une vue pour faciliter le calcul du statut d'abonnement des restaurants
    try {
      db.exec(`DROP VIEW IF EXISTS v_restaurant_subscription_status`);
      db.exec(`
        CREATE VIEW v_restaurant_subscription_status AS
        SELECT
          r.id as restaurant_id,
          r.name as restaurant_name,
          r.is_active,
          p.id as last_payment_id,
          p.subscription_type,
          p.subscription_start,
          p.subscription_end,
          p.amount as last_payment_amount,
          p.currency as last_payment_currency,
          CASE
            WHEN p.subscription_end IS NULL THEN 'never_paid'
            WHEN p.subscription_end < (strftime('%s', 'now') * 1000) THEN 'expired'
            WHEN p.subscription_end < ((strftime('%s', 'now') + 7 * 24 * 60 * 60) * 1000) THEN 'expiring_soon'
            ELSE 'active'
          END as subscription_status,
          CASE
            WHEN p.subscription_end IS NOT NULL THEN
              CAST((p.subscription_end - (strftime('%s', 'now') * 1000)) / (24 * 60 * 60 * 1000) AS INTEGER)
            ELSE NULL
          END as days_remaining
        FROM restaurants r
        LEFT JOIN (
          SELECT p1.*
          FROM payments p1
          INNER JOIN (
            SELECT restaurant_id, MAX(subscription_end) as max_end
            FROM payments
            WHERE status = 'completed'
            GROUP BY restaurant_id
          ) p2 ON p1.restaurant_id = p2.restaurant_id AND p1.subscription_end = p2.max_end
          WHERE p1.status = 'completed'
        ) p ON r.id = p.restaurant_id
      `);
      console.log('[Migration] Vue v_restaurant_subscription_status créée');
    } catch (e) {
      console.log('[Migration] Erreur création vue:', e.message);
    }

    // 4. Créer un index pour optimiser les requêtes sur les abonnements
    try {
      db.exec(`CREATE INDEX IF NOT EXISTS idx_payments_subscription_end ON payments(subscription_end)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_payments_restaurant_status ON payments(restaurant_id, status, subscription_end)`);
      console.log('[Migration] Index créés pour les abonnements');
    } catch (e) {
      console.log('[Migration] Erreur création index:', e.message);
    }

    console.log('[Migration] Système d\'abonnement mis en place avec succès');
    return true;
  },

  down: (db) => {
    console.log('[Migration] Rollback système d\'abonnement...');

    try {
      db.exec(`DROP VIEW IF EXISTS v_restaurant_subscription_status`);
      db.exec(`DROP INDEX IF EXISTS idx_payments_subscription_end`);
      db.exec(`DROP INDEX IF EXISTS idx_payments_restaurant_status`);
    } catch (e) {
      console.log('[Migration] Erreur rollback:', e.message);
    }

    console.log('[Migration] Rollback terminé (colonnes conservées)');
    return true;
  },
};
