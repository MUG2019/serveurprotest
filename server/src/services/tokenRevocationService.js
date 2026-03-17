/**
 * Service de révocation de tokens JWT persistant
 *
 * Utilise SQLite pour la persistance avec cache mémoire pour les performances.
 * Les tokens révoqués sont automatiquement nettoyés après expiration.
 */

class TokenRevocationService {
  constructor(db) {
    this.db = db;
    this.cache = new Map(); // Cache mémoire pour performances
    this.cacheMaxSize = 10000;
    this.initialized = false;

    this.init();
  }

  /**
   * Initialise la table de révocation si elle n'existe pas
   */
  init() {
    if (this.initialized) return;

    try {
      // Créer la table de tokens révoqués
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS revoked_tokens (
          jti TEXT PRIMARY KEY,
          user_id TEXT,
          username TEXT,
          revoked_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL,
          reason TEXT,
          revoked_by TEXT
        )
      `);

      // Index pour le nettoyage automatique
      this.db.exec(`
        CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires
        ON revoked_tokens(expires_at)
      `);

      // Charger les tokens récents en cache (dernières 24h)
      const recentTokens = this.db.prepare(`
        SELECT jti, expires_at FROM revoked_tokens
        WHERE expires_at > ?
        ORDER BY revoked_at DESC
        LIMIT ?
      `).all(Date.now(), this.cacheMaxSize);

      for (const token of recentTokens) {
        this.cache.set(token.jti, token.expires_at);
      }

      console.log(`✅ TokenRevocationService initialisé (${recentTokens.length} tokens en cache)`);
      this.initialized = true;

      // Nettoyer les tokens expirés toutes les heures
      this.startCleanupInterval();
    } catch (error) {
      console.error('Erreur initialisation TokenRevocationService:', error);
    }
  }

  /**
   * Révoque un token
   * @param {string} jti - Identifiant unique du token
   * @param {number} expiresAt - Timestamp d'expiration du token
   * @param {Object} options - Options supplémentaires
   */
  revokeToken(jti, expiresAt, options = {}) {
    if (!jti) return false;

    try {
      const now = Date.now();

      // Ne pas stocker les tokens déjà expirés
      if (expiresAt && expiresAt < now) {
        return true; // Considéré comme révoqué car expiré
      }

      // Insérer en base de données
      this.db.prepare(`
        INSERT OR REPLACE INTO revoked_tokens
        (jti, user_id, username, revoked_at, expires_at, reason, revoked_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        jti,
        options.userId || null,
        options.username || null,
        now,
        expiresAt || now + 86400000, // Par défaut 24h
        options.reason || 'logout',
        options.revokedBy || null
      );

      // Ajouter au cache
      this.addToCache(jti, expiresAt);

      return true;
    } catch (error) {
      console.error('Erreur révocation token:', error);
      return false;
    }
  }

  /**
   * Vérifie si un token est révoqué
   * @param {string} jti - Identifiant unique du token
   * @returns {boolean} true si révoqué
   */
  isRevoked(jti) {
    if (!jti) return false;

    // Vérifier le cache d'abord (rapide)
    if (this.cache.has(jti)) {
      const expiresAt = this.cache.get(jti);
      if (expiresAt > Date.now()) {
        return true; // Token révoqué et pas encore expiré
      } else {
        // Token expiré, le retirer du cache
        this.cache.delete(jti);
        return false;
      }
    }

    // Vérifier en base de données (plus lent)
    try {
      const token = this.db.prepare(`
        SELECT jti, expires_at FROM revoked_tokens
        WHERE jti = ? AND expires_at > ?
      `).get(jti, Date.now());

      if (token) {
        // Ajouter au cache pour les prochaines vérifications
        this.addToCache(jti, token.expires_at);
        return true;
      }

      return false;
    } catch (error) {
      console.error('Erreur vérification token révoqué:', error);
      return false; // En cas d'erreur, on laisse passer (fail-open)
    }
  }

