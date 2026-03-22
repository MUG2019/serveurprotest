/**
 * Ecran Dashboard Admin complet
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
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge } from '../../components/ui';
import SocketService from '../../services/SocketService';
import DateRangePickerModal from '../../components/DateRangePickerModal';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { isSmallScreen, isCompactHeader } from '../../utils/responsive';
import { useEstablishmentInfo, useCurrency } from '../../context/AppContext';

const AdminDashboardScreen = ({ navigation, onLogout, currentUser }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardData, setDashboardData] = useState(null);
  const [filter, setFilter] = useState('today');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [appliedDateRange, setAppliedDateRange] = useState(null);
  const [filteredStats, setFilteredStats] = useState(null);
  const [paymentStats, setPaymentStats] = useState([]);
  const [orderTypeStats, setOrderTypeStats] = useState([]);
  const [stockStats, setStockStats] = useState(null);

  // Récupérer les informations de l'établissement
  const establishmentInfo = useEstablishmentInfo();
  const establishmentName = establishmentInfo?.name || 'Mon Établissement';
  const currency = useCurrency();

  useEffect(() => {
    loadDashboard();
    loadStockStats();
    loadFilteredStats();

    // Écouter les événements socket pour mise à jour immédiate
    const handleUpdate = () => {
      loadDashboard();
      loadFilteredStats();
    };

    SocketService.on('order_created', handleUpdate);
    SocketService.on('order_updated', handleUpdate);
    SocketService.on('bill_session_paid', handleUpdate);

    const interval = setInterval(() => {
      loadDashboard();
      loadStockStats();
      loadFilteredStats();
    }, 30000);

    return () => {
      clearInterval(interval);
      SocketService.off('order_created', handleUpdate);
      SocketService.off('order_updated', handleUpdate);
      SocketService.off('bill_session_paid', handleUpdate);
    };
  }, [filter, appliedDateRange]);

  
  const loadDashboard = async () => {
    try {
      const response = await fetchFromServer('/api/stats/dashboard');
      const data = await response.json();

      if (data.success) {
        setDashboardData(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur dashboard:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger le dashboard',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadStockStats = async () => {
    try {
      const response = await fetchFromServer('/api/stock/stats');
      const data = await response.json();

      if (data.success) {
        setStockStats(data.data);
      }
    } catch (error) {
      console.error('Erreur stats stock:', error);
    }
  };

  const loadFilteredStats = async () => {
    try {
      let startTimestamp, endTimestamp;

      const now = new Date();
      if (filter === 'custom' && appliedDateRange) {
        const startDate = new Date(appliedDateRange.start);
        const endDate = new Date(appliedDateRange.end);
        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(23, 59, 59, 999);
        startTimestamp = startDate.getTime();
        endTimestamp = endDate.getTime();
      } else {
        // Calculer les timestamps selon le filtre
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        endTimestamp = now.getTime();

        switch (filter) {
          case 'today':
            startTimestamp = today.getTime();
            break;
          case 'week':
            startTimestamp = today.getTime() - 7 * 24 * 60 * 60 * 1000;
            break;
          case 'month':
            startTimestamp = today.getTime() - 30 * 24 * 60 * 60 * 1000;
            break;
          case 'year':
            startTimestamp = today.getTime() - 365 * 24 * 60 * 60 * 1000;
            break;
          default:
            startTimestamp = today.getTime();
        }
      }

      // Charger les stats filtrées, les stats de paiement et les stats par type en parallèle
      const [statsResponse, paymentResponse, orderTypeResponse] = await Promise.all([
        fetchFromServer(`/api/stats/filtered?start=${startTimestamp}&end=${endTimestamp}`),
        fetchFromServer(`/api/stats/payment-stats?start=${startTimestamp}&end=${endTimestamp}`),
        fetchFromServer(`/api/stats/order-type-stats?start=${startTimestamp}&end=${endTimestamp}`)
      ]);

      const statsData = await statsResponse.json();
      const paymentData = await paymentResponse.json();
      const orderTypeData = await orderTypeResponse.json();

      if (statsData.success) {
        // Transformer les données pour correspondre au format attendu
        setFilteredStats({
          revenue: statsData.data?.sales?.total_sales || 0,
          orders: statsData.data?.sales?.total_orders || 0,
          average_order: statsData.data?.sales?.average_order || 0,
          served_orders: statsData.data?.sales?.served_orders || 0,
          served_revenue: statsData.data?.sales?.served_revenue || 0,
          active_orders: statsData.data?.sales?.active_orders || 0,
          cancelled_orders: statsData.data?.sales?.cancelled_orders || 0,
          daily: statsData.data?.daily || [],
          expenses: statsData.data?.expenses || { items: [], total: 0 },
          profit: statsData.data?.profit || 0,
        });
      }

      if (paymentData.success) {
        setPaymentStats(paymentData.data || []);
      }

      if (orderTypeData.success) {
        setOrderTypeStats(orderTypeData.data || []);
      }
    } catch (error) {
      console.error('Erreur stats filtrees:', error);
    }
  };

  const formatDateDisplay = (date) => {
    if (!date) return '';
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const handleDateRangeApply = (startDate, endDate) => {
    setAppliedDateRange({
      start: startDate,
      end: endDate,
      startDisplay: formatDateDisplay(startDate),
      endDisplay: formatDateDisplay(endDate),
    });
    setFilter('custom');
    setShowDatePicker(false);
  };

  const getFilterLabel = () => {
    if (filter === 'custom' && appliedDateRange) {
      return `${appliedDateRange.startDisplay} - ${appliedDateRange.endDisplay}`;
    }
    const labels = {
      today: "Aujourd'hui",
      week: '7 jours',
      month: '30 jours',
      year: '1 an',
    };
    return labels[filter] || filter;
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadDashboard();
    loadStockStats();
    loadFilteredStats();
  }, [filter, appliedDateRange]);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('fr-FR').format(amount || 0) + ' ' + currency;
  };

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    }
  };

  const adminMenuItems = [
    { title: 'Info Restaurant', icon: 'building', screen: 'RestaurantInfo' },
    { title: 'Tables', icon: 'grid', screen: 'TablesManagement' },
    { title: 'Paiements', icon: 'creditCard', screen: 'PaymentMethods' },
    { title: 'Depenses', icon: 'trendingDown', screen: 'Expenses' },
    { title: 'Cat. Depenses', icon: 'folder', screen: 'ExpenseCategories' },
    { title: 'Alertes', icon: 'bell', screen: 'Alerts' },
    { title: 'Utilisateurs', icon: 'users', screen: 'UsersManagement' },
    { title: 'Cat. Menu', icon: 'list', screen: 'CategoriesManagement' },
    { title: 'Appareils', icon: 'smartphone', screen: 'ConnectedDevices' },
    { title: 'Sauvegardes', icon: 'save', screen: 'Backups' },
    { title: 'Logs Audit', icon: 'fileText', screen: 'AuditLogs' },
    { title: 'Rapports', icon: 'barChart', screen: 'Reports' },
  ];

  // Menu items pour les statistiques stock (lecture seule pour Admin)
  const stockMenuItems = [
    { title: 'Stats Gestion Stock', icon: 'barChart', screen: 'StockStats', description: 'Statistiques financières du stock' },
  ];

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="loader" size={40} color={colors.accent} />
        <Text style={styles.loadingText}>Chargement du dashboard...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.greetingRow}>
            <Icon name="sliders" size={isCompactHeader ? 20 : 24} color={colors.accent} />
            <Text style={styles.greeting} numberOfLines={1}>
              {isCompactHeader ? `Bonjour, ${currentUser?.full_name?.split(' ')[0] || 'Admin'}` : `Bonjour, ${currentUser?.full_name || 'Admin'}`}
            </Text>
          </View>
          {!isCompactHeader && (
            <Text style={styles.subtitle}>{establishmentName}</Text>
          )}
        </View>
        {isCompactHeader ? (
          <TouchableOpacity style={styles.logoutButtonCompact} onPress={handleLogout}>
            <Icon name="logOut" size={18} color={colors.textWhite} />
          </TouchableOpacity>
        ) : (
          <Button
            title="Deconnexion"
            variant="ghost"
            size="sm"
            icon="logOut"
            onPress={handleLogout}
          />
        )}
      </View>

      {/* Filtres de période */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {[
            { key: 'today', label: "Aujourd'hui" },
            { key: 'week', label: '7 jours' },
            { key: 'month', label: '30 jours' },
            { key: 'year', label: '1 an' },
          ].map(f => (
            <TouchableOpacity
              key={f.key}
              style={[
                styles.filterChip,
                filter === f.key && styles.filterChipActive
              ]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[
                styles.filterChipText,
                filter === f.key && styles.filterChipTextActive
              ]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[
              styles.filterChip,
              styles.filterChipCustom,
              filter === 'custom' && styles.filterChipActive
            ]}
            onPress={() => setShowDatePicker(true)}
          >
            <Icon
              name="calendar"
              size={14}
              color={filter === 'custom' ? colors.textWhite : colors.textPrimary}
              style={{ marginRight: spacing.xs }}
            />
            <Text style={[
              styles.filterChipText,
              filter === 'custom' && styles.filterChipTextActive
            ]}>
              {filter === 'custom' && appliedDateRange ? getFilterLabel() : 'Personnalise'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
      >
        {/* Stats principales - filtrées */}
        <View style={styles.periodLabel}>
          <Text style={styles.periodText}>Période: {getFilterLabel()}</Text>
        </View>

        <View style={styles.statsGrid}>
          <Card style={[styles.statCard, { backgroundColor: colors.accentBg }]}>
            <View style={styles.statIconContainer}>
              <Icon name="dollarSign" size={24} color={colors.accent} />
            </View>
            <Text style={styles.statValue}>
              {formatCurrency(
                filteredStats?.served_revenue != null ? filteredStats.served_revenue
                : dashboardData?.today?.served_revenue != null ? dashboardData.today.served_revenue
                : filteredStats?.revenue || dashboardData?.today?.revenue || 0
              )}
            </Text>
            <Text style={styles.statLabel}>CA Confirme</Text>
          </Card>

          <Card style={[styles.statCard, { backgroundColor: colors.successBg }]}>
            <View style={[styles.statIconContainer, { backgroundColor: colors.success + '20' }]}>
              <Icon name="checkCircle" size={24} color={colors.success} />
            </View>
            <Text style={styles.statValue}>
              {filteredStats?.served_orders != null ? filteredStats.served_orders
                : dashboardData?.today?.served_orders != null ? dashboardData.today.served_orders
                : filteredStats?.orders || dashboardData?.today?.orders || 0}
            </Text>
            <Text style={styles.statLabel}>Servies</Text>
          </Card>

          <Card style={[styles.statCard, { backgroundColor: colors.warningBg }]}>
            <View style={[styles.statIconContainer, { backgroundColor: colors.warning + '20' }]}>
              <Icon name="clock" size={24} color={colors.warning} />
            </View>
            <Text style={styles.statValue}>
              {filteredStats?.active_orders != null ? filteredStats.active_orders
                : dashboardData?.today?.active_orders || dashboardData?.pendingOrders || 0}
            </Text>
            <Text style={styles.statLabel}>En Cours</Text>
          </Card>

          <Card style={[styles.statCard, { backgroundColor: colors.infoBg }]}>
            <View style={[styles.statIconContainer, { backgroundColor: colors.info + '20' }]}>
              <Icon name="briefcase" size={24} color={colors.info} />
            </View>
            <Text style={styles.statValue}>
              {formatCurrency(dashboardData?.cash?.balance || 0)}
            </Text>
            <Text style={styles.statLabel}>Solde Caisse</Text>
          </Card>
        </View>

        {/* Détails des ventes */}
        <Card style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <Icon name="barChart2" size={20} color={colors.accent} />
            <Text style={styles.sectionTitle}>Details Ventes</Text>
          </View>
          <View style={styles.salesDetailsGrid}>
            <View style={styles.salesDetailItem}>
              <Text style={styles.salesDetailLabel}>Total commandes</Text>
              <Text style={styles.salesDetailValue}>{filteredStats?.orders || dashboardData?.today?.orders || 0}</Text>
            </View>
            <View style={styles.salesDetailItem}>
              <Text style={styles.salesDetailLabel}>Panier moyen</Text>
              <Text style={styles.salesDetailValue}>{formatCurrency(filteredStats?.average_order || dashboardData?.today?.average_order)}</Text>
            </View>
            <View style={styles.salesDetailItem}>
              <Text style={styles.salesDetailLabel}>Annulees</Text>
              <Text style={[styles.salesDetailValue, (filteredStats?.cancelled_orders || 0) > 0 && { color: colors.error }]}>
                {filteredStats?.cancelled_orders || dashboardData?.today?.cancelled_orders || 0}
              </Text>
            </View>
            <View style={styles.salesDetailItem}>
              <Text style={styles.salesDetailLabel}>Tables</Text>
              <Text style={styles.salesDetailValue}>
                {dashboardData?.tables?.occupied || 0}/{dashboardData?.tables?.total || 0}
              </Text>
            </View>
          </View>
        </Card>

        {/* Alertes */}
        {dashboardData?.alerts?.unread > 0 && (
          <TouchableOpacity
            style={styles.alertBanner}
            onPress={() => navigation.navigate('Alerts')}
          >
            <View style={styles.alertIconContainer}>
              <Icon name="bell" size={20} color={colors.error} />
            </View>
            <Text style={styles.alertText}>
              {dashboardData.alerts.unread} alerte(s) non lue(s)
            </Text>
            <Icon name="chevronRight" size={20} color={colors.error} />
          </TouchableOpacity>
        )}

        {/* Statistiques Stock */}
        {stockStats && (
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Icon name="package" size={20} color={colors.accent} />
                <Text style={styles.sectionTitle}>Gestion des Stocks</Text>
              </View>
            </View>
            <View style={styles.stockStatsGrid}>
              <View style={[styles.stockStatItem, styles.stockStatPrimary]}>
                <Text style={styles.stockStatValue}>{stockStats.totalIngredients || 0}</Text>
                <Text style={styles.stockStatLabel}>Ingrédients</Text>
              </View>
              <View style={[
                styles.stockStatItem,
                (stockStats.lowStockCount > 0 || stockStats.outOfStockCount > 0) ? styles.stockStatWarning : null
              ]}>
                <Text style={[
                  styles.stockStatValue,
                  stockStats.lowStockCount > 0 && styles.stockStatValueWarning
                ]}>
                  {stockStats.lowStockCount || 0}
                </Text>
                <Text style={styles.stockStatLabel}>Stock bas</Text>
              </View>
              <View style={[
                styles.stockStatItem,
                stockStats.outOfStockCount > 0 ? styles.stockStatDanger : null
              ]}>
                <Text style={[
                  styles.stockStatValue,
                  stockStats.outOfStockCount > 0 && styles.stockStatValueDanger
                ]}>
                  {stockStats.outOfStockCount || 0}
                </Text>
                <Text style={styles.stockStatLabel}>Rupture</Text>
              </View>
              <View style={styles.stockStatItem}>
                <Text style={styles.stockStatValue}>
                  {new Intl.NumberFormat('fr-FR').format(stockStats.totalValue || 0)}
                </Text>
                <Text style={styles.stockStatLabel}>Valeur ({currency})</Text>
              </View>
            </View>

            {/* Alertes de stock */}
            {(stockStats.lowStockCount > 0 || stockStats.outOfStockCount > 0) && (
              <View style={styles.stockAlertBanner}>
                <Icon name="alertTriangle" size={18} color={colors.warning} />
                <Text style={styles.stockAlertText}>
                  {stockStats.outOfStockCount > 0
                    ? `${stockStats.outOfStockCount} ingredient(s) en rupture`
                    : `${stockStats.lowStockCount} ingredient(s) en stock bas`}
                </Text>
              </View>
            )}

            {/* Derniers mouvements */}
            {stockStats.recentMovements && stockStats.recentMovements.length > 0 && (
              <View style={styles.recentMovementsContainer}>
                <Text style={styles.recentMovementsTitle}>Derniers mouvements</Text>
                {stockStats.recentMovements.slice(0, 3).map((movement, index) => (
                  <View key={index} style={styles.movementRow}>
                    <View style={styles.movementIconContainer}>
                      <Icon
                        name={movement.type === 'purchase' ? 'download' : movement.type === 'usage' ? 'upload' : movement.type === 'waste' ? 'trash' : 'refreshCw'}
                        size={14}
                        color={movement.quantity > 0 ? colors.success : colors.error}
                      />
                    </View>
                    <Text style={styles.movementName} numberOfLines={1}>{movement.ingredient_name}</Text>
                    <Text style={[
                      styles.movementQty,
                      movement.quantity > 0 ? styles.movementPositive : styles.movementNegative
                    ]}>
                      {movement.quantity > 0 ? '+' : ''}{movement.quantity} {movement.unit}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        )}

        {/* Stats semaine/mois */}
        <Card style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <Icon name="trendingUp" size={20} color={colors.accent} />
            <Text style={styles.sectionTitle}>Apercu Financier</Text>
          </View>
          <View style={styles.financeRow}>
            <View style={styles.financeItem}>
              <Text style={styles.financeLabel}>Cette semaine</Text>
              <Text style={styles.financeValue}>
                {formatCurrency(dashboardData?.week?.served_revenue)}
              </Text>
              <Text style={styles.financeSubtext}>
                {dashboardData?.week?.served_orders || 0} servies / {dashboardData?.week?.orders || 0} total
              </Text>
            </View>
            <View style={styles.financeItem}>
              <Text style={styles.financeLabel}>Ce mois</Text>
              <Text style={styles.financeValue}>
                {formatCurrency(dashboardData?.month?.served_revenue)}
              </Text>
              <Text style={styles.financeSubtext}>
                {dashboardData?.month?.served_orders || 0} servies / {dashboardData?.month?.orders || 0} total
              </Text>
            </View>
          </View>
        </Card>

        {/* Statistiques par type de commande */}
        {orderTypeStats.length > 0 && (
          <Card style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <Icon name="pieChart" size={20} color={colors.accent} />
              <Text style={styles.sectionTitle}>Ventes par Type</Text>
            </View>
            <View style={styles.orderTypeStatsContainer}>
              {orderTypeStats.map((stat, index) => {
                const typeInfo = {
                  'dine_in': { icon: 'utensils', label: 'Sur place', color: colors.accent },
                  'takeaway': { icon: 'shoppingBag', label: 'A emporter', color: colors.warning },
                  'delivery': { icon: 'truck', label: 'Livraison', color: colors.success },
                };
                const info = typeInfo[stat.order_type] || { icon: 'package', label: stat.order_type, color: colors.textMuted };

                return (
                  <View key={index} style={[styles.orderTypeStatItem, { borderLeftColor: info.color }]}>
                    <View style={styles.orderTypeStatHeader}>
                      <Icon name={info.icon} size={20} color={info.color} />
                      <Text style={styles.orderTypeStatName}>{info.label}</Text>
                    </View>
                    <View style={styles.orderTypeStatDetails}>
                      <Text style={styles.orderTypeStatAmount}>{formatCurrency(stat.total)}</Text>
                      <Text style={styles.orderTypeStatCount}>{stat.count} commande(s)</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </Card>
        )}

        {/* Paiements par mode */}
        {paymentStats.length > 0 && (
          <Card style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <Icon name="creditCard" size={20} color={colors.accent} />
              <Text style={styles.sectionTitle}>Paiements par Mode</Text>
            </View>
            <View style={styles.paymentStatsContainer}>
              {paymentStats.map((stat, index) => {
                const getPaymentIcon = () => {
                  const method = stat.payment_method?.toLowerCase() || '';
                  if (method.includes('espece') || method.includes('cash')) return 'dollarSign';
                  if (method.includes('carte') || method.includes('card')) return 'creditCard';
                  if (method.includes('mobile')) return 'smartphone';
                  return 'dollarSign';
                };

                return (
                  <View key={index} style={styles.paymentStatItem}>
                    <View style={styles.paymentStatHeader}>
                      <Icon name={getPaymentIcon()} size={20} color={colors.accent} />
                      <Text style={styles.paymentStatName}>{stat.payment_method}</Text>
                    </View>
                    <View style={styles.paymentStatDetails}>
                      <Text style={styles.paymentStatAmount}>{formatCurrency(stat.total)}</Text>
                      <Text style={styles.paymentStatCount}>{stat.count} transaction(s)</Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <View style={styles.paymentTotalRow}>
              <Text style={styles.paymentTotalLabel}>Total encaisse</Text>
              <Text style={styles.paymentTotalAmount}>
                {formatCurrency(paymentStats.reduce((sum, s) => sum + (s.total || 0), 0))}
              </Text>
            </View>
          </Card>
        )}

        {/* Menu Admin */}
        <Card style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <Icon name="settings" size={20} color={colors.accent} />
            <Text style={styles.sectionTitle}>Gestion</Text>
          </View>
          <View style={styles.menuGrid}>
            {adminMenuItems.map((item) => (
              <TouchableOpacity
                key={item.screen}
                style={styles.menuItem}
                onPress={() => navigation.navigate(item.screen)}
                activeOpacity={0.7}
              >
                <View style={styles.menuIconContainer}>
                  <Icon name={item.icon} size={22} color={colors.accent} />
                </View>
                <Text style={styles.menuText}>{item.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        {/* Statistiques Stock (lecture seule) */}
        <Card style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <Icon name="package" size={20} color={colors.accent} />
            <Text style={styles.sectionTitle}>Suivi Stock</Text>
          </View>
          <TouchableOpacity
            style={styles.stockStatsCard}
            onPress={() => navigation.navigate('StockStats')}
            activeOpacity={0.7}
          >
            <View style={styles.stockStatsLeft}>
              <View style={styles.stockStatsIconContainer}>
                <Icon name="barChart" size={24} color={colors.warning} />
              </View>
              <View>
                <Text style={styles.stockStatsTitle}>Statistiques Gestion Stock</Text>
                <Text style={styles.stockStatsDesc}>Voir les finances et achats du gestionnaire</Text>
              </View>
            </View>
            <Icon name="chevronRight" size={20} color={colors.warning} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.stockStatsCard, { marginTop: spacing.md, backgroundColor: colors.infoBg, borderColor: colors.info + '30' }]}
            onPress={() => navigation.navigate('StockAudit')}
            activeOpacity={0.7}
          >
            <View style={styles.stockStatsLeft}>
              <View style={[styles.stockStatsIconContainer, { backgroundColor: colors.info + '20' }]}>
                <Icon name="fileText" size={24} color={colors.info} />
              </View>
              <View>
                <Text style={styles.stockStatsTitle}>Audit Stock</Text>
                <Text style={styles.stockStatsDesc}>Journal complet des activites du gestionnaire</Text>
              </View>
            </View>
            <Icon name="chevronRight" size={20} color={colors.info} />
          </TouchableOpacity>

          <Text style={styles.stockStatsNote}>
            La gestion operationnelle est effectuee par le gestionnaire de stock
          </Text>
        </Card>

        {/* Appareils connectes */}
        <Card style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <Icon name="smartphone" size={20} color={colors.accent} />
            <Text style={styles.sectionTitle}>Appareils Connectes</Text>
          </View>
          <View style={styles.devicesRow}>
            <View style={styles.deviceItem}>
              <View style={[styles.deviceIconContainer, { backgroundColor: colors.successBg }]}>
                <Icon name="wifi" size={20} color={colors.success} />
              </View>
              <Text style={[styles.deviceCount, { color: colors.success }]}>
                {dashboardData?.devices?.online || 0}
              </Text>
              <Text style={styles.deviceLabel}>En ligne</Text>
            </View>
            <View style={styles.deviceItem}>
              <View style={styles.deviceIconContainer}>
                <Icon name="monitor" size={20} color={colors.textSecondary} />
              </View>
              <Text style={styles.deviceCount}>{dashboardData?.devices?.total || 0}</Text>
              <Text style={styles.deviceLabel}>Total</Text>
            </View>
          </View>
        </Card>
      </ScrollView>

      {/* Modal sélection de date personnalisée */}
      <DateRangePickerModal
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        onApply={handleDateRangeApply}
        initialStartDate={appliedDateRange?.start || new Date()}
        initialEndDate={appliedDateRange?.end || new Date()}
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
    paddingHorizontal: isCompactHeader ? spacing.md : spacing.xl,
    paddingVertical: isCompactHeader ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  headerLeft: {
    flex: 1,
    marginRight: spacing.sm,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  greeting: {
    ...typography.h5,
    fontSize: isCompactHeader ? 17 : typography.h5.fontSize,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginLeft: 32,
  },
  logoutButtonCompact: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.error,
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
  statIconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accent + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statValue: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.errorBg,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  alertIconContainer: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.round,
    backgroundColor: colors.error + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  alertText: {
    ...typography.body2,
    color: colors.error,
    flex: 1,
    fontWeight: '600',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warningBg,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.lg,
  },
  warningIcon: {
    fontSize: 24,
    marginRight: spacing.md,
  },
  warningText: {
    ...typography.body1,
    color: colors.warning,
    flex: 1,
  },
  section: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  salesDetailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  salesDetailItem: {
    width: '48%',
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  salesDetailLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  salesDetailValue: {
    ...typography.h6,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  financeRow: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  financeItem: {
    flex: 1,
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
  },
  financeLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  financeValue: {
    ...typography.h5,
    color: colors.primary,
  },
  financeSubtext: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  menuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  menuItem: {
    width: '31%',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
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
    color: colors.textSecondary,
    textAlign: 'center',
    fontSize: 10,
  },
  stockStatsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.warningBg,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.warning + '30',
  },
  stockStatsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  stockStatsIconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.round,
    backgroundColor: colors.warning + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  stockStatsTitle: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  stockStatsDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  stockStatsNote: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    fontStyle: 'italic',
  },
  devicesRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  deviceItem: {
    flex: 1,
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  deviceIconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  deviceCount: {
    ...typography.h4,
    color: colors.accent,
  },
  deviceLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  filterBar: {
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  filterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    flexDirection: 'row',
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
  },
  filterChipCustom: {
    borderStyle: 'dashed',
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.textWhite,
    fontWeight: '700',
  },
  periodLabel: {
    marginBottom: spacing.md,
  },
  periodText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  // Styles pour les stats par type de commande
  orderTypeStatsContainer: {
    gap: spacing.md,
  },
  orderTypeStatItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderLeftWidth: 4,
  },
  orderTypeStatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  orderTypeStatIcon: {
    fontSize: 24,
  },
  orderTypeStatName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  orderTypeStatDetails: {
    alignItems: 'flex-end',
  },
  orderTypeStatAmount: {
    ...typography.h6,
    color: colors.primary,
  },
  orderTypeStatCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  // Styles pour les paiements
  paymentStatsContainer: {
    gap: spacing.md,
  },
  paymentStatItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  paymentStatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  paymentStatIcon: {
    fontSize: 24,
  },
  paymentStatName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  paymentStatDetails: {
    alignItems: 'flex-end',
  },
  paymentStatAmount: {
    ...typography.h6,
    color: colors.success,
  },
  paymentStatCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  paymentTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  paymentTotalLabel: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  paymentTotalAmount: {
    ...typography.h4,
    color: colors.primary,
  },
  // Styles pour les stats de stock
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  stockStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  stockStatItem: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  stockStatPrimary: {
    backgroundColor: colors.primaryBg,
  },
  stockStatWarning: {
    backgroundColor: colors.warningBg || '#FFF3E0',
  },
  stockStatDanger: {
    backgroundColor: colors.errorBg,
  },
  stockStatValue: {
    ...typography.h5,
    color: colors.textPrimary,
    fontWeight: 'bold',
  },
  stockStatValueWarning: {
    color: colors.warning,
  },
  stockStatValueDanger: {
    color: colors.error,
  },
  stockStatLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  stockAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warningBg || '#FFF3E0',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.warning,
  },
  stockAlertIcon: {
    fontSize: 20,
    marginRight: spacing.sm,
  },
  stockAlertText: {
    ...typography.body2,
    color: colors.textPrimary,
    flex: 1,
  },
  recentMovementsContainer: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
  },
  recentMovementsTitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  movementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  movementIconContainer: {
    width: 28,
    height: 28,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  movementName: {
    ...typography.body2,
    color: colors.textPrimary,
    flex: 1,
  },
  movementQty: {
    ...typography.body2,
    fontWeight: '600',
  },
  movementPositive: {
    color: colors.success,
  },
  movementNegative: {
    color: colors.error,
  },
});

export default AdminDashboardScreen;
