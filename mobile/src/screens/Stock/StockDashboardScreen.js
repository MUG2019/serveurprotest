/**
 * Écran Dashboard du Gestionnaire de Stock
 * Vue d'ensemble des stocks avec alertes et statistiques
 * Design moderne et épuré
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

import SocketService from '../../services/SocketService';
import LogoutButton from '../../components/LogoutButton';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const StockDashboardScreen = ({ navigation, onLogout, currentUser }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [stats, setStats] = useState({
    totalIngredients: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    totalValue: 0,
    recentMovements: [],
  });
  const [lowStockItems, setLowStockItems] = useState([]);

  useEffect(() => {
    loadData();
    setupListeners();

    return () => {
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
      SocketService.off('stock_updated', handleStockUpdated);
    };
  }, []);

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
      const [statsRes, lowStockRes] = await Promise.all([
        fetchFromServer(`/api/stock/stats`),
        fetchFromServer(`/api/stock/low-stock`),
      ]);

      const statsData = await statsRes.json();
      const lowStockData = await lowStockRes.json();

      if (statsData.success) {
        setStats(statsData.data);
      }
      if (lowStockData.success) {
        setLowStockItems(lowStockData.data || []);
      }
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
  }, []);

  const formatCurrency = (amount) => {
    return (amount || 0).toLocaleString() + ' ' + currency;
  };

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
          <View style={styles.titleRow}>
            <Icon name="package" size={isSmallScreen ? 20 : 24} color={colors.accent} />
            <Text style={styles.title}>Gestion de Stock</Text>
          </View>
          <Text style={styles.subtitle}>
            Bienvenue, {currentUser?.full_name || currentUser?.name || 'Gestionnaire'}
          </Text>
        </View>
        <View style={styles.headerRight}>
          <ConnectionIndicator connected={connected} />
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => navigation.navigate('Profile')}
          >
            <Icon name="user" size={18} color={colors.accent} />
          </TouchableOpacity>
          <LogoutButton onLogout={onLogout} />
        </View>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.content}
      >
        {/* Statistiques principales */}
        <View style={styles.statsGrid}>
          <Card style={[styles.statCard, styles.statCardPrimary]}>
            <View style={[styles.statIconContainer, { backgroundColor: colors.accent + '20' }]}>
              <Icon name="barChart" size={22} color={colors.accent} />
            </View>
            <Text style={styles.statValue}>{stats.totalIngredients}</Text>
            <Text style={styles.statLabel}>Ingredients</Text>
          </Card>

          <TouchableOpacity
            style={[styles.statCardTouchable, stats.lowStockCount > 0 && styles.statCardWarning]}
            onPress={() => navigation.navigate('LowStock')}
            activeOpacity={0.7}
          >
            <View style={[styles.statIconContainer, { backgroundColor: colors.warning + '20' }]}>
              <Icon name="alertTriangle" size={22} color={colors.warning} />
            </View>
            <Text style={[styles.statValue, stats.lowStockCount > 0 && styles.statValueWarning]}>
              {stats.lowStockCount}
            </Text>
            <Text style={styles.statLabel}>Stock bas</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.statCardTouchable, stats.outOfStockCount > 0 && styles.statCardDanger]}
            onPress={() => navigation.navigate('LowStock')}
            activeOpacity={0.7}
          >
            <View style={[styles.statIconContainer, { backgroundColor: colors.error + '20' }]}>
              <Icon name="xCircle" size={22} color={colors.error} />
            </View>
            <Text style={[styles.statValue, stats.outOfStockCount > 0 && styles.statValueDanger]}>
              {stats.outOfStockCount}
            </Text>
            <Text style={styles.statLabel}>Rupture</Text>
          </TouchableOpacity>

          <Card style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: colors.success + '20' }]}>
              <Icon name="dollarSign" size={22} color={colors.success} />
            </View>
            <Text style={styles.statValueSmall}>{formatCurrency(stats.totalValue)}</Text>
            <Text style={styles.statLabel}>Valeur stock</Text>
          </Card>
        </View>

        {/* Alertes stock bas */}
        {lowStockItems.length > 0 && (
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Icon name="alertCircle" size={18} color={colors.error} />
                <Text style={styles.sectionTitle}>Alertes Stock</Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('LowStock')}>
                <View style={styles.seeAllRow}>
                  <Text style={styles.seeAllText}>Voir tout</Text>
                  <Icon name="chevronRight" size={16} color={colors.accent} />
                </View>
              </TouchableOpacity>
            </View>
            {lowStockItems.slice(0, 5).map((item) => (
              <View key={item.id} style={styles.alertItem}>
                <View style={styles.alertInfo}>
                  <Text style={styles.alertName}>{item.name}</Text>
                  <Text style={styles.alertStock}>
                    Stock: {item.current_stock} {item.unit} (min: {item.min_stock_level})
                  </Text>
                </View>
                <Badge
                  variant={item.current_stock === 0 ? 'error' : 'warning'}
                  size="sm"
                >
                  {item.current_stock === 0 ? 'RUPTURE' : 'BAS'}
                </Badge>
              </View>
            ))}
          </Card>
        )}

        {/* Menu rapide */}
        <Card style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <Icon name="zap" size={18} color={colors.accent} />
            <Text style={styles.sectionTitle}>Actions rapides</Text>
          </View>
          <View style={styles.menuGrid}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('Ingredients')}
              activeOpacity={0.7}
            >
              <View style={styles.menuIconContainer}>
                <Icon name="layers" size={22} color={colors.accent} />
              </View>
              <Text style={styles.menuText}>Ingredients</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockPurchases')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: colors.successBg }]}>
                <Icon name="download" size={22} color={colors.success} />
              </View>
              <Text style={styles.menuText}>Achats</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockOutputs')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: colors.warningBg }]}>
                <Icon name="upload" size={22} color={colors.warning} />
              </View>
              <Text style={styles.menuText}>Sorties</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockMovements')}
              activeOpacity={0.7}
            >
              <View style={styles.menuIconContainer}>
                <Icon name="list" size={22} color={colors.accent} />
              </View>
              <Text style={styles.menuText}>Historique</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockInventory')}
              activeOpacity={0.7}
            >
              <View style={styles.menuIconContainer}>
                <Icon name="clipboard" size={22} color={colors.accent} />
              </View>
              <Text style={styles.menuText}>Inventaire</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.menuItem, styles.cashMenuItem]}
              onPress={() => navigation.navigate('StockCash')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#F3E5F5' }]}>
                <Icon name="dollarSign" size={22} color="#9C27B0" />
              </View>
              <Text style={styles.menuText}>Caisse</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('LowStock')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: colors.warningBg }]}>
                <Icon name="alertTriangle" size={22} color={colors.warning} />
              </View>
              <Text style={styles.menuText}>Stock & Reappro</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('Suppliers')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E8F5E9' }]}>
                <Icon name="users" size={22} color="#388E3C" />
              </View>
              <Text style={styles.menuText}>Fournisseurs</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockWaste')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: colors.errorBg }]}>
                <Icon name="trash" size={22} color={colors.error} />
              </View>
              <Text style={styles.menuText}>Pertes</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('ExpiringBatches')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FFF3E0' }]}>
                <Icon name="calendar" size={22} color="#EF6C00" />
              </View>
              <Text style={styles.menuText}>Expirations</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('PurchaseOrders')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E3F2FD' }]}>
                <Icon name="file" size={22} color="#1565C0" />
              </View>
              <Text style={styles.menuText}>Commandes</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('SupplierReturns')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FFF3E0' }]}>
                <Icon name="refresh" size={22} color="#E65100" />
              </View>
              <Text style={styles.menuText}>Retours</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('SupplierEvaluations')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#F3E5F5' }]}>
                <Icon name="star" size={22} color="#7B1FA2" />
              </View>
              <Text style={styles.menuText}>Evaluations</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockAnalytics')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E8F5E9' }]}>
                <Icon name="barChart" size={22} color="#2E7D32" />
              </View>
              <Text style={styles.menuText}>Analytics</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockValuation')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E0F7FA' }]}>
                <Icon name="dollarSign" size={22} color="#00838F" />
              </View>
              <Text style={styles.menuText}>Valorisation</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockBudget')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FBE9E7' }]}>
                <Icon name="dollarSign" size={22} color="#BF360C" />
              </View>
              <Text style={styles.menuText}>Budgets</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockLocations')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E8EAF6' }]}>
                <Icon name="mapPin" size={22} color="#283593" />
              </View>
              <Text style={styles.menuText}>Emplacements</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockNotifications')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FCE4EC' }]}>
                <Icon name="bell" size={22} color="#AD1457" />
              </View>
              <Text style={styles.menuText}>Notifications</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockAlerts')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FFF8E1' }]}>
                <Icon name="alertTriangle" size={22} color="#F57F17" />
              </View>
              <Text style={styles.menuText}>Alertes</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('UnitConversions')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E0F2F1' }]}>
                <Icon name="refresh" size={22} color="#00695C" />
              </View>
              <Text style={styles.menuText}>Conversions</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('SeasonalProfiles')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#F1F8E9' }]}>
                <Icon name="calendar" size={22} color="#558B2F" />
              </View>
              <Text style={styles.menuText}>Saisonnalite</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('IngredientCategories')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E1F5FE' }]}>
                <Icon name="tag" size={22} color="#0277BD" />
              </View>
              <Text style={styles.menuText}>Categories</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockAuditLog')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#ECEFF1' }]}>
                <Icon name="activity" size={22} color="#455A64" />
              </View>
              <Text style={styles.menuText}>Journal</Text>
            </TouchableOpacity>

            {/* Nouvelles fonctionnalités V3 */}
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('Recipes')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FFF3E0' }]}>
                <Icon name="bookOpen" size={22} color="#E65100" />
              </View>
              <Text style={styles.menuText}>Recettes</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('FoodCost')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E8F5E9' }]}>
                <Icon name="pieChart" size={22} color="#2E7D32" />
              </View>
              <Text style={styles.menuText}>Food Cost</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('QualityCheck')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E3F2FD' }]}>
                <Icon name="checkCircle" size={22} color="#1565C0" />
              </View>
              <Text style={styles.menuText}>Qualite</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('PurchaseApprovals')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#F3E5F5' }]}>
                <Icon name="check" size={22} color="#7B1FA2" />
              </View>
              <Text style={styles.menuText}>Approbations</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('AutoPurchaseOrders')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E0F7FA' }]}>
                <Icon name="zap" size={22} color="#00838F" />
              </View>
              <Text style={styles.menuText}>Auto-Cmd</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockKPIDashboard')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#EDE7F6' }]}>
                <Icon name="trendingUp" size={22} color="#512DA8" />
              </View>
              <Text style={styles.menuText}>KPIs</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('ComparativeDashboard')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FFEBEE' }]}>
                <Icon name="gitCompare" size={22} color="#C62828" />
              </View>
              <Text style={styles.menuText}>Comparatif</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('PackagingUnits')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E1F5FE' }]}>
                <Icon name="package" size={22} color="#0277BD" />
              </View>
              <Text style={styles.menuText}>Conditionnement</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('SupplierPriceComparison')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FBE9E7' }]}>
                <Icon name="barChart2" size={22} color="#BF360C" />
              </View>
              <Text style={styles.menuText}>Comparateur Prix</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('DynamicThresholds')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#E8EAF6' }]}>
                <Icon name="sliders" size={22} color="#283593" />
              </View>
              <Text style={styles.menuText}>Seuils Auto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('BarcodeScan')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#F1F8E9' }]}>
                <Icon name="barcode" size={22} color="#558B2F" />
              </View>
              <Text style={styles.menuText}>Scanner</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('StockPDFExport')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#FFCDD2' }]}>
                <Icon name="fileText" size={22} color="#B71C1C" />
              </View>
              <Text style={styles.menuText}>Export PDF</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navigation.navigate('OfflineMode')}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIconContainer, { backgroundColor: '#ECEFF1' }]}>
                <Icon name="wifiOff" size={22} color="#455A64" />
              </View>
              <Text style={styles.menuText}>Mode Offline</Text>
            </TouchableOpacity>
          </View>
        </Card>

        {/* Derniers mouvements */}
        {stats.recentMovements && stats.recentMovements.length > 0 && (
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Icon name="clock" size={18} color={colors.accent} />
                <Text style={styles.sectionTitle}>Derniers mouvements</Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('StockMovements')}>
                <View style={styles.seeAllRow}>
                  <Text style={styles.seeAllText}>Voir tout</Text>
                  <Icon name="chevronRight" size={16} color={colors.accent} />
                </View>
              </TouchableOpacity>
            </View>
            {stats.recentMovements.slice(0, 5).map((movement) => {
              const getMovementIcon = () => {
                switch (movement.type) {
                  case 'purchase': return 'download';
                  case 'usage': return 'upload';
                  case 'waste': return 'trash';
                  default: return 'refreshCw';
                }
              };
              const iconColor = movement.quantity > 0 ? colors.success : colors.error;

              return (
                <View key={movement.id} style={styles.movementItem}>
                  <View style={[styles.movementIcon, { backgroundColor: iconColor + '15' }]}>
                    <Icon name={getMovementIcon()} size={16} color={iconColor} />
                  </View>
                  <View style={styles.movementInfo}>
                    <Text style={styles.movementName}>{movement.ingredient_name}</Text>
                    <Text style={styles.movementDate}>
                      {new Date(movement.created_at).toLocaleDateString('fr-FR')}
                    </Text>
                  </View>
                  <Text style={[
                    styles.movementQuantity,
                    movement.quantity > 0 ? styles.movementPositive : styles.movementNegative
                  ]}>
                    {movement.quantity > 0 ? '+' : ''}{movement.quantity} {movement.unit}
                  </Text>
                </View>
              );
            })}
          </Card>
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
    gap: spacing.md,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  headerLeft: {
    flex: 1,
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
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginLeft: isSmallScreen ? 28 : 32,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  profileButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.lg,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 0,
  },
  statCardTouchable: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  statCardPrimary: {
    backgroundColor: colors.accentBg,
  },
  statCardWarning: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
  },
  statCardDanger: {
    backgroundColor: colors.errorBg,
    borderColor: colors.error,
  },
  statIconContainer: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statValue: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  statValueSmall: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  statValueWarning: {
    color: colors.warning,
  },
  statValueDanger: {
    color: colors.error,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  section: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  seeAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  seeAllText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '600',
  },
  alertItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  alertInfo: {
    flex: 1,
    marginRight: spacing.sm,
  },
  alertName: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  alertStock: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  menuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  menuItem: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  menuIconContainer: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  menuText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
    textAlign: 'center',
  },
  cashMenuItem: {
    borderColor: '#9C27B0',
    borderWidth: 2,
    backgroundColor: '#FAFAFA',
  },
  movementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  movementIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.round,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  movementInfo: {
    flex: 1,
  },
  movementName: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  movementDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  movementQuantity: {
    ...typography.body2,
    fontWeight: '700',
  },
  movementPositive: {
    color: colors.success,
  },
  movementNegative: {
    color: colors.error,
  },
});

export default StockDashboardScreen;
