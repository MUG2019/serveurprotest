/**
 * Ecran Journal d'audit pour le gestionnaire de stock
 * Permet de voir l'historique de ses propres actions
 * Inclut statistiques d'audit et resume d'activite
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
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const FILTERS = [
  { key: 'all', label: 'Tout' },
  { key: 'purchase', label: 'Achats' },
  { key: 'output', label: 'Sorties' },
  { key: 'waste', label: 'Pertes' },
  { key: 'inventory', label: 'Inventaire' },
  { key: 'cash', label: 'Caisse' },
];

const CATEGORY_CONFIG = {
  purchase: { icon: 'download', color: colors.success, label: 'Achats' },
  output: { icon: 'upload', color: colors.warning, label: 'Sorties' },
  waste: { icon: 'trash', color: colors.error, label: 'Pertes' },
  inventory: { icon: 'clipboard', color: colors.info, label: 'Inventaire' },
  cash: { icon: 'dollarSign', color: '#9C27B0', label: 'Caisse' },
  adjustment: { icon: 'edit', color: colors.primary, label: 'Ajustement' },
};

const StockAuditLogScreen = ({ navigation, currentUser }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [activitySummary, setActivitySummary] = useState(null);
  const [selectedLog, setSelectedLog] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    loadData();
  }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?category=${filter}&limit=100` : '?limit=100';
      const [logsRes, statsRes, summaryRes] = await Promise.all([
        fetchFromServer(`/api/stock/audit${params}`),
        fetchFromServer('/api/stock/audit/stats'),
        fetchFromServer('/api/stock/audit/activity-summary'),
      ]);

      const logsData = await logsRes.json();
      const statsData = await statsRes.json();
      const summaryData = await summaryRes.json();

      if (logsData.success) setAuditLogs(logsData.data || []);
      if (statsData.success) setStats(statsData.data || {});
      if (summaryData.success) setActivitySummary(summaryData.data || {});
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger le journal',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [filter]);

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    const d = new Date(timestamp);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getCategoryIcon = (category) => {
    const config = CATEGORY_CONFIG[category];
    return config
      ? { name: config.icon, color: config.color }
      : { name: 'activity', color: colors.textSecondary };
  };

  const getCategoryLabel = (category) => {
    const config = CATEGORY_CONFIG[category];
    return config ? config.label : category || 'Autre';
  };

  const openDetail = (log) => {
    setSelectedLog(log);
    setShowDetailModal(true);
  };

  // Calcul du pourcentage pour les barres de progression
  const calculatePercentage = (value, total) => {
    if (!total || total === 0) return 0;
    return Math.round((value / total) * 100);
  };

  // Composant barre de progression
  const ProgressBar = ({ value, total, color, label, count }) => {
    const percentage = calculatePercentage(count, total);
    return (
      <View style={styles.progressBarContainer}>
        <View style={styles.progressBarHeader}>
          <View style={styles.progressLabelContainer}>
            <View style={[styles.progressDot, { backgroundColor: color }]} />
            <Text style={styles.progressLabel}>{label}</Text>
          </View>
          <Text style={styles.progressValue}>{count} ({percentage}%)</Text>
        </View>
        <View style={styles.progressBarTrack}>
          <View
            style={[
              styles.progressBarFill,
              { width: `${percentage}%`, backgroundColor: color },
            ]}
          />
        </View>
      </View>
    );
  };

  // Section statistiques amelioree
  const renderStatsSection = () => {
    if (!stats) return null;

    const totalActions = stats.total_actions || stats.total || 0;
    const todayActions = stats.today_count || stats.today || 0;
    const weekActions = stats.week_count || stats.this_week || 0;

    const categoryBreakdown = [
      { key: 'purchase', count: stats.purchases_count || stats.purchases || 0, ...CATEGORY_CONFIG.purchase },
      { key: 'output', count: stats.outputs_count || stats.outputs || 0, ...CATEGORY_CONFIG.output },
      { key: 'waste', count: stats.waste_count || stats.waste || 0, ...CATEGORY_CONFIG.waste },
      { key: 'inventory', count: stats.inventory_count || stats.inventory || 0, ...CATEGORY_CONFIG.inventory },
      { key: 'cash', count: stats.cash_count || stats.cash || 0, ...CATEGORY_CONFIG.cash },
    ];

    return (
      <View style={styles.statsSection}>
        {/* Cartes statistiques principales */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statsCardsContainer}
        >
          <Card style={[styles.statCardMain, { backgroundColor: colors.primaryBg }]}>
            <View style={styles.statCardContent}>
              <Icon name="activity" size={24} color={colors.primary} />
              <Text style={[styles.statValueMain, { color: colors.primary }]}>
                {totalActions}
              </Text>
              <Text style={styles.statLabelMain}>Total actions</Text>
            </View>
          </Card>

          <Card style={[styles.statCardMain, { backgroundColor: colors.infoBg }]}>
            <View style={styles.statCardContent}>
              <Icon name="calendar" size={24} color={colors.info} />
              <Text style={[styles.statValueMain, { color: colors.info }]}>
                {todayActions}
              </Text>
              <Text style={styles.statLabelMain}>Aujourd'hui</Text>
            </View>
          </Card>

          <Card style={[styles.statCardMain, { backgroundColor: colors.successBg }]}>
            <View style={styles.statCardContent}>
              <Icon name="clock" size={24} color={colors.success} />
              <Text style={[styles.statValueMain, { color: colors.success }]}>
                {weekActions}
              </Text>
              <Text style={styles.statLabelMain}>Cette semaine</Text>
            </View>
          </Card>
        </ScrollView>

        {/* Repartition par type - Barres de progression */}
        <Card style={styles.distributionCard}>
          <View style={styles.distributionHeader}>
            <Text style={styles.distributionTitle}>Repartition par type</Text>
            <TouchableOpacity onPress={() => setShowStatsModal(true)}>
              <Icon name="chevronRight" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {categoryBreakdown.map((cat) => (
            <ProgressBar
              key={cat.key}
              label={cat.label}
              count={cat.count}
              total={totalActions}
              color={cat.color}
            />
          ))}
        </Card>

        {/* Resume d'activite par utilisateur */}
        {renderActivitySummary()}
      </View>
    );
  };

  // Resume d'activite par utilisateur
  const renderActivitySummary = () => {
    if (!activitySummary) return null;

    const userActivities = activitySummary.by_user || activitySummary.users || [];
    const recentActivities = activitySummary.recent || [];

    if (userActivities.length === 0 && recentActivities.length === 0) return null;

    return (
      <Card style={styles.activityCard}>
        <View style={styles.activityHeader}>
          <View style={styles.activityTitleContainer}>
            <Icon name="users" size={20} color={colors.primary} />
            <Text style={styles.activityTitle}>Activite par utilisateur</Text>
          </View>
          <TouchableOpacity onPress={() => setShowActivityModal(true)}>
            <Text style={styles.viewAllText}>Voir tout</Text>
          </TouchableOpacity>
        </View>

        {userActivities.slice(0, 3).map((user, index) => (
          <View key={user.user_id || index} style={styles.userActivityItem}>
            <View style={styles.userAvatar}>
              <Text style={styles.userAvatarText}>
                {(user.username || user.name || 'U').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.userActivityInfo}>
              <Text style={styles.userName}>{user.username || user.name || 'Utilisateur'}</Text>
              <Text style={styles.userRole}>{user.role || 'Gestionnaire'}</Text>
            </View>
            <View style={styles.userActivityStats}>
              <Text style={styles.userActionCount}>{user.action_count || user.total || 0}</Text>
              <Text style={styles.userActionLabel}>actions</Text>
            </View>
          </View>
        ))}

        {/* Dernieres actions */}
        {recentActivities.length > 0 && (
          <View style={styles.recentSection}>
            <Text style={styles.recentTitle}>Dernieres actions</Text>
            {recentActivities.slice(0, 3).map((activity, index) => {
              const icon = getCategoryIcon(activity.action_category || activity.category);
              return (
                <View key={activity.id || index} style={styles.recentItem}>
                  <View style={[styles.recentIcon, { backgroundColor: icon.color + '20' }]}>
                    <Icon name={icon.name} size={14} color={icon.color} />
                  </View>
                  <View style={styles.recentInfo}>
                    <Text style={styles.recentAction} numberOfLines={1}>
                      {activity.action_type || activity.action || 'Action'}
                    </Text>
                    <Text style={styles.recentUser}>
                      {activity.username || activity.user || 'Utilisateur'} - {formatDate(activity.created_at)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Card>
    );
  };

  const renderLogItem = ({ item }) => {
    const icon = getCategoryIcon(item.action_category);
    return (
      <TouchableOpacity onPress={() => openDetail(item)} activeOpacity={0.7}>
        <Card variant="outlined" style={styles.logCard}>
          <View style={styles.logHeader}>
            <View style={[styles.iconContainer, { backgroundColor: icon.color + '20' }]}>
              <Icon name={icon.name} size={18} color={icon.color} />
            </View>
            <View style={styles.logInfo}>
              <Text style={styles.logAction}>{item.action_type || item.action}</Text>
              <Text style={styles.logDate}>{formatDate(item.created_at)}</Text>
            </View>
            <Badge variant="secondary" size="sm">
              {getCategoryLabel(item.action_category)}
            </Badge>
          </View>
          {item.description && (
            <Text style={styles.logDescription} numberOfLines={2}>
              {item.description}
            </Text>
          )}
          {item.ingredient_name && (
            <View style={styles.logMeta}>
              <Icon name="package" size={12} color={colors.textSecondary} />
              <Text style={styles.metaText}>{item.ingredient_name}</Text>
            </View>
          )}
          {item.quantity && (
            <View style={styles.logMeta}>
              <Icon name="hash" size={12} color={colors.textSecondary} />
              <Text style={styles.metaText}>
                Quantite: {item.quantity} {item.unit || ''}
              </Text>
            </View>
          )}
        </Card>
      </TouchableOpacity>
    );
  };

  const renderFilters = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.filterScroll}
      contentContainerStyle={styles.filterContainer}
    >
      {FILTERS.map((f) => (
        <TouchableOpacity
          key={f.key}
          style={[styles.filterButton, filter === f.key && styles.filterButtonActive]}
          onPress={() => setFilter(f.key)}
        >
          <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
            {f.label}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  // Modal statistiques detaillees
  const renderStatsModal = () => {
    if (!stats) return null;

    const totalActions = stats.total_actions || stats.total || 0;
    const categoryBreakdown = [
      { key: 'purchase', count: stats.purchases_count || stats.purchases || 0, ...CATEGORY_CONFIG.purchase },
      { key: 'output', count: stats.outputs_count || stats.outputs || 0, ...CATEGORY_CONFIG.output },
      { key: 'waste', count: stats.waste_count || stats.waste || 0, ...CATEGORY_CONFIG.waste },
      { key: 'inventory', count: stats.inventory_count || stats.inventory || 0, ...CATEGORY_CONFIG.inventory },
      { key: 'cash', count: stats.cash_count || stats.cash || 0, ...CATEGORY_CONFIG.cash },
    ];

    return (
      <Modal visible={showStatsModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Statistiques detaillees</Text>
              <TouchableOpacity onPress={() => setShowStatsModal(false)}>
                <Icon name="close" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* Statistiques temporelles */}
              <Text style={styles.sectionTitle}>Statistiques temporelles</Text>
              <View style={styles.timeStatsGrid}>
                <View style={styles.timeStatItem}>
                  <Text style={styles.timeStatValue}>{stats.today_count || stats.today || 0}</Text>
                  <Text style={styles.timeStatLabel}>Aujourd'hui</Text>
                </View>
                <View style={styles.timeStatItem}>
                  <Text style={styles.timeStatValue}>{stats.yesterday_count || stats.yesterday || 0}</Text>
                  <Text style={styles.timeStatLabel}>Hier</Text>
                </View>
                <View style={styles.timeStatItem}>
                  <Text style={styles.timeStatValue}>{stats.week_count || stats.this_week || 0}</Text>
                  <Text style={styles.timeStatLabel}>Cette semaine</Text>
                </View>
                <View style={styles.timeStatItem}>
                  <Text style={styles.timeStatValue}>{stats.month_count || stats.this_month || 0}</Text>
                  <Text style={styles.timeStatLabel}>Ce mois</Text>
                </View>
              </View>

              {/* Repartition complete */}
              <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>
                Repartition par categorie
              </Text>
              {categoryBreakdown.map((cat) => (
                <View key={cat.key} style={styles.detailedStatRow}>
                  <View style={styles.detailedStatLeft}>
                    <View style={[styles.categoryDot, { backgroundColor: cat.color }]} />
                    <Icon name={cat.icon} size={18} color={cat.color} />
                    <Text style={styles.detailedStatLabel}>{cat.label}</Text>
                  </View>
                  <View style={styles.detailedStatRight}>
                    <Text style={styles.detailedStatCount}>{cat.count}</Text>
                    <Text style={styles.detailedStatPercent}>
                      ({calculatePercentage(cat.count, totalActions)}%)
                    </Text>
                  </View>
                </View>
              ))}

              {/* Montants si disponibles */}
              {(stats.total_amount || stats.total_purchase_amount) && (
                <>
                  <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>
                    Montants
                  </Text>
                  {stats.total_purchase_amount !== undefined && (
                    <View style={styles.amountRow}>
                      <Text style={styles.amountLabel}>Total achats</Text>
                      <Text style={styles.amountValue}>
                        {(stats.total_purchase_amount || 0).toLocaleString()} {currency}
                      </Text>
                    </View>
                  )}
                  {stats.total_waste_amount !== undefined && (
                    <View style={styles.amountRow}>
                      <Text style={styles.amountLabel}>Total pertes</Text>
                      <Text style={[styles.amountValue, { color: colors.error }]}>
                        {(stats.total_waste_amount || 0).toLocaleString()} {currency}
                      </Text>
                    </View>
                  )}
                </>
              )}
            </ScrollView>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowStatsModal(false)}
            >
              <Text style={styles.closeButtonText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  // Modal activite par utilisateur
  const renderActivityModal = () => {
    if (!activitySummary) return null;

    const userActivities = activitySummary.by_user || activitySummary.users || [];

    return (
      <Modal visible={showActivityModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Activite par utilisateur</Text>
              <TouchableOpacity onPress={() => setShowActivityModal(false)}>
                <Icon name="close" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {userActivities.length === 0 ? (
                <View style={styles.emptyModalContent}>
                  <Icon name="users" size={48} color={colors.textMuted} />
                  <Text style={styles.emptyModalText}>Aucune donnee disponible</Text>
                </View>
              ) : (
                userActivities.map((user, index) => {
                  const userCategories = user.categories || user.breakdown || {};
                  return (
                    <Card key={user.user_id || index} style={styles.userDetailCard}>
                      <View style={styles.userDetailHeader}>
                        <View style={styles.userAvatarLarge}>
                          <Text style={styles.userAvatarTextLarge}>
                            {(user.username || user.name || 'U').charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={styles.userDetailInfo}>
                          <Text style={styles.userDetailName}>
                            {user.username || user.name || 'Utilisateur'}
                          </Text>
                          <Text style={styles.userDetailRole}>{user.role || 'Gestionnaire'}</Text>
                          <Badge variant="primary" size="sm">
                            {user.action_count || user.total || 0} actions
                          </Badge>
                        </View>
                      </View>

                      {/* Breakdown par categorie pour cet utilisateur */}
                      {Object.keys(userCategories).length > 0 && (
                        <View style={styles.userBreakdown}>
                          {Object.entries(userCategories).map(([category, count]) => {
                            const config = CATEGORY_CONFIG[category] || {};
                            return (
                              <View key={category} style={styles.userBreakdownItem}>
                                <View style={[styles.breakdownDot, { backgroundColor: config.color || colors.textSecondary }]} />
                                <Text style={styles.breakdownLabel}>{config.label || category}</Text>
                                <Text style={styles.breakdownCount}>{count}</Text>
                              </View>
                            );
                          })}
                        </View>
                      )}

                      {/* Derniere activite */}
                      {user.last_activity && (
                        <View style={styles.lastActivity}>
                          <Icon name="clock" size={14} color={colors.textSecondary} />
                          <Text style={styles.lastActivityText}>
                            Derniere activite: {formatDate(user.last_activity)}
                          </Text>
                        </View>
                      )}
                    </Card>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowActivityModal(false)}
            >
              <Text style={styles.closeButtonText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="activity" size={22} color={colors.primary} />
          <Text style={styles.title}>Journal d'activite</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Filters */}
      {renderFilters()}

      {/* Logs list with stats header */}
      <FlatList
        data={auditLogs}
        keyExtractor={(item) => item.id?.toString() || Math.random().toString()}
        renderItem={renderLogItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListHeaderComponent={renderStatsSection}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="activity" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune activite</Text>
            <Text style={styles.emptySubtext}>
              Votre historique d'actions apparaitra ici
            </Text>
          </View>
        }
      />

      {/* Detail Modal */}
      <Modal visible={showDetailModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detail de l'action</Text>
              <TouchableOpacity onPress={() => setShowDetailModal(false)}>
                <Icon name="close" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {selectedLog && (
              <ScrollView style={styles.modalBody}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Action</Text>
                  <Text style={styles.detailValue}>
                    {selectedLog.action_type || selectedLog.action}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Categorie</Text>
                  <Text style={styles.detailValue}>
                    {getCategoryLabel(selectedLog.action_category)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Date</Text>
                  <Text style={styles.detailValue}>
                    {formatDate(selectedLog.created_at)}
                  </Text>
                </View>
                {selectedLog.description && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Description</Text>
                    <Text style={styles.detailValue}>{selectedLog.description}</Text>
                  </View>
                )}
                {selectedLog.ingredient_name && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Ingredient</Text>
                    <Text style={styles.detailValue}>{selectedLog.ingredient_name}</Text>
                  </View>
                )}
                {selectedLog.quantity && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Quantite</Text>
                    <Text style={styles.detailValue}>
                      {selectedLog.quantity} {selectedLog.unit || ''}
                    </Text>
                  </View>
                )}
                {selectedLog.amount && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Montant</Text>
                    <Text style={styles.detailValue}>
                      {(selectedLog.amount || 0).toLocaleString()} {currency}
                    </Text>
                  </View>
                )}
                {selectedLog.old_value !== undefined && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Ancienne valeur</Text>
                    <Text style={styles.detailValue}>{selectedLog.old_value}</Text>
                  </View>
                )}
                {selectedLog.new_value !== undefined && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Nouvelle valeur</Text>
                    <Text style={styles.detailValue}>{selectedLog.new_value}</Text>
                  </View>
                )}
                {selectedLog.ip_address && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Adresse IP</Text>
                    <Text style={styles.detailValue}>{selectedLog.ip_address}</Text>
                  </View>
                )}
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowDetailModal(false)}
            >
              <Text style={styles.closeButtonText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Stats Modal */}
      {renderStatsModal()}

      {/* Activity Modal */}
      {renderActivityModal()}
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
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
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
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 80,
  },

  // Stats Section
  statsSection: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  statsCardsContainer: {
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  statCardMain: {
    width: SCREEN_WIDTH * 0.35,
    padding: spacing.md,
    marginRight: spacing.sm,
  },
  statCardContent: {
    alignItems: 'center',
  },
  statValueMain: {
    ...typography.h4,
    fontWeight: 'bold',
    marginTop: spacing.sm,
  },
  statLabelMain: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },

  // Distribution Card
  distributionCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  distributionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  distributionTitle: {
    ...typography.subtitle1,
    color: colors.textPrimary,
    fontWeight: '600',
  },

  // Progress Bar
  progressBarContainer: {
    marginBottom: spacing.sm,
  },
  progressBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  progressLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: spacing.xs,
  },
  progressLabel: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  progressValue: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: colors.border,
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: borderRadius.sm,
  },

  // Activity Card
  activityCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  activityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  activityTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activityTitle: {
    ...typography.subtitle1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  viewAllText: {
    ...typography.body2,
    color: colors.primary,
  },

  // User Activity
  userActivityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: {
    ...typography.subtitle1,
    color: colors.surface,
    fontWeight: 'bold',
  },
  userActivityInfo: {
    flex: 1,
    marginLeft: spacing.sm,
  },
  userName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  userRole: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  userActivityStats: {
    alignItems: 'flex-end',
  },
  userActionCount: {
    ...typography.h6,
    color: colors.primary,
    fontWeight: 'bold',
  },
  userActionLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },

  // Recent Section
  recentSection: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  recentTitle: {
    ...typography.subtitle2,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  recentIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  recentInfo: {
    flex: 1,
  },
  recentAction: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  recentUser: {
    ...typography.caption,
    color: colors.textSecondary,
  },

  // Filters
  filterScroll: {
    maxHeight: 50,
  },
  filterContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  filterButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.surface,
  },

  // List
  listContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: 100,
  },
  logCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  logInfo: {
    flex: 1,
  },
  logAction: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  logDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  logDescription: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  logMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },

  // Empty
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  modalBody: {
    padding: spacing.lg,
  },
  detailRow: {
    marginBottom: spacing.md,
  },
  detailLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  detailValue: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  closeButton: {
    padding: spacing.lg,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  closeButtonText: {
    ...typography.body1,
    color: colors.primary,
    fontWeight: '600',
  },

  // Stats Modal
  sectionTitle: {
    ...typography.subtitle1,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: spacing.md,
  },
  timeStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  timeStatItem: {
    width: '50%',
    padding: spacing.xs,
  },
  timeStatValue: {
    ...typography.h5,
    color: colors.primary,
    fontWeight: 'bold',
  },
  timeStatLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  detailedStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailedStatLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  categoryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  detailedStatLabel: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  detailedStatRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  detailedStatCount: {
    ...typography.subtitle1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  detailedStatPercent: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  amountLabel: {
    ...typography.body1,
    color: colors.textSecondary,
  },
  amountValue: {
    ...typography.subtitle1,
    color: colors.success,
    fontWeight: '600',
  },

  // Activity Modal
  emptyModalContent: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyModalText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  userDetailCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  userDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userAvatarLarge: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarTextLarge: {
    ...typography.h5,
    color: colors.surface,
    fontWeight: 'bold',
  },
  userDetailInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  userDetailName: {
    ...typography.subtitle1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  userDetailRole: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  userBreakdown: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  userBreakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  breakdownDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: spacing.sm,
  },
  breakdownLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    flex: 1,
  },
  breakdownCount: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  lastActivity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  lastActivityText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});

export default StockAuditLogScreen;
