/**
 * NetworkStatusBar - Barre de statut réseau
 * Affiche le statut de connexion et les opérations en attente
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { useHybridMode } from '../context/HybridModeContext';

const { width } = Dimensions.get('window');

export default function NetworkStatusBar({ style }) {
  const {
    isOnline,
    isOffline,
    isSyncing,
    pendingSync,
    lastSync,
    forceSync,
    networkStatus,
  } = useHybridMode();

  const [expanded, setExpanded] = useState(false);
  const [slideAnim] = useState(new Animated.Value(0));
  const [pulseAnim] = useState(new Animated.Value(1));

  // Animation de pulsation quand hors-ligne
  useEffect(() => {
    if (isOffline && pendingSync > 0) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [isOffline, pendingSync]);

  // Animation d'expansion
  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: expanded ? 1 : 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [expanded]);

  // Format du dernier sync
  const formatLastSync = () => {
    if (!lastSync) return 'Jamais';
    const diff = Date.now() - lastSync;
    if (diff < 60000) return 'À l\'instant';
    if (diff < 3600000) return `Il y a ${Math.floor(diff / 60000)} min`;
    if (diff < 86400000) return `Il y a ${Math.floor(diff / 3600000)}h`;
    return new Date(lastSync).toLocaleDateString('fr-FR');
  };

  // Couleurs selon le statut
  const getColors = () => {
    if (isSyncing) {
      return {
        bg: '#dbeafe',
        text: '#1d4ed8',
        icon: '#2563eb',
      };
    }
    if (isOnline) {
      return {
        bg: '#d1fae5',
        text: '#065f46',
        icon: '#059669',
      };
    }
    return {
      bg: '#fef3c7',
      text: '#92400e',
      icon: '#f59e0b',
    };
  };

  const colors = getColors();
  const maxHeight = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 80],
  });

  // Ne rien afficher si en ligne et pas de pending
  if (isOnline && pendingSync === 0 && !isSyncing) {
    return null;
  }

  return (
    <View style={[styles.container, style]}>
      {/* Barre principale */}
      <TouchableOpacity
        style={[styles.mainBar, { backgroundColor: colors.bg }]}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.8}
      >
        <Animated.View style={{ transform: [{ scale: isOffline ? pulseAnim : 1 }] }}>
          <Icon
            name={isSyncing ? "sync" : isOnline ? "cloud-check" : "cloud-off-outline"}
            size={20}
            color={colors.icon}
            style={isSyncing ? styles.spinningIcon : null}
          />
        </Animated.View>

        <Text style={[styles.statusText, { color: colors.text }]}>
          {isSyncing
            ? 'Synchronisation...'
            : isOnline
            ? 'En ligne'
            : 'Mode hors-ligne'}
        </Text>

        {pendingSync > 0 && (
          <View style={styles.badgeContainer}>
            <View style={[styles.badge, { backgroundColor: colors.icon }]}>
              <Text style={styles.badgeText}>{pendingSync}</Text>
            </View>
            <Text style={[styles.pendingText, { color: colors.text }]}>
              en attente
            </Text>
          </View>
        )}

        <Icon
          name={expanded ? "chevron-up" : "chevron-down"}
          size={20}
          color={colors.text}
          style={styles.chevron}
        />
      </TouchableOpacity>

      {/* Panneau étendu */}
      <Animated.View style={[styles.expandedPanel, { maxHeight }]}>
        <View style={styles.expandedContent}>
          {/* Infos détaillées */}
          <View style={styles.infoRow}>
            <Icon name="wifi" size={16} color="#6b7280" />
            <Text style={styles.infoText}>
              {networkStatus.connectionType === 'wifi' ? 'WiFi' :
               networkStatus.connectionType === 'cellular' ? 'Données mobiles' :
               networkStatus.connectionType}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Icon name="history" size={16} color="#6b7280" />
            <Text style={styles.infoText}>
              Dernière sync: {formatLastSync()}
            </Text>
          </View>

          {/* Bouton sync manuel */}
          {isOnline && !isSyncing && (
            <TouchableOpacity
              style={styles.syncButton}
              onPress={forceSync}
            >
              <Icon name="sync" size={16} color="#6366f1" />
              <Text style={styles.syncButtonText}>Synchroniser maintenant</Text>
            </TouchableOpacity>
          )}

          {/* Message hors-ligne */}
          {isOffline && pendingSync > 0 && (
            <Text style={styles.offlineMessage}>
              {pendingSync} opération(s) seront synchronisées dès que la connexion reviendra.
            </Text>
          )}
        </View>
      </Animated.View>
    </View>
  );
}

// Version compacte pour le header
export function NetworkStatusIcon({ size = 24, style }) {
  const { isOnline, isOffline, isSyncing, pendingSync } = useHybridMode();

  const color = isSyncing ? '#2563eb' : isOnline ? '#059669' : '#f59e0b';
  const iconName = isSyncing ? 'sync' : isOnline ? 'cloud-check' : 'cloud-off-outline';

  return (
    <View style={[styles.iconContainer, style]}>
      <Icon name={iconName} size={size} color={color} />
      {pendingSync > 0 && (
        <View style={styles.iconBadge}>
          <Text style={styles.iconBadgeText}>
            {pendingSync > 9 ? '9+' : pendingSync}
          </Text>
        </View>
      )}
    </View>
  );
}

// Badge simple pour le header
export function OfflineBadge() {
  const { isOffline, pendingSync } = useHybridMode();

  if (!isOffline) return null;

  return (
    <View style={styles.offlineBadge}>
      <Icon name="cloud-off-outline" size={14} color="#92400e" />
      <Text style={styles.offlineBadgeText}>
        Hors-ligne {pendingSync > 0 ? `(${pendingSync})` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
  mainBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  statusText: {
    marginLeft: 10,
    fontSize: 14,
    fontWeight: '500',
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    marginRight: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginRight: 6,
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  pendingText: {
    fontSize: 12,
  },
  chevron: {
    marginLeft: 4,
  },
  spinningIcon: {
    // Animation de rotation (à implémenter avec Animated)
  },

  // Panneau étendu
  expandedPanel: {
    backgroundColor: '#f3f4f6',
    overflow: 'hidden',
  },
  expandedContent: {
    padding: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoText: {
    marginLeft: 8,
    fontSize: 13,
    color: '#6b7280',
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ede9fe',
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 8,
  },
  syncButtonText: {
    marginLeft: 8,
    color: '#6366f1',
    fontWeight: '500',
    fontSize: 14,
  },
  offlineMessage: {
    fontSize: 12,
    color: '#92400e',
    fontStyle: 'italic',
    marginTop: 8,
  },

  // Version icône
  iconContainer: {
    position: 'relative',
  },
  iconBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: '#ef4444',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  iconBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },

  // Badge hors-ligne
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  offlineBadgeText: {
    marginLeft: 6,
    fontSize: 12,
    color: '#92400e',
    fontWeight: '500',
  },
});
