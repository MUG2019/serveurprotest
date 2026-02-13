/**
 * Écran de configuration initiale de l'appareil
 * Design moderne et épuré
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  Image,
} from 'react-native';

// Logo Serveur Pro
const ServeurProLogo = require('../../../assets/logo.png');
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import * as Device from 'expo-device';

import DatabaseService from '../../services/DatabaseService';
import SocketService from '../../services/SocketService';
import NotificationService from '../../services/NotificationService';
import { Icon, Button, Input, Card } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { STORAGE_KEYS, DEFAULT_SERVER_CONFIG, DEVICE_TYPE } from '../../utils/constants';
import { isValidIP, isValidHost, isValidPort, generateId } from '../../utils/helpers';

// Modes de connexion
const CONNECTION_MODES = {
  LOCAL: 'local',
  REMOTE: 'remote',
};

// Types d'appareils avec labels et icônes
const DEVICE_TYPE_OPTIONS = [
  { value: DEVICE_TYPE.SERVER, label: 'Serveur', icon: 'user', description: 'Prise de commandes en salle' },
  { value: DEVICE_TYPE.KITCHEN, label: 'Cuisine', icon: 'coffee', description: 'Affichage des commandes en cuisine' },
  { value: DEVICE_TYPE.ADMIN, label: 'Administration', icon: 'settings', description: 'Gestion complète du restaurant' },
  { value: DEVICE_TYPE.STOCK_MANAGER, label: 'Stock', icon: 'package', description: 'Gestion des stocks et inventaire' },
];

const DeviceSetupScreen = ({ navigation, onConfigurationComplete }) => {
  const [step, setStep] = useState(1);
  const [connectionMode, setConnectionMode] = useState(CONNECTION_MODES.LOCAL);
  const [serverHost, setServerHost] = useState('');
  const [serverPort, setServerPort] = useState(DEFAULT_SERVER_CONFIG.port);
  const [remoteDomain, setRemoteDomain] = useState('');
  const [deviceName, setDeviceName] = useState(Device.deviceName || 'Tablette');
  const [deviceType, setDeviceType] = useState(DEVICE_TYPE.SERVER);
  const [loading, setLoading] = useState(false);

  const handleServerConfig = async () => {
    if (connectionMode === CONNECTION_MODES.LOCAL) {
      // Mode local: valider IP et port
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
      // Mode distant: valider le domaine
      if (!isValidHost(remoteDomain)) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Domaine invalide (ex: api.monrestaurant.com)',
        });
        return;
      }
    }

    setStep(2);
  };

  const handleComplete = async () => {
    if (!deviceName.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom de l\'appareil est requis',
      });
      return;
    }

    setLoading(true);

    try {
      // Sauvegarder la configuration serveur
      let serverConfig;
      if (connectionMode === CONNECTION_MODES.LOCAL) {
        serverConfig = {
          protocol: 'http',
          host: serverHost,
          port: serverPort,
          mode: CONNECTION_MODES.LOCAL,
        };
      } else {
        serverConfig = {
          protocol: 'https',
          host: remoteDomain,
          port: '443',
          mode: CONNECTION_MODES.REMOTE,
        };
      }
      await AsyncStorage.setItem(STORAGE_KEYS.SERVER_CONFIG, JSON.stringify(serverConfig));

      // Sauvegarder les infos appareil avec le type
      const deviceInfo = {
        deviceId: generateId(),
        deviceName: deviceName.trim(),
        deviceType: deviceType,
      };
      await AsyncStorage.setItem(STORAGE_KEYS.DEVICE_INFO, JSON.stringify(deviceInfo));

      // Initialiser la base de données
      await DatabaseService.init();

      // Initialiser les services
      await NotificationService.init();
      await SocketService.init();

      Toast.show({
        type: 'success',
        text1: 'Configuration terminée',
        text2: 'Vous pouvez maintenant vous connecter',
      });

      // Notifier l'application que la configuration est terminée
      if (onConfigurationComplete) {
        onConfigurationComplete();
      }

    } catch (error) {
      console.error('Erreur lors de la configuration:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de terminer la configuration',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* En-tête */}
          <View style={styles.header}>
            <Image source={ServeurProLogo} style={styles.logoImage} resizeMode="contain" />
            <Text style={styles.title}>Serveur Pro</Text>
            <Text style={styles.subtitle}>Configuration initiale</Text>

            {/* Indicateur d'étapes */}
            <View style={styles.stepsIndicator}>
              <View style={[styles.stepDot, step >= 1 && styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={[styles.stepDot, step >= 2 && styles.stepDotActive]} />
            </View>
          </View>

          {/* Contenu */}
          <Card style={styles.formCard} padding="lg">
            {step === 1 ? (
              <>
                <View style={styles.stepHeader}>
                  <View style={styles.stepBadge}>
                    <Text style={styles.stepBadgeText}>1</Text>
                  </View>
                  <Text style={styles.stepTitle}>Serveur</Text>
                </View>
                <Text style={styles.stepDescription}>
                  Configurez la connexion au serveur principal
                </Text>

                {/* Toggle Local / Distant */}
                <View style={styles.connectionModeContainer}>
                  <TouchableOpacity
                    style={[
                      styles.connectionModeButton,
                      connectionMode === CONNECTION_MODES.LOCAL && styles.connectionModeButtonActive
                    ]}
                    onPress={() => setConnectionMode(CONNECTION_MODES.LOCAL)}
                  >
                    <Icon
                      name="wifi"
                      size={18}
                      color={connectionMode === CONNECTION_MODES.LOCAL ? '#fff' : colors.textSecondary}
                    />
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
                    <Icon
                      name="globe"
                      size={18}
                      color={connectionMode === CONNECTION_MODES.REMOTE ? '#fff' : colors.textSecondary}
                    />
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
                    <Input
                      label="Adresse IP du serveur"
                      placeholder="192.168.1.100"
                      value={serverHost}
                      onChangeText={setServerHost}
                      leftIcon="hash"
                      keyboardType="numeric"
                      autoFocus
                    />

                    <Input
                      label="Port"
                      placeholder="3000"
                      value={serverPort}
                      onChangeText={setServerPort}
                      leftIcon="hash"
                      keyboardType="numeric"
                    />
                  </>
                ) : (
                  <>
                    <View style={styles.remoteInfoBox}>
                      <Icon name="info" size={16} color={colors.primary} />
                      <Text style={styles.remoteInfoText}>
                        Utilisez l'URL fournie par Cloudflare Tunnel pour acceder au serveur depuis n'importe ou.
                      </Text>
                    </View>

                    <Input
                      label="Domaine du serveur"
                      placeholder="api.monrestaurant.com"
                      value={remoteDomain}
                      onChangeText={setRemoteDomain}
                      leftIcon="globe"
                      keyboardType="url"
                      autoCapitalize="none"
                      autoFocus
                    />
                  </>
                )}

                <Button
                  title="Continuer"
                  onPress={handleServerConfig}
                  icon="arrowRight"
                  fullWidth
                  size="lg"
                />
              </>
            ) : (
              <>
                <View style={styles.stepHeader}>
                  <View style={styles.stepBadge}>
                    <Text style={styles.stepBadgeText}>2</Text>
                  </View>
                  <Text style={styles.stepTitle}>Appareil</Text>
                </View>
                <Text style={styles.stepDescription}>
                  Configurez cet appareil
                </Text>

                <Input
                  label="Nom de l'appareil"
                  placeholder="Ex: Tablette Salle 1, iPad Terrasse..."
                  value={deviceName}
                  onChangeText={setDeviceName}
                  leftIcon="smartphone"
                  autoFocus
                />

                {/* Sélection du type d'appareil */}
                <Text style={styles.deviceTypeLabel}>Type d'appareil</Text>
                <View style={styles.deviceTypeContainer}>
                  {DEVICE_TYPE_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.value}
                      style={[
                        styles.deviceTypeOption,
                        deviceType === option.value && styles.deviceTypeOptionActive
                      ]}
                      onPress={() => setDeviceType(option.value)}
                    >
                      <Icon
                        name={option.icon}
                        size={24}
                        color={deviceType === option.value ? colors.primary : colors.textSecondary}
                      />
                      <Text style={[
                        styles.deviceTypeOptionLabel,
                        deviceType === option.value && styles.deviceTypeOptionLabelActive
                      ]}>
                        {option.label}
                      </Text>
                      <Text style={styles.deviceTypeOptionDescription}>
                        {option.description}
                      </Text>
                      {deviceType === option.value && (
                        <View style={styles.deviceTypeCheckmark}>
                          <Icon name="check" size={16} color="#fff" />
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.buttonRow}>
                  <Button
                    title="Retour"
                    onPress={() => setStep(1)}
                    variant="outline"
                    icon="arrowLeft"
                    style={styles.backButton}
                  />
                  <Button
                    title={loading ? 'Configuration...' : 'Terminer'}
                    onPress={handleComplete}
                    loading={loading}
                    disabled={loading}
                    icon="check"
                    style={styles.completeButton}
                  />
                </View>
              </>
            )}
          </Card>

          {/* Footer */}
          <View style={styles.footer}>
            <Icon name={connectionMode === CONNECTION_MODES.LOCAL ? 'wifi' : 'globe'} size={16} color={colors.textWhite + '80'} />
            <Text style={styles.footerText}>
              {connectionMode === CONNECTION_MODES.LOCAL
                ? "Assurez-vous d'etre connecte au meme reseau que le serveur"
                : "Acces distant via Cloudflare Tunnel (HTTPS securise)"}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: spacing.xxxl,
  },
  logoImage: {
    width: 130,
    height: 130,
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h1,
    color: colors.textWhite,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.body1,
    color: colors.textWhite + 'CC',
    marginBottom: spacing.xl,
  },
  stepsIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.textWhite + '40',
  },
  stepDotActive: {
    backgroundColor: colors.textWhite,
  },
  stepLine: {
    width: 40,
    height: 2,
    backgroundColor: colors.textWhite + '40',
    marginHorizontal: spacing.sm,
  },

  // Form Card
  formCard: {
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  stepBadgeText: {
    ...typography.captionMedium,
    color: colors.textWhite,
    fontWeight: '700',
  },
  stepTitle: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  stepDescription: {
    ...typography.body2,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },

  // Info Box
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.primaryBg || colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xl,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  infoBoxText: {
    ...typography.body2,
    color: colors.textSecondary,
    flex: 1,
  },

  // Connection Mode Toggle
  connectionModeContainer: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    padding: 4,
    marginBottom: spacing.lg,
  },
  connectionModeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  connectionModeButtonActive: {
    backgroundColor: colors.accent,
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
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.primaryBg || colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  remoteInfoText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },

  // Device Type Selection
  deviceTypeLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  deviceTypeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  deviceTypeOption: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  deviceTypeOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryBg || colors.background,
  },
  deviceTypeOptionLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginTop: spacing.xs,
  },
  deviceTypeOptionLabelActive: {
    color: colors.primary,
  },
  deviceTypeOptionDescription: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  deviceTypeCheckmark: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Buttons
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  backButton: {
    flex: 1,
  },
  completeButton: {
    flex: 2,
  },

  // Footer
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xxl,
    gap: spacing.sm,
  },
  footerText: {
    ...typography.caption,
    color: colors.textWhite + '80',
    textAlign: 'center',
  },
});

export default DeviceSetupScreen;
