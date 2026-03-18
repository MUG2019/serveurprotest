/**
 * Écran d'historique des ventes
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, ScrollView, Platform, StatusBar } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { ORDER_STATUS } from '../../utils/constants';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { Icon, Button, Card, Badge } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import SocketService from '../../services/SocketService';
import DateRangePickerModal from '../../components/DateRangePickerModal';
import { isSmallScreen } from '../../utils/responsive';

const SalesHistoryScreen = () => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedOrderPayments, setSelectedOrderPayments] = useState([]);
  const [selectedOrderTable, setSelectedOrderTable] = useState(null);
  const [selectedBillSession, setSelectedBillSession] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [filter, setFilter] = useState('today'); // today, week, month, year, custom
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [appliedDateRange, setAppliedDateRange] = useState(null);

  // Nouveaux états pour statistiques détaillées
  const [paymentStats, setPaymentStats] = useState([]);
  const [orderTypeStats, setOrderTypeStats] = useState([]);
  const [summaryStats, setSummaryStats] = useState({
    totalOrders: 0,
    totalRevenue: 0,
    averageTicket: 0,
    paidOrders: 0,
    pendingOrders: 0,
  });

  useEffect(() => {
    loadData();

    // Écouter les événements socket pour mise à jour immédiate
    SocketService.on('order_created', loadData);
    SocketService.on('order_updated', loadData);
    SocketService.on('bill_session_paid', loadData);

    const interval = setInterval(loadData, 30000); // Réduit à 30 secondes

    return () => {
      clearInterval(interval);
      SocketService.off('order_created', loadData);
      SocketService.off('order_updated', loadData);
      SocketService.off('bill_session_paid', loadData);
    };
  }, [filter]);

  const loadData = async () => {
    try {
      // Calculer les timestamps pour le filtre
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      let startTimestamp, endTimestamp = now;

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      switch (filter) {
        case 'today':
          startTimestamp = today.getTime();
          break;
        case 'week':
          startTimestamp = now - 7 * dayMs;
          break;
        case 'month':
          startTimestamp = now - 30 * dayMs;
          break;
        case 'year':
          startTimestamp = now - 365 * dayMs;
          break;
        case 'custom':
          if (appliedDateRange) {
            const startDate = new Date(appliedDateRange.start);
            startDate.setHours(0, 0, 0, 0);
            startTimestamp = startDate.getTime();
            const endDate = new Date(appliedDateRange.end);
            endDate.setHours(23, 59, 59, 999);
            endTimestamp = endDate.getTime();
          } else {
            startTimestamp = 0;
          }
          break;
        default: // 'all'
          startTimestamp = 0;
      }

      // Charger toutes les données en parallèle
      const [ordersResponse, statsResponse, paymentResponse, orderTypeResponse] = await Promise.all([
        fetchFromServer(`/api/orders?status=served`),
        fetchFromServer(`/api/stats/daily`),
        fetchFromServer(`/api/stats/payment-stats?start=${startTimestamp}&end=${endTimestamp}`),
        fetchFromServer(`/api/stats/order-type-stats?start=${startTimestamp}&end=${endTimestamp}`),
      ]);

      const ordersData = await ordersResponse.json();
      const statsData = await statsResponse.json();
      const paymentData = await paymentResponse.json();
      const orderTypeData = await orderTypeResponse.json();

      if (ordersData.success) {
        // Filtrer par période
        let filtered = ordersData.data;

        if (filter !== 'all') {
          filtered = filtered.filter(o => o.created_at >= startTimestamp && o.created_at <= endTimestamp);
        }

        const sortedOrders = filtered.sort((a, b) => b.created_at - a.created_at);
        setOrders(sortedOrders);

        // Calculer les statistiques résumées à partir des commandes filtrées
        const totalRevenue = sortedOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
        const paidOrders = sortedOrders.filter(o => o.payment_status === 'paid').length;
        const pendingOrders = sortedOrders.filter(o => o.payment_status !== 'paid').length;

        setSummaryStats({
          totalOrders: sortedOrders.length,
          totalRevenue,
          averageTicket: sortedOrders.length > 0 ? Math.round(totalRevenue / sortedOrders.length) : 0,
          paidOrders,
          pendingOrders,
        });
      }

      if (statsData.success) {
        setStats(statsData.data);
      }

      if (paymentData.success) {
        setPaymentStats(paymentData.data || []);
      }

      if (orderTypeData.success) {
        setOrderTypeStats(orderTypeData.data || []);
      }
    } catch (error) {
      console.error('Erreur lors du chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger l\'historique',
      });
    } finally {
      setLoading(false);
    }
  };

  const formatDateDisplay = (date) => {
    if (!date) return '';
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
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
    return null;
  };

  const showOrderDetails = async (order) => {
    setSelectedOrder(order);
    setSelectedOrderPayments([]);
    setSelectedOrderTable(null);
    setSelectedBillSession(null);
    setShowDetailModal(true);
    setLoadingDetails(true);

    try {
      // Charger table et session en parallèle
      const requests = [
        fetchFromServer(`/api/tables/by-name/${encodeURIComponent(order.table_name)}`),
      ];

      // Si la commande appartient à une session, récupérer la session (qui contient les paiements)
      if (order.bill_session_id) {
        requests.push(fetchFromServer(`/api/bill-sessions/${order.bill_session_id}`));
      }

      const responses = await Promise.all(requests);

      // Table
      const tableData = await responses[0].json();
      if (tableData.success) {
        setSelectedOrderTable(tableData.data);
      }

      // Session et paiements (si disponible)
      if (order.bill_session_id && responses[1]) {
        const sessionData = await responses[1].json();
        if (sessionData.success && sessionData.data) {
          setSelectedBillSession(sessionData.data);
          // Les paiements sont stockés au niveau de la session
          const sessionPayments = sessionData.data.payments || [];
          console.log('[SalesHistory] Session payments found:', sessionPayments.length);
          if (sessionPayments.length > 0) {
            setSelectedOrderPayments(sessionPayments);
          }
        }
      }
    } catch (error) {
      console.error('Erreur chargement détails:', error);
    } finally {
      setLoadingDetails(false);
    }
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDuration = (start, end) => {
    if (!start || !end) return '-';
    const duration = Math.floor((end - start) / 1000 / 60);
    return `${duration} min`;
  };

  const renderOrder = ({ item }) => (
    <TouchableOpacity
      style={styles.orderCard}
      onPress={() => showOrderDetails(item)}
    >
      <View style={styles.orderHeader}>
        <View>
          <Text style={styles.orderTable}>Table {item.table_number}</Text>
          <Text style={styles.orderDate}>{formatDate(item.created_at)}</Text>
        </View>
        <Text style={styles.orderAmount}>{item.total_amount} {currency}</Text>
      </View>

      <View style={styles.orderInfo}>
        <Text style={styles.orderInfoText}>
          {item.items?.length || 0} article(s)
        </Text>
        {item.server_name && (
          <Text style={styles.orderInfoText}>
            Par: {item.server_name}
          </Text>
        )}
      </View>

      {item.preparation_started_at && item.served_at && (
        <View style={styles.orderTiming}>
          <View style={styles.timingContent}>
            <Icon name="clock" size={14} color={colors.textSecondary} />
            <Text style={styles.timingText}>
              Durée: {formatDuration(item.preparation_started_at, item.served_at)}
            </Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );

  const formatCurrency = (amount) => {
    return (amount || 0).toLocaleString() + ' ' + currency;
  };

  const getFilterTitle = () => {
    const titles = {
      'today': "Aujourd'hui",
      'week': '7 derniers jours',
      'month': '30 derniers jours',
      'year': 'Cette année',
      'all': 'Toutes les ventes',
      'custom': appliedDateRange ? `${appliedDateRange.startDisplay} - ${appliedDateRange.endDisplay}` : 'Personnalise',
    };
    return titles[filter] || 'Statistiques';
  };

  const renderStats = () => {
    return (
      <View style={styles.statsContainer}>
        {/* Titre avec période */}
        <View style={styles.statsTitleContainer}>
          <Icon name="barChart2" size={20} color={colors.primary} />
          <Text style={styles.statsTitle}>{getFilterTitle()}</Text>
        </View>

        {/* Résumé principal */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryMain}>
            <Text style={styles.summaryLabel}>Chiffre d'affaires</Text>
            <Text style={styles.summaryAmount}>{formatCurrency(summaryStats.totalRevenue)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryDetails}>
            <View style={styles.summaryDetailItem}>
              <Text style={styles.summaryDetailValue}>{summaryStats.totalOrders}</Text>
              <Text style={styles.summaryDetailLabel}>Commandes</Text>
            </View>
            <View style={styles.summaryDetailItem}>
              <Text style={styles.summaryDetailValue}>{formatCurrency(summaryStats.averageTicket)}</Text>
              <Text style={styles.summaryDetailLabel}>Ticket moyen</Text>
            </View>
          </View>
        </View>

        {/* Statistiques par type de commande */}
        {orderTypeStats.length > 0 && (
          <View style={styles.statsSection}>
            <View style={styles.statsSectionTitleContainer}>
              <Icon name="package" size={16} color={colors.primary} />
              <Text style={styles.statsSectionTitle}>Par type de vente</Text>
            </View>
            <View style={styles.typeStatsGrid}>
              {orderTypeStats.map((stat, index) => {
                const typeInfo = {
                  'dine_in': { icon: '🍽️', label: 'Sur place', color: colors.primary },
                  'takeaway': { icon: '🛍️', label: 'À emporter', color: colors.warning },
                  'delivery': { icon: '🚗', label: 'Livraison', color: colors.success },
                };
                const info = typeInfo[stat.order_type] || { icon: '📦', label: stat.order_type, color: colors.textLight };

                return (
                  <View key={index} style={[styles.typeStatCard, { borderTopColor: info.color }]}>
                    <Text style={styles.typeStatIcon}>{info.icon}</Text>
                    <Text style={styles.typeStatLabel}>{info.label}</Text>
                    <Text style={styles.typeStatCount}>{stat.count} ventes</Text>
                    <Text style={[styles.typeStatAmount, { color: info.color }]}>{formatCurrency(stat.total)}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Statistiques par mode de paiement */}
        {paymentStats.length > 0 && (
          <View style={styles.statsSection}>
            <View style={styles.statsSectionTitleContainer}>
              <Icon name="creditCard" size={16} color={colors.primary} />
              <Text style={styles.statsSectionTitle}>Par mode de paiement</Text>
            </View>
            <View style={styles.paymentStatsList}>
              {paymentStats.map((stat, index) => {
                const icon = stat.payment_method?.toLowerCase().includes('cash') || stat.payment_method?.toLowerCase().includes('espèce') ? '💵' :
                             stat.payment_method?.toLowerCase().includes('carte') || stat.payment_method?.toLowerCase().includes('card') ? '💳' :
                             stat.payment_method?.toLowerCase().includes('mobile') || stat.payment_method?.toLowerCase().includes('mtn') || stat.payment_method?.toLowerCase().includes('orange') ? '📱' : '💰';

                return (
                  <View key={index} style={styles.paymentStatRow}>
                    <View style={styles.paymentStatLeft}>
                      <Text style={styles.paymentStatIcon}>{icon}</Text>
                      <Text style={styles.paymentStatName}>{stat.payment_method}</Text>
                    </View>
                    <View style={styles.paymentStatRight}>
                      <Text style={styles.paymentStatAmount}>{formatCurrency(stat.total)}</Text>
                      <Text style={styles.paymentStatCount}>{stat.count} paiement(s)</Text>
                    </View>
                  </View>
                );
              })}
              {/* Total */}
              <View style={styles.paymentTotalRow}>
                <Text style={styles.paymentTotalLabel}>Total encaissé</Text>
                <Text style={styles.paymentTotalAmount}>
                  {formatCurrency(paymentStats.reduce((sum, s) => sum + (s.total || 0), 0))}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Top ventes */}
        {stats?.top_items && stats.top_items.length > 0 && (
          <View style={styles.topItems}>
            <View style={styles.topItemsTitleContainer}>
              <Icon name="award" size={16} color={colors.warning} />
              <Text style={styles.topItemsTitle}>Top ventes</Text>
            </View>
            {stats.top_items.slice(0, 5).map((item, index) => (
              <View key={index} style={styles.topItem}>
                <Text style={styles.topItemRank}>{index + 1}.</Text>
                <Text style={styles.topItemName}>{item.name}</Text>
                <Text style={styles.topItemQty}>×{item.total_quantity}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <View style={styles.header}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
          <Icon name="trendingUp" size={isSmallScreen ? 20 : 24} color={colors.primary} />
          <Text style={styles.title}>Historique des Ventes</Text>
        </View>
        <Text style={styles.subtitle}>{orders.length} commande(s)</Text>
      </View>

      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {[
            { key: 'today', label: 'Aujourd\'hui' },
            { key: 'week', label: '7 jours' },
            { key: 'month', label: '30 jours' },
            { key: 'year', label: '1 an' },
            { key: 'all', label: 'Tout' },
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
            <View style={styles.filterChipContent}>
              <Icon
                name="calendar"
                size={14}
                color={filter === 'custom' ? colors.textWhite : colors.textPrimary}
              />
              <Text style={[
                styles.filterChipText,
                filter === 'custom' && styles.filterChipTextActive
              ]}>
                {filter === 'custom' && appliedDateRange ? getFilterLabel() : 'Personnalisé'}
              </Text>
            </View>
          </TouchableOpacity>
        </ScrollView>
      </View>

      <FlatList
        data={orders}
        renderItem={renderOrder}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={renderStats}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Aucune vente</Text>
            <Text style={styles.emptySubText}>Les commandes servies apparaîtront ici</Text>
          </View>
        }
      />

      {/* Modal de détails */}
      <Modal
        visible={showDetailModal}
        animationType="slide"
        onRequestClose={() => setShowDetailModal(false)}
      >
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Détails de la commande</Text>
            <TouchableOpacity
              onPress={() => setShowDetailModal(false)}
              style={styles.modalCloseButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="x" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {selectedOrder && (
            <ScrollView style={styles.modalContent}>
              {/* Informations générales */}
              <View style={styles.detailCard}>
                <View style={styles.detailCardHeader}>
                  <Icon name="info" size={18} color={colors.primary} />
                  <Text style={styles.detailCardTitle}>Informations générales</Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Table</Text>
                  <Text style={styles.detailValue}>{selectedOrder.table_name || selectedOrder.table_number}</Text>
                </View>

                {selectedOrderTable?.zone_name && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Zone</Text>
                    <View style={[styles.zoneBadge, { backgroundColor: selectedOrderTable.zone_color || colors.primary }]}>
                      <Text style={styles.zoneBadgeText}>{selectedOrderTable.zone_name}</Text>
                    </View>
                  </View>
                )}

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Date et heure</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedOrder.created_at)}</Text>
                </View>

                {selectedOrder.server_name && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Serveur</Text>
                    <Text style={styles.detailValue}>{selectedOrder.server_name}</Text>
                  </View>
                )}

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Type</Text>
                  <Text style={styles.detailValue}>
                    {selectedOrder.order_type === 'takeaway' ? '🛍️ À emporter' :
                     selectedOrder.order_type === 'delivery' ? '🚗 Livraison' : '🍽️ Sur place'}
                  </Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Statut</Text>
                  <View style={[styles.statusBadge, { backgroundColor: colors.success }]}>
                    <Text style={styles.statusBadgeText}>
                      {selectedOrder.status === 'served' ? 'Servie' : selectedOrder.status}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Articles commandés */}
              <View style={styles.detailCard}>
                <View style={styles.detailCardHeader}>
                  <Icon name="shoppingBag" size={18} color={colors.primary} />
                  <Text style={styles.detailCardTitle}>Articles commandés</Text>
                </View>

                {selectedOrder.items?.map((item, index) => (
                  <View key={index} style={styles.orderItemRow}>
                    <View style={styles.orderItemLeft}>
                      <Text style={styles.orderItemQty}>{item.quantity}x</Text>
                      <View>
                        <Text style={styles.orderItemName}>{item.name}</Text>
                        {item.notes && <Text style={styles.orderItemNotes}>{item.notes}</Text>}
                      </View>
                    </View>
                    <Text style={styles.orderItemPrice}>{(item.total_price || 0).toLocaleString()} {currency}</Text>
                  </View>
                ))}

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalValue}>{(selectedOrder.total_amount || 0).toLocaleString()} {currency}</Text>
                </View>
              </View>

              {/* Info session si plusieurs commandes */}
              {selectedBillSession && selectedBillSession.orders && selectedBillSession.orders.length > 1 && (
                <View style={styles.detailCard}>
                  <View style={styles.detailCardHeader}>
                    <Icon name="layers" size={18} color={colors.primary} />
                    <Text style={styles.detailCardTitle}>Session de table</Text>
                  </View>
                  <View style={styles.sessionInfoContainer}>
                    <Text style={styles.sessionInfoText}>
                      Cette session contient {selectedBillSession.orders.length} commandes
                    </Text>
                    <Text style={styles.sessionInfoTotal}>
                      Total de la session: {(selectedBillSession.total_amount || 0).toLocaleString()} {currency}
                    </Text>
                    <Text style={styles.sessionInfoNote}>
                      (Vous consultez une seule commande: {(selectedOrder.total_amount || 0).toLocaleString()} {currency})
                    </Text>
                  </View>
                </View>
              )}

              {/* Paiements */}
              <View style={styles.detailCard}>
                <View style={styles.detailCardHeader}>
                  <Icon name="creditCard" size={18} color={colors.success} />
                  <Text style={styles.detailCardTitle}>Paiement(s)</Text>
                </View>

                {/* Info session si applicable */}
                {selectedBillSession && (
                  <View style={styles.sessionInfoContainer}>
                    <Text style={styles.sessionInfoText}>
                      Session #{selectedBillSession.id?.slice(-6).toUpperCase()}
                    </Text>
                    <Text style={styles.sessionInfoTotal}>
                      Total session: {(selectedBillSession.total_amount || 0).toLocaleString()} {currency}
                    </Text>
                  </View>
                )}

                {loadingDetails ? (
                  <Text style={styles.loadingText}>Chargement...</Text>
                ) : selectedOrderPayments.length > 0 ? (
                  <>
                    {selectedOrderPayments.map((payment, index) => {
                      const methodName = payment.payment_method_name || payment.method_name || 'Inconnu';
                      return (
                        <View key={index} style={styles.paymentRow}>
                          <View style={styles.paymentLeft}>
                            <Text style={styles.paymentIcon}>
                              {methodName.toLowerCase().includes('cash') ||
                               methodName.toLowerCase().includes('espèce') ? '💵' :
                               methodName.toLowerCase().includes('carte') ? '💳' :
                               methodName.toLowerCase().includes('mobile') ||
                               methodName.toLowerCase().includes('mtn') ||
                               methodName.toLowerCase().includes('orange') ? '📱' : '💰'}
                            </Text>
                            <View>
                              <Text style={styles.paymentMethod}>{methodName}</Text>
                              <Text style={styles.paymentDate}>{formatDate(payment.created_at)}</Text>
                            </View>
                          </View>
                          <Text style={styles.paymentAmount}>{(payment.amount || 0).toLocaleString()} {currency}</Text>
                        </View>
                      );
                    })}
                    <View style={styles.paymentTotalRow}>
                      <Text style={styles.paymentTotalLabel}>Total payé</Text>
                      <Text style={styles.paymentTotalValue}>
                        {selectedOrderPayments.reduce((sum, p) => sum + (p.amount || 0), 0).toLocaleString()} {currency}
                      </Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.noPaymentContainer}>
                    <Icon name="alertCircle" size={20} color={colors.warning} />
                    <Text style={styles.noPaymentText}>Aucun paiement enregistré</Text>
                  </View>
                )}
              </View>

              {/* Notes */}
              {selectedOrder.general_notes && (
                <View style={styles.detailCard}>
                  <View style={styles.detailCardHeader}>
                    <Icon name="messageSquare" size={18} color={colors.warning} />
                    <Text style={styles.detailCardTitle}>Notes</Text>
                  </View>
                  <Text style={styles.notesText}>{selectedOrder.general_notes}</Text>
                </View>
              )}

              {/* Timeline */}
              <View style={styles.detailCard}>
                <View style={styles.detailCardHeader}>
                  <Icon name="clock" size={18} color={colors.primary} />
                  <Text style={styles.detailCardTitle}>Chronologie</Text>
                </View>

                <View style={styles.timelineContainer}>
                  <View style={styles.timelineStep}>
                    <View style={[styles.timelineDot, { backgroundColor: colors.success }]} />
                    <View style={styles.timelineContent}>
                      <Text style={styles.timelineStepLabel}>Commande créée</Text>
                      <Text style={styles.timelineStepValue}>{formatDate(selectedOrder.created_at)}</Text>
                    </View>
                  </View>

                  {selectedOrder.preparation_started_at && (
                    <View style={styles.timelineStep}>
                      <View style={[styles.timelineDot, { backgroundColor: colors.warning }]} />
                      <View style={styles.timelineContent}>
                        <Text style={styles.timelineStepLabel}>Préparation démarrée</Text>
                        <Text style={styles.timelineStepValue}>{formatDate(selectedOrder.preparation_started_at)}</Text>
                      </View>
                    </View>
                  )}

                  {selectedOrder.ready_at && (
                    <View style={styles.timelineStep}>
                      <View style={[styles.timelineDot, { backgroundColor: colors.info }]} />
                      <View style={styles.timelineContent}>
                        <Text style={styles.timelineStepLabel}>Prête à servir</Text>
                        <Text style={styles.timelineStepValue}>{formatDate(selectedOrder.ready_at)}</Text>
                      </View>
                    </View>
                  )}

                  {selectedOrder.served_at && (
                    <View style={styles.timelineStep}>
                      <View style={[styles.timelineDot, { backgroundColor: colors.success }]} />
                      <View style={styles.timelineContent}>
                        <Text style={styles.timelineStepLabel}>Servie au client</Text>
                        <Text style={styles.timelineStepValue}>{formatDate(selectedOrder.served_at)}</Text>
                      </View>
                    </View>
                  )}
                </View>

                {/* Durée totale */}
                {selectedOrder.preparation_started_at && selectedOrder.served_at && (
                  <View style={styles.durationContainer}>
                    <Icon name="zap" size={16} color={colors.primary} />
                    <Text style={styles.durationText}>
                      Durée totale: {formatDuration(selectedOrder.preparation_started_at, selectedOrder.served_at)}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </Modal>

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
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: 12,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: 4,
  },
  filterBar: {
    paddingVertical: spacing.md,
  },
  filterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    flexDirection: 'row',
  },
  filterChip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    ...shadows.sm,
  },
  filterChipCustom: {
    borderStyle: 'dashed',
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    ...shadows.md,
  },
  filterChipText: {
    ...typography.label,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.textWhite,
    fontWeight: '700',
  },
  list: {
    padding: spacing.lg,
  },
  statsContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.md,
  },
  statsTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  statsTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  // Résumé principal
  summaryCard: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  summaryMain: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  summaryLabel: {
    ...typography.body2,
    color: colors.textWhite,
    opacity: 0.8,
  },
  summaryAmount: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.textWhite,
    marginTop: 4,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginVertical: spacing.md,
  },
  summaryDetails: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  summaryDetailItem: {
    alignItems: 'center',
  },
  summaryDetailValue: {
    ...typography.h5,
    color: colors.textWhite,
    fontWeight: 'bold',
  },
  summaryDetailLabel: {
    ...typography.caption,
    color: colors.textWhite,
    opacity: 0.8,
  },
  // Section de stats
  statsSection: {
    marginBottom: spacing.lg,
  },
  statsSectionTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  statsSectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  // Stats par type
  typeStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  typeStatCard: {
    flex: 1,
    minWidth: '30%',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
    borderTopWidth: 3,
  },
  typeStatIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  typeStatLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  typeStatCount: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  typeStatAmount: {
    ...typography.body2,
    fontWeight: 'bold',
  },
  // Stats paiement
  paymentStatsList: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
  },
  paymentStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  paymentStatLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  paymentStatIcon: {
    fontSize: 20,
  },
  paymentStatName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  paymentStatRight: {
    alignItems: 'flex-end',
  },
  paymentStatAmount: {
    ...typography.body1,
    color: colors.success,
    fontWeight: 'bold',
  },
  paymentStatCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  paymentTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    marginTop: spacing.sm,
  },
  paymentTotalLabel: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  paymentTotalAmount: {
    ...typography.h5,
    color: colors.primary,
    fontWeight: 'bold',
  },
  // Anciennes stats
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  statCard: {
    flex: 0.48,
    backgroundColor: colors.primaryBg,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primaryLight,
    ...shadows.sm,
  },
  statValue: {
    ...typography.h4,
    color: colors.primary,
    marginBottom: 4,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  topItems: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  topItemsTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  topItemsTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  topItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  topItemRank: {
    ...typography.body1,
    color: colors.textSecondary,
    width: 30,
  },
  topItemName: {
    ...typography.body2,
    color: colors.textPrimary,
    flex: 1,
  },
  topItemQty: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  orderCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.md,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  orderTable: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  orderDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  orderAmount: {
    ...typography.h5,
    color: colors.primary,
    fontWeight: '600',
  },
  orderInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  orderInfoText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  orderTiming: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  timingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  timingText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textLight,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: Platform.OS === 'ios' ? spacing.md : spacing.lg,
    paddingBottom: spacing.lg,
    minHeight: 60,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  modalTitle: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  closeButton: {
    ...typography.h4,
    color: colors.textSecondary,
  },
  modalContent: {
    flex: 1,
    padding: spacing.lg,
  },
  // Cartes de détails
  detailCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  detailCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailCardTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  detailLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  detailValue: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  // Badges
  zoneBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.xl,
  },
  zoneBadgeText: {
    ...typography.caption,
    color: colors.textWhite,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.xl,
  },
  statusBadgeText: {
    ...typography.caption,
    color: colors.textWhite,
    fontWeight: '600',
  },
  // Articles
  orderItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  orderItemLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
    gap: spacing.sm,
  },
  orderItemQty: {
    ...typography.body1,
    color: colors.primary,
    fontWeight: 'bold',
    minWidth: 30,
  },
  orderItemName: {
    ...typography.body1,
    color: colors.textPrimary,
    flex: 1,
  },
  orderItemNotes: {
    ...typography.caption,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  orderItemPrice: {
    ...typography.body1,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    marginTop: spacing.sm,
  },
  totalLabel: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  totalValue: {
    ...typography.h5,
    color: colors.primary,
    fontWeight: 'bold',
  },
  // Paiements
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  paymentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  paymentIcon: {
    fontSize: 24,
  },
  paymentMethod: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  paymentDate: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  paymentAmount: {
    ...typography.body1,
    color: colors.success,
    fontWeight: 'bold',
  },
  paymentTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    marginTop: spacing.sm,
    borderTopWidth: 2,
    borderTopColor: colors.success,
  },
  paymentTotalLabel: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  paymentTotalValue: {
    ...typography.h5,
    color: colors.success,
    fontWeight: 'bold',
  },
  noPaymentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    backgroundColor: colors.warningBg,
    borderRadius: borderRadius.md,
  },
  noPaymentText: {
    ...typography.body2,
    color: colors.warning,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.md,
  },
  sessionInfoContainer: {
    backgroundColor: colors.primaryBg,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  sessionInfoText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  sessionInfoTotal: {
    ...typography.body2,
    color: colors.textPrimary,
    marginTop: 4,
  },
  sessionInfoNote: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 4,
    fontStyle: 'italic',
  },
  // Notes
  notesText: {
    ...typography.body1,
    color: colors.textPrimary,
    fontStyle: 'italic',
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  // Timeline améliorée
  timelineContainer: {
    paddingLeft: spacing.sm,
  },
  timelineStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: spacing.md,
    marginTop: 4,
  },
  timelineContent: {
    flex: 1,
  },
  timelineStepLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  timelineStepValue: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  durationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    marginTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  durationText: {
    ...typography.body1,
    color: colors.primary,
    fontWeight: '600',
  },
  datePickerOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  datePickerContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xxl,
    width: '100%',
    maxWidth: 400,
    ...shadows.xl,
  },
  datePickerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  datePickerTitle: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  datePickerButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  datePickerBtn: {
    flex: 1,
  },
  filterChipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
});

export default SalesHistoryScreen;
