/**
 * Ecran tableau de bord KPI avance
 * Indicateurs cles de performance du stock
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const PERIODS = [
  { id: '7d', label: '7j', days: 7 },
  { id: '30d', label: '30j', days: 30 },
  { id: '90d', label: '90j', days: 90 },
  { id: '1y', label: '1an', days: 365 },
];

const StockKPIDashboardScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState('30d');
  const [kpis, setKpis] = useState(null);

  useEffect(() => {
    loadKPIs();
  }, [selectedPeriod]);

  const getDateRange = () => {
    const period = PERIODS.find((p) => p.id === selectedPeriod);
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - (period?.days || 30));
    return {
      start_date: start.toISOString().split('T')[0],
      end_date: end.toISOString().split('T')[0],
    };
  };

  const loadKPIs = async () => {
    try {
      const { start_date, end_date } = getDateRange();
      const res = await fetchFromServer(
        `/api/stock/kpis?start_date=${start_date}&end_date=${end_date}`
      );
      const data = await res.json();

      if (data.success) {
        setKpis(data.data || {});
      } else {
        throw new Error(data.error || 'Erreur chargement KPIs');
      }
    } catch (error) {
      console.error('Erreur KPIs:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les KPIs',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadKPIs();
  }, [selectedPeriod]);

  const getIndicatorColor = (value, thresholds) => {
    if (value <= thresholds.good) return colors.success;
    if (value <= thresholds.warning) return colors.warning;
    return colors.error;
  };

  const getIndicatorColorReverse = (value, thresholds) => {
    if (value >= thresholds.good) return colors.success;
    if (value >= thresholds.warning) return colors.warning;
    return colors.error;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement des KPIs...</Text>
      </View>
    );
  }

  const rotationRate = kpis?.rotation_rate || 0;
  const lossRate = kpis?.loss_rate || 0;
  const avgFoodCost = kpis?.avg_food_cost || 0;
  const totalStockValue = kpis?.total_stock_value || 0;
  const inventoryVariance = kpis?.inventory_variance || 0;
  const avgSupplierDelay = kpis?.avg_supplier_delay || 0;
  const outOfStockCount = kpis?.out_of_stock_count || 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="barChart2" size={22} color={colors.primary} />
          <Text style={styles.title}>KPIs Stock</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Selecteur de periode */}
      <View style={styles.periodContainer}>
        {PERIODS.map((period) => (
          <TouchableOpacity
            key={period.id}
            style={[
              styles.periodButton,
              selectedPeriod === period.id && styles.periodButtonActive,
            ]}
            onPress={() => {
              setSelectedPeriod(period.id);
              setLoading(true);
            }}
          >
            <Text
              style={[
                styles.periodText,
                selectedPeriod === period.id && styles.periodTextActive,
              ]}
            >
              {period.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* KPIs principaux */}
        <Text style={styles.sectionTitle}>Indicateurs principaux</Text>
        <View style={styles.bigCardGrid}>
          <View style={styles.bigCard}>
            <View style={styles.bigCardHeader}>
              <Icon name="refreshCw" size={20} color={colors.primary} />
              <Text style={styles.bigCardLabel}>Taux de rotation</Text>
            </View>
            <Text
              style={[
                styles.bigCardValue,
                { color: getIndicatorColorReverse(rotationRate, { good: 4, warning: 2 }) },
              ]}
            >
              {rotationRate.toFixed(1)}x
            </Text>
            <Text style={styles.bigCardHint}>
              {rotationRate >= 4 ? 'Excellent' : rotationRate >= 2 ? 'Correct' : 'A ameliorer'}
            </Text>
          </View>

          <View style={styles.bigCard}>
            <View style={styles.bigCardHeader}>
              <Icon name="trendingDown" size={20} color={colors.error} />
              <Text style={styles.bigCardLabel}>Taux de perte</Text>
            </View>
            <Text
              style={[
                styles.bigCardValue,
                { color: getIndicatorColor(lossRate, { good: 3, warning: 7 }) },
              ]}
            >
              {lossRate.toFixed(1)}%
            </Text>
            <Text style={styles.bigCardHint}>
              {lossRate <= 3 ? 'Excellent' : lossRate <= 7 ? 'Attention' : 'Critique'}
            </Text>
          </View>

          <View style={styles.bigCard}>
            <View style={styles.bigCardHeader}>
              <Icon name="dollarSign" size={20} color={colors.accent} />
              <Text style={styles.bigCardLabel}>Food cost moyen</Text>
            </View>
            <Text
              style={[
                styles.bigCardValue,
                { color: getIndicatorColor(avgFoodCost, { good: 30, warning: 40 }) },
              ]}
            >
              {avgFoodCost.toFixed(1)}%
            </Text>
            <Text style={styles.bigCardHint}>
              {avgFoodCost <= 30 ? 'Optimal' : avgFoodCost <= 40 ? 'Acceptable' : 'Trop eleve'}
            </Text>
          </View>

          <View style={styles.bigCard}>
            <View style={styles.bigCardHeader}>
              <Icon name="database" size={20} color={colors.primary} />
              <Text style={styles.bigCardLabel}>Valeur totale stock</Text>
            </View>
            <Text style={[styles.bigCardValue, { color: colors.textPrimary }]}>
              {totalStockValue.toLocaleString()}
            </Text>
            <Text style={styles.bigCardHint}>{currency}</Text>
          </View>
        </View>

        {/* KPIs secondaires */}
        <Text style={styles.sectionTitle}>Indicateurs secondaires</Text>

        <Card style={styles.secondaryCard}>
          <View style={styles.secondaryRow}>
            <View style={styles.secondaryIcon}>
              <Icon name="gitPullRequest" size={18} color={colors.warning} />
            </View>
            <View style={styles.secondaryInfo}>
              <Text style={styles.secondaryLabel}>Ecart inventaire</Text>
              <Text style={styles.secondaryDesc}>Difference stock theorique vs reel</Text>
            </View>
            <Text
              style={[
                styles.secondaryValue,
                {
                  color: getIndicatorColor(Math.abs(inventoryVariance), {
                    good: 2,
                    warning: 5,
                  }),
                },
              ]}
            >
              {inventoryVariance > 0 ? '+' : ''}
              {inventoryVariance.toFixed(1)}%
            </Text>
          </View>
        </Card>

        <Card style={styles.secondaryCard}>
          <View style={styles.secondaryRow}>
            <View style={styles.secondaryIcon}>
              <Icon name="clock" size={18} color={colors.primary} />
            </View>
            <View style={styles.secondaryInfo}>
              <Text style={styles.secondaryLabel}>Delai moyen fournisseur</Text>
              <Text style={styles.secondaryDesc}>Temps moyen de livraison</Text>
            </View>
            <Text
              style={[
                styles.secondaryValue,
                {
                  color: getIndicatorColor(avgSupplierDelay, { good: 3, warning: 7 }),
                },
              ]}
            >
              {avgSupplierDelay.toFixed(0)}j
            </Text>
          </View>
        </Card>

        <Card style={styles.secondaryCard}>
          <View style={styles.secondaryRow}>
            <View style={styles.secondaryIcon}>
              <Icon name="alertCircle" size={18} color={colors.error} />
            </View>
            <View style={styles.secondaryInfo}>
              <Text style={styles.secondaryLabel}>Ruptures de stock</Text>
              <Text style={styles.secondaryDesc}>Ingredients en rupture</Text>
            </View>
            <View
              style={[
                styles.countBadge,
                {
                  backgroundColor:
                    outOfStockCount === 0
                      ? colors.success + '20'
                      : outOfStockCount <= 3
                      ? colors.warning + '20'
                      : colors.error + '20',
                },
              ]}
            >
              <Text
                style={[
                  styles.countBadgeText,
                  {
                    color:
                      outOfStockCount === 0
                        ? colors.success
                        : outOfStockCount <= 3
                        ? colors.warning
                        : colors.error,
                  },
                ]}
              >
                {outOfStockCount}
              </Text>
            </View>
          </View>
        </Card>
      </ScrollView>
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

  // Period selector
  periodContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  periodButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  periodButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  periodText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  periodTextActive: {
    color: colors.surface,
  },

  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    marginTop: spacing.sm,
  },

  // Big cards
  bigCardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  bigCard: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  bigCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  bigCardLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    flex: 1,
  },
  bigCardValue: {
    ...typography.h4,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  bigCardHint: {
    ...typography.caption,
    color: colors.textSecondary,
  },

  // Secondary cards
  secondaryCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  secondaryInfo: {
    flex: 1,
  },
  secondaryLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  secondaryDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  secondaryValue: {
    ...typography.h5,
    fontWeight: 'bold',
  },
  countBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.md,
  },
  countBadgeText: {
    ...typography.h5,
    fontWeight: 'bold',
  },
});

export default StockKPIDashboardScreen;
