/**
 * CloudLoginScreen - Écran de connexion mode cloud
 * Système simplifié sans licences
 *
 * Flow de connexion :
 * 1. Première fois : L'admin se connecte avec email/password → configure l'appareil
 * 2. Ensuite : Le staff se connecte avec nom d'utilisateur + mot de passe
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CloudAPI from '../../services/CloudAPI';
import NetworkManager from '../../services/NetworkManager';
import ConnectionManager from '../../services/ConnectionManager';
import { STORAGE_KEYS as GLOBAL_STORAGE_KEYS, DEFAULT_CLOUD_CONFIG } from '../../utils/constants';

// Configuration - URL configurée dynamiquement depuis constants.js
const CLOUD_SERVER_URL = DEFAULT_CLOUD_CONFIG.host
  ? `${DEFAULT_CLOUD_CONFIG.protocol}://${DEFAULT_CLOUD_CONFIG.host}`
  : 'https://api.serveurpro.com';

// Clés de stockage locales (pour config cloud spécifique)
const LOCAL_KEYS = {
  CLOUD_CONFIG: '@cloud_config', // { restaurantId, restaurantName, adminEmail }
};

// Utiliser les clés globales pour compatibilité avec api.js
const STORAGE_KEYS = {
  CONNECTION_MODE: GLOBAL_STORAGE_KEYS.CONNECTION_MODE, // @restaurant_orders:connection_mode
  CURRENT_USER: GLOBAL_STORAGE_KEYS.CURRENT_USER, // @restaurant_orders:current_user
  CLOUD_CONFIG: LOCAL_KEYS.CLOUD_CONFIG,
};

export default function CloudLoginScreen({ navigation, onLoginSuccess }) {
  // États principaux
  const [isConfigured, setIsConfigured] = useState(false);
  const [cloudConfig, setCloudConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(false);

  // États Admin Login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);

  // États Staff Login
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [staffLoading, setStaffLoading] = useState(false);

  // Mode admin re-login
  const [showAdminRelogin, setShowAdminRelogin] = useState(false);

  // Configuration serveur
  const [serverUrl, setServerUrl] = useState(CLOUD_SERVER_URL);
  const [showServerConfig, setShowServerConfig] = useState(false);

  // Initialisation
  useEffect(() => {
    initScreen();
  }, []);

  const initScreen = async () => {
    try {
      setLoading(true);

      // Configurer l'API
      CloudAPI.setBaseUrl(serverUrl);

      // Initialiser ConnectionManager
      await ConnectionManager.init();

      // Vérifier la connexion
      const status = await NetworkManager.init(serverUrl);
      setIsOnline(status.serverReachable);

      // Vérifier si l'appareil est déjà configuré
      const configStr = await AsyncStorage.getItem(STORAGE_KEYS.CLOUD_CONFIG);

      if (configStr) {
        const config = JSON.parse(configStr);
        setCloudConfig(config);
        setIsConfigured(true);

        // Charger les tokens existants
        await CloudAPI.loadTokens();

        // Nettoyer l'ancien cache cloud (migration https -> http)
        await AsyncStorage.removeItem('@restaurant_orders:cloud_server_url');

        // Configurer ConnectionManager en mode cloud si déjà configuré
        await ConnectionManager.updateCloudInfo({
          cloudUrl: serverUrl,
          restaurantId: config.restaurantId,
        });
        await ConnectionManager.forceCloudMode();
      }

    } catch (error) {
      console.error('[CloudLogin] Erreur init:', error);
    } finally {
      setLoading(false);
    }
  };

  // Connexion Admin (première configuration)
  const handleAdminLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Erreur', 'Veuillez remplir tous les champs');
      return;
    }

    setAdminLoading(true);
    try {
      const response = await CloudAPI.loginAdmin(email.trim(), password);

      if (response.success) {
        // Sauvegarder la configuration cloud
        const config = {
          restaurantId: response.restaurantId,
          restaurantName: response.restaurant?.name || 'Mon Restaurant',
          adminEmail: email.trim(),
          maxDevices: response.restaurant?.maxDevices || 5,
          configuredAt: Date.now(),
        };

        await AsyncStorage.setItem(STORAGE_KEYS.CLOUD_CONFIG, JSON.stringify(config));
        await AsyncStorage.setItem(STORAGE_KEYS.CONNECTION_MODE, 'cloud');

        // Configurer ConnectionManager en mode cloud
        await ConnectionManager.updateCloudInfo({
          cloudUrl: serverUrl,
          restaurantId: response.restaurantId,
        });
        await ConnectionManager.forceCloudMode();

        // Sauvegarder l'utilisateur admin connecté
        const userData = {
          ...response.user,
          token: response.token,
          refreshToken: response.refreshToken,
          restaurantId: response.restaurantId,
          restaurantName: config.restaurantName,
          connectionMode: 'cloud',
        };

        await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(userData));

        setCloudConfig(config);
        setIsConfigured(true);

        // Si c'est une première configuration, afficher un message
        if (!isConfigured) {
          Alert.alert(
            'Configuration réussie',
            `Bienvenue ${response.user?.name || 'Admin'} !\n\nL'appareil est configuré pour ${config.restaurantName}.`,
            [{
              text: 'Continuer',
              onPress: () => onLoginSuccess?.(userData)
            }]
          );
        } else {
          // Reconnexion admin - directement accéder à l'app
          onLoginSuccess?.(userData);
        }
      }

    } catch (error) {
      console.error('[CloudLogin] Erreur login admin:', error);

      // Gérer les erreurs spécifiques
      if (error.code === 'RESTAURANT_BLOCKED') {
        Alert.alert(
          'Restaurant bloqué',
          'Ce restaurant a été désactivé. Contactez l\'administrateur pour plus d\'informations.',
          [{ text: 'OK' }]
        );
      } else if (error.code === 'DEVICE_LIMIT_EXCEEDED') {
        Alert.alert(
          'Limite d\'appareils atteinte',
          `Ce restaurant a atteint sa limite de ${error.maxDevices} appareil(s) connecté(s).\n\nDéconnectez un appareil existant pour continuer.`,
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert('Erreur de connexion', error.message || 'Impossible de se connecter au serveur');
      }
    } finally {
      setAdminLoading(false);
    }
  };

  // Connexion Staff avec nom d'utilisateur et mot de passe
  const handleStaffLogin = async () => {
    if (!staffUsername.trim() || !staffPassword.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer votre nom d\'utilisateur et mot de passe');
      return;
    }

    setStaffLoading(true);
    try {
      const response = await CloudAPI.loginStaffWithPassword(
        cloudConfig.adminEmail, // Email du restaurant
        staffUsername.trim(),
        staffPassword
      );

      if (response.success) {
        // S'assurer que ConnectionManager est en mode cloud
        if (!ConnectionManager.isCloudMode()) {
          await ConnectionManager.updateCloudInfo({
            cloudUrl: serverUrl,
            restaurantId: response.restaurantId,
          });
          await ConnectionManager.forceCloudMode();
        }

        // Sauvegarder l'utilisateur connecté
        const userData = {
          ...response.user,
          token: response.token,
          refreshToken: response.refreshToken,
          restaurantId: response.restaurantId,
          restaurantName: response.restaurant?.name || cloudConfig.restaurantName,
          connectionMode: 'cloud',
        };

        await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(userData));

        // Notifier le parent
        onLoginSuccess?.(userData);
      }

    } catch (error) {
      console.error('[CloudLogin] Erreur login staff:', error);

      if (error.code === 'RESTAURANT_BLOCKED') {
        Alert.alert(
          'Restaurant bloqué',
          'Ce restaurant a été désactivé. Contactez l\'administrateur.',
          [{ text: 'OK' }]
        );
      } else if (error.code === 'DEVICE_LIMIT_EXCEEDED') {
        Alert.alert(
          'Limite d\'appareils atteinte',
          `Limite de ${error.maxDevices} appareil(s) atteinte.\n\nDéconnectez un appareil existant pour continuer.`,
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert('Erreur', error.message || 'Identifiants incorrects');
      }
      setStaffPassword('');
    } finally {
      setStaffLoading(false);
    }
  };

  // Réinitialiser la configuration (déconnecter l'appareil)
  const handleResetConfig = () => {
    Alert.alert(
      'Réinitialiser',
      'Voulez-vous déconnecter cet appareil du restaurant ? Un administrateur devra reconfigurer l\'appareil.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Réinitialiser',
          style: 'destructive',
          onPress: async () => {
            await CloudAPI.logout();
            await AsyncStorage.multiRemove([
              STORAGE_KEYS.CLOUD_CONFIG,
              STORAGE_KEYS.CURRENT_USER,
            ]);
            setIsConfigured(false);
            setCloudConfig(null);
          },
        },
      ]
    );
  };

  // Écran de chargement
  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ========================================
  // ÉCRAN DE CONNEXION STAFF (appareil configuré)
  // ========================================
  if (isConfigured && cloudConfig) {
    return (
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flex1}
        >
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {/* Header */}
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Icon name="arrow-left" size={24} color="#374151" />
              <Text style={styles.backText}>Retour</Text>
            </TouchableOpacity>

            {/* Info Restaurant */}
            <View style={styles.header}>
              <View style={styles.cloudIconCircle}>
                <Icon name="cloud-check" size={40} color="#6366f1" />
              </View>
              <Text style={styles.title}>Mode Cloud</Text>
              <Text style={styles.restaurantName}>{cloudConfig.restaurantName}</Text>

              {/* Badge statut */}
              <View style={[styles.statusBadge, isOnline ? styles.badgeOnline : styles.badgeOffline]}>
                <Icon
                  name={isOnline ? "wifi" : "wifi-off"}
                  size={14}
                  color={isOnline ? "#059669" : "#dc2626"}
                />
                <Text style={[styles.statusText, isOnline ? styles.textOnline : styles.textOffline]}>
                  {isOnline ? 'Connecté' : 'Hors ligne'}
                </Text>
              </View>
            </View>

            {/* Formulaire de connexion */}
            <View style={styles.staffLoginSection}>
              {/* Toggle Admin / Staff */}
              <View style={styles.loginToggle}>
                <TouchableOpacity
                  style={[styles.toggleButton, !showAdminRelogin && styles.toggleButtonActive]}
                  onPress={() => setShowAdminRelogin(false)}
                >
                  <Icon name="account" size={18} color={!showAdminRelogin ? '#fff' : '#6b7280'} />
                  <Text style={[styles.toggleText, !showAdminRelogin && styles.toggleTextActive]}>Staff</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.toggleButton, showAdminRelogin && styles.toggleButtonActive]}
                  onPress={() => setShowAdminRelogin(true)}
                >
                  <Icon name="shield-account" size={18} color={showAdminRelogin ? '#fff' : '#6b7280'} />
                  <Text style={[styles.toggleText, showAdminRelogin && styles.toggleTextActive]}>Admin</Text>
                </TouchableOpacity>
              </View>

              {showAdminRelogin ? (
                /* Formulaire Admin */
                <>
                  <View style={styles.inputContainer}>
                    <Icon name="email-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      value={email}
                      onChangeText={setEmail}
                      placeholder="Email administrateur"
                      placeholderTextColor="#9ca3af"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>

                  <View style={styles.inputContainer}>
                    <Icon name="lock-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Mot de passe"
                      placeholderTextColor="#9ca3af"
                      secureTextEntry={!showPassword}
                    />
                    <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                      <Icon
                        name={showPassword ? "eye-off" : "eye"}
                        size={20}
                        color="#9ca3af"
                      />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.loginButton, adminLoading && styles.buttonDisabled]}
                    onPress={handleAdminLogin}
                    disabled={adminLoading || !isOnline}
                  >
                    {adminLoading ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <>
                        <Icon name="shield-check" size={20} color="#fff" />
                        <Text style={styles.loginButtonText}>Connexion Admin</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              ) : (
                /* Formulaire Staff */
                <>
                  <View style={styles.inputContainer}>
                    <Icon name="account-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      value={staffUsername}
                      onChangeText={setStaffUsername}
                      placeholder="Nom d'utilisateur"
                      placeholderTextColor="#9ca3af"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>

                  <View style={styles.inputContainer}>
                    <Icon name="lock-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      value={staffPassword}
                      onChangeText={setStaffPassword}
                      placeholder="Mot de passe"
                      placeholderTextColor="#9ca3af"
                      secureTextEntry={!showStaffPassword}
                    />
                    <TouchableOpacity onPress={() => setShowStaffPassword(!showStaffPassword)}>
                      <Icon
                        name={showStaffPassword ? "eye-off" : "eye"}
                        size={20}
                        color="#9ca3af"
                      />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.loginButton, staffLoading && styles.buttonDisabled]}
                    onPress={handleStaffLogin}
                    disabled={staffLoading || !isOnline}
                  >
                    {staffLoading ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <>
                        <Icon name="login" size={20} color="#fff" />
                        <Text style={styles.loginButtonText}>Se connecter</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              )}

              {!isOnline && (
                <Text style={styles.offlineNote}>
                  Connexion internet requise
                </Text>
              )}
            </View>

            {/* Actions admin */}
            <TouchableOpacity
              style={styles.resetButton}
              onPress={handleResetConfig}
            >
              <Icon name="logout" size={18} color="#dc2626" />
              <Text style={styles.resetButtonText}>Déconnecter cet appareil</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ========================================
  // ÉCRAN DE CONFIGURATION ADMIN (première fois)
  // ========================================
  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex1}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Header */}
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrow-left" size={24} color="#374151" />
            <Text style={styles.backText}>Retour</Text>
          </TouchableOpacity>

          {/* Logo et titre */}
          <View style={styles.header}>
            <View style={styles.cloudIconCircle}>
              <Icon name="cloud-lock" size={40} color="#6366f1" />
            </View>
            <Text style={styles.title}>Configuration Cloud</Text>
            <Text style={styles.subtitle}>
              Connectez-vous avec l'email administrateur du restaurant.
            </Text>
          </View>

          {/* Indicateur réseau */}
          <View style={[styles.statusBadge, isOnline ? styles.badgeOnline : styles.badgeOffline]}>
            <Icon
              name={isOnline ? "cloud-check" : "cloud-off-outline"}
              size={14}
              color={isOnline ? "#059669" : "#dc2626"}
            />
            <Text style={[styles.statusText, isOnline ? styles.textOnline : styles.textOffline]}>
              {isOnline ? 'Serveur accessible' : 'Serveur non accessible'}
            </Text>
          </View>

          {!isOnline ? (
            <View style={styles.offlineWarning}>
              <Icon name="wifi-off" size={48} color="#dc2626" />
              <Text style={styles.offlineTitle}>Pas de connexion</Text>
              <Text style={styles.offlineText}>
                Une connexion internet est nécessaire pour la configuration initiale.
              </Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={initScreen}
              >
                <Icon name="refresh" size={18} color="#fff" />
                <Text style={styles.retryText}>Réessayer</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* Formulaire Admin */}
              <View style={styles.formContainer}>
                <View style={styles.adminBadge}>
                  <Icon name="shield-account" size={18} color="#6366f1" />
                  <Text style={styles.adminBadgeText}>Connexion Administrateur</Text>
                </View>

                <View style={styles.inputContainer}>
                  <Icon name="email-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Email administrateur"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>

                <View style={styles.inputContainer}>
                  <Icon name="lock-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="Mot de passe"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                    <Icon
                      name={showPassword ? "eye-off" : "eye"}
                      size={20}
                      color="#9ca3af"
                    />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.loginButton, adminLoading && styles.buttonDisabled]}
                  onPress={handleAdminLogin}
                  disabled={adminLoading}
                >
                  {adminLoading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <>
                      <Icon name="cog" size={20} color="#fff" />
                      <Text style={styles.loginButtonText}>Configurer l'appareil</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {/* Info */}
              <View style={styles.infoBox}>
                <Icon name="information-outline" size={20} color="#6366f1" />
                <Text style={styles.infoText}>
                  Cette configuration n'est nécessaire qu'une seule fois.
                  Après, le personnel pourra se connecter avec ses identifiants.
                </Text>
              </View>
            </>
          )}

          {/* Configuration serveur */}
          <TouchableOpacity
            style={styles.configButton}
            onPress={() => setShowServerConfig(!showServerConfig)}
          >
            <Icon name="cog-outline" size={18} color="#6b7280" />
            <Text style={styles.configButtonText}>Configuration serveur</Text>
          </TouchableOpacity>

          {showServerConfig && (
            <View style={styles.configContainer}>
              <Text style={styles.configLabel}>URL du serveur cloud</Text>
              <TextInput
                style={styles.configInput}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="https://api.serveurpro.com"
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={styles.configSaveButton}
                onPress={() => {
                  CloudAPI.setBaseUrl(serverUrl);
                  setShowServerConfig(false);
                  initScreen();
                }}
              >
                <Text style={styles.configSaveText}>Appliquer</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  flex1: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    paddingBottom: 40,
  },

  // Loading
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
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  backText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#374151',
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  cloudIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#ede9fe',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  restaurantName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#6366f1',
    marginTop: 4,
  },

  // Status badge
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignSelf: 'center',
    marginBottom: 24,
  },
  badgeOnline: {
    backgroundColor: '#d1fae5',
  },
  badgeOffline: {
    backgroundColor: '#fee2e2',
  },
  statusText: {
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

  // Staff login section
  staffLoginSection: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  staffLoginTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
    marginBottom: 20,
  },
  // Login toggle (Staff / Admin)
  loginToggle: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    padding: 4,
    marginBottom: 20,
  },
  toggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
  },
  toggleButtonActive: {
    backgroundColor: '#6366f1',
  },
  toggleText: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: '500',
    color: '#6b7280',
  },
  toggleTextActive: {
    color: '#fff',
  },
  offlineNote: {
    marginTop: 12,
    textAlign: 'center',
    color: '#dc2626',
    fontSize: 13,
  },

  // Login button
  loginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6366f1',
    borderRadius: 12,
    paddingVertical: 16,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },

  // Reset button
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    marginTop: 'auto',
  },
  resetButtonText: {
    marginLeft: 8,
    color: '#dc2626',
    fontSize: 14,
  },

  // Offline warning
  offlineWarning: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  offlineTitle: {
    marginTop: 16,
    fontSize: 18,
    fontWeight: '600',
    color: '#dc2626',
  },
  offlineText: {
    marginTop: 8,
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
  },

  // Retry button
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#6366f1',
    borderRadius: 10,
  },
  retryText: {
    marginLeft: 8,
    color: '#fff',
    fontWeight: '600',
  },

  // Form
  formContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    paddingVertical: 8,
    backgroundColor: '#ede9fe',
    borderRadius: 8,
  },
  adminBadgeText: {
    marginLeft: 8,
    color: '#6366f1',
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
    backgroundColor: '#f9fafb',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1f2937',
  },

  // Info box
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#ede9fe',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  infoText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 13,
    color: '#5b21b6',
    lineHeight: 18,
  },

  // Config
  configButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  configButtonText: {
    marginLeft: 6,
    color: '#6b7280',
    fontSize: 14,
  },
  configContainer: {
    marginTop: 12,
    padding: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
  },
  configLabel: {
    fontSize: 14,
    color: '#374151',
    marginBottom: 8,
  },
  configInput: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  configSaveButton: {
    backgroundColor: '#6366f1',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  configSaveText: {
    color: '#fff',
    fontWeight: '600',
  },
});
