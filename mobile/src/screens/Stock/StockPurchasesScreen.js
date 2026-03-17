/**
 * Ecran liste des achats de stock
 * Affiche l'historique des bons d'achat avec filtres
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
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const StockPurchasesScreen = ({ navigation }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [purchases, setPurchases] = useState([]);
  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState('all'); // all, pending, paid
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    loadData();

    // Écouter les événements socket pour mise à jour en temps réel
    const handleUpdate = () => loadData();
    SocketService.on('stock_updated', handleUpdate);
    SocketService.on('stock_purchase', handleUpdate);

    return () => {
      SocketService.off('stock_updated', handleUpdate);
      SocketService.off('stock_purchase', handleUpdate);
    };
  }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?status=${filter}` : '';
      const [purchasesRes, statsRes] = await Promise.all([
        fetchFromServer(`/api/stock/purchases${params}`),
        fetchFromServer('/api/stock/purchases/stats'),
      ]);

      const purchasesData = await purchasesRes.json();
      const statsData = await statsRes.json();

      if (purchasesData.success) {
        setPurchases(purchasesData.data || []);
      }
      if (statsData.success) {
        setStats(statsData.data);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les achats',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [filter]);

  const formatCurrency = (amount) => {
    return (amount || 0).toLocaleString() + ' ' + currency;
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'paid':
        return <Badge variant="success" size="sm">Paye</Badge>;
      case 'pending':
        return <Badge variant="warning" size="sm">En attente</Badge>;
      case 'partial':
        return <Badge variant="info" size="sm">Partiel</Badge>;
      case 'cancelled':
        return <Badge variant="error" size="sm">Annule</Badge>;
      default:
        return <Badge variant="secondary" size="sm">{status}</Badge>;
    }
  };

  const handleDeletePurchase = (purchase) => {
    Alert.alert('Supprimer', `Supprimer l'achat ${purchase.reference || '#' + purchase.id.substring(0, 8)} ?`, [
      { text: 'Non', style: 'cancel' },
      { text: 'Oui', style: 'destructive', onPress: async () => {
        try {
          const res = await fetchFromServer(`/api/stock/purchases/${purchase.id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) { Toast.show({ type: 'success', text1: 'Supprime' }); loadData(); }
          else throw new Error(data.error);
        } catch (error) {
          Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec suppression' });
        }
      }},
    ]);
  };

  const renderPurchaseItem = ({ item }) => (
    <TouchableOpacity
      onPress={() => navigation.navigate('StockPurchaseDetail', { purchaseId: item.id })}
      onLongPress={() => handleDeletePurchase(item)}
      activeOpacity={0.7}
    >
      <Card variant="outlined" style={styles.purchaseCard}>
        <View style={styles.purchaseHeader}>
          <View style={styles.purchaseInfo}>
            <Text style={styles.purchaseRef}>
              {item.reference || `#${item.id.substring(0, 8)}`}
            </Text>
            <Text style={styles.purchaseDate}>{formatDate(item.created_at)}</Text>
          </View>
          {getStatusBadge(item.status)}
        </View>

        <View style={styles.purchaseDetails}>
          <View style={styles.detailRow}>
            <Icon name="user" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>
              {item.supplier || 'Fournisseur non specifie'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Icon name="package" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>
              {item.items_count || 0} article(s)
            </Text>
          </View>
        </View>

        <View style={styles.purchaseFooter}>
          <Text style={styles.totalLabel}>Total:</Text>
          <Text style={styles.totalAmount}>{formatCurrency(item.total_amount)}</Text>
        </View>

        {item.status === 'pending' && (
          <View style={styles.pendingBanner}>
            <Icon name="clock" size={14} color={colors.warning} />
            <Text style={styles.pendingText}>Paiement en attente</Text>
          </View>
        )}
      </Card>
    </TouchableOpacity>
  );

  const renderStats = () => {
    if (!stats) return null;

    return (
      <View style={styles.statsContainer}>
        <Card style={[styles.statCard, { backgroundColor: colors.primaryBg }]}>
          <Text style={styles.statValue}>{stats.total_purchases || 0}</Text>
          <Text style={styles.statLabel}>Total achats</Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.successBg }]}>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {formatCurrency(stats.total_paid)}
          </Text>
          <Text style={styles.statLabel}>Paye</Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.warningBg }]}>
          <Text style={[styles.statValue, { color: colors.warning }]}>
            {formatCurrency(stats.pending_amount)}
          </Text>
          <Text style={styles.statLabel}>En attente</Text>
        </Card>
      </View>
    );
  };

  const renderFilters = () => (
    <View style={styles.filterContainer}>
      <TouchableOpacity
        style={[styles.filterButton, filter === 'all' && styles.filterButtonActive]}
        onPress={() => setFilter('all')}
      >
        <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
          Tous
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.filterButton, filter === 'pending' && styles.filterButtonActive]}
        onPress={() => setFilter('pending')}
      >
        <Text style={[styles.filterText, filter === 'pending' && styles.filterTextActive]}>
          En attente
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.filterButton, filter === 'paid' && styles.filterButtonActive]}
        onPress={() => setFilter('paid')}
      >
        <Text style={[styles.filterText, filter === 'paid' && styles.filterTextActive]}>
          Payes
        </Text>
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="refresh" size={32} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="file" size={isSmallScreen ? 20 : 24} color={colors.primary} />
          <Text style={styles.title}>Historique Achats</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Statistiques */}
      {renderStats()}

      {/* Filtres */}
      {renderFilters()}

      {/* Liste des achats */}
      <FlatList
        data={purchases}
        keyExtractor={(item) => item.id}
        renderItem={renderPurchaseItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="file" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun achat trouve</Text>
            <Text style={styles.emptySubtext}>
              Les achats enregistres apparaitront ici
            </Text>
          </View>
        }
      />

      {/* Bouton nouvel achat */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('StockEntry')}
        activeOpacity={0.8}
      >
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>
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
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
  },
  backButtonText: {
    ...typography.body1,
    color: colors.primary,
    marginLeft: spacing.xs,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 80,
  },
  statsContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    padding: spacing.sm,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h6,
    color: colors.primary,
    fontWeight: 'bold',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  filterButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.surface,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  purchaseCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  purchaseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  purchaseInfo: {
    flex: 1,
  },
  purchaseRef: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  purchaseDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  purchaseDetails: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginBottom: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  detailText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  purchaseFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  totalAmount: {
    ...typography.h6,
    color: colors.primary,
    fontWeight: 'bold',
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.warningBg,
    borderRadius: borderRadius.sm,
  },
  pendingText: {
    ...typography.caption,
    color: colors.warning,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.success,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
  },
});

export default StockPurchasesScreen;
