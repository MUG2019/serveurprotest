/**
 * Écran d'Audit du Stock pour l'Admin
 * Permet de surveiller toutes les actions du gestionnaire de stock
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
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import DateTimePicker from '@react-native-community/datetimepicker';

import SocketService from '../../services/SocketService';
import LogoutButton from '../../components/LogoutButton';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const StockAuditScreen = ({ navigation, onLogout, currentUser }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [selectedLog, setSelectedLog] = useState(null);
  const [detailModal, setDetailModal] = useState(false);
  const [filter, setFilter] = useState('all'); // all, purchase, output, waste, inventory, adjustment, cash

  // Filtres de dates
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 7); // 7 jours par défaut
    return date;
  });
  const [endDate, setEndDate] = useState(new Date());
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  useEffect(() => {
    loadData();
    setupListeners();

    return () => {
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
    };
  }, []);

  const setupListeners = () => {
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);
    setConnected(SocketService.isConnected());
  };

  const handleConnected = () => setConnected(true);
  const handleDisconnected = () => setConnected(false);

  const loadData = async () => {
    try {
      const [logsRes, statsRes] = await Promise.all([
        fetchFromServer('/api/stock/audit?limit=100'),
        fetchFromServer('/api/stock/audit/stats'),
      ]);

      const logsData = await logsRes.json();
      const statsData = await statsRes.json();

      if (logsData.success) setAuditLogs(logsData.data || []);
      if (statsData.success) setStats(statsData.data);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les données d\'audit',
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

  const getFilteredLogs = () => {
    let filtered = auditLogs;

    // Filtrer par catégorie
    if (filter !== 'all') {
      filtered = filtered.filter((log) => log.action_category === filter);
    }

    // Filtrer par date
    const startTimestamp = startDate.setHours(0, 0, 0, 0);
    const endTimestamp = endDate.setHours(23, 59, 59, 999);

    filtered = filtered.filter((log) => {
      const logTime = log.created_at;
      return logTime >= startTimestamp && logTime <= endTimestamp;
    });

    return filtered;
  };

  const formatDateShort = (date) => {
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const handleStartDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShowStartPicker(false);
      if (selectedDate) {
        setStartDate(selectedDate);
      }
    } else {
      setTempDate(selectedDate || tempDate);
    }
  };

  const handleEndDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setShowEndPicker(false);
      if (selectedDate) {
        setEndDate(selectedDate);
      }
    } else {
      setTempDate(selectedDate || tempDate);
    }
  };

  const confirmStartDate = () => {
    setStartDate(tempDate);
    setShowStartPicker(false);
  };

  const confirmEndDate = () => {
    setEndDate(tempDate);
    setShowEndPicker(false);
  };

  const getCategoryIcon = (category) => {
    switch (category) {
      case 'purchase':
        return 'shopping-cart';
      case 'output':
        return 'log-out';
      case 'waste':
        return 'trash-2';
      case 'inventory':
        return 'clipboard';
      case 'adjustment':
        return 'edit-3';
      case 'cash':
        return 'dollar-sign';
      case 'supplier':
        return 'truck';
      case 'ingredient':
        return 'package';
      default:
        return 'activity';
    }
  };

  const getCategoryColor = (category) => {
    switch (category) {
      case 'purchase':
        return colors.success;
      case 'output':
        return colors.warning;
      case 'waste':
        return colors.error;
      case 'inventory':
        return colors.primary;
      case 'adjustment':
        return colors.accent;
      case 'cash':
        return '#10B981';
      default:
        return colors.textLight;
    }
  };

  const getCategoryLabel = (category) => {
    switch (category) {
      case 'purchase':
        return 'Achat';
      case 'output':
        return 'Sortie';
      case 'waste':
        return 'Perte';
      case 'inventory':
        return 'Inventaire';
      case 'adjustment':
        return 'Ajustement';
      case 'cash':
        return 'Caisse';
      case 'supplier':
        return 'Fournisseur';
      case 'ingredient':
        return 'Ingrédient';
      default:
        return category;
    }
  };

  const getActionLabel = (action) => {
    switch (action) {
      case 'create':
        return 'Création';
      case 'update':
        return 'Modification';
      case 'delete':
        return 'Suppression';
      case 'approve':
        return 'Approbation';
      case 'reject':
        return 'Rejet';
      case 'start':
        return 'Démarrage';
      case 'complete':
        return 'Achèvement';
      default:
        return action;
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatRelativeTime = (timestamp) => {
    if (!timestamp) return '';
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'À l\'instant';
    if (minutes < 60) return `Il y a ${minutes} min`;
    if (hours < 24) return `Il y a ${hours}h`;
    if (days < 7) return `Il y a ${days}j`;
    return formatDate(timestamp);
  };

  const openDetail = (log) => {
    setSelectedLog(log);
    setDetailModal(true);
  };

  const renderAuditLog = ({ item }) => {
    const categoryColor = getCategoryColor(item.action_category);

    return (
      <Card style={styles.logCard}>
        <TouchableOpacity
          style={styles.logContent}
          onPress={() => openDetail(item)}
        >
          <View style={styles.logHeader}>
            <View
              style={[styles.categoryIcon, { backgroundColor: categoryColor + '20' }]}
            >
              <Icon
                name={getCategoryIcon(item.action_category)}
                size={16}
                color={categoryColor}
              />
            </View>
            <View style={styles.logInfo}>
              <View style={styles.logTitleRow}>
                <Text style={styles.logAction}>
                  {getActionLabel(item.action_type)}
                </Text>
                <Badge
                  text={getCategoryLabel(item.action_category)}
                  color={categoryColor}
                  small
                />
              </View>
              <Text style={styles.logDescription} numberOfLines={2}>
                {item.description}
              </Text>
            </View>
          </View>

          <View style={styles.logMeta}>
            <View style={styles.metaRow}>
              <Icon name="user" size={12} color={colors.textLight} />
              <Text style={styles.metaText}>
                {item.user_name} ({item.user_role})
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Icon name="clock" size={12} color={colors.textLight} />
              <Text style={styles.metaText}>
                {formatRelativeTime(item.created_at)}
              </Text>
            </View>
          </View>

          {(item.quantity_change || item.value_change) && (
            <View style={styles.logImpact}>
              {item.quantity_change && (
                <View style={styles.impactItem}>
                  <Text style={styles.impactLabel}>Quantité</Text>
                  <Text
                    style={[
                      styles.impactValue,
                      {
                        color:
                          item.quantity_change > 0
                            ? colors.success
                            : colors.error,
                      },
                    ]}
                  >
                    {item.quantity_change > 0 ? '+' : ''}
                    {item.quantity_change}
                  </Text>
                </View>
              )}
              {item.value_change && (
                <View style={styles.impactItem}>
                  <Text style={styles.impactLabel}>Valeur</Text>
                  <Text
                    style={[
                      styles.impactValue,
                      {
                        color:
                          item.value_change > 0 ? colors.success : colors.error,
                      },
                    ]}
                  >
                    {item.value_change > 0 ? '+' : ''}
                    {item.value_change.toLocaleString()} {currency}
                  </Text>
                </View>
              )}
            </View>
          )}
        </TouchableOpacity>
      </Card>
    );
  };

  const filters = [
    { key: 'all', label: 'Tout' },
    { key: 'purchase', label: 'Achats' },
    { key: 'output', label: 'Sorties' },
    { key: 'waste', label: 'Pertes' },
    { key: 'inventory', label: 'Inventaire' },
    { key: 'cash', label: 'Caisse' },
  ];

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
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Audit Stock</Text>
            <Text style={styles.subtitle}>Suivi des activités</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <ConnectionIndicator connected={connected} />
          <LogoutButton onLogout={onLogout} />
        </View>
      </View>

      {/* Statistiques */}
      {stats && (
        <View style={styles.statsContainer}>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>
              {stats.byUser?.length || 0}
            </Text>
            <Text style={styles.statLabel}>Utilisateurs actifs</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>
              {auditLogs.length}
            </Text>
            <Text style={styles.statLabel}>Actions</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text
              style={[
                styles.statValue,
                {
                  color:
                    (stats.totalValueChange || 0) >= 0
                      ? colors.success
                      : colors.error,
                },
              ]}
            >
              {(stats.totalValueChange || 0) >= 0 ? '+' : ''}
              {(stats.totalValueChange || 0).toLocaleString()}
            </Text>
            <Text style={styles.statLabel}>Impact ({currency})</Text>
          </Card>
        </View>
      )}

      {/* Filtres de dates */}
      <View style={styles.dateFiltersContainer}>
        <TouchableOpacity
          style={styles.dateButton}
          onPress={() => {
            setTempDate(startDate);
            setShowStartPicker(true);
          }}
        >
          <Icon name="calendar" size={16} color={colors.primary} />
          <Text style={styles.dateButtonText}>Du: {formatDateShort(startDate)}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.dateButton}
          onPress={() => {
            setTempDate(endDate);
            setShowEndPicker(true);
          }}
        >
          <Icon name="calendar" size={16} color={colors.primary} />
          <Text style={styles.dateButtonText}>Au: {formatDateShort(endDate)}</Text>
        </TouchableOpacity>
      </View>

      {/* Filtres par catégorie */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterContainer}
      >
        {filters.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterButton, filter === f.key && styles.filterButtonActive]}
            onPress={() => setFilter(f.key)}
          >
            <Text
              style={[
                styles.filterText,
                filter === f.key && styles.filterTextActive,
              ]}
            >
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Total des pertes - affiché uniquement quand le filtre Pertes est actif */}
      {filter === 'waste' && (
        <View style={styles.wasteSummaryContainer}>
          <Card style={styles.wasteSummaryCard}>
            <View style={styles.wasteSummaryIcon}>
              <Icon name="alert-triangle" size={24} color={colors.error} />
            </View>
            <View style={styles.wasteSummaryContent}>
              <Text style={styles.wasteSummaryLabel}>Total des pertes</Text>
              <Text style={styles.wasteSummaryValue}>
                {Math.abs(
                  getFilteredLogs().reduce((sum, log) => sum + (log.value_change || 0), 0)
                ).toLocaleString()} {currency}
              </Text>
              <Text style={styles.wasteSummaryCount}>
                {getFilteredLogs().length} perte{getFilteredLogs().length > 1 ? 's' : ''} enregistrée{getFilteredLogs().length > 1 ? 's' : ''}
              </Text>
            </View>
          </Card>
        </View>
      )}

      {/* Liste des logs */}
      <FlatList
        data={getFilteredLogs()}
        renderItem={renderAuditLog}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="search" size={48} color={colors.textLight} />
            <Text style={styles.emptyText}>Aucune activité</Text>
            <Text style={styles.emptySubtext}>
              Les actions du gestionnaire de stock apparaîtront ici
            </Text>
          </View>
        }
      />

      {/* Modal de détail */}
      <Modal
        visible={detailModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setDetailModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Détail de l'action</Text>
              <TouchableOpacity
                onPress={() => setDetailModal(false)}
                style={styles.modalCloseButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="x" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {selectedLog && (
              <ScrollView style={styles.modalBody}>
                <View style={styles.detailSection}>
                  <Text style={styles.detailLabel}>Action</Text>
                  <View style={styles.detailRow}>
                    <Badge
                      text={getActionLabel(selectedLog.action_type)}
                      color={colors.primary}
                    />
                    <Badge
                      text={getCategoryLabel(selectedLog.action_category)}
                      color={getCategoryColor(selectedLog.action_category)}
                    />
                  </View>
                </View>

                <View style={styles.detailSection}>
                  <Text style={styles.detailLabel}>Description</Text>
                  <Text style={styles.detailText}>{selectedLog.description}</Text>
                </View>

                <View style={styles.detailSection}>
                  <Text style={styles.detailLabel}>Utilisateur</Text>
                  <Text style={styles.detailText}>
                    {selectedLog.user_name} ({selectedLog.user_role})
                  </Text>
                </View>

                <View style={styles.detailSection}>
                  <Text style={styles.detailLabel}>Date et heure</Text>
                  <Text style={styles.detailText}>
                    {formatDate(selectedLog.created_at)}
                  </Text>
                </View>

                {selectedLog.entity_reference && (
                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Référence</Text>
                    <Text style={styles.detailText}>
                      {selectedLog.entity_reference}
                    </Text>
                  </View>
                )}

                {selectedLog.quantity_change && (
                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Impact quantité</Text>
                    <Text
                      style={[
                        styles.detailText,
                        {
                          color:
                            selectedLog.quantity_change > 0
                              ? colors.success
                              : colors.error,
                        },
                      ]}
                    >
                      {selectedLog.quantity_change > 0 ? '+' : ''}
                      {selectedLog.quantity_change}
                    </Text>
                  </View>
                )}

                {selectedLog.value_change && (
                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Impact valeur</Text>
                    <Text
                      style={[
                        styles.detailText,
                        {
                          color:
                            selectedLog.value_change > 0
                              ? colors.success
                              : colors.error,
                        },
                      ]}
                    >
                      {selectedLog.value_change > 0 ? '+' : ''}
                      {selectedLog.value_change.toLocaleString()} {currency}
                    </Text>
                  </View>
                )}

                {selectedLog.ip_address && (
                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Adresse IP</Text>
                    <Text style={styles.detailText}>{selectedLog.ip_address}</Text>
                  </View>
                )}

                {selectedLog.old_value && (
                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Ancienne valeur</Text>
                    <Text style={styles.codeText}>
                      {JSON.stringify(JSON.parse(selectedLog.old_value), null, 2)}
                    </Text>
                  </View>
                )}

                {selectedLog.new_value && (
                  <View style={styles.detailSection}>
                    <Text style={styles.detailLabel}>Nouvelle valeur</Text>
                    <Text style={styles.codeText}>
                      {JSON.stringify(JSON.parse(selectedLog.new_value), null, 2)}
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}

            <View style={styles.modalFooter}>
              <Button
                title="Fermer"
                onPress={() => setDetailModal(false)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* DateTimePicker natif - Date début */}
      {showStartPicker && (
        Platform.OS === 'ios' ? (
          <Modal
            visible={showStartPicker}
            transparent={true}
            animationType="slide"
            onRequestClose={() => setShowStartPicker(false)}
          >
            <View style={styles.dateModalOverlay}>
              <View style={styles.dateModalContent}>
                <View style={styles.dateModalHeader}>
                  <TouchableOpacity onPress={() => setShowStartPicker(false)}>
                    <Text style={styles.dateModalCancel}>Annuler</Text>
                  </TouchableOpacity>
                  <Text style={styles.dateModalTitle}>Date de debut</Text>
                  <TouchableOpacity onPress={confirmStartDate}>
                    <Text style={styles.dateModalConfirm}>Confirmer</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempDate}
                  mode="date"
                  display="spinner"
                  onChange={(event, date) => date && setTempDate(date)}
                  maximumDate={endDate}
                  locale="fr-FR"
                  themeVariant="light"
                  style={styles.datePicker}
                />
              </View>
            </View>
          </Modal>
        ) : (
          <DateTimePicker
            value={startDate}
            mode="date"
            display="default"
            onChange={(event, date) => {
              setShowStartPicker(false);
              if (event.type === 'set' && date) {
                setStartDate(date);
              }
            }}
            maximumDate={endDate}
          />
        )
      )}

      {/* DateTimePicker natif - Date fin */}
      {showEndPicker && (
        Platform.OS === 'ios' ? (
          <Modal
            visible={showEndPicker}
            transparent={true}
            animationType="slide"
            onRequestClose={() => setShowEndPicker(false)}
          >
            <View style={styles.dateModalOverlay}>
              <View style={styles.dateModalContent}>
                <View style={styles.dateModalHeader}>
                  <TouchableOpacity onPress={() => setShowEndPicker(false)}>
                    <Text style={styles.dateModalCancel}>Annuler</Text>
                  </TouchableOpacity>
                  <Text style={styles.dateModalTitle}>Date de fin</Text>
                  <TouchableOpacity onPress={confirmEndDate}>
                    <Text style={styles.dateModalConfirm}>Confirmer</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempDate}
                  mode="date"
                  display="spinner"
                  onChange={(event, date) => date && setTempDate(date)}
                  minimumDate={startDate}
                  maximumDate={new Date()}
                  locale="fr-FR"
                  themeVariant="light"
                  style={styles.datePicker}
                />
              </View>
            </View>
          </Modal>
        ) : (
          <DateTimePicker
            value={endDate}
            mode="date"
            display="default"
            onChange={(event, date) => {
              setShowEndPicker(false);
              if (event.type === 'set' && date) {
                setEndDate(date);
              }
            }}
            minimumDate={startDate}
            maximumDate={new Date()}
          />
        )
      )}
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
    marginTop: spacing.md,
    ...typography.body,
    color: colors.textLight,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    padding: spacing.sm,
    marginRight: spacing.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textLight,
  },
  statsContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
  },
  dateFiltersContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  dateButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateButtonText: {
    ...typography.body,
    color: colors.text,
  },
  statCard: {
    flex: 1,
    padding: spacing.sm,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h3,
    color: colors.text,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textLight,
    textAlign: 'center',
  },
  filterScroll: {
    maxHeight: 50,
  },
  filterContainer: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  filterButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    marginRight: spacing.xs,
  },
  filterButtonActive: {
    backgroundColor: colors.accent,
  },
  filterText: {
    ...typography.small,
    color: colors.textLight,
  },
  filterTextActive: {
    color: colors.surface,
    fontWeight: '600',
  },
  wasteSummaryContainer: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  wasteSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.error + '10',
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  wasteSummaryIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.error + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  wasteSummaryContent: {
    flex: 1,
  },
  wasteSummaryLabel: {
    ...typography.caption,
    color: colors.textLight,
    marginBottom: 2,
  },
  wasteSummaryValue: {
    ...typography.h2,
    color: colors.error,
    fontWeight: '700',
  },
  wasteSummaryCount: {
    ...typography.small,
    color: colors.textLight,
    marginTop: 2,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl * 2,
  },
  logCard: {
    marginBottom: spacing.sm,
    padding: 0,
    overflow: 'hidden',
  },
  logContent: {
    padding: spacing.md,
  },
  logHeader: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  categoryIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  logInfo: {
    flex: 1,
  },
  logTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 2,
  },
  logAction: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
  },
  logDescription: {
    ...typography.small,
    color: colors.textLight,
  },
  logMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    ...typography.caption,
    color: colors.textLight,
    marginLeft: 4,
  },
  logImpact: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  impactItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  impactLabel: {
    ...typography.caption,
    color: colors.textLight,
    marginRight: spacing.xs,
  },
  impactValue: {
    ...typography.body,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xl * 2,
  },
  emptyText: {
    ...typography.h3,
    color: colors.textLight,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textLight,
    textAlign: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xl,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    paddingTop: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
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
    ...typography.h3,
    color: colors.text,
  },
  modalBody: {
    padding: spacing.md,
  },
  modalFooter: {
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  detailSection: {
    marginBottom: spacing.md,
  },
  detailLabel: {
    ...typography.caption,
    color: colors.textLight,
    marginBottom: spacing.xs,
  },
  detailText: {
    ...typography.body,
    color: colors.text,
  },
  detailRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  codeText: {
    ...typography.small,
    fontFamily: 'monospace',
    backgroundColor: colors.background,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    color: colors.text,
  },
  dateModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  dateModalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    paddingBottom: spacing.xl,
  },
  dateModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dateModalTitle: {
    ...typography.h4,
    color: colors.text,
  },
  dateModalCancel: {
    ...typography.body,
    color: colors.textLight,
  },
  dateModalConfirm: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
  datePicker: {
    height: 200,
    backgroundColor: colors.surface,
  },
});

export default StockAuditScreen;
