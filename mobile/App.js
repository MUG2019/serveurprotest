/**
 * Point d'entrée de l'application Restaurant Orders
 * Utilise les Context pour le state management global
 */

import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Text, Image } from 'react-native';

// Logo Serveur Pro
const ServeurProLogo = require('./assets/logo.png');
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';
import AsyncStorage from '@react-native-async-storage/async-storage';

import AppNavigator from './src/navigation/AppNavigator';
import { AppProvider, OrdersProvider, TablesProvider, HybridModeProvider, useApp } from './src/context';
import DatabaseService from './src/services/DatabaseService';
import SocketService from './src/services/SocketService';
import NotificationService from './src/services/NotificationService';
import colors from './src/theme/colors';
import typography from './src/theme/typography';
import { STORAGE_KEYS } from './src/utils/constants';

function AppContent() {
  const [isReady, setIsReady] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [error, setError] = useState(null);
  const { state, actions } = useApp();

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      console.log('🚀 Initialisation de l\'application...');

      // Vérifier si l'appareil est configuré
      const deviceInfoStr = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_INFO);
      const serverConfigStr = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG);

      if (deviceInfoStr && serverConfigStr) {
        // L'appareil est configuré (connexion serveur établie)
        setIsConfigured(true);

        // Charger l'utilisateur connecte si existe
        const userStr = await AsyncStorage.getItem(STORAGE_KEYS.CURRENT_USER);
        if (userStr) {
          const user = JSON.parse(userStr);
          setCurrentUser(user);
          console.log('✅ Utilisateur charge:', user.username);
        }

        // Initialiser la base de données
        await DatabaseService.init();
        console.log('✅ Base de données initialisée');

        // Initialiser les notifications
        await NotificationService.init();
        console.log('✅ Notifications initialisées');

        // Initialiser le socket
        const socketInitialized = await SocketService.init();
        if (socketInitialized) {
          console.log('✅ Socket initialisé');
        } else {
          console.log('⚠️ Socket non initialisé - mode hors ligne');
        }

        // Charger les informations de l'établissement
        try {
          await actions.fetchEstablishmentInfo();
          console.log('✅ Informations établissement chargées');
        } catch (e) {
          console.log('⚠️ Impossible de charger les infos établissement');
        }
      } else {
        console.log('ℹ️ Première utilisation - configuration requise');
        setIsConfigured(false);
      }

      setIsReady(true);

    } catch (err) {
      console.error('❌ Erreur lors de l\'initialisation:', err);
      setError(err.message);
      setIsReady(true);
    }
  };

  const handleConfigurationComplete = async () => {
    setIsConfigured(true);

    // Initialiser le socket après la configuration
    try {
      console.log('🔌 Initialisation du socket après configuration...');
      const socketInitialized = await SocketService.init();
      if (socketInitialized) {
        console.log('✅ Socket initialisé après configuration');
      } else {
        console.log('⚠️ Socket non initialisé après configuration');
      }
    } catch (e) {
      console.error('❌ Erreur init socket après config:', e);
    }
  };

  const handleLoginSuccess = async (user) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
      setCurrentUser(user);

      // Initialiser/reconnecter le socket après connexion
      try {
        console.log('🔌 Initialisation du socket après connexion...');
        if (!SocketService.isConnected()) {
          const socketInitialized = await SocketService.init();
          if (socketInitialized) {
            console.log('✅ Socket initialisé après connexion');
          }
        } else {
          console.log('✅ Socket déjà connecté');
        }
      } catch (e) {
        console.error('❌ Erreur init socket après login:', e);
      }

      // Charger les informations de l'établissement après connexion
      try {
        await actions.fetchEstablishmentInfo();
      } catch (e) {
        console.log('Impossible de charger les infos établissement');
      }
    } catch (err) {
      console.error('Erreur sauvegarde utilisateur:', err);
    }
  };

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      setCurrentUser(null);
    } catch (err) {
      console.error('Erreur deconnexion:', err);
    }
  };

  // Déconnexion complète de l'appareil (retour à la configuration)
  const handleDeviceLogout = async () => {
    try {
      // Déconnecter le socket
      SocketService.disconnect();

      // Supprimer toutes les données de configuration
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.SERVER_CONFIG,
        STORAGE_KEYS.DEVICE_INFO,
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.CURRENT_USER,
        STORAGE_KEYS.AUTH_TOKEN,
        STORAGE_KEYS.TOKEN_EXPIRES_AT,
      ]);

      // Réinitialiser les états
      setCurrentUser(null);
      setIsConfigured(false);

      console.log('🔌 Appareil déconnecté - retour à la configuration');
    } catch (err) {
      console.error('Erreur deconnexion appareil:', err);
    }
  };

  // Récupérer les infos de l'établissement (du state ou du cache)
  const establishmentInfo = state.establishmentInfo;
  const displayName = establishmentInfo?.name || 'Serveur Pro';

  if (!isReady) {
    return (
      <View style={styles.loadingContainer}>
        <Image source={ServeurProLogo} style={styles.logoImage} resizeMode="contain" />
        <Text style={styles.appName}>{displayName}</Text>
        <ActivityIndicator size="large" color={colors.textWhite} style={styles.loader} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorEmoji}>⚠️</Text>
        <Text style={styles.errorTitle}>Erreur d'initialisation</Text>
        <Text style={styles.errorMessage}>{error}</Text>
        <Text style={styles.errorHint}>Redémarrez l'application</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <AppNavigator
        isConfigured={isConfigured}
        userRole={currentUser?.role}
        currentUser={currentUser}
        onConfigurationComplete={handleConfigurationComplete}
        onLoginSuccess={handleLoginSuccess}
        onLogout={handleDeviceLogout}
      />
      <Toast />
    </>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        <AppProvider>
          <HybridModeProvider localDatabase={DatabaseService}>
            <OrdersProvider>
              <TablesProvider>
                <AppContent />
              </TablesProvider>
            </OrdersProvider>
          </HybridModeProvider>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  logoImage: {
    width: 120,
    height: 120,
    marginBottom: 16,
  },
  appName: {
    ...typography.h2,
    color: colors.textWhite,
    marginBottom: 40,
  },
  loader: {
    marginBottom: 16,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textWhite + 'CC',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: 20,
  },
  errorEmoji: {
    fontSize: 60,
    marginBottom: 20,
  },
  errorTitle: {
    ...typography.h3,
    color: colors.error,
    marginBottom: 12,
    textAlign: 'center',
  },
  errorMessage: {
    ...typography.body1,
    color: colors.textSecondary,
    marginBottom: 8,
    textAlign: 'center',
  },
  errorHint: {
    ...typography.body2,
    color: colors.textLight,
    textAlign: 'center',
  },
});
