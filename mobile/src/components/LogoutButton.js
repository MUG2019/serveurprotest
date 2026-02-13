/**
 * Bouton de déconnexion universel
 * Permet de réinitialiser la configuration et retourner à l'écran de setup
 */

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/constants';
import { clearAuthToken } from '../utils/api';
import colors from '../theme/colors';
import typography from '../theme/typography';
import { isSmallScreen } from '../utils/responsive';

const LogoutButton = ({ onLogout }) => {
  const handleLogout = () => {
    Alert.alert(
      'Déconnecter la tablette',
      'Voulez-vous vraiment déconnecter cette tablette ? Vous devrez la reconfigurer.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Déconnecter',
          style: 'destructive',
          onPress: async () => {
            try {
              // Supprimer le token JWT
              await clearAuthToken();

              // Notifier le parent pour gérer la déconnexion complète
              if (onLogout) {
                onLogout();
              } else {
                // Fallback: supprimer manuellement si pas de callback
                await AsyncStorage.multiRemove([
                  STORAGE_KEYS.SERVER_CONFIG,
                  STORAGE_KEYS.DEVICE_INFO,
                  STORAGE_KEYS.SETTINGS,
                  STORAGE_KEYS.CURRENT_USER,
                ]);
                Alert.alert(
                  'Déconnexion réussie',
                  'Veuillez redémarrer l\'application pour reconfigurer la tablette.',
                  [{ text: 'OK' }]
                );
              }

              console.log('🔌 Tablette déconnectée');
            } catch (error) {
              console.error('Erreur lors de la déconnexion:', error);
              Alert.alert('Erreur', 'Impossible de déconnecter la tablette');
            }
          },
        },
      ]
    );
  };

  return (
    <TouchableOpacity style={styles.button} onPress={handleLogout}>
      <Text style={styles.buttonText}>🔓 Déconnecter</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.error,
    paddingHorizontal: isSmallScreen ? 8 : 16,
    paddingVertical: isSmallScreen ? 4 : 8,
    borderRadius: isSmallScreen ? 6 : 8,
    marginRight: isSmallScreen ? 6 : 12,
  },
  buttonText: {
    ...typography.button,
    color: colors.textWhite,
    fontSize: isSmallScreen ? 10 : 14,
  },
});

export default LogoutButton;
