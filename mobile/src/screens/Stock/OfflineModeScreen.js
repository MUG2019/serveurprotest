/**
 * Ecran de gestion du mode hors ligne
 * Affiche la file d'attente des actions, statut de connexion, synchronisation
 * API: GET /api/stock/offline-queue
 *      POST /api/stock/offline-queue/sync
 *      DELETE /api/stock/offline-queue/clear
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const ACTION_TYPE_LABELS = {
  purchase: 'Achat',
  output: 'Sortie',
  inventory: 'Inventaire',
  waste: 'Perte',
  transfer: 'Transfert',
  entry: 'Entree',
};

const ACTION_STATUS_CONFIG = {
  pending: { label: 'En attente', color: colors.warning, icon: 'clock' },
  synced: { label: 'Synchronise', color: colors.success, icon: 'checkCircle' },
  error: { label: 'Erreur', color: colors.error, icon: 'alertCircle' },
};

const OfflineModeScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [queue, setQueue] = useState([]);
  const [lastSync, setLastSync] = useState(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsConnected(state.isConnected);
    });

    loadData();

    return () => unsubscribe();
  }, []);

  const loadData = async () => {
    try {
      const response = await fetchFromServer('/api/stock/offline-queue');
      const data = await response.json();

      if (data.success) {
        setQueue(data.data?.queue || []);
        setLastSync(data.data?.last_sync || null);
      }
    } catch (error) {
      console.error('Erreur chargement file:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger la file d\'attente',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const handleSync = async () => {
    if (!isConnected) {
      Toast.show({
        type: 'error',
        text1: 'Hors ligne',
        text2: 'Connexion requise pour synchroniser',
      });
      return;
    }

    setSyncing(true);
    try {
      const response = await fetchFromServer('/api/stock/offline-queue/sync', {
        method: 'POST',
      });
      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: `${data.data?.synced_count || 0} action(s) synchronisee(s)`,
        });
        loadData();
      } else {
        throw new Error(data.error || 'Erreur de synchronisation');
      }
    } catch (error) {
      console.error('Erreur sync:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message,
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      const response = await fetchFromServer('/api/stock/offline-queue/clear', {
        method: 'DELETE',
      });
      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'File d\'attente videe',
        });
        loadData();
      } else {
        throw new Error(data.error || 'Erreur lors du nettoyage');
      }
    } catch (error) {
      console.error('Erreur clear:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message,
      });
    } finally {
      setClearing(false);
    }
  };

  const pendingCount = queue.filter((q) => q.status === 'pending').length;
  const syncedCount = queue.filter((q) => q.status === 'synced').length;
  const errorCount = queue.filter((q) => q.status === 'error').length;

  const renderQueueItem = ({ item }) => {
    const statusConfig = ACTION_STATUS_CONFIG[item.status] || ACTION_STATUS_CONFIG.pending;
    const typeLabel = ACTION_TYPE_LABELS[item.type] || item.type;

    return (
      <Card style={styles.queueCard}>
        <View style={styles.queueRow}>
          <View style={[styles.statusIcon, { backgroundColor: statusConfig.color + '20' }]}>
            <Icon name={statusConfig.icon} size={18} color={statusConfig.color} />
          </View>
          <View style={styles.queueInfo}>
            <Text style={styles.queueType}>{typeLabel}</Text>
            <Text style={styles.queueEndpoint} numberOfLines={1}>
              {item.endpoint || '-'}
            </Text>
            {item.created_at && (
              <Text style={styles.queueTime}>
                {new Date(item.created_at).toLocaleDateString('fr-FR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            )}
          </View>
          <Badge text={statusConfig.label} color={statusConfig.color} />
        </View>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="wifi" size={20} color={isConnected ? colors.success : colors.error} />
          <Text style={styles.title}>Mode hors ligne</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Connection status */}
      <View style={[styles.connectionBanner, isConnected ? styles.bannerOnline : styles.bannerOffline]}>
        <Icon
          name={isConnected ? 'checkCircle' : 'alertCircle'}
          size={18}
          color={isConnected ? colors.success : colors.error}
        />
        <Text style={[styles.connectionText, { color: isConnected ? colors.success : colors.error }]}>
          {isConnected ? 'Connecte - En ligne' : 'Deconnecte - Hors ligne'}
        </Text>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: colors.warning }]}>{pendingCount}</Text>
          <Text style={styles.statLabel}>En attente</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: colors.success }]}>{syncedCount}</Text>
          <Text style={styles.statLabel}>Synchronises</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: colors.error }]}>{errorCount}</Text>
          <Text style={styles.statLabel}>Erreurs</Text>
        </View>
      </View>

      {/* Last sync */}
      {lastSync && (
        <View style={styles.lastSyncRow}>
          <Icon name="clock" size={14} color={colors.textSecondary} />
          <Text style={styles.lastSyncText}>
            Derniere synchronisation:{' '}
            {new Date(lastSync).toLocaleDateString('fr-FR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        </View>
      )}

      {/* Queue list */}
      <FlatList
        data={queue}
        keyExtractor={(item, index) => String(item.id || index)}
        renderItem={renderQueueItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="checkCircle" size={48} color={colors.success} />
            <Text style={styles.emptyText}>File d'attente vide</Text>
            <Text style={styles.emptySubtext}>
              Aucune action en attente de synchronisation
            </Text>
          </View>
        }
      />

      {/* Bottom actions */}
      {queue.length > 0 && (
        <View style={styles.bottomActions}>
          {syncedCount > 0 && (
            <Button
              title={clearing ? 'Nettoyage...' : 'Vider la file'}
              variant="outline"
              onPress={handleClear}
              disabled={clearing}
              style={styles.actionBtn}
            />
          )}
          {pendingCount > 0 && (
            <Button
              title={syncing ? 'Synchronisation...' : 'Synchroniser'}
              onPress={handleSync}
              disabled={syncing || !isConnected}
              style={styles.actionBtn}
            />
          )}
        </View>
      )}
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
    ...shadows.sm,
  },
  backButton: {
    padding: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 40,
  },
  connectionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  bannerOnline: {
    backgroundColor: colors.success + '15',
  },
  bannerOffline: {
    backgroundColor: colors.error + '15',
  },
  connectionText: {
    ...typography.body2,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: {
    ...typography.h4,
    fontWeight: 'bold',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  lastSyncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    gap: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lastSyncText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: 100,
  },
  queueCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  queueInfo: {
    flex: 1,
    marginLeft: spacing.sm,
    marginRight: spacing.sm,
  },
  queueType: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  queueEndpoint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  queueTime: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  bottomActions: {
    flexDirection: 'row',
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
    ...shadows.md,
  },
  actionBtn: {
    flex: 1,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  emptySubtext: {
    ...typography.body2,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

export default OfflineModeScreen;
