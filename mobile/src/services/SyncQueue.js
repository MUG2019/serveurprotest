/**
 * SyncQueue - File d'attente pour les opérations hors-ligne
 * Stocke les actions à synchroniser quand internet revient
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { v4 as uuidv4 } from 'uuid';

const QUEUE_KEY = '@sync_queue';
const MAX_RETRIES = 3;

class SyncQueue {
  constructor() {
    this.queue = [];
    this.isProcessing = false;
    this.listeners = [];
  }

  /**
   * Charge la queue depuis le stockage
   */
  async load() {
    try {
      const data = await AsyncStorage.getItem(QUEUE_KEY);
      this.queue = data ? JSON.parse(data) : [];
      console.log(`[SyncQueue] ${this.queue.length} opérations en attente`);
    } catch (error) {
      console.error('[SyncQueue] Erreur chargement:', error);
      this.queue = [];
    }
    return this.queue;
  }

  /**
   * Sauvegarde la queue
   */
  async save() {
    try {
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    } catch (error) {
      console.error('[SyncQueue] Erreur sauvegarde:', error);
    }
  }

  /**
   * Ajoute une opération à la queue
   * @param {string} type - Type d'opération (CREATE, UPDATE, DELETE)
   * @param {string} entity - Entité concernée (orders, menu, stock, etc.)
   * @param {object} data - Données de l'opération
   * @param {string} localId - ID local de l'entité
   */
  async add(type, entity, data, localId = null) {
    const operation = {
      id: uuidv4(),
      type,
      entity,
      data,
      localId,
      timestamp: Date.now(),
      retries: 0,
      status: 'pending',
    };

    this.queue.push(operation);
    await this.save();
    this.notifyListeners();

    console.log(`[SyncQueue] Ajouté: ${type} ${entity}`);
    return operation;
  }

  /**
   * Marque une opération comme terminée
   */
  async markCompleted(operationId, cloudId = null) {
    const index = this.queue.findIndex(op => op.id === operationId);
    if (index !== -1) {
      this.queue.splice(index, 1);
      await this.save();
      this.notifyListeners();
    }
    return cloudId;
  }

  /**
   * Marque une opération comme échouée
   */
  async markFailed(operationId, error) {
    const operation = this.queue.find(op => op.id === operationId);
    if (operation) {
      operation.retries++;
      operation.lastError = error;
      operation.status = operation.retries >= MAX_RETRIES ? 'failed' : 'pending';
      await this.save();
      this.notifyListeners();
    }
  }

  /**
   * Récupère les opérations en attente
   */
  getPending() {
    return this.queue.filter(op => op.status === 'pending');
  }

  /**
   * Récupère les opérations échouées
   */
  getFailed() {
    return this.queue.filter(op => op.status === 'failed');
  }

  /**
   * Nombre d'opérations en attente
   */
  getPendingCount() {
    return this.getPending().length;
  }

  /**
   * Vide les opérations échouées définitivement
   */
  async clearFailed() {
    this.queue = this.queue.filter(op => op.status !== 'failed');
    await this.save();
    this.notifyListeners();
  }

  /**
   * Réinitialise une opération échouée pour réessayer
   */
  async retry(operationId) {
    const operation = this.queue.find(op => op.id === operationId);
    if (operation) {
      operation.retries = 0;
      operation.status = 'pending';
      operation.lastError = null;
      await this.save();
      this.notifyListeners();
    }
  }

  /**
   * Réinitialise toutes les opérations échouées
   */
  async retryAllFailed() {
    this.queue.forEach(op => {
      if (op.status === 'failed') {
        op.retries = 0;
        op.status = 'pending';
        op.lastError = null;
      }
    });
    await this.save();
    this.notifyListeners();
  }

  /**
   * Ajoute un listener pour les changements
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
  notifyListeners() {
    const stats = {
      pending: this.getPendingCount(),
      failed: this.getFailed().length,
      total: this.queue.length,
    };
    this.listeners.forEach(callback => callback(stats));
  }

  /**
   * Exporte la queue pour debug
   */
  getAll() {
    return [...this.queue];
  }
}

export default new SyncQueue();
