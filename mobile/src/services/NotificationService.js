/**
 * Service de gestion des notifications
 * Utilise uniquement les vibrations (expo-haptics)
 * Compatible avec Expo Go SDK 53+
 */

import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/constants';

class NotificationService {
  constructor() {
    this.settings = {
      sound: true,
      vibration: true,
      notifications: true,
    };
  }

  /**
   * Initialise le service de notifications
   */
  async init() {
    try {
      // Charger les paramètres
      await this.loadSettings();
      console.log('✅ Service de notifications initialisé (vibrations)');
    } catch (error) {
      console.error('❌ Erreur lors de l\'initialisation:', error);
    }
  }

  /**
   * Charge les paramètres depuis AsyncStorage
   */
  async loadSettings() {
    try {
      const settingsStr = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (settingsStr) {
        const settings = JSON.parse(settingsStr);
        this.settings = { ...this.settings, ...settings };
      }
    } catch (error) {
      console.error('❌ Erreur lors du chargement des paramètres:', error);
    }
  }

  /**
   * Sauvegarde les paramètres
   */
  async saveSettings(settings) {
    try {
      this.settings = { ...this.settings, ...settings };
      await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(this.settings));
    } catch (error) {
      console.error('❌ Erreur lors de la sauvegarde des paramètres:', error);
    }
  }

  /**
   * Charge le son de notification (désactivé - utilise vibrations)
   */
  async loadSound() {
    // Non utilisé - vibrations uniquement
  }

  /**
   * Envoie une notification pour une nouvelle commande
   */
  async notifyNewOrder(order) {
    try {
      // Vibrer fortement pour nouvelle commande
      if (this.settings.vibration) {
        await this.vibrate('success');
        // Double vibration pour attirer l'attention
        setTimeout(() => this.vibrate('heavy'), 300);
      }
    } catch (error) {
      console.error('❌ Erreur notification:', error);
    }
  }

  /**
   * Envoie une notification pour une commande prête
   */
  async notifyOrderReady(order) {
    try {
      if (this.settings.vibration) {
        await this.vibrate('success');
      }
    } catch (error) {
      console.error('❌ Erreur notification:', error);
    }
  }

  /**
   * Envoie une notification de rappel pour commande ancienne
   */
  async notifyOrderDelayed(order, minutes) {
    try {
      if (this.settings.vibration) {
        await this.vibrate('error');
        setTimeout(() => this.vibrate('error'), 200);
        setTimeout(() => this.vibrate('error'), 400);
      }
    } catch (error) {
      console.error('❌ Erreur notification:', error);
    }
  }

  /**
   * Joue le son de notification (utilise vibration)
   */
  async playSound() {
    try {
      await this.vibrate('medium');
    } catch (error) {
      console.error('❌ Erreur son:', error);
    }
  }

  /**
   * Déclenche une vibration
   */
  async vibrate(type = 'success') {
    try {
      switch (type) {
        case 'success':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          break;
        case 'warning':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          break;
        case 'error':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          break;
        case 'light':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          break;
        case 'medium':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          break;
        case 'heavy':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          break;
        default:
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
    } catch (error) {
      // Silencieux si vibration non disponible
    }
  }

  /**
   * Annule toutes les notifications (non utilisé)
   */
  async cancelAllNotifications() {
    // Non utilisé - vibrations uniquement
  }

  /**
   * Obtient le nombre de notifications (toujours 0)
   */
  async getBadgeCount() {
    return 0;
  }

  /**
   * Définit le nombre de notifications (non utilisé)
   */
  async setBadgeCount(count) {
    // Non utilisé - vibrations uniquement
  }

  /**
   * Réinitialise le badge (non utilisé)
   */
  async clearBadge() {
    // Non utilisé - vibrations uniquement
  }

  /**
   * Libère les ressources
   */
  async cleanup() {
    // Rien à nettoyer
  }
}

// Export singleton
export default new NotificationService();
