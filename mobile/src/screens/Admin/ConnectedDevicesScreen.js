/**
 * Écran de gestion des appareils connectés
 * Permet à l'admin de voir et configurer tous les appareils
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Alert,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const DEVICE_TYPES = [
  { value: 'server', label: 'Serveur', icon: '🍽️', color: colors.success },
  { value: 'kitchen', label: 'Cuisine', icon: '🍳', color: colors.warning },
  { value: 'admin', label: 'Administration', icon: '⚙️', color: colors.primary },
  { value: 'stock_manager', label: 'Gestionnaire Stock', icon: '📦', color: '#9C27B0' },
];

const ConnectedDevicesScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [showTypeModal, setShowTypeModal] = useState(false);

  useEffect(() => {
    loadDevices();
    setupListeners();

    return () => {
      SocketService.off('device_connected', handleDeviceChange);
      SocketService.off('device_disconnected', handleDeviceChange);
    };
  }, []);

  const setupListeners = () => {
    SocketService.on('device_connected', handleDeviceChange);
    SocketService.on('device_disconnected', handleDeviceChange);
  };

  const handleDeviceChange = () => {
    loadDevices();
  };

  const loadDevices = async () => {
    try {
            const response = await fetchFromServer(`/api/connected-devices`);
      const data = await response.json();

      if (data.success) {
        setDevices(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les appareils',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadDevices();
  }, []);

  const getDeviceTypeInfo = (type) => {
    return DEVICE_TYPES.find(t => t.value === type) || {
      value: type,
      label: type,
      icon: '📱',
      color: colors.textSecondary,
    };
  };

  const openTypeModal = (device) => {
    setSelectedDevice(device);
    setShowTypeModal(true);
  };

  const changeDeviceType = async (newType) => {
    if (!selectedDevice) return;

    try {
            const response = await fetchFromServer(`/api/connected-devices/${selectedDevice.id}/type`, {
        method: 'PUT',
        body: JSON.stringify({ device_type: newType }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succès',
          text2: `Type d'appareil modifié. L'appareil doit être redémarré.`,
        });
        setShowTypeModal(false);
        loadDevices();

        // Notifier l'appareil concerné via WebSocket
        SocketService.emit('device_type_changed', {
          deviceId: selectedDevice.device_id,
          newType,
        });
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de modifier le type',
      });
    }
  };

  const deleteDevice = (device) => {
    Alert.alert(
      'Supprimer l\'appareil',
      `Voulez-vous supprimer "${device.device_name}" de la liste ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/connected-devices/${device.id}`, {
                method: 'DELETE',
              });

              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succès',
                  text2: 'Appareil supprimé',
                });
                loadDevices();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              console.error('Erreur:', error);
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible de supprimer',
              });
            }
          },
        },
      ]
    );
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return 'Jamais';
    return new Date(timestamp).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderDevice = ({ item }) => {
    const typeInfo = getDeviceTypeInfo(item.device_type);
    const isOnline = item.is_online === 1;

    return (
      <View style={styles.deviceCard}>
        <View style={styles.deviceHeader}>
          <View style={styles.deviceInfo}>
            <View style={styles.deviceNameRow}>
              <Text style={styles.deviceIcon}>{typeInfo.icon}</Text>
              <Text style={styles.deviceName}>{item.device_name}</Text>
              <View style={[styles.statusDot, isOnline ? styles.statusOnline : styles.statusOffline]} />
            </View>
            <Text style={styles.deviceId}>ID: {item.device_id?.substring(0, 8)}...</Text>
          </View>
        </View>

        <View style={styles.deviceDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Type:</Text>
            <TouchableOpacity
              style={[styles.typeBadge, { backgroundColor: typeInfo.color + '20', borderColor: typeInfo.color }]}
              onPress={() => openTypeModal(item)}
            >
              <Text style={[styles.typeBadgeText, { color: typeInfo.color }]}>
                {typeInfo.label}{' '}
              </Text>
              <Icon name="edit" size={12} color={typeInfo.color} />
            </TouchableOpacity>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Statut:</Text>
            <Text style={[styles.detailValue, isOnline ? styles.textOnline : styles.textOffline]}>
              {isOnline ? 'En ligne' : 'Hors ligne'}
            </Text>
          </View>

          {item.ip_address && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>IP:</Text>
              <Text style={styles.detailValue}>{item.ip_address}</Text>
            </View>
          )}

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Dernière connexion:</Text>
            <Text style={styles.detailValue}>{formatDate(item.last_seen_at || item.connected_at)}</Text>
          </View>
        </View>

        <View style={styles.deviceActions}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => openTypeModal(item)}
          >
            <Text style={styles.actionButtonText}>Changer type</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.actionButtonDanger]}
            onPress={() => deleteDevice(item)}
          >
            <Text style={styles.actionButtonTextDanger}>Supprimer</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // Stats par type
  const getStats = () => {
    const stats = {
      total: devices.length,
      online: devices.filter(d => d.is_online === 1).length,
      byType: {},
    };

    DEVICE_TYPES.forEach(type => {
      stats.byType[type.value] = devices.filter(d => d.device_type === type.value).length;
    });

    return stats;
  };

  const stats = getStats();

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      {/* En-tête */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="smartphone" size={20} color={colors.textPrimary} />
          <Text style={styles.title}>Appareils</Text>
        </View>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
          <Icon name="refreshCw" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Statistiques */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{stats.total}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
        <View style={[styles.statItem, styles.statItemOnline]}>
          <Text style={[styles.statValue, styles.textOnline]}>{stats.online}</Text>
          <Text style={styles.statLabel}>En ligne</Text>
        </View>
        {DEVICE_TYPES.map(type => (
          <View key={type.value} style={styles.statItem}>
            <Text style={styles.statValue}>{stats.byType[type.value] || 0}</Text>
            <Text style={styles.statLabel}>{type.icon}</Text>
          </View>
        ))}
      </View>

      {/* Liste des appareils */}
      <FlatList
        data={devices}
        keyExtractor={(item) => item.id}
        renderItem={renderDevice}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📱</Text>
            <Text style={styles.emptyText}>Aucun appareil enregistré</Text>
            <Text style={styles.emptySubtext}>
              Les appareils apparaîtront ici après leur première connexion
            </Text>
          </View>
        }
      />

      {/* Modal changement de type */}
      <Modal
        visible={showTypeModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowTypeModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Changer le type d'appareil</Text>
              <TouchableOpacity
                onPress={() => setShowTypeModal(false)}
                style={styles.modalCloseIcon}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="x" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              {selectedDevice?.device_name}
            </Text>

            <View style={styles.typeOptions}>
              {DEVICE_TYPES.map(type => (
                <TouchableOpacity
                  key={type.value}
                  style={[
                    styles.typeOption,
                    selectedDevice?.device_type === type.value && styles.typeOptionActive,
                    { borderColor: type.color }
                  ]}
                  onPress={() => changeDeviceType(type.value)}
                >
                  <Text style={styles.typeOptionIcon}>{type.icon}</Text>
                  <Text style={[styles.typeOptionLabel, { color: type.color }]}>
                    {type.label}
                  </Text>
                  {selectedDevice?.device_type === type.value && (
                    <Text style={styles.typeOptionCheck}>✓</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.modalNote}>
              Note: L'appareil devra être redémarré pour appliquer le changement.
            </Text>

            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setShowTypeModal(false)}
            >
              <Text style={styles.modalCloseText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: spacing.sm,
  },
  backButtonText: {
    ...typography.body1,
    color: colors.primary,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  refreshButton: {
    padding: spacing.sm,
  },
  refreshButtonText: {
    fontSize: 20,
  },
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statItemOnline: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
  },
  statValue: {
    ...typography.h5,
    color: colors.textPrimary,
    fontWeight: 'bold',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  textOnline: {
    color: colors.success,
  },
  textOffline: {
    color: colors.error,
  },
  listContent: {
    padding: spacing.lg,
  },
  deviceCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  deviceHeader: {
    marginBottom: spacing.md,
  },
  deviceInfo: {
    flex: 1,
  },
  deviceNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deviceIcon: {
    fontSize: 24,
    marginRight: spacing.sm,
  },
  deviceName: {
    ...typography.h6,
    color: colors.textPrimary,
    flex: 1,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusOnline: {
    backgroundColor: colors.success,
  },
  statusOffline: {
    backgroundColor: colors.error,
  },
  deviceId: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    marginLeft: 32,
  },
  deviceDetails: {
    marginBottom: spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  detailLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  detailValue: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  typeBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    borderWidth: 1,
  },
  typeBadgeText: {
    ...typography.caption,
    fontWeight: '600',
  },
  deviceActions: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    backgroundColor: colors.primaryBg,
  },
  actionButtonDanger: {
    backgroundColor: colors.errorBg,
  },
  actionButtonText: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  actionButtonTextDanger: {
    ...typography.body2,
    color: colors.error,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  emptySubtext: {
    ...typography.body2,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    paddingTop: spacing.xxxl,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 400,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  modalCloseIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
    flex: 1,
  },
  modalSubtitle: {
    ...typography.body2,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  typeOptions: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  typeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
  },
  typeOptionActive: {
    backgroundColor: colors.primaryBg,
  },
  typeOptionIcon: {
    fontSize: 24,
    marginRight: spacing.md,
  },
  typeOptionLabel: {
    ...typography.body1,
    flex: 1,
    fontWeight: '600',
  },
  typeOptionCheck: {
    ...typography.h5,
    color: colors.success,
  },
  modalNote: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: spacing.lg,
  },
  modalCloseButton: {
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalCloseText: {
    ...typography.body1,
    color: colors.textSecondary,
  },
});

export default ConnectedDevicesScreen;
