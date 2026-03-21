/**
 * Écran de configuration et paramètres
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Switch, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import * as Device from 'expo-device';

import SocketService from '../../services/SocketService';
import NotificationService from '../../services/NotificationService';
import LogoutButton from '../../components/LogoutButton';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { STORAGE_KEYS, DEFAULT_SERVER_CONFIG } from '../../utils/constants';
import { isValidIP, isValidHost, isValidPort, generateId } from '../../utils/helpers';
import { Icon, ConnectionModeSelector } from '../../components/ui';

// Modes de connexion
const CONNECTION_MODES = {
  LOCAL: 'local',
  REMOTE: 'remote',
};

const SettingsScreen = ({ navigation, onLogout, currentUser }) => {
  const [connectionMode, setConnectionMode] = useState(CONNECTION_MODES.LOCAL);
  const [serverHost, setServerHost] = useState(DEFAULT_SERVER_CONFIG.host);
  const [serverPort, setServerPort] = useState(DEFAULT_SERVER_CONFIG.port);
  const [remoteDomain, setRemoteDomain] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    loadSettings();
    setConnected(SocketService.isConnected());

    const handleConnected = () => setConnected(true);
    const handleDisconnected = () => setConnected(false);

    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);

    return () => {
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
    };
  }, []);

  const loadSettings = async () => {
    try {
      // Configuration serveur
      const serverConfigStr = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_CONFIG);
      if (serverConfigStr) {
        const config = JSON.parse(serverConfigStr);
        // Determiner le mode de connexion
        if (config.mode === CONNECTION_MODES.REMOTE || config.protocol === 'https') {
          setConnectionMode(CONNECTION_MODES.REMOTE);
          setRemoteDomain(config.host);
        } else {
          setConnectionMode(CONNECTION_MODES.LOCAL);
          setServerHost(config.host);
          setServerPort(config.port || '3000');
        }
      }

      // Informations appareil
      const deviceInfoStr = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_INFO);
      if (deviceInfoStr) {
        const info = JSON.parse(deviceInfoStr);
        setDeviceName(info.deviceName || '');
        setDeviceId(info.deviceId || '');
      } else {
        // Générer un ID si c'est la première fois
        const newId = generateId();
        setDeviceId(newId);
        setDeviceName(`${Device.deviceName || 'Tablette'}`);
      }

      // Paramètres notifications
      const settingsStr = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (settingsStr) {
        const settings = JSON.parse(settingsStr);
        setSoundEnabled(settings.sound !== false);
        setVibrationEnabled(settings.vibration !== false);
        setNotificationsEnabled(settings.notifications !== false);
      }
    } catch (error) {
      console.error('Erreur lors du chargement des paramètres:', error);
    }
  };

  const saveServerConfig = async () => {
    if (connectionMode === CONNECTION_MODES.LOCAL) {
      if (!isValidIP(serverHost)) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Adresse IP invalide',
        });
        return;
      }

      if (!isValidPort(serverPort)) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Port invalide',
        });
        return;
      }
    } else {
      if (!isValidHost(remoteDomain)) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Domaine invalide',
        });
        return;
      }
    }

    try {
      let config;
      if (connectionMode === CONNECTION_MODES.LOCAL) {
        config = {
          protocol: 'http',
          host: serverHost,
          port: serverPort,
          mode: CONNECTION_MODES.LOCAL,
        };
      } else {
        config = {
          protocol: 'https',
          host: remoteDomain,
          port: '443',
          mode: CONNECTION_MODES.REMOTE,
        };
      }

      await AsyncStorage.setItem(STORAGE_KEYS.SERVER_CONFIG, JSON.stringify(config));

      Toast.show({
        type: 'success',
        text1: 'Configuration sauvegardee',
        text2: 'Redemarrez l\'application pour appliquer les changements',
      });
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de sauvegarder la configuration',
      });
    }
  };

  const saveDeviceInfo = async () => {
    if (!deviceName.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom de l\'appareil est requis',
      });
      return;
    }

    try {
      const info = {
        deviceId,
        deviceName: deviceName.trim(),
      };

      await AsyncStorage.setItem(STORAGE_KEYS.DEVICE_INFO, JSON.stringify(info));

      Toast.show({
        type: 'success',
        text1: 'Informations sauvegardées',
      });
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de sauvegarder les informations',
      });
    }
  };

  const saveNotificationSettings = async () => {
    try {
      const settings = {
        sound: soundEnabled,
        vibration: vibrationEnabled,
        notifications: notificationsEnabled,
      };

      await NotificationService.saveSettings(settings);

      Toast.show({
        type: 'success',
        text1: 'Paramètres sauvegardés',
      });
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de sauvegarder les paramètres',
      });
    }
  };

  const testConnection = async () => {
    setTesting(true);

    try {
      // Sauvegarder temporairement la config
      await saveServerConfig();

      // Tenter de se connecter
      await SocketService.disconnect();
      await SocketService.init();

      // Attendre un peu pour voir si la connexion s'établit
      await new Promise(resolve => setTimeout(resolve, 3000));

      if (SocketService.isConnected()) {
        Toast.show({
          type: 'success',
          text1: 'Connexion réussie',
          text2: 'Le serveur est accessible',
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Échec de connexion',
          text2: 'Vérifiez l\'adresse IP et le port',
        });
      }
    } catch (error) {
      console.error('Erreur lors du test:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message,
      });
    } finally {
      setTesting(false);
    }
  };

  const clearData = () => {
    Alert.alert(
      'Réinitialiser les données',
      'Êtes-vous sûr de vouloir supprimer toutes les données locales ? Cette action est irréversible.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Réinitialiser',
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.multiRemove([
                STORAGE_KEYS.SERVER_CONFIG,
                STORAGE_KEYS.DEVICE_INFO,
                STORAGE_KEYS.SETTINGS,
              ]);

              Toast.show({
                type: 'success',
                text1: 'Données effacées',
                text2: 'Redémarrez l\'application',
              });
            } catch (error) {
              console.error('Erreur lors de la réinitialisation:', error);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>⚙️ Paramètres</Text>
        <View style={styles.headerRight}>
          <LogoutButton onLogout={onLogout} />
          <View style={[styles.statusDot, connected ? styles.statusConnected : styles.statusDisconnected]} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Configuration serveur */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Serveur</Text>

          {/* Toggle Local / Distant */}
          <View style={styles.connectionModeContainer}>
            <TouchableOpacity
              style={[
                styles.connectionModeButton,
                connectionMode === CONNECTION_MODES.LOCAL && styles.connectionModeButtonActive
              ]}
              onPress={() => setConnectionMode(CONNECTION_MODES.LOCAL)}
            >
              <Text style={[
                styles.connectionModeText,
                connectionMode === CONNECTION_MODES.LOCAL && styles.connectionModeTextActive
              ]}>
                Reseau Local
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.connectionModeButton,
                connectionMode === CONNECTION_MODES.REMOTE && styles.connectionModeButtonActive
              ]}
              onPress={() => setConnectionMode(CONNECTION_MODES.REMOTE)}
            >
              <Text style={[
                styles.connectionModeText,
                connectionMode === CONNECTION_MODES.REMOTE && styles.connectionModeTextActive
              ]}>
                Acces Distant
              </Text>
            </TouchableOpacity>
          </View>

          {connectionMode === CONNECTION_MODES.LOCAL ? (
            <>
              <Text style={styles.label}>Adresse IP du serveur</Text>
              <TextInput
                style={styles.input}
                value={serverHost}
                onChangeText={setServerHost}
                placeholder="192.168.1.100"
                keyboardType="numeric"
                placeholderTextColor={colors.textLight}
              />

              <Text style={styles.label}>Port</Text>
              <TextInput
                style={styles.input}
                value={serverPort}
                onChangeText={setServerPort}
                placeholder="3000"
                keyboardType="numeric"
                placeholderTextColor={colors.textLight}
              />
            </>
          ) : (
            <>
              <View style={styles.remoteInfoBox}>
                <Text style={styles.remoteInfoText}>
                  Utilisez l'URL Cloudflare Tunnel pour acceder au serveur depuis n'importe ou.
                </Text>
              </View>

              <Text style={styles.label}>Domaine du serveur</Text>
              <TextInput
                style={styles.input}
                value={remoteDomain}
                onChangeText={setRemoteDomain}
                placeholder="api.monrestaurant.com"
                keyboardType="url"
                autoCapitalize="none"
                placeholderTextColor={colors.textLight}
              />
            </>
          )}

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.button, styles.buttonSecondary]}
              onPress={saveServerConfig}
            >
              <Text style={styles.buttonSecondaryText}>Sauvegarder</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.buttonPrimary, testing && styles.buttonDisabled]}
              onPress={testConnection}
              disabled={testing}
            >
              <Text style={styles.buttonPrimaryText}>
                {testing ? 'Test en cours...' : 'Tester connexion'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Mode de connexion Cloud/Local */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mode de connexion</Text>
          <ConnectionModeSelector
            style={{ padding: 0 }}
            onModeChange={(mode) => {
              Toast.show({
                type: 'success',
                text1: 'Mode changé',
                text2: mode === 'auto' ? 'Mode automatique activé' : `Mode ${mode} forcé`,
              });
            }}
          />
        </View>

        {/* Informations appareil */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Appareil</Text>

          <Text style={styles.label}>ID de l'appareil</Text>
          <TextInput
            style={[styles.input, styles.inputDisabled]}
            value={deviceId}
            editable={false}
          />

          <Text style={styles.label}>Nom de l'appareil</Text>
          <TextInput
            style={styles.input}
            value={deviceName}
            onChangeText={setDeviceName}
            placeholder="Nom de la tablette"
            placeholderTextColor={colors.textLight}
          />

          <View style={styles.infoBox}>
            <Icon name="info" size={16} color={colors.primary} />
            <Text style={styles.infoBoxText}>
              L'interface affichée dépend du compte utilisateur connecté (Serveur, Cuisine, Admin, Stock).
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.button, styles.buttonSecondary, styles.fullWidth]}
            onPress={saveDeviceInfo}
          >
            <Text style={styles.buttonSecondaryText}>Sauvegarder</Text>
          </TouchableOpacity>
        </View>

        {/* Notifications */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notifications</Text>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Sons</Text>
            <Switch
              value={soundEnabled}
              onValueChange={setSoundEnabled}
              trackColor={{ false: colors.disabled, true: colors.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Vibrations</Text>
            <Switch
              value={vibrationEnabled}
              onValueChange={setVibrationEnabled}
              trackColor={{ false: colors.disabled, true: colors.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Notifications</Text>
            <Switch
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
              trackColor={{ false: colors.disabled, true: colors.primary }}
            />
          </View>

          <TouchableOpacity
            style={[styles.button, styles.buttonSecondary, styles.fullWidth]}
            onPress={saveNotificationSettings}
          >
            <Text style={styles.buttonSecondaryText}>Sauvegarder</Text>
          </TouchableOpacity>
        </View>

        {/* Mon Compte */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mon Compte</Text>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Profile')}
          >
            <Text style={styles.menuIcon}>👤</Text>
            <Text style={styles.menuText}>Mon profil</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Gestion */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Gestion</Text>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('RestaurantInfo')}
          >
            <Text style={styles.menuIcon}>🏪</Text>
            <Text style={styles.menuText}>Informations restaurant</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('ZonesManagement')}
          >
            <Text style={styles.menuIcon}>🗺️</Text>
            <Text style={styles.menuText}>Zones du restaurant</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('TablesManagement')}
          >
            <Text style={styles.menuIcon}>🪑</Text>
            <Text style={styles.menuText}>Gestion des tables</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('PaymentMethods')}
          >
            <Text style={styles.menuIcon}>💳</Text>
            <Text style={styles.menuText}>Méthodes de paiement</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Expenses')}
          >
            <Text style={styles.menuIcon}>💸</Text>
            <Text style={styles.menuText}>Dépenses</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('ExpenseCategories')}
          >
            <Text style={styles.menuIcon}>📁</Text>
            <Text style={styles.menuText}>Catégories de dépenses</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('UsersManagement')}
          >
            <Text style={styles.menuIcon}>👥</Text>
            <Text style={styles.menuText}>Utilisateurs</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('CategoriesManagement')}
          >
            <Text style={styles.menuIcon}>🏷️</Text>
            <Text style={styles.menuText}>Catégories menu</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Alerts')}
          >
            <Text style={styles.menuIcon}>🔔</Text>
            <Text style={styles.menuText}>Alertes</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Backups')}
          >
            <Text style={styles.menuIcon}>💾</Text>
            <Text style={styles.menuText}>Sauvegardes</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('AuditLogs')}
          >
            <Text style={styles.menuIcon}>📋</Text>
            <Text style={styles.menuText}>Logs d'audit</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('StaffPerformance')}
          >
            <Text style={styles.menuIcon}>📊</Text>
            <Text style={styles.menuText}>Performance du personnel</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Reports')}
          >
            <Text style={styles.menuIcon}>📈</Text>
            <Text style={styles.menuText}>Rapports complets</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Actions</Text>

          <TouchableOpacity
            style={[styles.button, styles.buttonDanger, styles.fullWidth]}
            onPress={clearData}
          >
            <Text style={styles.buttonDangerText}>Réinitialiser les données</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statusConnected: {
    backgroundColor: colors.success,
  },
  statusDisconnected: {
    backgroundColor: colors.error,
  },
  content: {
    padding: spacing.xl,
  },
  section: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.md,
  },
  sectionTitle: {
    ...typography.h5,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.primaryBg || colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  infoBoxText: {
    ...typography.body2,
    color: colors.textSecondary,
    flex: 1,
  },
  input: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    ...typography.body1,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  inputDisabled: {
    backgroundColor: colors.backgroundDark,
    color: colors.textLight,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  button: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    ...shadows.sm,
  },
  fullWidth: {
    flex: 1,
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
  },
  buttonPrimaryText: {
    ...typography.button,
    color: colors.textWhite,
  },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  buttonSecondaryText: {
    ...typography.button,
    color: colors.textPrimary,
  },
  buttonDanger: {
    backgroundColor: colors.error,
  },
  buttonDangerText: {
    ...typography.button,
    color: colors.textWhite,
  },
  buttonDisabled: {
    backgroundColor: colors.disabled,
  },
  radioGroup: {
    marginBottom: spacing.lg,
  },
  radioButton: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    borderWidth: 2,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  radioButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    ...shadows.md,
  },
  radioText: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  radioTextActive: {
    color: colors.textWhite,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.md,
  },
  switchLabel: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  menuIcon: {
    fontSize: 20,
    marginRight: spacing.md,
  },
  menuText: {
    ...typography.body1,
    color: colors.textPrimary,
    flex: 1,
  },
  menuArrow: {
    fontSize: 24,
    color: colors.textLight,
  },
  // Connection Mode Toggle
  connectionModeContainer: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: 4,
    marginBottom: spacing.lg,
  },
  connectionModeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.sm,
  },
  connectionModeButtonActive: {
    backgroundColor: colors.primary,
  },
  connectionModeText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  connectionModeTextActive: {
    color: '#fff',
  },
  remoteInfoBox: {
    backgroundColor: colors.primaryBg || '#E3F2FD',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  remoteInfoText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});

export default SettingsScreen;
