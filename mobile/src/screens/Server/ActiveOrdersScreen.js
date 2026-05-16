/**
 * Ecran des commandes actives pour les serveurs
 * Design moderne et épuré
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import SoundService from '../../services/SoundService';
import { Icon, Button, Card, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { formatPrice } from '../../utils/helpers';
import { isSmallScreen } from '../../utils/responsive';

const ALERT_INTERVAL_MS = 15000; // 15 secondes entre les alertes

const ActiveOrdersScreen = ({ navigation, onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all');
  const alertIntervalRef = useRef(null);
  const ordersRef = useRef(orders);
  const acknowledgedOrdersRef = useRef(new Set()); // IDs des commandes dont l'alarme a été vue

  // Mettre à jour la ref quand orders change
  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    loadOrders();

    const handleOrderUpdate = () => {
      loadOrders();
    };

    SocketService.on('order_created', handleOrderUpdate);
    SocketService.on('order_updated', handleOrderUpdate);
    SocketService.on('bill_session_paid', handleOrderUpdate);

    return () => {
      SocketService.off('order_created', handleOrderUpdate);
      SocketService.off('order_updated', handleOrderUpdate);
      SocketService.off('bill_session_paid', handleOrderUpdate);
      if (alertIntervalRef.current) {
        clearInterval(alertIntervalRef.current);
      }
      SoundService.cleanup();
    };
  }, []);

  // Alerte sonore pour les commandes "ready" (prêtes à servir) NON encore vues
  useEffect(() => {
    // Nettoyer les commandes qui ne sont plus dans la liste (servies/payées)
    const currentOrderIds = new Set(orders.map(o => o.id));
    acknowledgedOrdersRef.current = new Set(
      [...acknowledgedOrdersRef.current].filter(id => currentOrderIds.has(id))
    );

    // Vérifier s'il y a des commandes "ready" NON encore vues
    const unacknowledgedReadyOrders = orders.filter(
      o => o.status === 'ready' && !acknowledgedOrdersRef.current.has(o.id)
    );
    const hasUnacknowledgedReady = unacknowledgedReadyOrders.length > 0;

    if (hasUnacknowledgedReady && !alertIntervalRef.current) {
      // Jouer le son immédiatement
      console.log('🔔 ALERTE: Nouvelle commande prête!', unacknowledgedReadyOrders.map(o => o.id));
      SoundService.playAlarm();

      // Alerte répétitive toutes les 15 secondes
      alertIntervalRef.current = setInterval(() => {
        const currentOrders = ordersRef.current;
        const stillHasUnacknowledged = currentOrders.some(
          o => o.status === 'ready' && !acknowledgedOrdersRef.current.has(o.id)
        );
        if (stillHasUnacknowledged) {
          console.log('🔔 Alerte répétitive: commandes prêtes non vues');
          SoundService.playAlarm();
        } else {
          clearInterval(alertIntervalRef.current);
          alertIntervalRef.current = null;
        }
      }, ALERT_INTERVAL_MS);
    } else if (!hasUnacknowledgedReady && alertIntervalRef.current) {
      clearInterval(alertIntervalRef.current);
      alertIntervalRef.current = null;
      SoundService.stopAlarm();
    }

    return () => {
      if (alertIntervalRef.current) {
        clearInterval(alertIntervalRef.current);
        alertIntervalRef.current = null;
      }
    };
  }, [orders]);

  // Fonction pour arrêter l'alarme - marque TOUTES les commandes "ready" comme vues
  const stopAlarm = () => {
    // Marquer toutes les commandes "ready" actuelles comme vues
    ordersRef.current.forEach(o => {
      if (o.status === 'ready') {
        acknowledgedOrdersRef.current.add(o.id);
      }
    });
    console.log('🔇 Alarme arrêtée - commandes vues:', [...acknowledgedOrdersRef.current]);

    // Arrêter le son et l'intervalle
    SoundService.stopAlarm();
    if (alertIntervalRef.current) {
      clearInterval(alertIntervalRef.current);
      alertIntervalRef.current = null;
    }
  };

  const loadOrders = async () => {
    try {
      // Filtrer par server_id pour que chaque serveur ne voie que ses commandes
      const serverId = currentUser?.id;
      const url = serverId
        ? `/api/orders/active?server_id=${serverId}`
        : '/api/orders/active';

      const response = await fetchFromServer(url);

      if (!response.ok) {
        throw new Error(`Erreur HTTP: ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        setOrders(data.data);
      } else {
        throw new Error(data.error || 'Erreur inconnue');
      }
    } catch (error) {
      console.error('Erreur chargement commandes:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les commandes',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadOrders();
  }, []);

  const handleMarkAsServed = async (order) => {
    // Arrêter l'alarme dès qu'on clique
    stopAlarm();

    const total = order.items?.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0) || 0;

    Alert.alert(
      'Encaisser la commande',
      `Encaisser la commande #${order.id.slice(-4)} (${formatPrice(total)}) ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Encaisser',
          onPress: () => {
            navigation.navigate('OrderPayment', {
              orderId: order.id,
              orderTotal: total,
              tableNumber: order.table_number || order.table_name,
            });
          },
        },
      ]
    );
  };

  const handleGoToTable = async (order) => {
    // Arrêter l'alarme dès qu'on clique
    stopAlarm();

    try {
      // Récupérer la session de facturation pour cette table
      const response = await fetchFromServer(`/api/bill-sessions/table/${order.table_name || order.table_number}`);
      const data = await response.json();

      if (data.success && data.data) {
        navigation.navigate('BillSession', {
          tableId: null,
          tableName: order.table_name || order.table_number,
          sessionId: data.data.id,
          session: data.data
        });
      } else {
        Toast.show({
          type: 'info',
          text1: 'Aucune session',
          text2: 'Pas de session ouverte pour cette table',
        });
      }
    } catch (error) {
      console.error('Erreur navigation table:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger la session',
      });
    }
  };

  const getOrderTypeLabel = (order) => {
    const orderType = order.order_type || 'dine_in';
    if (orderType === 'takeaway') return 'À emporter';
    if (orderType === 'delivery') return 'Livraison';
    return `Table ${order.table_number || order.table_name}`;
  };

  const isDineIn = (order) => {
    return !order.order_type || order.order_type === 'dine_in';
  };

  const handleUpdateStatus = async (order, newStatus) => {
    try {
            const response = await fetchFromServer(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Statut mis a jour',
        });
        loadOrders();
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de mettre a jour',
      });
    }
  };

  const handleCancelOrder = (order) => {
    Alert.alert(
      'Annuler la commande',
      `Voulez-vous vraiment annuler la commande #${order.id.slice(-4)} ?`,
      [
        { text: 'Non', style: 'cancel' },
        {
          text: 'Oui, annuler',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/orders/${order.id}/cancel`, {
                method: 'PATCH'
              });

              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Commande annulée',
                  text2: 'La cuisine a été notifiée',
                });
                loadOrders();
              } else {
                Toast.show({
                  type: 'error',
                  text1: 'Impossible d\'annuler',
                  text2: data.error || 'La commande est déjà en préparation',
                });
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible d\'annuler la commande',
              });
            }
          },
        },
      ]
    );
  };

  const handleModifyOrder = (order) => {
    // Naviguer vers le menu avec les articles existants pour modification
    const isTakeaway = order.order_type === 'takeaway' || order.order_type === 'delivery';

    // Convertir les items de la commande au format du panier
    const cartItems = order.items?.map(item => ({
      id: item.menu_item_id,
      menu_item_id: item.menu_item_id,
      name: item.name,
      category: item.category,
      price: item.unit_price,
      quantity: item.quantity,
      total_price: item.total_price,
      notes: item.notes,
    })) || [];

    navigation.navigate('Menu', {
      tableNumber: order.table_number || order.table_name,
      tableName: order.table_name,
      billSessionId: order.bill_session_id,
      isTakeaway,
      takeawayInfo: isTakeaway ? {
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        order_type: order.order_type,
        delivery_address: order.delivery_address,
      } : null,
      // Passer les infos de modification
      modifyingOrder: {
        orderId: order.id,
        existingCart: cartItems,
      },
    });
  };

  const getStatusConfig = (status) => {
    const configs = {
      new: { label: 'Nouvelle', variant: 'info', icon: 'clock' },
      preparing: { label: 'En preparation', variant: 'warning', icon: 'utensils' },
      ready: { label: 'Prete', variant: 'success', icon: 'check' },
      served: { label: 'Servie', variant: 'default', icon: 'checkDouble' },
    };
    return configs[status] || configs.new;
  };

  const formatTime = (dateStr) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = Math.floor((now - date) / 60000);

    if (diff < 1) return 'A l\'instant';
    if (diff < 60) return `Il y a ${diff} min`;
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };

  const filteredOrders = filter === 'all'
    ? orders
    : orders.filter(o => o.status === filter);

  const orderCounts = {
    all: orders.length,
    new: orders.filter(o => o.status === 'new').length,
    preparing: orders.filter(o => o.status === 'preparing').length,
    ready: orders.filter(o => o.status === 'ready').length,
  };

  const renderOrder = ({ item }) => {
    const total = item.items?.reduce((sum, i) => sum + (i.unit_price * i.quantity), 0) || 0;
    const statusConfig = getStatusConfig(item.status);

    return (
      <TouchableOpacity activeOpacity={0.9} onPress={stopAlarm}>
      <Card style={styles.orderCard}>
        <View style={styles.orderHeader}>
          <View style={styles.orderInfo}>
            <View style={styles.orderTitleRow}>
              <Text style={styles.tableNumber}>{getOrderTypeLabel(item)}</Text>
              {!isDineIn(item) && (
                <Badge variant="info" size="sm" style={styles.orderTypeBadge}>
                  {item.order_type === 'delivery' ? 'Livraison' : 'Emporter'}
                </Badge>
              )}
            </View>
            <View style={styles.orderMeta}>
              <Icon name="clock" size={12} color={colors.textMuted} />
              <Text style={styles.orderTime}>{formatTime(item.created_at)}</Text>
            </View>
          </View>
          <Badge variant={statusConfig.variant} size="md" icon={statusConfig.icon}>
            {statusConfig.label}
          </Badge>
        </View>

        <View style={styles.orderItems}>
          {item.items?.slice(0, 3).map((orderItem, index) => (
            <View key={index} style={styles.orderItemRow}>
              <View style={styles.itemQuantityBadge}>
                <Text style={styles.itemQuantityText}>{orderItem.quantity}x</Text>
              </View>
              <Text style={styles.orderItemName}>{orderItem.name}</Text>
            </View>
          ))}
          {item.items?.length > 3 && (
            <Text style={styles.moreItems}>+{item.items.length - 3} autres articles...</Text>
          )}
        </View>

        <View style={styles.orderFooter}>
          <View>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.orderTotal}>{formatPrice(total)}</Text>
          </View>

          <View style={styles.orderActions}>
            {item.status === 'ready' && isDineIn(item) && (
              <Button
                title="Voir table"
                size="sm"
                icon="grid"
                onPress={() => handleGoToTable(item)}
                style={styles.tableButton}
              />
            )}
            {item.status === 'ready' && !isDineIn(item) && (
              <Button
                title="Encaisser"
                size="sm"
                icon="dollarSign"
                onPress={() => handleMarkAsServed(item)}
                style={styles.payButton}
              />
            )}
            {item.status === 'new' && (
              <>
                <Button
                  title="Modifier"
                  size="sm"
                  variant="outline"
                  icon="edit"
                  onPress={() => handleModifyOrder(item)}
                />
                <Button
                  title="Annuler"
                  size="sm"
                  variant="ghost"
                  icon="x"
                  onPress={() => handleCancelOrder(item)}
                  style={styles.cancelButton}
                />
              </>
            )}
          </View>
        </View>
      </Card>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <Icon name="loader" size={32} color={colors.accent} />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tête */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrowLeft" size={20} color={colors.accent} />
          <Text style={styles.backText}>Tables</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Commandes actives</Text>
        <TouchableOpacity onPress={onLogout}>
          <Icon name="logout" size={20} color={colors.error} />
        </TouchableOpacity>
      </View>

      {/* Filtres */}
      <View style={styles.filtersContainer}>
        <TouchableOpacity
          style={[styles.filterButton, filter === 'all' && styles.filterButtonActive]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
            Toutes ({orderCounts.all})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, filter === 'new' && styles.filterButtonActive]}
          onPress={() => setFilter('new')}
        >
          <Icon name="clock" size={14} color={filter === 'new' ? colors.textWhite : colors.info} />
          <Text style={[styles.filterText, filter === 'new' && styles.filterTextActive]}>
            {orderCounts.new}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, filter === 'preparing' && styles.filterButtonActive]}
          onPress={() => setFilter('preparing')}
        >
          <Icon name="utensils" size={14} color={filter === 'preparing' ? colors.textWhite : colors.warning} />
          <Text style={[styles.filterText, filter === 'preparing' && styles.filterTextActive]}>
            {orderCounts.preparing}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, filter === 'ready' && styles.filterButtonActive]}
          onPress={() => setFilter('ready')}
        >
          <Icon name="check" size={14} color={filter === 'ready' ? colors.textWhite : colors.success} />
          <Text style={[styles.filterText, filter === 'ready' && styles.filterTextActive]}>
            {orderCounts.ready}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: colors.infoBg }]}>
          <Text style={[styles.statValue, { color: colors.info }]}>{orderCounts.new}</Text>
          <Text style={styles.statLabel}>Nouvelles</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.warningBg }]}>
          <Text style={[styles.statValue, { color: colors.warning }]}>{orderCounts.preparing}</Text>
          <Text style={styles.statLabel}>En prep.</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.successBg }]}>
          <Text style={[styles.statValue, { color: colors.success }]}>{orderCounts.ready}</Text>
          <Text style={styles.statLabel}>Pretes</Text>
        </View>
      </View>

      {/* Liste */}
      <FlatList
        data={filteredOrders}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderOrder}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + spacing.lg }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="check" size={64} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune commande active</Text>
            <Text style={styles.emptySubText}>Les nouvelles commandes apparaitront ici</Text>
          </View>
        }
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
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  backText: {
    ...typography.body2,
    color: colors.accent,
    fontWeight: '600',
  },
  title: {
    ...typography.h5,
    fontSize: isSmallScreen ? 16 : typography.h5.fontSize,
    color: colors.textPrimary,
  },
  filtersContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  filterButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    gap: spacing.xs,
  },
  filterButtonActive: {
    backgroundColor: colors.accent,
  },
  filterText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.textWhite,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h4,
    fontWeight: '700',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  listContent: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
  },
  orderCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  orderInfo: {
    flex: 1,
  },
  tableNumber: {
    ...typography.h5,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  orderMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  orderTime: {
    ...typography.caption,
    color: colors.textMuted,
  },
  orderItems: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    marginBottom: spacing.md,
  },
  orderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  itemQuantityBadge: {
    width: 28,
    height: 22,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.accentBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemQuantityText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '700',
  },
  orderItemName: {
    ...typography.body2,
    color: colors.textPrimary,
    flex: 1,
  },
  moreItems: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
    marginTop: spacing.xs,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  orderTotal: {
    ...typography.h5,
    color: colors.accent,
    fontWeight: '700',
  },
  orderActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  payButton: {
    backgroundColor: colors.success,
  },
  tableButton: {
    backgroundColor: colors.accent,
  },
  cancelButton: {
    borderColor: colors.error,
  },
  orderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  orderTypeBadge: {
    marginLeft: spacing.xs,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textMuted,
  },
});

export default ActiveOrdersScreen;
