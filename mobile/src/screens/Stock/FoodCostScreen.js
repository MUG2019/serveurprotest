/**
 * Dashboard analyse food cost
 * Indicateur global, liste recettes triees par food cost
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const FoodCostScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const res = await fetchFromServer('/api/stock/food-cost');
      const result = await res.json();
      if (result.success) setData(result.data);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les donnees' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;

  const getFoodCostColor = (pct) => {
    if (pct < 30) return colors.success;
    if (pct <= 35) return colors.warning;
    return colors.error;
  };

  const getFoodCostVariant = (pct) => {
    if (pct < 30) return 'success';
    if (pct <= 35) return 'warning';
    return 'error';
  };

  const renderCircularIndicator = () => {
    const avgCost = data?.average_food_cost || 0;
    const indicatorColor = getFoodCostColor(avgCost);
    const size = 160;

    return (
      <Card style={styles.circularCard}>
        <Text style={styles.circularTitle}>Food Cost Moyen</Text>
        <View style={[styles.circularContainer, { width: size, height: size, borderColor: indicatorColor }]}>
          <Text style={[styles.circularValue, { color: indicatorColor }]}>
            {avgCost.toFixed(1)}%
          </Text>
          <Text style={styles.circularLabel}>
            {avgCost < 30 ? 'Excellent' : avgCost <= 35 ? 'Attention' : 'Critique'}
          </Text>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
            <Text style={styles.legendText}>&lt; 30%</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
            <Text style={styles.legendText}>30-35%</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.error }]} />
            <Text style={styles.legendText}>&gt; 35%</Text>
          </View>
        </View>
      </Card>
    );
  };

  const renderStats = () => (
    <View style={styles.statsContainer}>
      <Card style={[styles.statCard, { backgroundColor: colors.primaryBg }]}>
        <Text style={[styles.statValue, { color: colors.primary }]}>
          {data?.total_recipes || 0}
        </Text>
        <Text style={styles.statLabel}>Recettes</Text>
      </Card>
      <Card style={[styles.statCard, { backgroundColor: colors.errorBg }]}>
        <Text style={[styles.statValue, { color: colors.error }]}>
          {data?.high_cost_count || 0}
        </Text>
        <Text style={styles.statLabel}>Cout eleve (&gt;35%)</Text>
      </Card>
      <Card style={[styles.statCard, { backgroundColor: colors.successBg }]}>
        <Text style={[styles.statValue, { color: colors.success }]}>
          {(data?.average_margin || 0).toFixed(1)}%
        </Text>
        <Text style={styles.statLabel}>Marge moy.</Text>
      </Card>
    </View>
  );

  const renderRecipeItem = ({ item }) => {
    const foodCost = item.food_cost_percentage || 0;
    return (
      <Card variant="outlined" style={styles.recipeCard}>
        <View style={styles.recipeRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.recipeName}>{item.name}</Text>
            <Text style={styles.recipeDetail}>
              Cout: {formatCurrency(item.cost_per_portion)} | Vente: {formatCurrency(item.selling_price)}
            </Text>
          </View>
          <View style={styles.costBadgeContainer}>
            <View style={[styles.costBar, { backgroundColor: getFoodCostColor(foodCost) + '20' }]}>
              <View
                style={[
                  styles.costBarFill,
                  {
                    backgroundColor: getFoodCostColor(foodCost),
                    width: `${Math.min(foodCost, 100)}%`,
                  },
                ]}
              />
            </View>
            <Badge variant={getFoodCostVariant(foodCost)} size="sm">
              {foodCost.toFixed(1)}%
            </Badge>
          </View>
        </View>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="refresh" size={32} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  const sortedRecipes = [...(data?.recipes || [])].sort(
    (a, b) => (b.food_cost_percentage || 0) - (a.food_cost_percentage || 0)
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="chart" size={24} color={colors.primary} />
          <Text style={styles.title}>Food Cost</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      <FlatList
        data={sortedRecipes}
        keyExtractor={(item) => item.id}
        renderItem={renderRecipeItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListHeaderComponent={
          <>
            {renderCircularIndicator()}
            {renderStats()}
            <Text style={styles.sectionTitle}>Recettes par food cost</Text>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="chart" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune recette</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  loadingText: { ...typography.body1, color: colors.textSecondary, marginTop: spacing.md },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, ...shadows.sm,
  },
  backButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm },
  backButtonText: { ...typography.body1, color: colors.primary, marginLeft: spacing.xs },
  titleContainer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  listContent: { padding: spacing.md, paddingBottom: 40 },
  circularCard: { padding: spacing.lg, alignItems: 'center', marginBottom: spacing.md },
  circularTitle: { ...typography.h6, color: colors.textPrimary, marginBottom: spacing.md },
  circularContainer: {
    borderRadius: 80, borderWidth: 8, justifyContent: 'center', alignItems: 'center',
  },
  circularValue: { ...typography.h3, fontWeight: 'bold', fontSize: 36 },
  circularLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  legendRow: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { ...typography.caption, color: colors.textSecondary },
  statsContainer: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  statCard: { flex: 1, padding: spacing.sm, alignItems: 'center' },
  statValue: { ...typography.h6, fontWeight: 'bold' },
  statLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2, textAlign: 'center' },
  sectionTitle: { ...typography.h6, color: colors.textPrimary, marginBottom: spacing.sm, marginTop: spacing.sm },
  recipeCard: { marginBottom: spacing.sm, padding: spacing.md },
  recipeRow: { flexDirection: 'row', alignItems: 'center' },
  recipeName: { ...typography.body1, color: colors.textPrimary, fontWeight: '600' },
  recipeDetail: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  costBadgeContainer: { alignItems: 'flex-end', gap: spacing.xs },
  costBar: { width: 60, height: 6, borderRadius: 3, overflow: 'hidden' },
  costBarFill: { height: '100%', borderRadius: 3 },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textPrimary, marginTop: spacing.md },
});

export default FoodCostScreen;
