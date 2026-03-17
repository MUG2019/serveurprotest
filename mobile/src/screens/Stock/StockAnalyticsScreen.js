/**
 * Ecran Analytics stock - ABC, consommation, turnover, previsions
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, StatusBar,
  Modal, FlatList,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const TABS = [
  { key: 'abc', label: 'ABC', icon: 'barChart' },
  { key: 'consumption', label: 'Conso', icon: 'trendingDown' },
  { key: 'turnover', label: 'Rotation', icon: 'refresh' },
  { key: 'aging', label: 'Aging', icon: 'clock' },
  { key: 'forecast', label: 'Prevision', icon: 'trendingUp' },
];

const StockAnalyticsScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState('abc');
  const [abcData, setAbcData] = useState(null);
  const [consumptionData, setConsumptionData] = useState(null);
  const [turnoverData, setTurnoverData] = useState(null);
  const [agingData, setAgingData] = useState(null);
  const [forecastData, setForecastData] = useState(null);
  const [ingredients, setIngredients] = useState([]);
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [trendsData, setTrendsData] = useState(null);
  const [showTrendsModal, setShowTrendsModal] = useState(false);
  const [loadingTrends, setLoadingTrends] = useState(false);

  useEffect(() => { loadTabData(); }, [tab]);
  useEffect(() => { if (tab === 'forecast' && ingredients.length === 0) loadIngredients(); }, [tab]);

  const loadTabData = async () => {
    setLoading(true);
    try {
      let res;
      switch (tab) {
        case 'abc':
          res = await fetchFromServer('/api/stock/analytics/abc');
          const abc = await res.json();
          if (abc.success) setAbcData(abc.data);
          break;
        case 'consumption':
          res = await fetchFromServer('/api/stock/analytics/consumption');
          const cons = await res.json();
          if (cons.success) setConsumptionData(cons.data);
          break;
        case 'turnover':
          res = await fetchFromServer('/api/stock/analytics/turnover');
          const turn = await res.json();
          if (turn.success) setTurnoverData(turn.data);
          break;
        case 'aging':
          res = await fetchFromServer('/api/stock/analytics/aging');
          const aging = await res.json();
          if (aging.success) setAgingData(aging.data);
          break;
        case 'forecast':
          // Forecast needs ingredient selection, load ingredients list
          break;
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les donnees' });
    } finally { setLoading(false); setRefreshing(false); }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); loadTabData(); }, [tab]);
  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;

  const getClassColor = (cls) => {
    switch (cls) {
      case 'A': return colors.error;
      case 'B': return colors.warning;
      case 'C': return colors.success;
      default: return colors.textSecondary;
    }
  };

  const renderABC = () => {
    if (!abcData) return null;
    const groups = { A: [], B: [], C: [] };
    (abcData || []).forEach(item => {
      if (groups[item.abc_class]) groups[item.abc_class].push(item);
    });

    return (
      <View>
        <Card style={styles.summaryCard}>
          <Text style={styles.sectionTitle}>Classification ABC</Text>
          <View style={styles.abcSummary}>
            {['A', 'B', 'C'].map(cls => (
              <View key={cls} style={styles.abcSummaryItem}>
                <View style={[styles.abcBadge, { backgroundColor: getClassColor(cls) }]}>
                  <Text style={styles.abcBadgeText}>{cls}</Text>
                </View>
                <Text style={styles.abcCount}>{groups[cls].length}</Text>
                <Text style={styles.abcLabel}>
                  {cls === 'A' ? '80% valeur' : cls === 'B' ? '15% valeur' : '5% valeur'}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {['A', 'B', 'C'].map(cls => (
          <View key={cls}>
            <View style={styles.classHeader}>
              <View style={[styles.classIndicator, { backgroundColor: getClassColor(cls) }]} />
              <Text style={styles.classTitle}>Classe {cls} ({groups[cls].length})</Text>
            </View>
            {groups[cls].map(item => (
              <Card key={item.id} variant="outlined" style={styles.itemCard}>
                <View style={styles.itemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemSub}>Stock: {item.quantity} {item.unit}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.itemValue}>{formatCurrency(item.total_value)}</Text>
                    <Text style={styles.itemPercent}>{(item.cumulative_percentage || 0).toFixed(1)}%</Text>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        ))}
      </View>
    );
  };

  const renderConsumption = () => {
    if (!consumptionData) return null;
    return (
      <View>
        <Card style={styles.summaryCard}>
          <Text style={styles.sectionTitle}>Consommation (30 jours)</Text>
        </Card>
        {(consumptionData || []).map(item => (
          <TouchableOpacity key={item.id} onPress={() => { setSelectedIngredient(item.id); loadTrends(item.id); }} activeOpacity={0.7}>
            <Card variant="outlined" style={styles.itemCard}>
              <View style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSub}>{item.unit}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.itemValue}>{(item.total_consumed_30d || 0).toFixed(1)}</Text>
                  <Text style={styles.itemSub}>Moy/jour: {(item.avg_daily || 0).toFixed(2)}</Text>
                  {item.days_of_stock != null && (
                    <Text style={[styles.itemSub, { color: item.days_of_stock < 7 ? colors.error : colors.success }]}>
                      {item.days_of_stock.toFixed(0)} jours de stock
                    </Text>
                  )}
                </View>
              </View>
              <Text style={styles.tapHint}>Appuyez pour voir les tendances →</Text>
            </Card>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderTurnover = () => {
    if (!turnoverData) return null;
    return (
      <View>
        <Card style={styles.summaryCard}>
          <Text style={styles.sectionTitle}>Taux de rotation</Text>
          <Text style={styles.summarySubtext}>Plus le taux est eleve, plus le stock tourne vite</Text>
        </Card>
        {(turnoverData || []).map(item => {
          const rate = item.turnover_rate || 0;
          const rateColor = rate > 4 ? colors.success : rate > 2 ? colors.warning : colors.error;
          return (
            <Card key={item.id} variant="outlined" style={styles.itemCard}>
              <View style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSub}>Valeur stock: {formatCurrency(item.stock_value)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.turnoverRate, { color: rateColor }]}>{rate.toFixed(1)}x</Text>
                  <Badge variant={rate > 4 ? 'success' : rate > 2 ? 'warning' : 'error'} size="sm">
                    {rate > 4 ? 'Rapide' : rate > 2 ? 'Moyen' : 'Lent'}
                  </Badge>
                </View>
              </View>
            </Card>
          );
        })}
      </View>
    );
  };

  const renderAging = () => {
    if (!agingData) return null;
    return (
      <View>
        <Card style={styles.summaryCard}>
          <Text style={styles.sectionTitle}>Vieillissement du stock</Text>
        </Card>
        {(agingData || []).map(item => {
          const days = item.days_in_stock || 0;
          const agingColor = days > 90 ? colors.error : days > 30 ? colors.warning : colors.success;
          return (
            <Card key={item.id} variant="outlined" style={styles.itemCard}>
              <View style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSub}>{item.quantity} {item.unit} - {formatCurrency(item.total_value)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.agingDays, { color: agingColor }]}>{days}j</Text>
                  {item.expiry_date && (
                    <Text style={styles.itemSub}>Exp: {new Date(item.expiry_date).toLocaleDateString('fr-FR')}</Text>
                  )}
                </View>
              </View>
            </Card>
          );
        })}
      </View>
    );
  };

  const loadIngredients = async () => {
    try {
      const res = await fetchFromServer('/api/stock/ingredients');
      const data = await res.json();
      if (data.success) setIngredients(data.data || []);
    } catch (error) { /* ignore */ }
  };

  const loadTrends = async (ingredientId) => {
    setLoadingTrends(true);
    try {
      const res = await fetchFromServer(`/api/stock/analytics/consumption-trends/${ingredientId}`);
      const data = await res.json();
      if (data.success) { setTrendsData(data.data); setShowTrendsModal(true); }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les tendances' });
    } finally { setLoadingTrends(false); }
  };

  const loadForecast = async (ingredientId) => {
    setLoading(true);
    try {
      const res = await fetchFromServer(`/api/stock/analytics/forecast/${ingredientId}`);
      const data = await res.json();
      if (data.success) setForecastData(data.data);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les previsions' });
    } finally { setLoading(false); }
  };

  const renderForecast = () => {
    return (
      <View>
        <Card style={styles.summaryCard}>
          <Text style={styles.sectionTitle}>Previsions de demande</Text>
          <Text style={styles.summarySubtext}>Selectionnez un ingredient pour voir ses previsions</Text>
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}
          contentContainerStyle={{ paddingHorizontal: spacing.xs, gap: spacing.xs }}>
          {ingredients.map(ing => (
            <TouchableOpacity key={ing.id}
              style={[styles.ingChip, selectedIngredient === ing.id && styles.ingChipActive]}
              onPress={() => { setSelectedIngredient(ing.id); loadForecast(ing.id); }}
            >
              <Text style={[styles.ingChipText, selectedIngredient === ing.id && styles.ingChipTextActive]}>
                {ing.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {forecastData && (
          <View>
            <Card variant="outlined" style={styles.itemCard}>
              <Text style={styles.itemName}>Consommation moyenne/jour</Text>
              <Text style={styles.itemValue}>{(forecastData.avg_daily_consumption || 0).toFixed(2)} {forecastData.unit || ''}</Text>
            </Card>
            <Card variant="outlined" style={styles.itemCard}>
              <Text style={styles.itemName}>Prevision 7 jours</Text>
              <Text style={styles.itemValue}>{(forecastData.forecast_7d || 0).toFixed(1)} {forecastData.unit || ''}</Text>
            </Card>
            <Card variant="outlined" style={styles.itemCard}>
              <Text style={styles.itemName}>Prevision 30 jours</Text>
              <Text style={styles.itemValue}>{(forecastData.forecast_30d || 0).toFixed(1)} {forecastData.unit || ''}</Text>
            </Card>
            <Card variant="outlined" style={styles.itemCard}>
              <Text style={styles.itemName}>Stock actuel</Text>
              <Text style={styles.itemValue}>{forecastData.current_stock || 0} {forecastData.unit || ''}</Text>
            </Card>
            <Card variant="outlined" style={styles.itemCard}>
              <Text style={styles.itemName}>Jours de stock restants</Text>
              <Text style={[styles.itemValue, { color: (forecastData.days_remaining || 0) < 7 ? colors.error : colors.success }]}>
                {(forecastData.days_remaining || 0).toFixed(0)} jours
              </Text>
            </Card>
            {forecastData.recommended_order_qty > 0 && (
              <Card style={[styles.itemCard, { backgroundColor: colors.warningBg }]}>
                <Text style={styles.itemName}>Quantite recommandee a commander</Text>
                <Text style={[styles.itemValue, { color: colors.warning }]}>
                  {(forecastData.recommended_order_qty || 0).toFixed(1)} {forecastData.unit || ''}
                </Text>
              </Card>
            )}
          </View>
        )}

        {!forecastData && !loading && selectedIngredient && (
          <View style={styles.loadingInner}><Text style={styles.loadingText}>Aucune donnee</Text></View>
        )}
      </View>
    );
  };

  const renderTrendsModal = () => (
    <Modal visible={showTrendsModal} animationType="slide" statusBarTranslucent={true}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setShowTrendsModal(false)} style={styles.backButton}>
            <Icon name="close" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Tendances</Text>
          <View style={styles.placeholder} />
        </View>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {trendsData && (
            <View>
              <Card style={styles.summaryCard}>
                <Text style={styles.sectionTitle}>Tendance de consommation</Text>
                {trendsData.trend && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
                    <Icon name={trendsData.trend === 'up' ? 'trendingUp' : trendsData.trend === 'down' ? 'trendingDown' : 'minus'}
                      size={20} color={trendsData.trend === 'up' ? colors.error : trendsData.trend === 'down' ? colors.success : colors.textSecondary} />
                    <Text style={styles.itemName}>
                      {trendsData.trend === 'up' ? 'En hausse' : trendsData.trend === 'down' ? 'En baisse' : 'Stable'}
                    </Text>
                    {trendsData.change_percent != null && (
                      <Text style={[styles.itemValue, { color: trendsData.trend === 'up' ? colors.error : colors.success }]}>
                        {trendsData.change_percent > 0 ? '+' : ''}{trendsData.change_percent.toFixed(1)}%
                      </Text>
                    )}
                  </View>
                )}
              </Card>

              {trendsData.periods && trendsData.periods.map((period, idx) => (
                <Card key={idx} variant="outlined" style={styles.itemCard}>
                  <View style={styles.itemRow}>
                    <Text style={styles.itemName}>{period.label || period.period}</Text>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.itemValue}>{(period.quantity || 0).toFixed(1)}</Text>
                      <Text style={styles.itemSub}>{period.movements || 0} mouvement(s)</Text>
                    </View>
                  </View>
                </Card>
              ))}

              {trendsData.daily && trendsData.daily.map((day, idx) => (
                <Card key={idx} variant="outlined" style={styles.itemCard}>
                  <View style={styles.itemRow}>
                    <Text style={styles.itemSub}>{day.date}</Text>
                    <Text style={styles.itemValue}>{(day.quantity || 0).toFixed(1)}</Text>
                  </View>
                </Card>
              ))}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );

  const renderContent = () => {
    if (loading) {
      return (
        <View style={styles.loadingInner}>
          <Icon name="refresh" size={32} color={colors.primary} />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      );
    }
    switch (tab) {
      case 'abc': return renderABC();
      case 'consumption': return renderConsumption();
      case 'turnover': return renderTurnover();
      case 'aging': return renderAging();
      case 'forecast': return renderForecast();
      default: return null;
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Analytics Stock</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.tabContainer}>
        {TABS.map(t => (
          <TouchableOpacity key={t.key} style={[styles.tabButton, tab === t.key && styles.tabButtonActive]}
            onPress={() => setTab(t.key)}
          >
            <Icon name={t.icon} size={16} color={tab === t.key ? colors.surface : colors.textSecondary} />
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {renderContent()}
      </ScrollView>

      {renderTrendsModal()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, ...shadows.sm,
  },
  backButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm },
  backButtonText: { ...typography.body1, color: colors.primary, marginLeft: spacing.xs },
  headerTitle: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  tabContainer: { flexDirection: 'row', padding: spacing.sm, gap: spacing.xs, backgroundColor: colors.surface },
  tabButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
    paddingVertical: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.background,
  },
  tabButtonActive: { backgroundColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  tabTextActive: { color: colors.surface },
  scrollContent: { padding: spacing.md, paddingBottom: 40 },
  loadingInner: { alignItems: 'center', paddingVertical: spacing.xxl },
  loadingText: { ...typography.body1, color: colors.textSecondary, marginTop: spacing.md },
  summaryCard: { padding: spacing.lg, marginBottom: spacing.md },
  sectionTitle: { ...typography.h6, color: colors.textPrimary, marginBottom: spacing.sm },
  summarySubtext: { ...typography.caption, color: colors.textSecondary },
  abcSummary: { flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.md },
  abcSummaryItem: { alignItems: 'center' },
  abcBadge: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  abcBadgeText: { ...typography.h6, color: '#fff', fontWeight: 'bold' },
  abcCount: { ...typography.h6, color: colors.textPrimary, fontWeight: '700', marginTop: spacing.xs },
  abcLabel: { ...typography.caption, color: colors.textSecondary },
  classHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.sm },
  classIndicator: { width: 12, height: 12, borderRadius: 6 },
  classTitle: { ...typography.body1, color: colors.textPrimary, fontWeight: '700' },
  itemCard: { padding: spacing.md, marginBottom: spacing.sm },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemName: { ...typography.body1, color: colors.textPrimary, fontWeight: '600' },
  itemSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  itemValue: { ...typography.body1, color: colors.primary, fontWeight: '700' },
  itemPercent: { ...typography.caption, color: colors.textSecondary },
  turnoverRate: { ...typography.h6, fontWeight: 'bold' },
  agingDays: { ...typography.h6, fontWeight: 'bold' },
  tapHint: { ...typography.caption, color: colors.primary, marginTop: spacing.xs, fontStyle: 'italic' },
  ingChip: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.lg,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  ingChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  ingChipText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  ingChipTextActive: { color: colors.surface },
});

export default StockAnalyticsScreen;
