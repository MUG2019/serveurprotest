/**
 * Service de gestion des sons - Version simplifiée et fiable
 */

import { Audio } from 'expo-av';
import { Vibration } from 'react-native';

const ALERT_DURATION_MS = 5000; // 5 secondes

// Son d'alarme local (fonctionne sans internet)
const ALARM_SOUND = require('../../assets/sounds/alarm.mp3');

class SoundService {
  constructor() {
    this.currentSound = null;
    this.stopTimeout = null;
    this.isPlaying = false;
    this.isMuted = false; // Empêche les sons pendant un court moment après arrêt manuel
    this.unmuteTimeout = null; // Référence au timeout de démutage
  }

  async initialize() {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: false,
      });
    } catch (e) {
      console.log('Audio mode error:', e);
    }
  }

  /**
   * Joue le son d'alarme pendant 5 secondes
   */
  async playAlarm() {
    console.log('🎵 playAlarm appelé - isMuted:', this.isMuted, 'isPlaying:', this.isPlaying);

    // Ne pas jouer si muted (après arrêt manuel)
    if (this.isMuted) {
      console.log('🔇 Son muté - ignoré');
      return;
    }

    // Ne pas jouer si déjà en cours
    if (this.isPlaying) {
      console.log('🔊 Son déjà en cours');
      return;
    }

    this.isPlaying = true;

    try {
      await this.initialize();

      // Nettoyer l'ancien son si existe
      await this._cleanup();

      console.log('🔊 Création du son...');

      // Créer et jouer le son (fichier local)
      const { sound } = await Audio.Sound.createAsync(
        ALARM_SOUND,
        { shouldPlay: true, isLooping: true, volume: 1.0 }
      );

      this.currentSound = sound;
      console.log('🔊 Son créé et en lecture - currentSound:', !!this.currentSound);

      // Arrêter après 5 secondes
      this.stopTimeout = setTimeout(() => {
        console.log('⏰ 5 secondes écoulées - arrêt auto');
        this.stopAlarm();
      }, ALERT_DURATION_MS);

    } catch (error) {
      console.error('Erreur playAlarm:', error);
      this.isPlaying = false;
    }
  }

  /**
   * Arrête le son immédiatement
   */
  async stopAlarm() {
    console.log('🛑 stopAlarm appelé - isPlaying:', this.isPlaying);

    // Annuler le précédent timeout de démutage s'il existe
    if (this.unmuteTimeout) {
      clearTimeout(this.unmuteTimeout);
      this.unmuteTimeout = null;
    }

    // Muter pendant 5 secondes pour éviter que le son se relance
    this.isMuted = true;
    this.unmuteTimeout = setTimeout(() => {
      this.isMuted = false;
      this.unmuteTimeout = null;
      console.log('🔊 Son démuté');
    }, 5000);

    // Annuler le timeout
    if (this.stopTimeout) {
      clearTimeout(this.stopTimeout);
      this.stopTimeout = null;
    }

    // Arrêter la vibration
    Vibration.cancel();

    // Arrêter le son
    await this._cleanup();

    this.isPlaying = false;
    console.log('🛑 Alarme arrêtée');
  }

  /**
   * Nettoie le son actuel
   */
  async _cleanup() {
    console.log('🧹 _cleanup appelé - currentSound:', !!this.currentSound);
    if (this.currentSound) {
      const sound = this.currentSound;
      this.currentSound = null; // Libérer immédiatement la référence

      try {
        console.log('🧹 setVolumeAsync(0)');
        await sound.setVolumeAsync(0);
      } catch (e) {
        console.log('🧹 setVolumeAsync erreur:', e.message);
      }

      try {
        console.log('🧹 stopAsync()');
        await sound.stopAsync();
      } catch (e) {
        console.log('🧹 stopAsync erreur:', e.message);
      }

      try {
        console.log('🧹 unloadAsync()');
        await sound.unloadAsync();
      } catch (e) {
        console.log('🧹 unloadAsync erreur:', e.message);
      }

      console.log('🧹 Son nettoyé');
    } else {
      console.log('🧹 Aucun son à nettoyer');
    }
  }

  /**
   * Vibration
   */
  vibrate() {
    Vibration.vibrate([0, 500, 200, 500, 200, 500]);
  }

  /**
   * Joue l'alarme nouvelle commande (cuisine)
   */
  async playNewOrderSound() {
    console.log('🔔 ALERTE: Nouvelle commande!');
    this.vibrate();
    await this.playAlarm();
  }

  /**
   * Joue l'alarme commande prête (serveur)
   */
  async playOrderReadySound() {
    console.log('🔔 ALERTE: Commande prête!');
    this.vibrate();
    await this.playAlarm();
  }

  /**
   * Arrête tous les sons (alias pour compatibilité)
   */
  async stopAllSounds() {
    await this.stopAlarm();
  }

  /**
   * Nettoyage
   */
  async cleanup() {
    await this.stopAlarm();
  }
}

export default new SoundService();
