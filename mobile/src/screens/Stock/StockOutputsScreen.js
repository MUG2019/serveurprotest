/**
 * Ecran historique des sorties de stock
 * Liste des bons de sortie vers la cuisine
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

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const StockOutputsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [outputs, setOutputs] = useState([]);
  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState('all'); // all, validated, cancelled

  useEffect(() => {
    loadData();

    // Écouter les événements socket pour mise à jour en temps réel
    const handleUpdate = () => loadData();
    SocketService.on('stock_updated', handleUpdate);
    SocketService.on('stock_movement', handleUpdate);

    return () => {
      SocketService.off('stock_updated', handleUpdate);
      SocketService.off('stock_movement', handleUpdate);
    };
  }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?status=${filter}` : '';
      const [outputsRes, statsRes] = await Promise.all([
        fetchFromServer(`/api/stock/outputs${params}`),
        fetchFromServer('/api/stock/outputs/stats'),
      ]);

      const outputsData = await outputsRes.json();
      const statsData = await statsRes.json();

      if (outputsData.success) {
        setOutputs(outputsData.data || []);
      }
      if (statsData.success) {
        setStats(statsData.data);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les sorties',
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

  const getDestinationIcon = (destination) => {
    switch (destination) {
      case 'cuisine': return 'coffee';
      case 'bar': return 'coffee';
      default: return 'package';
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'validated':
        return <Badge variant="success" size="sm">Valide</Badge>;
      case 'cancelled':
        return <Badge variant="error" size="sm">Annule</Badge>;
      case 'pending':
        return <Badge variant="warning" size="sm">En attente</Badge>;
      default:
        return <Badge variant="secondary" size="sm">{status}</Badge>;
    }
  };

  const handleCancelOutput = (output) => {
    if (output.status === 'cancelled') {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Cette sortie est deja annulee',
      });
      return;
    }

    Alert.alert(
      'Annuler la sortie',
      `Voulez-vous annuler la sortie #${output.reference} ?\n\nLe stock sera restaure automatiquement.`,
      [
        { text: 'Non', style: 'cancel' },
        {
          text: 'Oui, annuler',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetchFromServer(`/api/stock/outputs/${output.id}/cancel`, {
                method: 'PATCH',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succes',
                  text2: 'Sortie annulee, stock restaure',
                });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message || 'Impossible d\'annuler',
              });
            }
          },
        },
      ]
    );
  };

  const renderOutputItem = ({ item }) => (
    <TouchableOpacity
      onPress={() => navigation.navigate('StockOutputDetail', { outputId: item.id })}
      activeOpacity={0.7}
    >
      <Card variant="outlined" style={styles.outputCard}>
        <View style={styles.outputHeader}>
          <View style={styles.outputInfo}>
            <View style={styles.refRow}>
              <Icon name={getDestinationIcon(item.destination)} size={16} color={colors.warning} />
              <Text style={styles.outputRef}>
                {item.reference || `#${item.id.substring(0, 8)}`}
              </Text>
            </View>
            <Text style={styles.outputDate}>{formatDate(item.created_at)}</Text>
          </View>
          {getStatusBadge(item.status)}
        </View>

        <View style={styles.outputDetails}>
          <View style={styles.detailRow}>
            <Icon name="mapPin" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>
              {item.destination || 'Non specifie'}
            </Text>
          </View>
          {item.recipient_name && (
            <View style={styles.detailRow}>
              <Icon name="user" size={14} color={colors.textSecondary} />
              <Text style={styles.detailText}>{item.recipient_name}</Text>
            </View>
          )}
          <View style={styles.detailRow}>
            <Icon name="package" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>
              {item.items_count || 0} article(s)
            </Text>
          </View>
        </View>

        <View style={styles.outputFooter}>
          <View>
            <Text style={styles.costLabel}>Valeur:</Text>
            <Text style={styles.costValue}>{formatCurrency(item.total_cost)}</Text>
          </View>
          {item.status === 'validated' && (
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => handleCancelOutput(item)}
            >
              <Icon name="xCircle" size={16} color={colors.error} />
              <Text style={styles.cancelButtonText}>Annuler</Text>
            </TouchableOpacity>
          )}
        </View>
      </Card>
    </TouchableOpacity>
  );

  const renderStats = () => {
    if (!stats) return null;

    return (
      <View style={styles.statsContainer}>
        <Card style={[styles.statCard, { backgroundColor: colors.warningBg }]}>
          <Text style={[styles.statValue, { color: colors.warning }]}>{stats.total_outputs || 0}</Text>
          <Text style={styles.statLabel}>Total sorties</Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.successBg }]}>
          <Text style={[styles.statValue, { color: colors.success }]}>{stats.validated_count || 0}</Text>
          <Text style={styles.statLabel}>Validees</Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.primaryBg }]}>
          <Text style={[styles.statValue, { color: colors.primary }]}>
            {formatCurrency(stats.total_cost)}
          </Text>
          <Text style={styles.statLabel}>Valeur totale</Text>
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
          Toutes
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.filterButton, filter === 'validated' && styles.filterButtonActive]}
        onPress={() => setFilter('validated')}
      >
        <Text style={[styles.filterText, filter === 'validated' && styles.filterTextActive]}>
          Validees
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.filterButton, filter === 'cancelled' && styles.filterButtonActive]}
        onPress={() => setFilter('cancelled')}
      >
        <Text style={[styles.filterText, filter === 'cancelled' && styles.filterTextActive]}>
          Annulees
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
          <Icon name="upload" size={isSmallScreen ? 20 : 24} color={colors.warning} />
          <Text style={styles.title}>Sorties Stock</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Statistiques */}
      {renderStats()}

      {/* Filtres */}
      {renderFilters()}

      {/* Liste des sorties */}
      <FlatList
        data={outputs}
        keyExtractor={(item) => item.id}
        renderItem={renderOutputItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="upload" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune sortie trouvee</Text>
            <Text style={styles.emptySubtext}>
              Les sorties de stock apparaitront ici
            </Text>
          </View>
        }
      />

      {/* Bouton nouvelle sortie */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('StockOutput')}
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
    backgroundColor: colors.warning,
    borderColor: colors.warning,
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
  outputCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  outputHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  outputInfo: {
    flex: 1,
  },
  refRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  outputRef: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  outputDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    marginLeft: 20,
  },
  outputDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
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
  outputFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  costLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  costValue: {
    ...typography.body1,
    color: colors.warning,
    fontWeight: 'bold',
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.errorBg,
  },
  cancelButtonText: {
    ...typography.caption,
    color: colors.error,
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
    backgroundColor: colors.warning,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
  },
});

export default StockOutputsScreen;
