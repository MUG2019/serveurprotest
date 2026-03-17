/**
 * HybridModeContext - Contexte React pour gérer le mode hybride
 * Gère automatiquement le basculement entre mode cloud et hors-ligne
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import NetworkManager from '../services/NetworkManager';
import SyncManager from '../services/SyncManager';
import SyncQueue from '../services/SyncQueue';
import CloudAPI from '../services/CloudAPI';
import { DEFAULT_CLOUD_CONFIG } from '../utils/constants';

// URL du serveur cloud - configurée dynamiquement depuis constants.js
const CLOUD_SERVER_URL = DEFAULT_CLOUD_CONFIG.host
  ? `${DEFAULT_CLOUD_CONFIG.protocol}://${DEFAULT_CLOUD_CONFIG.host}`
  : 'https://api.serveurpro.com';

const HybridModeContext = createContext();

export function HybridModeProvider({ children, localDatabase }) {
  // États
  const [isOnline, setIsOnline] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingSync, setPendingSync] = useState(0);
  const [lastSync, setLastSync] = useState(null);
  const [networkStatus, setNetworkStatus] = useState({
    isConnected: false,
    mode: 'offline',
    connectionType: 'unknown',
  });

  // Initialisation
  useEffect(() => {
    async function init() {
      try {
        // Configurer l'URL du cloud
        CloudAPI.setBaseUrl(CLOUD_SERVER_URL);

        // Charger les tokens existants
        await CloudAPI.loadTokens();

        // Initialiser le monitoring réseau
        const status = await NetworkManager.init(CLOUD_SERVER_URL);
        setNetworkStatus(status);
        setIsOnline(status.isOnline);

        // Initialiser le sync manager avec la base locale
        if (localDatabase) {
          await SyncManager.init(CloudAPI, localDatabase);
        }

        // Charger la queue
        await SyncQueue.load();
        setPendingSync(SyncQueue.getPendingCount());

      } catch (error) {
        console.error('[HybridMode] Erreur initialisation:', error);
      }
    }

    init();

    // Cleanup
    return () => {
      NetworkManager.destroy();
      SyncManager.destroy();
    };
  }, [localDatabase]);

  // Écouter les changements de réseau
  useEffect(() => {
    const unsubscribe = NetworkManager.on('statusChange', (status) => {
      setNetworkStatus(status);
      setIsOnline(status.isOnline);
    });

    return () => unsubscribe;
  }, []);

  // Écouter les changements de sync
  useEffect(() => {
    const unsubscribe = SyncManager.addListener((syncStatus) => {
      setIsSyncing(syncStatus.status === 'syncing');
      if (syncStatus.lastSync) {
        setLastSync(syncStatus.lastSync);
      }
    });

    return unsubscribe;
  }, []);

  // Écouter les changements de queue
  useEffect(() => {
    const unsubscribe = SyncQueue.addListener((stats) => {
      setPendingSync(stats.pending);
    });

    return unsubscribe;
  }, []);

  // Force une synchronisation
  const forceSync = useCallback(async () => {
    if (!isOnline) {
      throw new Error('Pas de connexion au serveur');
    }
    return SyncManager.forceSync();
  }, [isOnline]);

  // Ajoute une opération à la queue
  const queueOperation = useCallback(async (type, entity, data, localId) => {
    return SyncManager.queueOperation(type, entity, data, localId);
  }, []);

  // Valeur du contexte
  const value = {
    // État actuel
    isOnline,
    isOffline: !isOnline,
    mode: isOnline ? 'cloud' : 'offline',
    networkStatus,

    // Synchronisation
    isSyncing,
    pendingSync,
    lastSync,
    forceSync,
    queueOperation,

    // Services
    cloudApi: CloudAPI,
    networkManager: NetworkManager,
    syncManager: SyncManager,
    syncQueue: SyncQueue,
  };

  return (
    <HybridModeContext.Provider value={value}>
      {children}
    </HybridModeContext.Provider>
  );
}

// Hook personnalisé
export function useHybridMode() {
  const context = useContext(HybridModeContext);
  if (!context) {
    throw new Error('useHybridMode doit être utilisé dans HybridModeProvider');
  }
  return context;
}

// Hook pour les opérations avec fallback automatique
export function useHybridData(entity, fetchOptions = {}) {
  const { isOnline, cloudApi, queueOperation } = useHybridMode();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Charger les données
  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      if (isOnline) {
        // Mode cloud - récupérer depuis le serveur
        const result = await cloudApi.getAll(entity, fetchOptions);
        setData(result.data || result || []);
      } else {
        // Mode offline - récupérer depuis SQLite local
        // Ce serait via localDatabase.getAll(entity)
        console.log('[useHybridData] Mode offline - données locales');
      }
    } catch (err) {
      setError(err.message);
      console.error(`[useHybridData] Erreur chargement ${entity}:`, err);
    } finally {
      setLoading(false);
    }
  }, [entity, isOnline, cloudApi, fetchOptions]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Créer un élément
  const create = useCallback(async (itemData) => {
    if (isOnline) {
      const result = await cloudApi.create(entity, itemData);
      await loadData();
      return result;
    } else {
      // Mode offline - sauvegarder localement et queue
      await queueOperation('CREATE', entity, itemData);
      // TODO: Sauvegarder dans SQLite local
    }
  }, [isOnline, cloudApi, entity, queueOperation, loadData]);

  // Mettre à jour un élément
  const update = useCallback(async (id, itemData) => {
    if (isOnline) {
      await cloudApi.update(entity, id, itemData);
      await loadData();
    } else {
      await queueOperation('UPDATE', entity, { id, ...itemData });
    }
  }, [isOnline, cloudApi, entity, queueOperation, loadData]);

  // Supprimer un élément
  const remove = useCallback(async (id) => {
    if (isOnline) {
      await cloudApi.delete(entity, id);
      await loadData();
    } else {
      await queueOperation('DELETE', entity, { id });
    }
  }, [isOnline, cloudApi, entity, queueOperation, loadData]);

  return {
    data,
    loading,
    error,
    refresh: loadData,
    create,
    update,
    remove,
  };
}

export default HybridModeContext;
