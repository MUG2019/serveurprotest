/**
 * Écran de tableau de bord de la cuisine
 * Vue Kanban avec les commandes en temps réel
 * Design moderne et épuré
 */

import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, ScrollView, StatusBar, TouchableOpacity } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import NotificationService from '../../services/NotificationService';
import SoundService from '../../services/SoundService';
import OrderCard from '../../components/OrderCard';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import LogoutButton from '../../components/LogoutButton';
import { Icon, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { ORDER_STATUS } from '../../utils/constants';
import { isSmallScreen, screenWidth } from '../../utils/responsive';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const ALERT_INTERVAL_MS = 15000; // 15 secondes

const KitchenDashboardScreen = ({ navigation, onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState([]);
  const [connected, setConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [newOrdersCount, setNewOrdersCount] = useState(0);
  const scrollViewRef = useRef(null);
  const alertIntervalRef = useRef(null);
  const ordersRef = useRef(orders); // Ref pour accéder aux orders actuels dans l'intervalle
  const manualStopRef = useRef(false); // Flag pour empêcher le redémarrage immédiat après arrêt manuel

  // Garder ordersRef synchronisé avec orders
  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    // Initialiser le service de sons
    SoundService.initialize();

    loadOrders();
    setupListeners();

    // Actualiser toutes les 10 secondes
    const interval = setInterval(loadOrders, 10000);

    return () => {
      clearInterval(interval);
      if (alertIntervalRef.current) {
        clearInterval(alertIntervalRef.current);
      }
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
      SocketService.off('order_created', handleOrderCreated);
      SocketService.off('order_updated', handleOrderUpdated);
      SocketService.off('order_cancelled', handleOrderCancelled);
      SocketService.off('bill_session_paid', handleBillSessionPaid);
      SoundService.cleanup();
    };
  }, []);

  // Alerte sonore répétitive pour les commandes "new"
  useEffect(() => {
    const hasNewOrders = orders.some(o => o.status === ORDER_STATUS.NEW);

    // Si on vient d'arrêter manuellement, ne pas redémarrer immédiatement
    if (manualStopRef.current) {
      console.log('🔇 Arrêt manuel récent - pas de redémarrage immédiat');
      return;
    }

    if (hasNewOrders && !alertIntervalRef.current) {
      // Jouer le son immédiatement
      SoundService.playNewOrderSound();

      // Démarrer l'alerte répétitive toutes les 15 secondes
      alertIntervalRef.current = setInterval(async () => {
        // Utiliser ordersRef.current pour avoir la valeur à jour
        const currentOrders = ordersRef.current;
        const stillHasNew = currentOrders.some(o => o.status === ORDER_STATUS.NEW);
        if (stillHasNew && !manualStopRef.current) {
          console.log('🔔 Alerte répétitive: commandes en attente');
          await SoundService.playNewOrderSound();
        } else if (!stillHasNew) {
          // Plus de commandes new, arrêter l'intervalle
          clearInterval(alertIntervalRef.current);
          alertIntervalRef.current = null;
        }
      }, ALERT_INTERVAL_MS);
    } else if (!hasNewOrders && alertIntervalRef.current) {
      // Arrêter l'alerte quand plus de commandes "new"
      clearInterval(alertIntervalRef.current);
      alertIntervalRef.current = null;
    }

    return () => {
      if (alertIntervalRef.current) {
        clearInterval(alertIntervalRef.current);
        alertIntervalRef.current = null;
      }
    };
  }, [orders]);

  const loadOrders = async () => {
    try {
            const response = await fetchFromServer(`/api/orders/active`);

      if (!response.ok) {
        throw new Error(`Erreur HTTP: ${response.status}`);
      }

      const result = await response.json();

      if (result.success) {
        setOrders(result.data);
        setConnected(SocketService.isConnected());

        // Compter les nouvelles commandes
        const newCount = result.data.filter(o => o.status === ORDER_STATUS.NEW).length;
        setNewOrdersCount(newCount);
        await NotificationService.setBadgeCount(newCount);
      } else {
        throw new Error(result.error || 'Erreur inconnue');
      }
    } catch (error) {
      console.error('Erreur lors du chargement des commandes:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les commandes',
      });
    }
  };

  const setupListeners = () => {
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);
    SocketService.on('order_created', handleOrderCreated);
    SocketService.on('order_updated', handleOrderUpdated);
    SocketService.on('order_cancelled', handleOrderCancelled);
    SocketService.on('bill_session_paid', handleBillSessionPaid);
  };

  const handleConnected = () => {
    setConnected(true);
    Toast.show({
      type: 'success',
      text1: 'Connecté',
      text2: 'Connexion au serveur établie',
    });
    loadOrders();
  };

  const handleDisconnected = () => {
    setConnected(false);
    Toast.show({
      type: 'info',
      text1: 'Déconnecté',
      text2: 'Mode hors ligne activé',
    });
  };

  const handleOrderCreated = async (order) => {
    // Ajouter la commande à la liste
    setOrders(prev => [order, ...prev]);

    // Notification sonore et visuelle
    await NotificationService.notifyNewOrder(order);

    // Jouer le son de nouvelle commande
    await SoundService.playNewOrderSound();

    Toast.show({
      type: 'info',
      text1: '🍽️ Nouvelle commande',
      text2: `Table ${order.table_number}`,
      visibilityTime: 5000,
    });

    // Scroll vers le haut pour montrer la nouvelle commande
    scrollViewRef.current?.scrollTo({ x: 0, y: 0, animated: true });
  };

  const handleOrderUpdated = (order) => {
    // Recharger les commandes depuis le serveur pour avoir les données à jour
    loadOrders();
  };

  const handleOrderCancelled = (order) => {
    // Retirer la commande annulée de la liste
    setOrders(prev => prev.filter(o => o.id !== order.id));
    Toast.show({
      type: 'info',
      text1: 'Commande annulée',
      text2: `La commande #${order.id?.slice(-4)} a été annulée`,
    });
  };

  const handleBillSessionPaid = (session) => {
    // Quand une session est payée, retirer toutes ses commandes de la liste
    if (session && session.orders) {
      const paidOrderIds = session.orders.map(o => o.id);
      setOrders(prev => prev.filter(o => !paidOrderIds.includes(o.id)));
    } else {
      // Recharger toutes les commandes pour être sûr
      loadOrders();
    }
  };

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      // Marquer comme arrêt manuel pour empêcher le redémarrage immédiat
      manualStopRef.current = true;
      console.log('🛑 Arrêt manuel du son - statut:', newStatus);

      // Arrêter le son d'alerte immédiatement
      await SoundService.stopAllSounds();
      if (alertIntervalRef.current) {
        clearInterval(alertIntervalRef.current);
        alertIntervalRef.current = null;
      }

      await SocketService.updateOrderStatus(orderId, newStatus);

      // Réactiver les alertes après 5 secondes
      setTimeout(() => {
        manualStopRef.current = false;
        console.log('🔔 Alertes réactivées');
      }, 5000);

      // Feedback visuel
      await NotificationService.vibrate('light');

      // Jouer le son approprié
      if (newStatus === ORDER_STATUS.READY) {
        await SoundService.playOrderReadySound();
      }

      const statusMessages = {
        [ORDER_STATUS.PREPARING]: 'Commande en préparation',
        [ORDER_STATUS.READY]: 'Commande prête',
        [ORDER_STATUS.SERVED]: 'Commande servie',
      };

      Toast.show({
        type: 'success',
        text1: statusMessages[newStatus],
      });

    } catch (error) {
      console.error('Erreur lors de la mise à jour du statut:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de mettre à jour le statut',
      });
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadOrders();
    setRefreshing(false);
  };

  // Grouper les commandes par statut
  const newOrders = orders.filter(o => o.status === ORDER_STATUS.NEW);
  const preparingOrders = orders.filter(o => o.status === ORDER_STATUS.PREPARING);
  const readyOrders = orders.filter(o => o.status === ORDER_STATUS.READY);

  const renderColumn = (title, icon, data, statusColor) => (
    <View style={styles.column}>
      <View style={[styles.columnHeader, { backgroundColor: statusColor }]}>
        <View style={styles.columnTitleRow}>
          <Icon name={icon} size={isSmallScreen ? 16 : 20} color={colors.textWhite} />
          <Text style={styles.columnTitle}>{title}</Text>
        </View>
        <View style={styles.columnBadge}>
          <Text style={styles.columnBadgeText}>{data.length}</Text>
        </View>
      </View>

      <FlatList
        data={data}
        renderItem={({ item }) => (
          <OrderCard order={item} onStatusChange={handleStatusChange} />
        )}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.columnList}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyColumn}>
            <Icon name="inbox" size={32} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune commande</Text>
          </View>
        }
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tête */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Icon name="utensils" size={isSmallScreen ? 20 : 24} color={colors.accent} />
            <Text style={styles.title}>Cuisine</Text>
          </View>
          <Text style={styles.subtitle}>Tableau de bord des commandes</Text>
        </View>
        <View style={styles.headerRight}>
          {newOrdersCount > 0 && (
            <Badge variant="error" size="sm" icon="bell">
              {newOrdersCount} nouvelle{newOrdersCount > 1 ? 's' : ''}
            </Badge>
          )}
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => navigation.navigate('Profile')}
          >
            <Icon name="user" size={18} color={colors.accent} />
          </TouchableOpacity>
          <LogoutButton onLogout={onLogout} />
          <ConnectionIndicator connected={connected} />
        </View>
      </View>

      {/* Vue Kanban */}
      <ScrollView
        ref={scrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.kanban}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
      >
        {renderColumn('NOUVELLES', 'alertCircle', newOrders, colors.statusNew)}
        {renderColumn('EN PREPARATION', 'clock', preparingOrders, colors.statusPreparing)}
        {renderColumn('PRETES', 'checkCircle', readyOrders, colors.statusReady)}
      </ScrollView>

      {/* Statistiques */}
      <View style={[styles.statsBar, { paddingBottom: spacing.md + insets.bottom }]}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{orders.length}</Text>
          <Text style={styles.statLabel}>Total actives</Text>
        </View>
        <View style={[styles.stat, styles.statDivider]}>
          <Text style={[styles.statValue, newOrders.length > 0 && styles.statValueAlert]}>
            {newOrders.length}
          </Text>
          <Text style={styles.statLabel}>En attente</Text>
        </View>
        <View style={[styles.stat, styles.statDivider]}>
          <Text style={[styles.statValue, styles.statValueWarning]}>{preparingOrders.length}</Text>
          <Text style={styles.statLabel}>En cours</Text>
        </View>
        <View style={[styles.stat, styles.statDivider]}>
          <Text style={[styles.statValue, styles.statValueSuccess]}>{readyOrders.length}</Text>
          <Text style={styles.statLabel}>Pretes</Text>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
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
    ...typography.h4,
    fontSize: isSmallScreen ? 18 : typography.h4.fontSize,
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
    gap: isSmallScreen ? spacing.xs : spacing.sm,
  },
  profileButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kanban: {
    flexDirection: 'row',
    paddingVertical: isSmallScreen ? spacing.sm : spacing.md,
    paddingHorizontal: spacing.xs,
  },
  column: {
    width: isSmallScreen ? screenWidth - 40 : 380,
    marginHorizontal: isSmallScreen ? spacing.xs : spacing.sm,
  },
  columnHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: isSmallScreen ? spacing.sm : spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: isSmallScreen ? spacing.sm : spacing.md,
    ...shadows.md,
  },
  columnTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  columnTitle: {
    ...typography.h6,
    fontSize: isSmallScreen ? 12 : typography.h6.fontSize,
    color: colors.textWhite,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  columnBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: borderRadius.round,
    minWidth: isSmallScreen ? 28 : 36,
    height: isSmallScreen ? 28 : 36,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.md,
  },
  columnBadgeText: {
    color: colors.textWhite,
    fontSize: isSmallScreen ? 13 : 16,
    fontWeight: 'bold',
  },
  columnList: {
    paddingHorizontal: isSmallScreen ? spacing.xs : spacing.sm,
    paddingBottom: isSmallScreen ? spacing.sm : spacing.md,
  },
  emptyColumn: {
    padding: isSmallScreen ? spacing.xl : spacing.xxxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    ...typography.body2,
    color: colors.textMuted,
  },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: isSmallScreen ? spacing.sm : spacing.md,
    ...shadows.sm,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  statDivider: {
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  statValue: {
    ...typography.h4,
    fontSize: isSmallScreen ? 20 : 26,
    color: colors.accent,
    marginBottom: spacing.xs,
  },
  statValueAlert: {
    color: colors.error,
  },
  statValueWarning: {
    color: colors.warning,
  },
  statValueSuccess: {
    color: colors.success,
  },
  statLabel: {
    ...typography.caption,
    fontSize: isSmallScreen ? 10 : 11,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

export default KitchenDashboardScreen;
