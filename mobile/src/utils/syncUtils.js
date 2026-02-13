/**
 * Utilitaires pour la synchronisation et résolution de conflits
 * Stratégie: Last-Write-Wins avec détection de conflits
 */

/**
 * Compare deux versions d'un objet et détermine laquelle garder
 * @param {Object} local - Version locale
 * @param {Object} remote - Version du serveur
 * @returns {Object} { winner: 'local'|'remote', hasConflict: boolean, merged: Object }
 */
export function resolveConflict(local, remote) {
  // Si une des deux versions n'existe pas
  if (!local) return { winner: 'remote', hasConflict: false, merged: remote };
  if (!remote) return { winner: 'local', hasConflict: false, merged: local };

  // Récupérer les timestamps de mise à jour
  const localUpdated = local.updated_at || local.created_at || 0;
  const remoteUpdated = remote.updated_at || remote.created_at || 0;

  // Si les timestamps sont identiques, pas de conflit
  if (localUpdated === remoteUpdated) {
    return { winner: 'remote', hasConflict: false, merged: remote };
  }

  // Détection de conflit: les deux ont été modifiés depuis la dernière sync
  const hasConflict = local.synced === 0 && remoteUpdated > localUpdated;

  if (hasConflict) {
    // En cas de conflit, on garde la version du serveur mais on log le conflit
    console.warn(`⚠️ Conflit détecté pour ${local.id}: local=${localUpdated}, remote=${remoteUpdated}`);
    return {
      winner: 'remote',
      hasConflict: true,
      merged: remote,
      localVersion: local,
      conflict: {
        localTimestamp: localUpdated,
        remoteTimestamp: remoteUpdated,
        reason: 'both_modified'
      }
    };
  }

  // Last-Write-Wins: la version la plus récente gagne
  if (localUpdated > remoteUpdated) {
    return { winner: 'local', hasConflict: false, merged: local };
  } else {
    return { winner: 'remote', hasConflict: false, merged: remote };
  }
}

/**
 * Fusionne deux listes d'objets avec résolution de conflits
 * @param {Array} localItems - Items locaux
 * @param {Array} remoteItems - Items du serveur
 * @param {string} idField - Nom du champ ID (défaut: 'id')
 * @returns {Object} { items: Array, conflicts: Array }
 */
export function mergeItemLists(localItems, remoteItems, idField = 'id') {
  const merged = new Map();
  const conflicts = [];

  // Indexer les items locaux
  for (const item of localItems) {
    merged.set(item[idField], item);
  }

  // Fusionner avec les items distants
  for (const remoteItem of remoteItems) {
    const localItem = merged.get(remoteItem[idField]);
    const resolution = resolveConflict(localItem, remoteItem);

    merged.set(remoteItem[idField], resolution.merged);

    if (resolution.hasConflict) {
      conflicts.push({
        id: remoteItem[idField],
        local: resolution.localVersion,
        remote: remoteItem,
        resolution: resolution.merged
      });
    }
  }

  return {
    items: Array.from(merged.values()),
    conflicts
  };
}

/**
 * Stratégies de résolution de conflits prédéfinies
 */
export const ConflictStrategies = {
  // Toujours garder la version du serveur
  SERVER_WINS: (local, remote) => remote,

  // Toujours garder la version locale
  LOCAL_WINS: (local, remote) => local,

  // Garder la version la plus récente
  LATEST_WINS: (local, remote) => {
    const localTime = local?.updated_at || 0;
    const remoteTime = remote?.updated_at || 0;
    return localTime > remoteTime ? local : remote;
  },

  // Fusionner les champs (prend les valeurs non-null les plus récentes)
  MERGE_FIELDS: (local, remote) => {
    if (!local) return remote;
    if (!remote) return local;

    const localTime = local.updated_at || 0;
    const remoteTime = remote.updated_at || 0;
    const base = localTime > remoteTime ? local : remote;
    const other = localTime > remoteTime ? remote : local;

    const merged = { ...base };

    // Pour chaque champ de l'autre version, garder si plus récent et non-null
    for (const [key, value] of Object.entries(other)) {
      if (value !== null && value !== undefined && merged[key] === null) {
        merged[key] = value;
      }
    }

    merged.updated_at = Math.max(localTime, remoteTime);
    return merged;
  }
};

/**
 * Gère la file de synchronisation avec retry exponentiel
 */
export class SyncQueueManager {
  constructor(maxRetries = 3, baseDelay = 1000) {
    this.maxRetries = maxRetries;
    this.baseDelay = baseDelay;
  }

  /**
   * Calcule le délai pour un retry avec backoff exponentiel
   */
  getRetryDelay(retries) {
    return this.baseDelay * Math.pow(2, retries);
  }

  /**
   * Détermine si un item doit être retenté
   */
  shouldRetry(item) {
    return (item.retries || 0) < this.maxRetries;
  }

  /**
   * Prépare un item pour retry
   */
  prepareForRetry(item) {
    return {
      ...item,
      retries: (item.retries || 0) + 1,
      last_retry_at: Date.now()
    };
  }

  /**
   * Vérifie si un item est prêt pour retry (délai respecté)
   */
  isReadyForRetry(item) {
    if (!item.last_retry_at) return true;

    const delay = this.getRetryDelay(item.retries || 0);
    return Date.now() - item.last_retry_at >= delay;
  }

  /**
   * Filtre les items de la queue prêts à être synchronisés
   */
  getReadyItems(queue) {
    return queue.filter(item =>
      this.shouldRetry(item) && this.isReadyForRetry(item)
    );
  }
}

/**
 * Calcule un hash simple pour détecter les changements
 */
export function calculateHash(obj) {
  const str = JSON.stringify(obj, Object.keys(obj).sort());
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash.toString(16);
}

/**
 * Détecte si un objet a changé par rapport à sa version synchronisée
 */
export function hasChanges(current, synced) {
  if (!synced) return true;
  return calculateHash(current) !== calculateHash(synced);
}

export default {
  resolveConflict,
  mergeItemLists,
  ConflictStrategies,
  SyncQueueManager,
  calculateHash,
  hasChanges
};
