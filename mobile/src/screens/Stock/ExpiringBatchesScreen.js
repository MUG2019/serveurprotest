/**
 * Écran des produits expirant bientôt
 * Affiche les lots avec dates de péremption proches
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
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import LogoutButton from '../../components/LogoutButton';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const ExpiringBatchesScreen = ({ navigation, onLogout, currentUser }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [expiringBatches, setExpiringBatches] = useState([]);
  const [expiredBatches, setExpiredBatches] = useState([]);
  const [daysFilter, setDaysFilter] = useState(7);
  const [viewMode, setViewMode] = useState('expiring'); // expiring, expired

  useEffect(() => {
    loadData();
    setupListeners();

    return () => {
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
      SocketService.off('stock_updated', handleStockUpdated);
    };
  }, [daysFilter]);

  const setupListeners = () => {
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);
    SocketService.on('stock_updated', handleStockUpdated);
    setConnected(SocketService.isConnected());
  };

  const handleConnected = () => setConnected(true);
  const handleDisconnected = () => setConnected(false);
  const handleStockUpdated = () => loadData();

  const loadData = async () => {
    try {
      const [expiringRes, expiredRes] = await Promise.all([
        fetchFromServer(`/api/stock/batches/expiring?days=${daysFilter}`),
        fetchFromServer('/api/stock/batches/expired'),
      ]);

      const expiringData = await expiringRes.json();
      const expiredData = await expiredRes.json();

      if (expiringData.success) setExpiringBatches(expiringData.data || []);
      if (expiredData.success) setExpiredBatches(expiredData.data || []);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les données',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [daysFilter]);

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const getDaysUntilExpiry = (expiryDate) => {
    if (!expiryDate) return null;
    const now = Date.now();
    const diff = expiryDate - now;
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  };

  const getExpiryColor = (days) => {
    if (days === null) return colors.textLight;
    if (days <= 0) return colors.error;
    if (days <= 2) return colors.error;
    if (days <= 5) return colors.warning;
    return colors.success;
  };

  const getExpiryLabel = (days) => {
    if (days === null) return 'Sans date';
    if (days < 0) return `Expiré (${Math.abs(days)}j)`;
    if (days === 0) return 'Expire aujourd\'hui';
    if (days === 1) return 'Expire demain';
    return `${days} jour(s)`;
  };

  const handleMarkExpired = async (batch) => {
    Alert.alert(
      'Marquer comme expiré',
      `Voulez-vous marquer le lot ${batch.batch_number} comme expiré ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: async () => {
            try {
              const response = await fetchFromServer(
                `/api/stock/batches/${batch.id}/status`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({ status: 'expired' }),
                }
              );
              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succès',
                  text2: 'Lot marqué comme expiré',
                });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message,
              });
            }
          },
        },
      ]
    );
  };

  const handleRecordWaste = (batch) => {
    navigation.navigate('StockWaste', {
      prefill: {
        ingredient_id: batch.ingredient_id,
        batch_number: batch.batch_number,
        quantity: batch.quantity_remaining || batch.quantity,
      },
    });
  };

  const renderBatchItem = ({ item }) => {
    const daysUntil = item.days_until_expiry ?? getDaysUntilExpiry(item.expiry_date);
    const expiryColor = getExpiryColor(daysUntil);
    const isExpired = daysUntil !== null && daysUntil <= 0;

    return (
      <Card style={styles.batchCard}>
        <View style={styles.batchHeader}>
          <View style={styles.batchInfo}>
            <Text style={styles.ingredientName}>{item.ingredient_name}</Text>
            <View style={styles.batchMeta}>
              <Icon name="hash" size={12} color={colors.textLight} />
              <Text style={styles.batchNumber}>{item.batch_number || 'Sans numéro'}</Text>
            </View>
          </View>
          <View
            style={[styles.expiryBadge, { backgroundColor: expiryColor + '20' }]}
          >
            <Icon name="clock" size={14} color={expiryColor} />
            <Text style={[styles.expiryText, { color: expiryColor }]}>
              {getExpiryLabel(daysUntil)}
            </Text>
          </View>
        </View>

        <View style={styles.batchDetails}>
          <View style={styles.detailRow}>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Quantité restante</Text>
              <Text style={styles.detailValue}>
                {item.quantity_remaining} {item.unit}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Date d'expiration</Text>
              <Text style={styles.detailValue}>{formatDate(item.expiry_date)}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Coût unitaire</Text>
              <Text style={styles.detailValue}>
                {(item.unit_cost || 0).toLocaleString()} {currency}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Valeur totale</Text>
              <Text style={styles.detailValue}>
                {((item.quantity_remaining || 0) * (item.unit_cost || 0)).toLocaleString()}{' '}
                {currency}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.batchActions}>
          {!isExpired ? (
            <TouchableOpacity
              style={[styles.actionButton, styles.warnAction]}
              onPress={() => handleMarkExpired(item)}
            >
              <Icon name="alert-triangle" size={16} color={colors.warning} />
              <Text style={[styles.actionText, { color: colors.warning }]}>
                Marquer expiré
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.actionButton, styles.dangerAction]}
              onPress={() => handleRecordWaste(item)}
            >
              <Icon name="trash-2" size={16} color={colors.error} />
              <Text style={[styles.actionText, { color: colors.error }]}>
                Enregistrer perte
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </Card>
    );
  };

  const currentData = viewMode === 'expiring' ? expiringBatches : expiredBatches;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="loader" size={40} color={colors.accent} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tête */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Dates de Péremption</Text>
            <Text style={styles.subtitle}>
              {expiringBatches.length} lot(s) à surveiller
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <ConnectionIndicator connected={connected} />
          <LogoutButton onLogout={onLogout} />
        </View>
      </View>

      {/* Statistiques */}
      <View style={styles.statsContainer}>
        <Card
          style={[
            styles.statCard,
            viewMode === 'expiring' && styles.statCardActive,
          ]}
          onPress={() => setViewMode('expiring')}
        >
          <TouchableOpacity onPress={() => setViewMode('expiring')}>
            <Icon
              name="alert-triangle"
              size={20}
              color={viewMode === 'expiring' ? colors.surface : colors.warning}
            />
            <Text
              style={[
                styles.statValue,
                viewMode === 'expiring' && styles.statValueActive,
              ]}
            >
              {expiringBatches.length}
            </Text>
            <Text
              style={[
                styles.statLabel,
                viewMode === 'expiring' && styles.statLabelActive,
              ]}
            >
              Expire bientôt
            </Text>
          </TouchableOpacity>
        </Card>

        <Card
          style={[
            styles.statCard,
            viewMode === 'expired' && styles.statCardActive,
          ]}
        >
          <TouchableOpacity onPress={() => setViewMode('expired')}>
            <Icon
              name="x-circle"
              size={20}
              color={viewMode === 'expired' ? colors.surface : colors.error}
            />
            <Text
              style={[
                styles.statValue,
                viewMode === 'expired' && styles.statValueActive,
              ]}
            >
              {expiredBatches.length}
            </Text>
            <Text
              style={[
                styles.statLabel,
                viewMode === 'expired' && styles.statLabelActive,
              ]}
            >
              Expiré
            </Text>
          </TouchableOpacity>
        </Card>
      </View>

      {/* Filtres de jours */}
      {viewMode === 'expiring' && (
        <View style={styles.daysFilterContainer}>
          <Text style={styles.filterLabel}>Afficher les produits qui expirent dans:</Text>
          <View style={styles.daysButtons}>
            {[3, 7, 14, 30].map((days) => (
              <TouchableOpacity
                key={days}
                style={[
                  styles.daysButton,
                  daysFilter === days && styles.daysButtonActive,
                ]}
                onPress={() => setDaysFilter(days)}
              >
                <Text
                  style={[
                    styles.daysButtonText,
                    daysFilter === days && styles.daysButtonTextActive,
                  ]}
                >
                  {days}j
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Liste */}
      <FlatList
        data={currentData}
        renderItem={renderBatchItem}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon
              name={viewMode === 'expiring' ? 'check-circle' : 'package'}
              size={48}
              color={colors.textLight}
            />
            <Text style={styles.emptyText}>
              {viewMode === 'expiring'
                ? 'Aucun produit n\'expire bientôt'
                : 'Aucun produit expiré'}
            </Text>
            <Text style={styles.emptySubtext}>
              {viewMode === 'expiring'
                ? 'Vos stocks sont en bon état!'
                : 'Tous les produits expirés ont été traités'}
            </Text>
          </View>
        }
      />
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
    marginTop: spacing.md,
    ...typography.body,
    color: colors.textLight,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    padding: spacing.sm,
    marginRight: spacing.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textLight,
  },
  statsContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.md,
  },
  statCard: {
    flex: 1,
    padding: spacing.md,
    alignItems: 'center',
  },
  statCardActive: {
    backgroundColor: colors.accent,
  },
  statValue: {
    ...typography.h2,
    color: colors.text,
    marginTop: spacing.xs,
  },
  statValueActive: {
    color: colors.surface,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textLight,
  },
  statLabelActive: {
    color: colors.surface,
  },
  daysFilterContainer: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  filterLabel: {
    ...typography.small,
    color: colors.textLight,
    marginBottom: spacing.xs,
  },
  daysButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  daysButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  daysButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  daysButtonText: {
    ...typography.small,
    color: colors.textLight,
    fontWeight: '500',
  },
  daysButtonTextActive: {
    color: colors.surface,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl * 2,
  },
  batchCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  batchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  batchInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.h4,
    color: colors.text,
  },
  batchMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  batchNumber: {
    ...typography.caption,
    color: colors.textLight,
    marginLeft: spacing.xs,
  },
  expiryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
  },
  expiryText: {
    ...typography.small,
    fontWeight: '600',
    marginLeft: spacing.xs,
  },
  batchDetails: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  detailRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  detailItem: {
    flex: 1,
  },
  detailLabel: {
    ...typography.caption,
    color: colors.textLight,
  },
  detailValue: {
    ...typography.body,
    color: colors.text,
    fontWeight: '500',
  },
  batchActions: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  warnAction: {
    backgroundColor: colors.warning + '10',
  },
  dangerAction: {
    backgroundColor: colors.error + '10',
  },
  actionText: {
    ...typography.small,
    fontWeight: '600',
    marginLeft: spacing.xs,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xl * 2,
  },
  emptyText: {
    ...typography.h3,
    color: colors.textLight,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textLight,
    textAlign: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xl,
  },
});

export default ExpiringBatchesScreen;
