/**
 * SyncManager - Gestionnaire de synchronisation Cloud <-> Local
 * Coordonne la synchronisation bidirectionnelle des données
 */

import NetworkManager from './NetworkManager';
import SyncQueue from './SyncQueue';
import AsyncStorage from '@react-native-async-storage/async-storage';

const LAST_SYNC_KEY = '@last_sync_timestamp';
const SYNC_INTERVAL = 60000; // 1 minute

class SyncManager {
  constructor() {
    this.cloudApi = null;
    this.localDb = null;
    this.isSyncing = false;
    this.syncInterval = null;
    this.listeners = [];
    this.lastSyncTimestamp = 0;
  }

  /**
   * Initialise le SyncManager
   * @param {object} cloudApi - Instance de l'API cloud
   * @param {object} localDb - Instance de la base locale
   */
  async init(cloudApi, localDb) {
    this.cloudApi = cloudApi;
    this.localDb = localDb;

    // Charger la queue
    await SyncQueue.load();

    // Charger le dernier timestamp de sync
    const lastSync = await AsyncStorage.getItem(LAST_SYNC_KEY);
    this.lastSyncTimestamp = lastSync ? parseInt(lastSync, 10) : 0;

    // Écouter les changements de réseau
    NetworkManager.on('backOnline', () => {
      // Ne sync que si authentifié
      if (this.cloudApi && this.cloudApi.isAuthenticated()) {
        console.log('[SyncManager] Retour en ligne - Démarrage sync');
        this.syncAll();
      }
    });

    // Sync périodique si en ligne et authentifié
    this.syncInterval = setInterval(() => {
      if (NetworkManager.canUseCloud() && this.cloudApi && this.cloudApi.isAuthenticated()) {
        this.syncAll();
      }
    }, SYNC_INTERVAL);

    // Sync initial si en ligne et authentifié
    if (NetworkManager.canUseCloud() && this.cloudApi && this.cloudApi.isAuthenticated()) {
      await this.syncAll();
    }

    console.log('[SyncManager] Initialisé');
  }

  /**
   * Synchronise toutes les données
   */
  async syncAll() {
    if (this.isSyncing) {
      console.log('[SyncManager] Sync déjà en cours');
      return;
    }

    if (!NetworkManager.canUseCloud()) {
      console.log('[SyncManager] Pas de connexion cloud');
      return;
    }

    // Vérifier que l'utilisateur est authentifié
    if (!this.cloudApi || !this.cloudApi.isAuthenticated()) {
      console.log('[SyncManager] Non authentifié - sync ignorée');
      return;
    }

    this.isSyncing = true;
    this.notifyListeners({ status: 'syncing', progress: 0 });

    try {
      // 1. Envoyer les opérations locales en attente
      await this.pushPendingOperations();
      this.notifyListeners({ status: 'syncing', progress: 50 });

      // 2. Récupérer les changements du cloud
      await this.pullCloudChanges();
      this.notifyListeners({ status: 'syncing', progress: 100 });

      // 3. Mettre à jour le timestamp
      this.lastSyncTimestamp = Date.now();
      await AsyncStorage.setItem(LAST_SYNC_KEY, String(this.lastSyncTimestamp));

      this.notifyListeners({ status: 'completed', lastSync: this.lastSyncTimestamp });
      console.log('[SyncManager] Sync terminée');

    } catch (error) {
      console.error('[SyncManager] Erreur sync:', error);
      this.notifyListeners({ status: 'error', error: error.message });
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Envoie les opérations en attente vers le cloud
   */
  async pushPendingOperations() {
    const pending = SyncQueue.getPending();
    console.log(`[SyncManager] ${pending.length} opérations à envoyer`);

    for (const operation of pending) {
      try {
        let cloudId = null;

        switch (operation.type) {
          case 'CREATE':
            cloudId = await this.cloudApi.create(operation.entity, operation.data);
            // Mettre à jour l'ID cloud dans la base locale
            if (cloudId && operation.localId) {
              await this.localDb.updateCloudId(operation.entity, operation.localId, cloudId);
            }
            break;

          case 'UPDATE':
            await this.cloudApi.update(operation.entity, operation.data.id, operation.data);
            break;

          case 'DELETE':
            await this.cloudApi.delete(operation.entity, operation.data.id);
            break;
        }

        await SyncQueue.markCompleted(operation.id, cloudId);
        console.log(`[SyncManager] Opération ${operation.id} envoyée`);

      } catch (error) {
        console.error(`[SyncManager] Erreur opération ${operation.id}:`, error);
        await SyncQueue.markFailed(operation.id, error.message);
      }
    }
  }

  /**
   * Récupère les changements depuis le cloud
   */
  async pullCloudChanges() {
    try {
      const changes = await this.cloudApi.getChangesSince(this.lastSyncTimestamp);
      console.log(`[SyncManager] ${changes?.length || 0} changements reçus du cloud`);

      if (!changes || changes.length === 0) return;

      for (const change of changes) {
        await this.applyChange(change);
      }

    } catch (error) {
      console.error('[SyncManager] Erreur pull:', error);
      throw error;
    }
  }

  /**
   * Applique un changement du cloud vers la base locale
   */
  async applyChange(change) {
    const { entity, type, data, cloudId, timestamp } = change;

    try {
      // En mode cloud pur, pas besoin de sauvegarder localement
      // Les données sont déjà sur le cloud
      if (!this.localDb || !this.localDb.getByCloudId) {
        console.log(`[SyncManager] Mode cloud - changement ${type} pour ${entity} ignoré (pas de base locale)`);
        return;
      }

      // Vérifier s'il y a un conflit (modification locale plus récente)
      const localItem = await this.localDb.getByCloudId(entity, cloudId);

      if (localItem && localItem.updated_at > timestamp) {
        console.log(`[SyncManager] Conflit ignoré pour ${entity}/${cloudId} - local plus récent`);
        return;
      }

      switch (type) {
        case 'CREATE':
        case 'UPDATE':
          await this.localDb.upsert(entity, { ...data, cloud_id: cloudId, synced: true });
          break;

        case 'DELETE':
          await this.localDb.deleteByCloudId(entity, cloudId);
          break;
      }

    } catch (error) {
      console.error(`[SyncManager] Erreur application changement:`, error);
    }
  }

  /**
   * Ajoute une opération à la queue (appelé par les services)
   */
  async queueOperation(type, entity, data, localId = null) {
    await SyncQueue.add(type, entity, data, localId);

    // Si en ligne, essayer de sync immédiatement
    if (NetworkManager.canUseCloud()) {
      // Délai court pour regrouper les opérations
      setTimeout(() => this.pushPendingOperations(), 1000);
    }
  }

  /**
   * Force une synchronisation
   */
  async forceSync() {
    return this.syncAll();
  }

  /**
   * Statut de la sync
   */
  getStatus() {
    return {
      isSyncing: this.isSyncing,
      lastSync: this.lastSyncTimestamp,
      pendingCount: SyncQueue.getPendingCount(),
      failedCount: SyncQueue.getFailed().length,
      isOnline: NetworkManager.canUseCloud(),
    };
  }

  /**
   * Ajoute un listener
   */
  addListener(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  /**
   * Notifie les listeners
   */
  notifyListeners(data) {
    this.listeners.forEach(callback => callback(data));
  }

  /**
   * Nettoie les ressources
   */
  destroy() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    this.listeners = [];
  }
}

export default new SyncManager();
