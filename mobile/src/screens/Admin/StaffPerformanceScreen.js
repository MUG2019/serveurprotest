/**
 * Ecran de suivi des performances des serveurs/cuisiniers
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
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { useCurrency } from '../../context/AppContext';

const StaffPerformanceScreen = ({ navigation, currentUser }) => {
  const currency = useCurrency();
  const [staffData, setStaffData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [staffDetails, setStaffDetails] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Filtres de date
  const [dateFilter, setDateFilter] = useState('month'); // today, week, month, year, custom
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);

  useEffect(() => {
    loadStaffPerformance();
    const interval = setInterval(loadStaffPerformance, 5000);
    return () => clearInterval(interval);
  }, [dateFilter, startDate, endDate]);

  const getDateRange = () => {
    const now = new Date();
    let start, end = now.getTime();

    switch (dateFilter) {
      case 'today':
        start = new Date(now.setHours(0, 0, 0, 0)).getTime();
        break;
      case 'week':
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).getTime();
        break;
      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        break;
      case 'year':
        start = new Date(now.getFullYear(), 0, 1).getTime();
        break;
      case 'custom':
        start = startDate || 0;
        end = endDate || Date.now();
        break;
      default:
        start = 0;
    }

    return { start, end };
  };

  const loadStaffPerformance = async () => {
    try {
      const { start, end } = getDateRange();

      const response = await fetchFromServer(
        `/api/stats/staff-performance?start=${start}&end=${end}`
      );
      const data = await response.json();

      if (data.success) {
        setStaffData(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur chargement performances:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les performances',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadStaffDetails = async (serverName) => {
    setLoadingDetails(true);
    try {
      const { start, end } = getDateRange();

      const response = await fetchFromServer(
        `/api/stats/staff/${encodeURIComponent(serverName)}?start=${start}&end=${end}`
      );
      const data = await response.json();

      if (data.success) {
        setStaffDetails(data.data);
        setShowDetailModal(true);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur chargement details:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les details',
      });
    } finally {
      setLoadingDetails(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadStaffPerformance();
  }, [dateFilter, startDate, endDate]);

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const getRankEmoji = (index) => {
    switch (index) {
      case 0: return '🥇';
      case 1: return '🥈';
      case 2: return '🥉';
      default: return `${index + 1}.`;
    }
  };

  const getRoleLabel = (role) => {
    switch (role) {
      case 'server': return 'Serveur';
      case 'admin': return 'Admin';
      case 'kitchen': return 'Cuisine';
      default: return role;
    }
  };

  const renderStaffItem = ({ item, index }) => (
    <Card style={[styles.staffCard, index < 3 && styles.topPerformer]}>
      <TouchableOpacity
        style={styles.staffCardContent}
        onPress={() => {
          setSelectedStaff(item);
          loadStaffDetails(item.user_id);
        }}
      >
        <View style={styles.rankContainer}>
          <Text style={styles.rankText}>{getRankEmoji(index)}</Text>
        </View>

        <View style={styles.staffInfo}>
          <Text style={styles.staffName}>{item.name}</Text>
          <Text style={styles.staffRole}>{item.total_orders} commandes</Text>
        </View>

        <View style={styles.statsContainer}>
          <Text style={styles.totalSales}>{formatCurrency(item.total_revenue)}</Text>
          <Text style={styles.orderCount}>Moy: {formatCurrency(item.average_order)}</Text>
        </View>
      </TouchableOpacity>
    </Card>
  );

  const renderDetailModal = () => (
    <Modal
      visible={showDetailModal}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setShowDetailModal(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {staffDetails?.name || 'Details'}
            </Text>
            <TouchableOpacity
              onPress={() => setShowDetailModal(false)}
              style={styles.modalCloseButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="x" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loadingDetails ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : staffDetails ? (
            <ScrollView style={styles.modalBody}>
              {/* Stats globales */}
              <View style={styles.statsSection}>
                <Text style={styles.sectionTitle}>Statistiques globales</Text>
                <View style={styles.statsGrid}>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>{staffDetails.stats?.total_orders || 0}</Text>
                    <Text style={styles.statLabel}>Commandes</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>{formatCurrency(staffDetails.stats?.total_sales)}</Text>
                    <Text style={styles.statLabel}>CA Total</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>{formatCurrency(staffDetails.stats?.average_order)}</Text>
                    <Text style={styles.statLabel}>Panier moyen</Text>
                  </View>
                </View>
                <View style={[styles.statsGrid, { marginTop: spacing.sm }]}>
                  <View style={styles.statBox}>
                    <Text style={[styles.statValue, { color: colors.success }]}>{staffDetails.stats?.completed_orders || 0}</Text>
                    <Text style={styles.statLabel}>Servies</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={[styles.statValue, { color: colors.error }]}>{staffDetails.stats?.cancelled_orders || 0}</Text>
                    <Text style={styles.statLabel}>Annulees</Text>
                  </View>
                </View>
              </View>

              {/* Ventes par jour */}
              {staffDetails.daily?.length > 0 && (
                <View style={styles.statsSection}>
                  <Text style={styles.sectionTitle}>Ventes par jour</Text>
                  {staffDetails.daily.map((day, idx) => (
                    <View key={idx} style={styles.periodRow}>
                      <Text style={styles.periodLabel}>{formatDate(day.date)}</Text>
                      <View style={styles.periodStats}>
                        <Text style={styles.periodOrders}>{day.orders} cmd</Text>
                        <Text style={styles.periodSales}>{formatCurrency(day.sales)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Articles les plus vendus */}
              {staffDetails.top_items?.length > 0 && (
                <View style={styles.statsSection}>
                  <Text style={styles.sectionTitle}>Articles les plus vendus</Text>
                  {staffDetails.top_items.map((item, idx) => (
                    <View key={idx} style={styles.itemRow}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      <View style={styles.itemStats}>
                        <Text style={styles.itemQty}>{item.total_quantity}x</Text>
                        <Text style={styles.itemRevenue}>{formatCurrency(item.total_revenue)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  // Calculer les totaux
  const totalSales = staffData.reduce((sum, s) => sum + (s.total_revenue || 0), 0);
  const totalOrders = staffData.reduce((sum, s) => sum + (s.total_orders || 0), 0);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Performance Equipe</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Filtres de date */}
      <View style={styles.filterContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {[
            { key: 'today', label: "Aujourd'hui" },
            { key: 'week', label: 'Cette semaine' },
            { key: 'month', label: 'Ce mois' },
            { key: 'year', label: 'Cette annee' },
          ].map((filter) => (
            <TouchableOpacity
              key={filter.key}
              style={[
                styles.filterButton,
                dateFilter === filter.key && styles.filterButtonActive,
              ]}
              onPress={() => setDateFilter(filter.key)}
            >
              <Text
                style={[
                  styles.filterText,
                  dateFilter === filter.key && styles.filterTextActive,
                ]}
              >
                {filter.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Totaux */}
      <View style={styles.totalsContainer}>
        <View style={styles.totalBox}>
          <Text style={styles.totalValue}>{formatCurrency(totalSales)}</Text>
          <Text style={styles.totalLabel}>CA Total</Text>
        </View>
        <View style={styles.totalBox}>
          <Text style={styles.totalValue}>{totalOrders}</Text>
          <Text style={styles.totalLabel}>Commandes</Text>
        </View>
        <View style={styles.totalBox}>
          <Text style={styles.totalValue}>{staffData.length}</Text>
          <Text style={styles.totalLabel}>Serveurs</Text>
        </View>
      </View>

      {/* Liste des serveurs */}
      <FlatList
        data={staffData}
        keyExtractor={(item) => item.user_id}
        renderItem={renderStaffItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📊</Text>
            <Text style={styles.emptyText}>Aucune donnee</Text>
            <Text style={styles.emptySubText}>
              Aucune vente pour cette periode
            </Text>
          </View>
        }
      />

      {renderDetailModal()}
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
  backText: {
    ...typography.body1,
    color: colors.primary,
  },
  title: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  filterContainer: {
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterButton: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    ...typography.buttonSmall,
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: colors.textWhite,
  },
  totalsContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.md,
  },
  totalBox: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    ...shadows.sm,
  },
  totalValue: {
    ...typography.h5,
    color: colors.primary,
  },
  totalLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  listContent: {
    padding: spacing.md,
  },
  staffCard: {
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
    borderRadius: borderRadius.lg,
    ...shadows.sm,
  },
  staffCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
  },
  topPerformer: {
    borderLeftWidth: 4,
    borderLeftColor: colors.success,
  },
  rankContainer: {
    width: 40,
    alignItems: 'center',
  },
  rankText: {
    fontSize: 24,
  },
  staffInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  staffName: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  staffRole: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  statsContainer: {
    alignItems: 'flex-end',
  },
  totalSales: {
    ...typography.h6,
    color: colors.primary,
  },
  orderCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textTertiary,
    marginTop: spacing.sm,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  modalBody: {
    padding: spacing.lg,
  },
  statsSection: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  statBox: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h6,
    color: colors.primary,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  periodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  periodLabel: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  periodStats: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  periodOrders: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  periodSales: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  itemName: {
    ...typography.body2,
    color: colors.textPrimary,
    flex: 1,
  },
  itemStats: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  itemQty: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  itemRevenue: {
    ...typography.body2,
    color: colors.success,
    fontWeight: '600',
  },
});

export default StaffPerformanceScreen;
