/**
 * ModeSelectionScreen - Écran de sélection du mode de connexion
 * L'utilisateur choisit entre Mode Cloud ou Mode Local
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  StatusBar,
  Dimensions,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import NetInfo from '@react-native-community/netinfo';

const { width } = Dimensions.get('window');
const LAST_MODE_KEY = '@last_connection_mode';
const LAST_SERVER_KEY = '@last_server_url';

export default function ModeSelectionScreen({ navigation }) {
  const [isOnline, setIsOnline] = useState(null);
  const [checking, setChecking] = useState(true);
  const [lastMode, setLastMode] = useState(null);
  const [lastServer, setLastServer] = useState(null);

  useEffect(() => {
    checkInitialState();

    // Écouter les changements de réseau
    const unsubscribe = NetInfo.addEventListener(state => {
      // isInternetReachable peut être null sur iOS, on considère connecté si isConnected est true
      const online = state.isConnected && (state.isInternetReachable !== false);
      setIsOnline(online);
    });

    return () => unsubscribe();
  }, []);

  const checkInitialState = async () => {
    try {
      // Vérifier la connexion internet
      const netState = await NetInfo.fetch();
      // isInternetReachable peut être null sur iOS au démarrage, on considère connecté si isConnected est true
      const online = netState.isConnected && (netState.isInternetReachable !== false);
      setIsOnline(online);

      // Récupérer le dernier mode utilisé
      const savedMode = await AsyncStorage.getItem(LAST_MODE_KEY);
      const savedServer = await AsyncStorage.getItem(LAST_SERVER_KEY);

      setLastMode(savedMode);
      setLastServer(savedServer);

    } catch (error) {
      console.error('Erreur vérification état:', error);
    } finally {
      setChecking(false);
    }
  };

  const selectMode = async (mode) => {
    await AsyncStorage.setItem(LAST_MODE_KEY, mode);

    if (mode === 'cloud') {
      navigation.navigate('CloudLogin');
    } else {
      navigation.navigate('LocalServerConfig');
    }
  };

  const continueLastSession = async () => {
    if (lastMode === 'cloud') {
      navigation.navigate('CloudLogin', { autoLogin: true });
    } else if (lastMode === 'local' && lastServer) {
      navigation.navigate('LocalLogin', { serverUrl: lastServer });
    }
  };

  if (checking) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#f9fafb" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Initialisation...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#f9fafb" />

      {/* Header avec logo */}
      <View style={styles.header}>
        <View style={styles.logoContainer}>
          <View style={styles.logoCircle}>
            <Icon name="silverware-fork-knife" size={48} color="#6366f1" />
          </View>
        </View>
        <Text style={styles.appName}>ServeurPro</Text>
        <Text style={styles.appTagline}>Système de gestion restaurant</Text>
      </View>

      {/* Indicateur de connexion */}
      <View style={[styles.connectionBadge, isOnline ? styles.badgeOnline : styles.badgeOffline]}>
        <Icon
          name={isOnline ? "wifi" : "wifi-off"}
          size={16}
          color={isOnline ? "#059669" : "#dc2626"}
        />
        <Text style={[styles.connectionText, isOnline ? styles.textOnline : styles.textOffline]}>
          {isOnline ? 'Connecté à internet' : 'Pas de connexion internet'}
        </Text>
      </View>

      {/* Titre de section */}
      <Text style={styles.sectionTitle}>Comment voulez-vous vous connecter ?</Text>

      {/* Options de mode */}
      <View style={styles.optionsContainer}>

        {/* Mode Cloud */}
        <TouchableOpacity
          style={[styles.modeCard, !isOnline && styles.modeCardDisabled]}
          onPress={() => isOnline && selectMode('cloud')}
          disabled={!isOnline}
          activeOpacity={0.7}
        >
          <View style={[styles.modeIconWrapper, { backgroundColor: '#ede9fe' }]}>
            <Icon name="cloud" size={36} color="#6366f1" />
          </View>
          <View style={styles.modeTextContainer}>
            <Text style={[styles.modeTitle, !isOnline && styles.textDisabled]}>
              Mode Cloud
            </Text>
            <Text style={[styles.modeSubtitle, !isOnline && styles.textDisabled]}>
              Internet
            </Text>
          </View>
          <View style={styles.modeDescContainer}>
            <Text style={[styles.modeDesc, !isOnline && styles.textDisabled]}>
              • Pas besoin de serveur local{'\n'}
              • Accessible de partout{'\n'}
              • Sync automatique
            </Text>
          </View>
          <Icon
            name="chevron-right"
            size={24}
            color={isOnline ? "#6366f1" : "#d1d5db"}
          />
          {!isOnline && (
            <View style={styles.disabledOverlay}>
              <Text style={styles.disabledText}>Internet requis</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Mode Local */}
        <TouchableOpacity
          style={styles.modeCard}
          onPress={() => selectMode('local')}
          activeOpacity={0.7}
        >
          <View style={[styles.modeIconWrapper, { backgroundColor: '#fef3c7' }]}>
            <Icon name="server-network" size={36} color="#f59e0b" />
          </View>
          <View style={styles.modeTextContainer}>
            <Text style={styles.modeTitle}>Mode Local</Text>
            <Text style={styles.modeSubtitle}>Serveur restaurant</Text>
          </View>
          <View style={styles.modeDescContainer}>
            <Text style={styles.modeDesc}>
              • Fonctionne sans internet{'\n'}
              • Serveur sur place requis{'\n'}
              • Connexion WiFi local
            </Text>
          </View>
          <Icon name="chevron-right" size={24} color="#f59e0b" />
        </TouchableOpacity>
      </View>

      {/* Bouton reprendre dernière session */}
      {lastMode && (
        <TouchableOpacity
          style={styles.lastSessionButton}
          onPress={continueLastSession}
        >
          <Icon name="history" size={20} color="#6b7280" />
          <Text style={styles.lastSessionText}>
            Reprendre dernière session ({lastMode === 'cloud' ? 'Cloud' : 'Local'})
          </Text>
        </TouchableOpacity>
      )}

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Besoin d'aide ? Contactez le support
        </Text>
        <Text style={styles.versionText}>Version 1.0.0</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6b7280',
  },

  // Header
  header: {
    alignItems: 'center',
    paddingTop: 30,
    paddingBottom: 20,
  },
  logoContainer: {
    marginBottom: 16,
  },
  logoCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#ede9fe',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  appName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  appTagline: {
    fontSize: 16,
    color: '#6b7280',
    marginTop: 4,
  },

  // Connection badge
  connectionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignSelf: 'center',
    marginVertical: 16,
  },
  badgeOnline: {
    backgroundColor: '#d1fae5',
  },
  badgeOffline: {
    backgroundColor: '#fee2e2',
  },
  connectionText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '500',
  },
  textOnline: {
    color: '#059669',
  },
  textOffline: {
    color: '#dc2626',
  },

  // Section
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 20,
  },

  // Options
  optionsContainer: {
    paddingHorizontal: 20,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  modeCardDisabled: {
    opacity: 0.6,
  },
  modeIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modeTextContainer: {
    marginLeft: 14,
    flex: 1,
  },
  modeTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
  },
  modeSubtitle: {
    fontSize: 13,
    color: '#9ca3af',
    marginTop: 2,
  },
  modeDescContainer: {
    flex: 1.5,
    paddingLeft: 10,
  },
  modeDesc: {
    fontSize: 12,
    color: '#6b7280',
    lineHeight: 18,
  },
  textDisabled: {
    color: '#d1d5db',
  },
  disabledOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#fee2e2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  disabledText: {
    fontSize: 11,
    color: '#dc2626',
    fontWeight: '500',
  },

  // Last session
  lastSessionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginHorizontal: 20,
    marginTop: 10,
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
  },
  lastSessionText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },

  // Footer
  footer: {
    marginTop: 'auto',
    paddingVertical: 20,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 13,
    color: '#9ca3af',
  },
  versionText: {
    fontSize: 12,
    color: '#d1d5db',
    marginTop: 4,
  },
});
