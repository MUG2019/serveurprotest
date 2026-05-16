/**
 * Ecran de selection de table pour les serveurs
 * Design moderne et épuré
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import SoundService from '../../services/SoundService';
import NotificationService from '../../services/NotificationService';
import TableCard from '../../components/TableCard';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import LogoutButton from '../../components/LogoutButton';
import { Icon, Button, Card, Header, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen, isCompactHeader, screenWidth, responsive, getGridColumns } from '../../utils/responsive';
import { useCurrency } from '../../context/AppContext';

const ALERT_INTERVAL_MS = 15000; // 15 secondes

const TableSelectionScreen = ({ navigation, onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [tables, setTables] = useState([]);
  const [zones, setZones] = useState([]);
  const [billSessions, setBillSessions] = useState([]);
  const [readyOrders, setReadyOrders] = useState([]);
  const [connected, setConnected] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedZone, setSelectedZone] = useState('all');
  const alertIntervalRef = useRef(null);
  const readyOrdersRef = useRef(readyOrders); // Ref pour accéder aux commandes prêtes dans l'intervalle
  const acknowledgedOrdersRef = useRef(new Set()); // IDs des commandes déjà vues par l'utilisateur

  // Garder readyOrdersRef synchronisé
  useEffect(() => {
    readyOrdersRef.current = readyOrders;
  }, [readyOrders]);

  // Recharger les données quand l'écran revient au premier plan
  // Ceci assure que les sessions (et totaux) sont toujours à jour après l'ajout d'articles
  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  const numColumns = getGridColumns(120);

  useEffect(() => {
    // Initialiser le service de sons
    SoundService.initialize();

    loadData();
    setupListeners();

    return () => {
      if (alertIntervalRef.current) {
        clearInterval(alertIntervalRef.current);
      }
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
      SocketService.off('table_updated', handleTableUpdated);
      SocketService.off('table_created', handleTableCreated);
      SocketService.off('table_deleted', handleTableDeleted);
      SocketService.off('tables_reset', handleTablesReset);
      SocketService.off('bill_session_created', handleBillSessionUpdated);
      SocketService.off('bill_session_updated', handleBillSessionUpdated);
      SocketService.off('bill_session_closed', handleBillSessionUpdated);
      SocketService.off('bill_session_paid', handleBillSessionPaid);
      SocketService.off('order_updated', handleOrderStatusChanged);
      SocketService.off('order_created', handleOrderStatusChanged);
      SocketService.off('order_ready_notification', handleOrderReadyNotification);
      SoundService.cleanup();
    };
  }, []);

  // Alerte sonore répétitive pour les commandes prêtes NON encore vues
  useEffect(() => {
    // Nettoyer les commandes qui ne sont plus prêtes (servies/payées)
    const currentReadyIds = new Set(readyOrders.map(o => o.id));
    acknowledgedOrdersRef.current = new Set(
      [...acknowledgedOrdersRef.current].filter(id => currentReadyIds.has(id))
    );

    // Vérifier s'il y a des commandes prêtes NON encore vues
    const unacknowledgedOrders = readyOrders.filter(
      o => !acknowledgedOrdersRef.current.has(o.id)
    );
    const hasUnacknowledged = unacknowledgedOrders.length > 0;

    if (hasUnacknowledged && !alertIntervalRef.current) {
      // Jouer le son immédiatement
      console.log('🔔 Nouvelles commandes prêtes:', unacknowledgedOrders.map(o => o.id));
      SoundService.playOrderReadySound();

      // Démarrer l'alerte répétitive toutes les 15 secondes
      alertIntervalRef.current = setInterval(async () => {
        const currentReadyOrders = readyOrdersRef.current;
        const stillUnacknowledged = currentReadyOrders.filter(
          o => !acknowledgedOrdersRef.current.has(o.id)
        );
        if (stillUnacknowledged.length > 0) {
          console.log('🔔 Alerte répétitive: commandes prêtes non vues');
          await SoundService.playOrderReadySound();
        } else {
          clearInterval(alertIntervalRef.current);
          alertIntervalRef.current = null;
        }
      }, ALERT_INTERVAL_MS);
    } else if (!hasUnacknowledged && alertIntervalRef.current) {
      // Arrêter l'alerte quand plus de commandes non vues
      clearInterval(alertIntervalRef.current);
      alertIntervalRef.current = null;
    }

    return () => {
      if (alertIntervalRef.current) {
        clearInterval(alertIntervalRef.current);
        alertIntervalRef.current = null;
      }
    };
  }, [readyOrders]);

  const loadData = async () => {
    try {
      // Filtrer par server_id pour que chaque serveur ne voie que ses commandes
      const serverId = currentUser?.id;
      const ordersUrl = serverId
        ? `/api/orders/active?server_id=${serverId}`
        : '/api/orders/active';

      const [tablesRes, zonesRes, sessionsRes, ordersRes] = await Promise.all([
        fetchFromServer('/api/tables'),
        fetchFromServer('/api/zones'),
        fetchFromServer('/api/bill-sessions/open'),
        fetchFromServer(ordersUrl),
      ]);

      const tablesData = await tablesRes.json();
      const zonesData = await zonesRes.json();
      const sessionsData = await sessionsRes.json();
      const ordersData = await ordersRes.json();

      if (tablesData.success) {
        setTables(tablesData.data);
      }
      if (zonesData.success) {
        setZones(zonesData.data);
      }
      if (sessionsData.success) {
        setBillSessions(sessionsData.data || []);
      }
      if (ordersData.success) {
        // Filtrer les commandes prêtes (déjà filtrées par serveur côté API)
        const ready = ordersData.data.filter(o => o.status === 'ready');
        setReadyOrders(ready);
      }
      setConnected(SocketService.isConnected());
    } catch (error) {
      console.error('Erreur lors du chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les tables',
      });
    }
  };

  const handleOrderStatusChanged = (order) => {
    // Filtrer: ignorer les commandes qui n'appartiennent pas à ce serveur
    const myId = currentUser?.id;
    if (myId && order.server_id && order.server_id !== myId && order.created_by !== myId) {
      // Cette commande appartient à un autre serveur, ignorer
      return;
    }

    if (order.status === 'ready') {
      // Ajouter aux commandes prêtes si pas déjà présente (pour la liste/badge)
      setReadyOrders(prev => {
        if (prev.find(o => o.id === order.id)) {
          return prev.map(o => o.id === order.id ? order : o);
        }
        return [...prev, order];
      });
      // Note: La notification toast est envoyée uniquement au serveur concerné via order_ready_notification
    } else if (order.status === 'served') {
      // Retirer des commandes prêtes
      setReadyOrders(prev => prev.filter(o => o.id !== order.id));
    } else {
      // Pour tout autre statut, s'assurer qu'elle n'est pas dans les prêtes
      setReadyOrders(prev => prev.filter(o => o.id !== order.id));
    }
  };

  // Handler pour les notifications ciblées (uniquement pour le serveur qui a créé la commande)
  const handleOrderReadyNotification = (data) => {
    const { order, message } = data;
    // Notification toast uniquement pour ce serveur
    Toast.show({
      type: 'success',
      text1: '✅ Commande prête !',
      text2: message || `Table ${order.table_name || order.table_number}`,
      visibilityTime: 5000,
    });
  };

  const setupListeners = () => {
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);
    SocketService.on('table_updated', handleTableUpdated);
    SocketService.on('table_created', handleTableCreated);
    SocketService.on('table_deleted', handleTableDeleted);
    SocketService.on('tables_reset', handleTablesReset);
    SocketService.on('bill_session_created', handleBillSessionUpdated);
    SocketService.on('bill_session_updated', handleBillSessionUpdated);
    SocketService.on('bill_session_closed', handleBillSessionUpdated);
    SocketService.on('bill_session_paid', handleBillSessionPaid);
    SocketService.on('order_updated', handleOrderStatusChanged);
    SocketService.on('order_created', handleOrderStatusChanged);
    SocketService.on('order_ready_notification', handleOrderReadyNotification);
  };

  const handleConnected = () => {
    setConnected(true);
    Toast.show({
      type: 'success',
      text1: 'Connecte',
      text2: 'Connexion au serveur etablie',
    });
    loadData();
  };

  const handleDisconnected = () => {
    setConnected(false);
    Toast.show({
      type: 'info',
      text1: 'Deconnecte',
      text2: 'Mode hors ligne active',
    });
  };

  const handleTableUpdated = (table) => {
    setTables(prev => prev.map(t => t.id === table.id ? table : t));
  };

  const handleTableCreated = (table) => {
    setTables(prev => [...prev, table]);
  };

  const handleTableDeleted = ({ id }) => {
    setTables(prev => prev.filter(t => t.id !== id));
  };

  const handleTablesReset = ({ tables: newTables }) => {
    setTables(newTables);
    setBillSessions([]);
    Toast.show({
      type: 'info',
      text1: 'Tables reinitialisees',
      text2: 'Toutes les tables sont maintenant libres',
    });
  };

  const handleBillSessionUpdated = (session) => {
    setBillSessions(prev => {
      const exists = prev.find(s => s.id === session.id);
      if (exists) {
        return prev.map(s => s.id === session.id ? session : s);
      }
      return [...prev, session];
    });
  };

  const handleBillSessionPaid = (session) => {
    setBillSessions(prev => prev.filter(s => s.id !== session.id));
  };

  const getSessionForTable = (tableName) => {
    return billSessions.find(s => s.table_name === tableName && s.status === 'open');
  };

  const handleTablePress = (table) => {
    const session = getSessionForTable(table.table_name);

    if (session && session.total_amount > 0) {
      navigation.navigate('BillSession', {
        tableId: table.id,
        tableName: table.table_name,
        sessionId: session.id,
        session: session
      });
    } else {
      navigation.navigate('Menu', {
        tableId: table.id,
        tableName: table.table_name,
        tableNumber: table.table_name,
        billSessionId: session?.id || null
      });
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, []);

  const filteredTables = selectedZone === 'all'
    ? tables
    : selectedZone === 'none'
    ? tables.filter(t => !t.zone_id)
    : tables.filter(t => t.zone_id === selectedZone);

  const freeTables = filteredTables.filter(t => t.status === 'free').length;
  const occupiedTables = filteredTables.filter(t => t.status === 'occupied').length;

  const renderTable = ({ item }) => {
    const session = getSessionForTable(item.table_name);
    return (
      <View style={[styles.tableItem, { width: `${100 / numColumns}%` }]}>
        <TableCard
          table={item}
          onPress={handleTablePress}
          billAmount={session?.total_amount || 0}
          ordersCount={session?.orders?.length || 0}
          currency={currency}
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tete */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Tables</Text>
            <View style={styles.statsRow}>
              <Badge variant="success" size="sm">
                {freeTables}
              </Badge>
              <Badge variant="warning" size="sm">
                {occupiedTables}
              </Badge>
            </View>
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.ordersButton}
            onPress={() => {
              // Marquer TOUTES les commandes prêtes comme vues
              readyOrders.forEach(o => acknowledgedOrdersRef.current.add(o.id));
              console.log('🔇 Bouton Commandes - commandes vues:', [...acknowledgedOrdersRef.current]);

              // Arrêter le son immédiatement
              SoundService.stopAllSounds();
              // Arrêter l'alerte répétitive
              if (alertIntervalRef.current) {
                clearInterval(alertIntervalRef.current);
                alertIntervalRef.current = null;
              }
              navigation.navigate('ActiveOrders');
            }}
          >
            <Icon name="list" size={16} color={colors.textWhite} />
            <Text style={styles.ordersButtonText}>Commandes</Text>
            {readyOrders.length > 0 && (
              <View style={styles.readyBadge}>
                <Text style={styles.readyBadgeText}>{readyOrders.length}</Text>
              </View>
            )}
          </TouchableOpacity>
          <ConnectionIndicator connected={connected} compact={isCompactHeader} />
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => navigation.navigate('Profile')}
          >
            <Icon name="user" size={18} color={colors.accent} />
          </TouchableOpacity>
          <LogoutButton onLogout={onLogout} compact={isCompactHeader} />
        </View>
      </View>

      {/* Bouton d'accès rapide */}
      <View style={styles.quickAccess}>
        <TouchableOpacity
          style={styles.quickAccessButton}
          onPress={() => navigation.navigate('TakeawayOrders')}
        >
          <Icon name="package" size={18} color={colors.accent} />
          <Text style={styles.quickAccessText}>A emporter / Livraison</Text>
        </TouchableOpacity>
      </View>

      {/* Filtre par zone */}
      {zones.length > 0 && (
        <View style={styles.zoneFilter}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.zoneFilterScroll}>
            <TouchableOpacity
              style={[styles.zoneChip, selectedZone === 'all' && styles.zoneChipActive]}
              onPress={() => setSelectedZone('all')}
            >
              <Text style={[styles.zoneChipText, selectedZone === 'all' && styles.zoneChipTextActive]}>
                Toutes ({tables.length})
              </Text>
            </TouchableOpacity>
            {zones.map(zone => {
              const count = tables.filter(t => t.zone_id === zone.id).length;
              const freeCount = tables.filter(t => t.zone_id === zone.id && t.status === 'free').length;
              return (
                <TouchableOpacity
                  key={zone.id}
                  style={[
                    styles.zoneChip,
                    selectedZone === zone.id && styles.zoneChipActive,
                  ]}
                  onPress={() => setSelectedZone(zone.id)}
                >
                  <View style={[styles.zoneDot, { backgroundColor: zone.color }]} />
                  <Text style={[styles.zoneChipText, selectedZone === zone.id && styles.zoneChipTextActive]}>
                    {zone.name} ({freeCount}/{count})
                  </Text>
                </TouchableOpacity>
              );
            })}
            {tables.some(t => !t.zone_id) && (
              <TouchableOpacity
                style={[styles.zoneChip, selectedZone === 'none' && styles.zoneChipActive]}
                onPress={() => setSelectedZone('none')}
              >
                <Text style={[styles.zoneChipText, selectedZone === 'none' && styles.zoneChipTextActive]}>
                  Sans zone ({tables.filter(t => !t.zone_id).length})
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      )}

      {/* Grille de tables */}
      <FlatList
        data={filteredTables}
        renderItem={renderTable}
        keyExtractor={item => item.id}
        key={numColumns}
        numColumns={numColumns}
        contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="grid" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune table disponible</Text>
            <Text style={styles.emptySubText}>Tirez pour actualiser</Text>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: isCompactHeader ? spacing.md : spacing.lg,
    paddingVertical: isCompactHeader ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    marginRight: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h4,
    fontSize: isCompactHeader ? 17 : typography.h4.fontSize,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ordersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
    position: 'relative',
    height: 38,
  },
  ordersButtonText: {
    ...typography.buttonSmall,
    fontSize: isCompactHeader ? 12 : 14,
    color: colors.textWhite,
    fontWeight: '600',
  },
  profileButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: colors.error,
    borderRadius: 12,
    minWidth: 22,
    height: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  readyBadgeText: {
    color: colors.textWhite,
    fontSize: 12,
    fontWeight: 'bold',
  },
  quickAccess: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.xs : spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: isSmallScreen ? spacing.xs : spacing.sm,
  },
  quickAccessButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentBg,
    paddingVertical: isSmallScreen ? spacing.xs : spacing.sm,
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.accent + '30',
    gap: isSmallScreen ? spacing.xs : spacing.sm,
  },
  quickAccessText: {
    ...typography.caption,
    fontSize: isSmallScreen ? 11 : typography.caption.fontSize,
    color: colors.accent,
    fontWeight: '600',
  },
  zoneFilter: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  zoneFilterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    flexDirection: 'row',
  },
  zoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  zoneChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  zoneChipText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  zoneChipTextActive: {
    color: colors.textWhite,
  },
  zoneDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  grid: {
    padding: spacing.sm,
  },
  tableItem: {
    padding: isSmallScreen ? 2 : 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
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

export default TableSelectionScreen;
