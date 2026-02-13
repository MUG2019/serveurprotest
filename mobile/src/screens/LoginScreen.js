/**
 * Ecran de connexion utilisateur - Design moderne
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  StatusBar,
  Image,
} from 'react-native';

// Logo Serveur Pro
const ServeurProLogo = require('../../assets/logo.png');
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';

import { Icon, Button, Input, Card, Badge } from '../components/ui';
import colors from '../theme/colors';
import typography from '../theme/typography';
import { spacing, borderRadius } from '../theme/spacing';
import { getServerUrl, setAuthToken } from '../utils/api';
import { STORAGE_KEYS } from '../utils/constants';
import { isSmallScreen, screenWidth } from '../utils/responsive';
import { useEstablishmentInfo } from '../context/AppContext';

// Libellés et icônes des rôles utilisateur
const ROLE_CONFIG = {
  server: { label: 'Serveur', icon: 'users', color: colors.primary },
  kitchen: { label: 'Cuisine', icon: 'utensils', color: colors.warning },
  admin: { label: 'Administrateur', icon: 'sliders', color: colors.accent },
  stock_manager: { label: 'Gestionnaire Stock', icon: 'package', color: colors.success },
};

// Correspondance entre type d'appareil et rôles autorisés
// L'admin peut se connecter sur tous les appareils
const DEVICE_ROLE_MAP = {
  server: ['server', 'admin'],
  kitchen: ['kitchen', 'admin'],
  admin: ['admin', 'server', 'kitchen', 'stock_manager'], // Appareil admin accepte tous les rôles
  stock_manager: ['stock_manager', 'admin'],
};

// Libellés des types d'appareil
const DEVICE_TYPE_LABELS = {
  server: 'Serveur',
  kitchen: 'Cuisine',
  admin: 'Administration',
  stock_manager: 'Stock',
};

const LoginScreen = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('checking'); // checking, connected, error

  // Récupérer les informations de l'établissement
  const establishmentInfo = useEstablishmentInfo();
  const establishmentName = establishmentInfo?.name || 'Serveur Pro';

  // Tester la connexion au démarrage
  useEffect(() => {
    const checkConnection = async () => {
      try {
        // Charger l'URL du serveur pour affichage
        const url = await getServerUrl();
        setServerUrl(url);

        // Tester la connexion
        try {
          const response = await fetch(`${url}/api/health`, {
            method: 'GET',
          });
          setConnectionStatus(response.ok ? 'connected' : 'error');
        } catch (e) {
          setConnectionStatus('error');
        }
      } catch (error) {
        console.error('Erreur connexion:', error);
        setConnectionStatus('error');
      }
    };
    checkConnection();
  }, []);

  // Fonction pour réinitialiser la configuration
  const handleReconfigure = async () => {
    Alert.alert(
      'Reconfigurer',
      'Voulez-vous vraiment effacer la configuration et reconfigurer l\'application?\n\nL\'application va redémarrer.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Reconfigurer',
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.clear();
              Toast.show({
                type: 'success',
                text1: 'Configuration effacée',
                text2: 'Fermez et rouvrez l\'application',
              });
              setTimeout(() => {
                Alert.alert(
                  'Redémarrage requis',
                  'Veuillez fermer complètement l\'application et la rouvrir.',
                  [{ text: 'OK' }]
                );
              }, 500);
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible d\'effacer la configuration',
              });
            }
          }
        }
      ]
    );
  };

  const handleLogin = async () => {
    if (!username.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Champ requis',
        text2: 'Veuillez entrer votre nom d\'utilisateur',
      });
      return;
    }

    if (!password) {
      Toast.show({
        type: 'error',
        text1: 'Champ requis',
        text2: 'Veuillez entrer votre mot de passe',
      });
      return;
    }

    setLoading(true);
    try {
      const serverUrl = await getServerUrl();
      const response = await fetch(`${serverUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      if (!response.ok) {
        throw new Error(`Erreur serveur: ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        // La nouvelle réponse contient { user, token, expiresIn }
        const { user, token, expiresIn } = data.data;

        // Vérifier que le rôle de l'utilisateur correspond au type d'appareil
        const deviceInfoStr = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_INFO);
        if (deviceInfoStr) {
          const deviceInfo = JSON.parse(deviceInfoStr);
          const deviceType = deviceInfo.deviceType;
          const allowedRoles = DEVICE_ROLE_MAP[deviceType] || [];

          if (!allowedRoles.includes(user.role)) {
            const deviceLabel = DEVICE_TYPE_LABELS[deviceType] || deviceType;
            const roleLabel = ROLE_CONFIG[user.role]?.label || user.role;

            Toast.show({
              type: 'error',
              text1: 'Accès refusé',
              text2: `Un ${roleLabel} ne peut pas se connecter sur un appareil ${deviceLabel}`,
              visibilityTime: 4000,
            });
            setLoading(false);
            return;
          }
        }

        // Stocker le token JWT
        if (token) {
          await setAuthToken(token, expiresIn || '7d');
        }

        // Stocker l'utilisateur
        await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));

        // Récupérer les infos du rôle pour le message de bienvenue
        const roleConfig = ROLE_CONFIG[user.role] || { label: user.role };

        Toast.show({
          type: 'success',
          text1: `Bienvenue, ${user.full_name}`,
          text2: `Connecté en tant que ${roleConfig.label}`,
        });
        onLoginSuccess(user);
      } else {
        throw new Error(data.error || 'Identifiants incorrects');
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Connexion échouée',
        text2: error.message || 'Vérifiez vos identifiants',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* En-tête avec logo */}
          <View style={styles.header}>
            <Image source={ServeurProLogo} style={styles.logoImage} resizeMode="contain" />
            <Text style={styles.title}>{establishmentName}</Text>
            <Text style={styles.subtitle}>Connectez-vous pour continuer</Text>
          </View>

          {/* Formulaire */}
          <Card style={styles.formCard} padding="lg">
            <Input
              label="Nom d'utilisateur"
              placeholder="Entrez votre identifiant"
              value={username}
              onChangeText={setUsername}
              leftIcon="user"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />

            <Input
              label="Mot de passe"
              placeholder="Entrez votre mot de passe"
              value={password}
              onChangeText={setPassword}
              leftIcon="lock"
              secureTextEntry
              autoCapitalize="none"
              editable={!loading}
            />

            <Button
              title="Se connecter"
              onPress={handleLogin}
              loading={loading}
              disabled={loading}
              icon="login"
              fullWidth
              size="lg"
              style={styles.loginButton}
            />
          </Card>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={styles.helpText}>
              Contactez l'administrateur si vous n'avez pas de compte
            </Text>

            {/* Statut de connexion */}
            <View style={styles.statusContainer}>
              <View style={styles.statusRow}>
                <Icon
                  name={connectionStatus === 'connected' ? 'wifi' : 'wifiOff'}
                  size={14}
                  color={connectionStatus === 'connected' ? colors.success : colors.error}
                />
                <Text style={[
                  styles.statusText,
                  connectionStatus === 'error' && styles.statusError
                ]}>
                  {connectionStatus === 'checking' && 'Connexion...'}
                  {connectionStatus === 'connected' && 'Connecté au serveur'}
                  {connectionStatus === 'error' && 'Serveur inaccessible'}
                </Text>
              </View>

              <Text style={styles.serverUrlText} numberOfLines={1}>
                {serverUrl}
              </Text>

              <Button
                title="Reconfigurer"
                onPress={handleReconfigure}
                variant="ghost"
                size="sm"
                icon="settings"
                style={styles.reconfigButton}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: spacing.xxxl,
  },
  logoImage: {
    width: 120,
    height: 120,
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  deviceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.accentBg,
    borderRadius: borderRadius.round,
    borderWidth: 1,
    borderColor: colors.accent + '30',
  },
  deviceIcon: {
    marginRight: spacing.sm,
  },
  deviceText: {
    ...typography.captionMedium,
    color: colors.accent,
  },

  // Form
  formCard: {
    marginBottom: spacing.xxl,
  },
  loginButton: {
    marginTop: spacing.md,
  },

  // Footer
  footer: {
    alignItems: 'center',
  },
  helpText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  statusContainer: {
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    width: '100%',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  statusText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginLeft: spacing.sm,
  },
  statusError: {
    color: colors.error,
  },
  serverUrlText: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  reconfigButton: {
    marginTop: spacing.xs,
  },
});

export default LoginScreen;
