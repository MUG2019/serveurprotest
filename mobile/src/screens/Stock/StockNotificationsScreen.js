/**
 * Ecran notifications stock
 * Fonctionnalités:
 * - Chargement des notifications depuis GET /api/stock/notifications
 * - Compteur de non lues depuis GET /api/stock/notifications/count
 * - Marquer toutes comme lues avec POST /api/stock/notifications/read-all
 * - Marquer individuellement comme lu avec PATCH /api/stock/notifications/:id/read
 * - Swipe pour marquer comme lu
 * - Filtres (toutes, non lues, lues)
 * - Types de notifications avec icônes appropriées
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Swipeable } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

// Types de filtres disponibles
const FILTER_OPTIONS = [
  { key: 'all', label: 'Toutes' },
  { key: 'unread', label: 'Non lues' },
  { key: 'read', label: 'Lues' },
];

// Configuration des types de notifications avec icônes et couleurs
const NOTIFICATION_TYPES = {
  low_stock: {
    icon: 'package',
    color: colors.warning,
    label: 'Stock bas',
  },
  out_of_stock: {
    icon: 'alertCircle',
    color: colors.error,
    label: 'Rupture',
  },
  expiring: {
    icon: 'clock',
    color: colors.error,
    label: 'Expiration proche',
  },
  expired: {
    icon: 'xCircle',
    color: colors.error,
    label: 'Expiré',
  },
  price_change: {
    icon: 'trendingUp',
    color: colors.info,
    label: 'Changement de prix',
  },
  order_received: {
    icon: 'check',
    color: colors.success,
    label: 'Commande reçue',
  },
  order_pending: {
    icon: 'clock',
    color: colors.warning,
    label: 'Commande en attente',
  },
  transfer: {
    icon: 'refresh',
    color: colors.info,
    label: 'Transfert',
  },
  budget_alert: {
    icon: 'dollarSign',
    color: colors.warning,
    label: 'Alerte budget',
  },
  inventory_count: {
    icon: 'clipboard',
    color: colors.info,
    label: 'Inventaire',
  },
  supplier_update: {
    icon: 'truck',
    color: colors.info,
    label: 'Mise à jour fournisseur',
  },
  default: {
    icon: 'bell',
    color: colors.primary,
    label: 'Notification',
  },
};

const StockNotificationsScreen = ({ navigation }) => {
  // États
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeFilter, setActiveFilter] = useState('all');

  // Refs pour les swipeables
  const swipeableRefs = useRef({});

  // Chargement initial
  useEffect(() => {
    loadData();
  }, []);

  /**
   * Charge les notifications et le compteur de non lues
   * Endpoints utilisés:
   * - GET /api/stock/notifications
   * - GET /api/stock/notifications/count
   */
  const loadData = async () => {
    try {
      const [notifRes, countRes] = await Promise.all([
        fetchFromServer('/api/stock/notifications'),
        fetchFromServer('/api/stock/notifications/count'),
      ]);

      const notifData = await notifRes.json();
      const countData = await countRes.json();

      if (notifData.success) {
        setNotifications(notifData.data || []);
      }
      if (countData.success) {
        setUnreadCount(countData.data?.count || 0);
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les notifications',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Rafraîchissement pull-to-refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  /**
   * Marque une notification comme lue
   * Endpoint: PATCH /api/stock/notifications/:id/read
   */
  const handleMarkRead = async (notif) => {
    if (notif.is_read) return;

    // Fermer le swipeable
    if (swipeableRefs.current[notif.id]) {
      swipeableRefs.current[notif.id].close();
    }

    try {
      const response = await fetchFromServer(
        `/api/stock/notifications/${notif.id}/read`,
        { method: 'PATCH' }
      );

      if (response.ok) {
        // Mise à jour optimiste
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));

        Toast.show({
          type: 'success',
          text1: 'Notification lue',
          visibilityTime: 1500,
        });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de marquer comme lue',
      });
    }
  };

  /**
   * Marque toutes les notifications comme lues
   * Endpoint: POST /api/stock/notifications/read-all
   */
  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;

    setMarkingAllRead(true);

    try {
      const response = await fetchFromServer('/api/stock/notifications/read-all', {
        method: 'POST',
      });

      if (response.ok) {
        // Mise à jour optimiste
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        setUnreadCount(0);

        Toast.show({
          type: 'success',
          text1: 'Succès',
          text2: 'Toutes les notifications ont été marquées comme lues',
        });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de marquer toutes les notifications',
      });
    } finally {
      setMarkingAllRead(false);
    }
  };

  /**
   * Obtient la configuration du type de notification
   */
  const getTypeConfig = (type) => {
    return NOTIFICATION_TYPES[type] || NOTIFICATION_TYPES.default;
  };

  /**
   * Filtre les notifications selon le filtre actif
   */
  const getFilteredNotifications = useCallback(() => {
    switch (activeFilter) {
      case 'unread':
        return notifications.filter((n) => !n.is_read);
      case 'read':
        return notifications.filter((n) => n.is_read);
      default:
        return notifications;
    }
  }, [notifications, activeFilter]);

  /**
   * Rendu de l'action swipe (marquer comme lu)
   */
  const renderRightActions = (progress, dragX, notif) => {
    if (notif.is_read) return null;

    const translateX = dragX.interpolate({
      inputRange: [-80, 0],
      outputRange: [0, 80],
      extrapolate: 'clamp',
    });

    const opacity = dragX.interpolate({
      inputRange: [-80, -40, 0],
      outputRange: [1, 0.5, 0],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View
        style={[
          styles.swipeAction,
          { transform: [{ translateX }], opacity },
        ]}
      >
        <TouchableOpacity
          style={styles.swipeActionButton}
          onPress={() => handleMarkRead(notif)}
        >
          <Icon name="check" size={24} color={colors.white} />
          <Text style={styles.swipeActionText}>Lue</Text>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  /**
   * Rendu du bouton de filtre
   */
  const renderFilterButton = ({ key, label }) => {
    const isActive = activeFilter === key;
    const filterCount =
      key === 'unread'
        ? unreadCount
        : key === 'read'
        ? notifications.length - unreadCount
        : notifications.length;

    return (
      <TouchableOpacity
        key={key}
        style={[styles.filterButton, isActive && styles.filterButtonActive]}
        onPress={() => setActiveFilter(key)}
        activeOpacity={0.7}
      >
        <Text
          style={[styles.filterButtonText, isActive && styles.filterButtonTextActive]}
        >
          {label}
        </Text>
        {filterCount > 0 && (
          <View
            style={[
              styles.filterBadge,
              isActive && styles.filterBadgeActive,
            ]}
          >
            <Text
              style={[
                styles.filterBadgeText,
                isActive && styles.filterBadgeTextActive,
              ]}
            >
              {filterCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  /**
   * Rendu d'un élément de notification
   */
  const renderNotifItem = ({ item }) => {
    const typeConfig = getTypeConfig(item.type);

    const notifContent = (
      <Card
        variant="outlined"
        style={[styles.notifCard, !item.is_read && styles.notifCardUnread]}
      >
        <View style={styles.notifRow}>
          {/* Icône du type */}
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: typeConfig.color + '20' },
            ]}
          >
            <Icon name={typeConfig.icon} size={18} color={typeConfig.color} />
          </View>

          {/* Contenu */}
          <View style={styles.notifContent}>
            <View style={styles.notifHeader}>
              <Badge
                variant={
                  item.priority === 'high'
                    ? 'error'
                    : item.priority === 'medium'
                    ? 'warning'
                    : 'secondary'
                }
                size="sm"
              >
                {typeConfig.label}
              </Badge>
              {!item.is_read && <View style={styles.unreadDot} />}
            </View>

            <Text style={styles.notifTitle}>{item.title}</Text>

            {item.message ? (
              <Text style={styles.notifMessage} numberOfLines={2}>
                {item.message}
              </Text>
            ) : null}

            <Text style={styles.notifTime}>
              {new Date(item.created_at).toLocaleDateString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>
        </View>
      </Card>
    );

    // Si non lu, envelopper dans Swipeable
    if (!item.is_read) {
      return (
        <Swipeable
          ref={(ref) => {
            swipeableRefs.current[item.id] = ref;
          }}
          renderRightActions={(progress, dragX) =>
            renderRightActions(progress, dragX, item)
          }
          overshootRight={false}
          friction={2}
        >
          <TouchableOpacity
            onPress={() => handleMarkRead(item)}
            activeOpacity={0.7}
          >
            {notifContent}
          </TouchableOpacity>
        </Swipeable>
      );
    }

    return (
      <TouchableOpacity activeOpacity={0.9}>{notifContent}</TouchableOpacity>
    );
  };

  /**
   * Rendu du contenu vide
   */
  const renderEmptyContent = () => {
    if (loading) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      );
    }

    const emptyMessage =
      activeFilter === 'unread'
        ? 'Aucune notification non lue'
        : activeFilter === 'read'
        ? 'Aucune notification lue'
        : 'Aucune notification';

    return (
      <View style={styles.centerContainer}>
        <Icon name="bell" size={48} color={colors.textMuted} />
        <Text style={styles.emptyText}>{emptyMessage}</Text>
        {activeFilter !== 'all' && (
          <TouchableOpacity
            style={styles.resetFilterButton}
            onPress={() => setActiveFilter('all')}
          >
            <Text style={styles.resetFilterText}>Voir toutes les notifications</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const filteredNotifications = getFilteredNotifications();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Notifications</Text>
          {unreadCount > 0 && (
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{unreadCount}</Text>
            </View>
          )}
        </View>

        {unreadCount > 0 ? (
          <TouchableOpacity
            onPress={handleMarkAllRead}
            disabled={markingAllRead}
            style={styles.markAllButton}
          >
            {markingAllRead ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.markAllText}>Tout lire</Text>
            )}
          </TouchableOpacity>
        ) : (
          <View style={styles.placeholder} />
        )}
      </View>

      {/* Filtres */}
      <View style={styles.filtersContainer}>
        {FILTER_OPTIONS.map(renderFilterButton)}
      </View>

      {/* Liste des notifications */}
      <FlatList
        data={filteredNotifications}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderNotifItem}
        contentContainerStyle={[
          styles.listContent,
          filteredNotifications.length === 0 && styles.listContentEmpty,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={renderEmptyContent}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // Header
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
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
  },
  backButtonText: {
    ...typography.body1,
    color: colors.primary,
    marginLeft: spacing.xs,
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
  headerBadge: {
    backgroundColor: colors.error,
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
  headerBadgeText: {
    ...typography.caption,
    color: colors.white,
    fontWeight: '700',
  },
  markAllButton: {
    padding: spacing.sm,
    minWidth: 70,
    alignItems: 'center',
  },
  markAllText: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  placeholder: {
    width: 70,
  },

  // Filtres
  filtersContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.backgroundSecondary,
    gap: spacing.xs,
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
  },
  filterButtonText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  filterButtonTextActive: {
    color: colors.white,
  },
  filterBadge: {
    backgroundColor: colors.border,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  filterBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  filterBadgeText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 11,
  },
  filterBadgeTextActive: {
    color: colors.white,
  },

  // Liste
  listContent: {
    padding: spacing.md,
    paddingBottom: 40,
  },
  listContentEmpty: {
    flex: 1,
  },

  // Carte notification
  notifCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  notifCardUnread: {
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    backgroundColor: colors.primaryLight + '10',
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifContent: {
    flex: 1,
    marginLeft: spacing.sm,
  },
  notifHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  notifTitle: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: 2,
  },
  notifMessage: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 20,
  },
  notifTime: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },

  // Swipe action
  swipeAction: {
    backgroundColor: colors.success,
    justifyContent: 'center',
    alignItems: 'flex-end',
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
  },
  swipeActionButton: {
    width: 80,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  swipeActionText: {
    ...typography.caption,
    color: colors.white,
    fontWeight: '600',
    marginTop: 4,
  },

  // États vides et chargement
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  resetFilterButton: {
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  resetFilterText: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '500',
  },
});

export default StockNotificationsScreen;
