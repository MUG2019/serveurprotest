/**
 * ConnectionModeSelector - Permet de choisir le mode de connexion
 * Auto (par défaut), Local forcé, ou Cloud forcé
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { CONNECTION_MODE } from '../../utils/constants';
import ConnectionManager from '../../services/ConnectionManager';

const ConnectionModeSelector = ({ onModeChange, style }) => {
  const [currentMode, setCurrentMode] = useState('auto');
  const [isConnected, setIsConnected] = useState(false);
  const [canUseCloud, setCanUseCloud] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadCurrentState();

    // Écouter les changements de mode
    const unsubscribe = ConnectionManager.addListener((event, data) => {
      if (event === 'mode_changed' || event === 'mode_forced') {
        loadCurrentState();
      }
    });

    return unsubscribe;
  }, []);

  const loadCurrentState = () => {
    const state = ConnectionManager.getState();
    setCurrentMode(state.forcedMode || 'auto');
    setIsConnected(state.isInitialized);
    setCanUseCloud(state.canUseCloud);
  };

  const handleSelectMode = async (mode) => {
    if (mode === currentMode) return;

    setLoading(true);

    try {
      if (mode === 'auto') {
        await ConnectionManager.setAutoMode();
      } else if (mode === CONNECTION_MODE.CLOUD) {
        if (!canUseCloud) {
          Alert.alert(
            'Cloud non configuré',
            'La connexion cloud nécessite une clé de licence. Connectez-vous d\'abord au serveur local pour synchroniser les informations.',
            [{ text: 'OK' }]
          );
          setLoading(false);
          return;
        }
        await ConnectionManager.forceCloudMode();
      } else if (mode === CONNECTION_MODE.LOCAL) {
        await ConnectionManager.forceLocalMode();
      }

      setCurrentMode(mode);
      onModeChange?.(mode);
    } catch (error) {
      console.error('Erreur changement de mode:', error);
      Alert.alert('Erreur', 'Impossible de changer le mode de connexion');
    }

    setLoading(false);
  };

  const modes = [
    {
      id: 'auto',
      label: 'Automatique',
      description: 'Priorité local, bascule vers cloud si indisponible',
      icon: 'refresh',
      color: colors.primary,
    },
    {
      id: CONNECTION_MODE.LOCAL,
      label: 'Local uniquement',
      description: 'Se connecter au serveur du restaurant',
      icon: 'server',
      color: colors.success,
    },
    {
      id: CONNECTION_MODE.CLOUD,
      label: 'Cloud uniquement',
      description: 'Travailler à distance via internet',
      icon: 'cloud',
      color: colors.warning,
      disabled: !canUseCloud,
    },
  ];

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>Mode de connexion</Text>
      <Text style={styles.subtitle}>
        Choisissez comment l'app se connecte au serveur
      </Text>

      {modes.map((mode) => (
        <TouchableOpacity
          key={mode.id}
          style={[
            styles.modeCard,
            currentMode === mode.id && styles.modeCardActive,
            mode.disabled && styles.modeCardDisabled,
          ]}
          onPress={() => handleSelectMode(mode.id)}
          disabled={loading || mode.disabled}
        >
          <View style={[styles.iconContainer, { backgroundColor: mode.color + '20' }]}>
            <Icon name={mode.icon} size={24} color={mode.color} />
          </View>

          <View style={styles.modeInfo}>
            <Text style={[
              styles.modeLabel,
              mode.disabled && styles.modeLabelDisabled
            ]}>
              {mode.label}
            </Text>
            <Text style={[
              styles.modeDescription,
              mode.disabled && styles.modeDescriptionDisabled
            ]}>
              {mode.description}
            </Text>
          </View>

          {currentMode === mode.id && (
            <Icon name="checkCircle" size={24} color={colors.success} />
          )}

          {mode.disabled && (
            <Icon name="lock" size={20} color={colors.textMuted} />
          )}
        </TouchableOpacity>
      ))}

      {!canUseCloud && (
        <View style={styles.infoBox}>
          <Icon name="info" size={16} color={colors.info} />
          <Text style={styles.infoText}>
            Le mode cloud sera disponible après synchronisation avec le serveur local.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: spacing.md,
  },
  title: {
    ...typography.h3,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.body2,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  modeCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight || colors.primary + '10',
  },
  modeCardDisabled: {
    opacity: 0.5,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  modeInfo: {
    flex: 1,
  },
  modeLabel: {
    ...typography.body1,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 2,
  },
  modeLabelDisabled: {
    color: colors.textMuted,
  },
  modeDescription: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  modeDescriptionDisabled: {
    color: colors.textMuted,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.infoBg || '#E0F2FE',
    borderRadius: borderRadius.md,
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  infoText: {
    ...typography.caption,
    color: colors.info || '#0369A1',
    flex: 1,
  },
});

export default ConnectionModeSelector;