  /**
   * Révoque tous les tokens d'un utilisateur
   * @param {string} userId - ID de l'utilisateur
   * @param {string} reason - Raison de la révocation
   */
  revokeAllUserTokens(userId, reason = 'logout_all') {
    if (!userId) return false;

    try {
      const now = Date.now();
      const defaultExpiry = now + 86400000 * 7; // 7 jours

      // Insérer un marqueur spécial pour l'utilisateur
      this.db.prepare(`
        INSERT OR REPLACE INTO revoked_tokens
        (jti, user_id, username, revoked_at, expires_at, reason, revoked_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        `user_all_${userId}_${now}`,
        userId,
        null,
        now,
        defaultExpiry,
        reason,
        'system'
      );

      // Stocker le timestamp de révocation globale pour cet utilisateur
      this.db.prepare(`
        INSERT OR REPLACE INTO revoked_tokens
        (jti, user_id, username, revoked_at, expires_at, reason, revoked_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        `user_revoke_all_${userId}`,
        userId,
        null,
        now,
        defaultExpiry,
        reason,
        'system'
      );

      console.log(`🔒 Tous les tokens de l'utilisateur ${userId} révoqués`);
      return true;
    } catch (error) {
      console.error('Erreur révocation tous tokens utilisateur:', error);
      return false;
    }
  }

  /**
   * Vérifie si tous les tokens d'un utilisateur ont été révoqués après une date
   * @param {string} userId - ID de l'utilisateur
   * @param {number} tokenIssuedAt - Timestamp de création du token
   * @returns {boolean} true si les tokens ont été révoqués après l'émission
   */
  isUserRevokedAfter(userId, tokenIssuedAt) {
    if (!userId || !tokenIssuedAt) return false;

    try {
      const revocation = this.db.prepare(`
        SELECT revoked_at FROM revoked_tokens
        WHERE jti = ? AND expires_at > ?
      `).get(`user_revoke_all_${userId}`, Date.now());

      if (revocation && revocation.revoked_at > tokenIssuedAt * 1000) {
        return true;
      }

      return false;
    } catch (error) {
      return false;
    }
  }

  /**
   * Ajoute un token au cache avec gestion de la taille
   */
  addToCache(jti, expiresAt) {
    // Nettoyer le cache si trop grand
    if (this.cache.size >= this.cacheMaxSize) {
      const now = Date.now();
      let deleted = 0;

      // Supprimer les tokens expirés du cache
      for (const [key, expires] of this.cache.entries()) {
        if (expires < now) {
          this.cache.delete(key);
          deleted++;
        }
        if (this.cache.size < this.cacheMaxSize * 0.8) break;
      }

      // Si toujours trop grand, supprimer les plus anciens
      if (this.cache.size >= this.cacheMaxSize) {
        const toDelete = Math.floor(this.cacheMaxSize * 0.2);
        let count = 0;
        for (const key of this.cache.keys()) {
          if (count++ >= toDelete) break;
          this.cache.delete(key);
        }
      }
    }

    this.cache.set(jti, expiresAt);
  }

  /**
   * Nettoie les tokens expirés de la base de données
   */
  cleanup() {
    try {
      const result = this.db.prepare(`
        DELETE FROM revoked_tokens WHERE expires_at < ?
      `).run(Date.now());

      if (result.changes > 0) {
        console.log(`🧹 ${result.changes} tokens révoqués expirés nettoyés`);
      }

      // Nettoyer aussi le cache
      const now = Date.now();
      for (const [key, expires] of this.cache.entries()) {
        if (expires < now) {
          this.cache.delete(key);
        }
      }
    } catch (error) {
      console.error('Erreur nettoyage tokens:', error);
    }
  }

  /**
   * Démarre l'intervalle de nettoyage automatique
   */
  startCleanupInterval() {
    // Nettoyer toutes les heures
    setInterval(() => this.cleanup(), 3600000);

    // Premier nettoyage après 5 minutes
    setTimeout(() => this.cleanup(), 300000);
  }

  /**
   * Statistiques sur les tokens révoqués
   */
  getStats() {
    try {
      const stats = this.db.prepare(`
        SELECT
          COUNT(*) as total,
          COUNT(CASE WHEN expires_at > ? THEN 1 END) as active,
          COUNT(CASE WHEN reason = 'logout' THEN 1 END) as logouts,
          COUNT(CASE WHEN reason = 'logout_all' THEN 1 END) as force_logouts
        FROM revoked_tokens
      `).get(Date.now());

      return {
        ...stats,
        cacheSize: this.cache.size,
        cacheMaxSize: this.cacheMaxSize
      };
    } catch (error) {
      return { error: error.message };
    }
  }
}

// Singleton
let instance = null;

function getTokenRevocationService(db) {
  if (!instance && db) {
    instance = new TokenRevocationService(db);
  }
  return instance;
}

module.exports = {
  TokenRevocationService,
  getTokenRevocationService
};
