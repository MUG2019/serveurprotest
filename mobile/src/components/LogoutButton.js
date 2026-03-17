/**
 * Bouton de déconnexion universel
 * Permet de réinitialiser la configuration et retourner à l'écran de setup
 * Compact sur petits écrans (icône seulement)
 */

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, Alert, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/constants';
import { clearAuthToken } from '../utils/api';
import { Icon } from './ui';
import colors from '../theme/colors';
import typography from '../theme/typography';
import { isCompactHeader } from '../utils/responsive';

const LogoutButton = ({ onLogout, compact = isCompactHeader }) => {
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

  // Mode compact: icône avec fond
  if (compact) {
    return (
      <TouchableOpacity style={styles.compactButton} onPress={handleLogout}>
        <Icon name="logOut" size={18} color={colors.textWhite} />
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity style={styles.button} onPress={handleLogout}>
      <Icon name="logOut" size={16} color={colors.textWhite} />
      <Text style={styles.buttonText}>Déconnecter</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.error,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  compactButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    ...typography.button,
    color: colors.textWhite,
    fontSize: 14,
  },
});

export default LogoutButton;
