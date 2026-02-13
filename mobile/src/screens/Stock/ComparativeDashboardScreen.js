/**
 * Ecran tableau de bord comparatif
 * Comparaison periode vs periode pour les indicateurs de stock
 * API: GET /api/stock/comparison?p1_start=X&p1_end=Y&p2_start=X2&p2_end=Y2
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
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const PRESETS = [
  { key: 'month', label: 'Ce mois vs mois dernier' },
  { key: 'week', label: 'Cette semaine vs semaine derniere' },
  { key: 'quarter', label: 'Ce trimestre vs trimestre dernier' },
];

// Indicators where lower is better (waste, food cost, ecart)
const LOWER_IS_BETTER = ['pertes', 'taux_perte', 'food_cost', 'ecart_inventaire'];

const getPresetDates = (presetKey) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (presetKey) {
    case 'week': {
      const dayOfWeek = today.getDay() || 7;
      const p1Start = new Date(today);
      p1Start.setDate(today.getDate() - dayOfWeek + 1);
      const p1End = new Date(today);
      const p2Start = new Date(p1Start);
      p2Start.setDate(p2Start.getDate() - 7);
      const p2End = new Date(p1Start);
      p2End.setDate(p2End.getDate() - 1);
      return { p1Start, p1End, p2Start, p2End };
    }
    case 'quarter': {
      const currentQuarter = Math.floor(now.getMonth() / 3);
      const p1Start = new Date(now.getFullYear(), currentQuarter * 3, 1);
      const p1End = new Date(today);
      const p2Start = new Date(now.getFullYear(), (currentQuarter - 1) * 3, 1);
      const p2End = new Date(now.getFullYear(), currentQuarter * 3, 0);
      return { p1Start, p1End, p2Start, p2End };
    }
    case 'month':
    default: {
      const p1Start = new Date(now.getFullYear(), now.getMonth(), 1);
      const p1End = new Date(today);
      const p2Start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const p2End = new Date(now.getFullYear(), now.getMonth(), 0);
      return { p1Start, p1End, p2Start, p2End };
    }
  }
};

const formatDate = (date) => {
  return date.toISOString().split('T')[0];
};

const formatDisplayDate = (date) => {
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
};

const INDICATOR_CONFIG = {
  achats: { label: 'Achats', icon: 'shoppingCart', format: 'currency' },
  pertes: { label: 'Pertes', icon: 'trash', format: 'currency' },
  taux_perte: { label: 'Taux de perte', icon: 'percent', format: 'percent' },
  rotation: { label: 'Rotation', icon: 'refreshCw', format: 'number' },
  food_cost: { label: 'Food cost', icon: 'dollarSign', format: 'percent' },
  valeur_stock: { label: 'Valeur stock', icon: 'package', format: 'currency' },
  ecart_inventaire: { label: 'Ecart inventaire', icon: 'alertCircle', format: 'currency' },
};

const ComparativeDashboardScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activePreset, setActivePreset] = useState('month');
  const [comparison, setComparison] = useState(null);

  useEffect(() => {
    loadData(activePreset);
  }, [activePreset]);

  const loadData = async (preset) => {
    setLoading(true);
    try {
      const dates = getPresetDates(preset);
      const url = `/api/stock/comparison?p1_start=${formatDate(dates.p1Start)}&p1_end=${formatDate(dates.p1End)}&p2_start=${formatDate(dates.p2Start)}&p2_end=${formatDate(dates.p2End)}`;
      const response = await fetchFromServer(url);
      const data = await response.json();

      if (data.success) {
        setComparison(data.data || null);
      }
    } catch (error) {
      console.error('Erreur chargement comparaison:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger la comparaison',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(activePreset);
  }, [activePreset]);

  const formatValue = (value, format) => {
    if (value == null) return '-';
    switch (format) {
      case 'currency':
        return `${Number(value).toLocaleString()} ${currency}`;
      case 'percent':
        return `${Number(value).toFixed(1)}%`;
      case 'number':
        return Number(value).toFixed(2);
      default:
        return String(value);
    }
  };

  const getChangeInfo = (key, current, previous) => {
    if (current == null || previous == null || previous === 0) {
      return { percent: 0, isImprovement: true };
    }
    const percent = ((current - previous) / Math.abs(previous)) * 100;
    const isLowerBetter = LOWER_IS_BETTER.includes(key);
    const isImprovement = isLowerBetter ? percent <= 0 : percent >= 0;
    return { percent, isImprovement };
  };

  const renderComparisonCard = (key) => {
    const config = INDICATOR_CONFIG[key];
    if (!config || !comparison) return null;

    const currentValue = comparison.period1?.[key];
    const previousValue = comparison.period2?.[key];
    const { percent, isImprovement } = getChangeInfo(key, currentValue, previousValue);

    const changeColor = isImprovement ? colors.success : colors.error;
    const arrowIcon = percent >= 0 ? 'trendingUp' : 'trendingDown';

    return (
      <Card key={key} style={styles.comparisonCard}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            <Icon name={config.icon} size={16} color={colors.textSecondary} />
            <Text style={styles.cardLabel}>{config.label}</Text>
          </View>
        </View>

        <View style={styles.valuesRow}>
          <View style={styles.valueCol}>
            <Text style={styles.periodLabel}>Periode 1</Text>
            <Text style={styles.currentValue}>
              {formatValue(currentValue, config.format)}
            </Text>
          </View>
          <View style={styles.valueCol}>
            <Text style={styles.periodLabel}>Periode 2</Text>
            <Text style={styles.previousValue}>
              {formatValue(previousValue, config.format)}
            </Text>
          </View>
        </View>

        <View style={[styles.changeRow, { backgroundColor: changeColor + '10' }]}>
          <Icon name={arrowIcon} size={16} color={changeColor} />
          <Text style={[styles.changeText, { color: changeColor }]}>
            {percent >= 0 ? '+' : ''}{percent.toFixed(1)}%
          </Text>
          <Text style={[styles.changeLabel, { color: changeColor }]}>
            {isImprovement ? 'Amelioration' : 'Degradation'}
          </Text>
        </View>
      </Card>
    );
  };

  const dates = getPresetDates(activePreset);

  if (loading && !refreshing) {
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
          <Icon name="barChart" size={20} color={colors.primary} />
          <Text style={styles.title}>Comparatif</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Preset selector */}
      <View style={styles.presetsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetsScroll}>
          {PRESETS.map((preset) => (
            <TouchableOpacity
              key={preset.key}
              style={[styles.presetButton, activePreset === preset.key && styles.presetButtonActive]}
              onPress={() => setActivePreset(preset.key)}
            >
              <Text style={[styles.presetText, activePreset === preset.key && styles.presetTextActive]}>
                {preset.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Period info */}
      <View style={styles.periodInfo}>
        <View style={styles.periodBlock}>
          <Text style={styles.periodTitle}>Periode 1</Text>
          <Text style={styles.periodDates}>
            {formatDisplayDate(dates.p1Start)} - {formatDisplayDate(dates.p1End)}
          </Text>
        </View>
        <Icon name="arrowRight" size={16} color={colors.textSecondary} />
        <View style={styles.periodBlock}>
          <Text style={styles.periodTitle}>Periode 2</Text>
          <Text style={styles.periodDates}>
            {formatDisplayDate(dates.p2Start)} - {formatDisplayDate(dates.p2End)}
          </Text>
        </View>
      </View>

      {/* Comparison cards */}
      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {comparison ? (
          Object.keys(INDICATOR_CONFIG).map((key) => renderComparisonCard(key))
        ) : (
          <View style={styles.emptyContainer}>
            <Icon name="barChart" size={48} color={colors.textSecondary} />
            <Text style={styles.emptyText}>Aucune donnee disponible</Text>
            <Text style={styles.emptySubtext}>
              Selectionnez une periode pour voir la comparaison
            </Text>
          </View>
        )}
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
  presetsContainer: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
  },
  presetsScroll: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  presetButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  presetText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  presetTextActive: {
    color: colors.surface,
  },
  periodInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  periodBlock: {
    alignItems: 'center',
  },
  periodTitle: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  periodDates: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  comparisonCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  cardHeader: {
    marginBottom: spacing.sm,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  cardLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  valuesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  valueCol: {
    flex: 1,
    alignItems: 'center',
  },
  periodLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  currentValue: {
    ...typography.h6,
    color: colors.textPrimary,
    fontWeight: 'bold',
  },
  previousValue: {
    ...typography.h6,
    color: colors.textSecondary,
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  changeText: {
    ...typography.body2,
    fontWeight: 'bold',
  },
  changeLabel: {
    ...typography.caption,
    fontWeight: '500',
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

export default ComparativeDashboardScreen;
