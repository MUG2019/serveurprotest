/**
 * Écran Historique des mouvements de stock (version améliorée)
 * Affiche tous les mouvements avec filtres, recherche et détails cliquables
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ScrollView,
  Modal,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import { Icon, Card, Badge, Button, Input, LoadMore } from '../../components/ui';
import { exportToCSV, EXPORT_COLUMNS } from '../../utils/export';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const MOVEMENT_TYPES = [
  { key: 'all', label: 'Tous', icon: 'list', color: colors.primary, bgColor: colors.primaryBg },
  { key: 'purchase', label: 'Achats', icon: 'download', color: colors.success, bgColor: colors.successBg },
  { key: 'output', label: 'Sorties', icon: 'upload', color: colors.warning, bgColor: colors.warningBg },
  { key: 'usage', label: 'Utilisations', icon: 'activity', color: colors.accent, bgColor: colors.accentBg },
  { key: 'waste', label: 'Pertes', icon: 'trash', color: colors.error, bgColor: colors.errorBg },
  { key: 'adjustment', label: 'Ajustements', icon: 'edit', color: colors.info, bgColor: colors.infoBg },
];

const PERIODS = [
  { key: 'today', label: "Auj." },
  { key: 'week', label: '7j' },
  { key: 'month', label: '30j' },
  { key: 'all', label: 'Tout' },
];

const StockMovementsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [movements, setMovements] = useState([]);
  const [filteredMovements, setFilteredMovements] = useState([]);
  const [selectedType, setSelectedType] = useState('all');
  const [selectedPeriod, setSelectedPeriod] = useState('month');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  // Stats
  const [stats, setStats] = useState({
    totalIn: 0,
    totalOut: 0,
    countIn: 0,
    countOut: 0,
  });

  // Detail modal
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedMovement, setSelectedMovement] = useState(null);

  // Pagination
  const [displayCount, setDisplayCount] = useState(50);
  const PAGE_SIZE = 50;

  useEffect(() => {
    loadMovements();
    setupListeners();

    return () => {
      SocketService.off('stock_updated', handleStockUpdated);
      SocketService.off('stock_movement', handleStockUpdated);
      SocketService.off('stock_purchase', handleStockUpdated);
      SocketService.off('stock_waste', handleStockUpdated);
    };
  }, []);

  useEffect(() => {
    filterMovements();
  }, [selectedType, selectedPeriod, searchQuery, movements]);

  const setupListeners = () => {
    SocketService.on('stock_updated', handleStockUpdated);
    SocketService.on('stock_movement', handleStockUpdated);
    SocketService.on('stock_purchase', handleStockUpdated);
    SocketService.on('stock_waste', handleStockUpdated);
  };

  const handleStockUpdated = () => {
    loadMovements();
  };

  const loadMovements = async () => {
    try {
      const response = await fetchFromServer(`/api/stock/movements?limit=500`);
      const data = await response.json();

      if (data.success) {
        // Trier par date décroissante
        const sorted = (data.data || []).sort((a, b) =>
          new Date(b.created_at) - new Date(a.created_at)
        );
        setMovements(sorted);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger l\'historique',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const filterMovements = () => {
    let filtered = [...movements];

    // Filtre par période
    const now = new Date();
    let startDate = new Date(2020, 0, 1);

    switch (selectedPeriod) {
      case 'today':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
    }

    filtered = filtered.filter(m => new Date(m.created_at) >= startDate);

    // Filtre par type (le champ s'appelle 'type' dans l'API)
    if (selectedType !== 'all') {
      filtered = filtered.filter(m => m.type === selectedType);
    }

    // Filtre par recherche
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(m =>
        m.ingredient_name?.toLowerCase().includes(query) ||
        m.notes?.toLowerCase().includes(query)
      );
    }

    setFilteredMovements(filtered);

    // Calculer les stats
    let totalIn = 0, totalOut = 0, countIn = 0, countOut = 0;
    filtered.forEach(m => {
      if (m.quantity > 0) {
        totalIn += m.quantity * (m.unit_cost || 0);
        countIn++;
      } else {
        totalOut += Math.abs(m.quantity) * (m.unit_cost || 0);
        countOut++;
      }
    });
    setStats({ totalIn, totalOut, countIn, countOut });
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadMovements();
  }, []);

  const openDetail = (movement) => {
    setSelectedMovement(movement);
    setShowDetailModal(true);
  };

  const closeDetail = () => {
    setShowDetailModal(false);
    setSelectedMovement(null);
  };

  const getTypeConfig = (type) => {
    return MOVEMENT_TYPES.find(t => t.key === type) || MOVEMENT_TYPES[0];
  };

  const getTypeLabel = (type) => {
    switch (type) {
      case 'purchase': return 'Achat';
      case 'output': return 'Sortie cuisine';
      case 'usage': return 'Utilisation';
      case 'waste': return 'Perte';
      case 'adjustment': return 'Ajustement';
      default: return type;
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDateLong = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const groupMovementsByDate = () => {
    const grouped = {};
    filteredMovements.forEach(movement => {
      const date = new Date(movement.created_at);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      let dateKey;
      if (date.toDateString() === today.toDateString()) {
        dateKey = "Aujourd'hui";
      } else if (date.toDateString() === yesterday.toDateString()) {
        dateKey = 'Hier';
      } else {
        dateKey = date.toLocaleDateString('fr-FR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        });
      }

      if (!grouped[dateKey]) {
        grouped[dateKey] = [];
      }
      grouped[dateKey].push(movement);
    });
    return Object.entries(grouped);
  };

  const renderMovementItem = (movement) => {
    const typeConfig = getTypeConfig(movement.type);
    const isPositive = movement.quantity > 0;

    return (
      <TouchableOpacity
        key={movement.id}
        style={styles.movementItem}
        onPress={() => openDetail(movement)}
        activeOpacity={0.7}
      >
        <View style={[styles.movementIcon, { backgroundColor: typeConfig.color + '15' }]}>
          <Icon name={typeConfig.icon} size={20} color={typeConfig.color} />
        </View>

        <View style={styles.movementContent}>
          <View style={styles.movementHeader}>
            <Text style={styles.movementName} numberOfLines={1}>
              {movement.ingredient_name}
            </Text>
            <Text style={[
              styles.movementQuantity,
              isPositive ? styles.quantityPositive : styles.quantityNegative
            ]}>
              {isPositive ? '+' : ''}{movement.quantity} {movement.unit}
            </Text>
          </View>

          <View style={styles.movementDetails}>
            <View style={[styles.typeBadge, { backgroundColor: typeConfig.color + '20' }]}>
              <Text style={[styles.typeBadgeText, { color: typeConfig.color }]}>
                {getTypeLabel(movement.type)}
              </Text>
            </View>
            {movement.unit_cost > 0 && (
              <Text style={styles.movementPrice}>
                {formatCurrency(Math.abs(movement.quantity) * movement.unit_cost)}
              </Text>
            )}
          </View>

          <View style={styles.movementFooter}>
            <Text style={styles.movementTime}>
              {new Date(movement.created_at).toLocaleTimeString('fr-FR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
            {movement.created_by_name && (
              <Text style={styles.movementUser}>
                <Icon name="user" size={10} color={colors.textMuted} /> {movement.created_by_name}
              </Text>
            )}
            <Icon name="chevronRight" size={14} color={colors.textMuted} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderDateGroup = ({ item }) => {
    const [date, movements] = item;
    return (
      <View style={styles.dateGroup}>
        <View style={styles.dateHeaderContainer}>
          <View style={styles.dateLine} />
          <Text style={styles.dateHeader}>{date}</Text>
          <View style={styles.dateLine} />
        </View>
        {movements.map(renderMovementItem)}
      </View>
    );
  };

  const renderDetailModal = () => {
    if (!selectedMovement) return null;

    const typeConfig = getTypeConfig(selectedMovement.type);
    const isPositive = selectedMovement.quantity > 0;
    const totalCost = Math.abs(selectedMovement.quantity) * (selectedMovement.unit_cost || 0);

    return (
      <Modal
        visible={showDetailModal}
        animationType="slide"
        transparent={true}
        onRequestClose={closeDetail}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {/* Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Détail du mouvement</Text>
              <TouchableOpacity onPress={closeDetail} style={styles.closeButton}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* Banner */}
              <View style={[styles.detailBanner, { backgroundColor: typeConfig.color + '15' }]}>
                <View style={[styles.detailBannerIcon, { backgroundColor: typeConfig.color }]}>
                  <Icon name={typeConfig.icon} size={28} color="#FFF" />
                </View>
                <Text style={styles.detailBannerIngredient}>
                  {selectedMovement.ingredient_name}
                </Text>
                <Text style={[
                  styles.detailBannerQuantity,
                  { color: isPositive ? colors.success : colors.warning }
                ]}>
                  {isPositive ? '+' : ''}{selectedMovement.quantity} {selectedMovement.unit}
                </Text>
                <View style={[styles.detailTypeBadge, { backgroundColor: typeConfig.color }]}>
                  <Text style={styles.detailTypeBadgeText}>
                    {getTypeLabel(selectedMovement.type)}
                  </Text>
                </View>
              </View>

              {/* Details Grid */}
              <View style={styles.detailGrid}>
                <View style={styles.detailItem}>
                  <Icon name="calendar" size={16} color={colors.textSecondary} />
                  <View style={styles.detailItemContent}>
                    <Text style={styles.detailLabel}>Date et heure</Text>
                    <Text style={styles.detailValue}>
                      {formatDateLong(selectedMovement.created_at)}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Icon name="package" size={16} color={colors.textSecondary} />
                  <View style={styles.detailItemContent}>
                    <Text style={styles.detailLabel}>Stock avant</Text>
                    <Text style={styles.detailValue}>
                      {selectedMovement.quantity_before || 0} {selectedMovement.unit}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Icon name="package" size={16} color={colors.textSecondary} />
                  <View style={styles.detailItemContent}>
                    <Text style={styles.detailLabel}>Stock après</Text>
                    <Text style={[styles.detailValue, { color: colors.primary, fontWeight: 'bold' }]}>
                      {selectedMovement.quantity_after || 0} {selectedMovement.unit}
                    </Text>
                  </View>
                </View>

                {selectedMovement.unit_cost > 0 && (
                  <>
                    <View style={styles.detailItem}>
                      <Icon name="dollarSign" size={16} color={colors.textSecondary} />
                      <View style={styles.detailItemContent}>
                        <Text style={styles.detailLabel}>Coût unitaire</Text>
                        <Text style={styles.detailValue}>
                          {formatCurrency(selectedMovement.unit_cost)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.detailItem}>
                      <Icon name="dollarSign" size={16} color={colors.textSecondary} />
                      <View style={styles.detailItemContent}>
                        <Text style={styles.detailLabel}>Coût total</Text>
                        <Text style={[styles.detailValue, { color: typeConfig.color, fontWeight: 'bold' }]}>
                          {formatCurrency(totalCost)}
                        </Text>
                      </View>
                    </View>
                  </>
                )}

                {selectedMovement.created_by_name && (
                  <View style={styles.detailItem}>
                    <Icon name="user" size={16} color={colors.textSecondary} />
                    <View style={styles.detailItemContent}>
                      <Text style={styles.detailLabel}>Effectué par</Text>
                      <Text style={styles.detailValue}>
                        {selectedMovement.created_by_name}
                      </Text>
                    </View>
                  </View>
                )}

                {selectedMovement.reference && (
                  <View style={styles.detailItem}>
                    <Icon name="hash" size={16} color={colors.textSecondary} />
                    <View style={styles.detailItemContent}>
                      <Text style={styles.detailLabel}>Référence</Text>
                      <Text style={styles.detailValue}>
                        {selectedMovement.reference}
                      </Text>
                    </View>
                  </View>
                )}

                {selectedMovement.notes && (
                  <View style={styles.detailItemFull}>
                    <Icon name="fileText" size={16} color={colors.textSecondary} />
                    <View style={styles.detailItemContent}>
                      <Text style={styles.detailLabel}>Notes</Text>
                      <Text style={styles.detailValueNotes}>
                        {selectedMovement.notes}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Impact visuel */}
              <View style={styles.impactSection}>
                <Text style={styles.impactTitle}>Impact sur le stock</Text>
                <View style={styles.impactBar}>
                  <View style={styles.impactBefore}>
                    <Text style={styles.impactLabel}>Avant</Text>
                    <Text style={styles.impactValue}>
                      {selectedMovement.quantity_before || 0}
                    </Text>
                  </View>
                  <View style={[
                    styles.impactArrow,
                    { backgroundColor: isPositive ? colors.success : colors.warning }
                  ]}>
                    <Icon
                      name={isPositive ? 'arrowUp' : 'arrowDown'}
                      size={16}
                      color="#FFF"
                    />
                    <Text style={styles.impactDiff}>
                      {isPositive ? '+' : ''}{selectedMovement.quantity}
                    </Text>
                  </View>
                  <View style={styles.impactAfter}>
                    <Text style={styles.impactLabel}>Après</Text>
                    <Text style={[styles.impactValue, { color: colors.primary }]}>
                      {selectedMovement.quantity_after || 0}
                    </Text>
                  </View>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title="Fermer"
                variant="secondary"
                onPress={closeDetail}
                fullWidth
              />
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="loader" size={48} color={colors.primary} />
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
          <Icon name="arrowLeft" size={24} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="activity" size={isSmallScreen ? 18 : 22} color={colors.accent} />
          <Text style={styles.title}>Historique</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => {
              const exportData = filteredMovements.map(m => ({
                ingredient_name: m.ingredient_name,
                type: m.type,
                quantity: m.quantity,
                unit: m.unit,
                created_at: new Date(m.created_at).toLocaleDateString('fr-FR'),
              }));
              exportToCSV(exportData, EXPORT_COLUMNS.movements, 'mouvements_stock');
            }}
            style={styles.exportButton}
          >
            <Icon name="download" size={20} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowSearch(!showSearch)}
            style={styles.searchButton}
          >
            <Icon
              name={showSearch ? 'close' : 'search'}
              size={22}
              color={showSearch ? colors.error : colors.primary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Search bar */}
      {showSearch && (
        <View style={styles.searchContainer}>
          <Input
            placeholder="Rechercher un ingrédient..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            leftIcon="search"
            autoFocus
          />
        </View>
      )}

      {/* Stats cards */}
      <View style={styles.statsContainer}>
        <View style={[styles.statCard, styles.statCardIn]}>
          <Icon name="download" size={20} color={colors.success} />
          <View style={styles.statContent}>
            <Text style={[styles.statValue, { color: colors.success }]}>
              +{stats.countIn}
            </Text>
            <Text style={styles.statLabel}>Entrées</Text>
          </View>
          <Text style={styles.statAmount}>{formatCurrency(stats.totalIn)}</Text>
        </View>

        <View style={[styles.statCard, styles.statCardOut]}>
          <Icon name="upload" size={20} color={colors.warning} />
          <View style={styles.statContent}>
            <Text style={[styles.statValue, { color: colors.warning }]}>
              -{stats.countOut}
            </Text>
            <Text style={styles.statLabel}>Sorties</Text>
          </View>
          <Text style={styles.statAmount}>{formatCurrency(stats.totalOut)}</Text>
        </View>
      </View>

      {/* Period filter */}
      <View style={styles.periodContainer}>
        {PERIODS.map((p) => (
          <TouchableOpacity
            key={p.key}
            style={[
              styles.periodChip,
              selectedPeriod === p.key && styles.periodChipActive
            ]}
            onPress={() => setSelectedPeriod(p.key)}
          >
            <Text style={[
              styles.periodText,
              selectedPeriod === p.key && styles.periodTextActive
            ]}>
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Type filter */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterContainer}
        contentContainerStyle={styles.filterContent}
      >
        {MOVEMENT_TYPES.map((type) => (
          <TouchableOpacity
            key={type.key}
            style={[
              styles.filterChip,
              { backgroundColor: type.bgColor, borderColor: type.color },
              selectedType === type.key && { backgroundColor: type.color, borderColor: type.color }
            ]}
            onPress={() => setSelectedType(type.key)}
          >
            <Icon
              name={type.icon}
              size={14}
              color={selectedType === type.key ? '#FFF' : type.color}
            />
            <Text style={[
              styles.filterText,
              { color: type.color },
              selectedType === type.key && styles.filterTextActive
            ]}>
              {type.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Results count */}
      <View style={styles.resultsHeader}>
        <Text style={styles.resultsCount}>
          {filteredMovements.length} mouvement{filteredMovements.length > 1 ? 's' : ''}
        </Text>
        {(selectedType !== 'all' || searchQuery) && (
          <TouchableOpacity
            onPress={() => {
              setSelectedType('all');
              setSearchQuery('');
            }}
            style={styles.clearFilters}
          >
            <Icon name="close" size={14} color={colors.error} />
            <Text style={styles.clearFiltersText}>Effacer filtres</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Movements list */}
      <FlatList
        data={groupMovementsByDate().slice(0, Math.ceil(displayCount / 10))}
        keyExtractor={([date]) => date}
        renderItem={renderDateGroup}
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="inbox" size={64} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun mouvement</Text>
            <Text style={styles.emptySubtext}>
              {selectedType !== 'all' || searchQuery
                ? 'Essayez de modifier vos filtres'
                : 'L\'historique est vide'}
            </Text>
          </View>
        }
        ListFooterComponent={
          filteredMovements.length > 0 && (
            <LoadMore
              onLoadMore={() => setDisplayCount(prev => prev + PAGE_SIZE)}
              hasMore={displayCount < filteredMovements.length}
              loadedCount={Math.min(displayCount, filteredMovements.length)}
              totalCount={filteredMovements.length}
            />
          )
        }
      />

      {/* Detail Modal */}
      {renderDetailModal()}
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
    padding: spacing.sm,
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  exportButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg,
  },
  searchButton: {
    padding: spacing.sm,
  },
  searchContainer: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  statsContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  statCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    gap: spacing.sm,
  },
  statCardIn: {
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: colors.success + '30',
  },
  statCardOut: {
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warning + '30',
  },
  statContent: {
    flex: 1,
  },
  statValue: {
    ...typography.h6,
    fontWeight: 'bold',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  statAmount: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  periodContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  periodChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  periodChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  periodText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  periodTextActive: {
    color: '#FFF',
  },
  filterContainer: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    height: 60,
  },
  filterContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    height: 60,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
    borderWidth: 2,
    marginRight: spacing.sm,
    gap: spacing.sm,
    minHeight: 44,
  },
  filterText: {
    ...typography.caption,
    fontWeight: '700',
  },
  filterTextActive: {
    color: '#FFF',
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
  },
  resultsCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  clearFilters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  clearFiltersText: {
    ...typography.caption,
    color: colors.error,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  dateGroup: {
    marginBottom: spacing.lg,
  },
  dateHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  dateLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dateHeader: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
    paddingHorizontal: spacing.md,
    textTransform: 'capitalize',
  },
  movementItem: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  movementIcon: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  movementContent: {
    flex: 1,
  },
  movementHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  movementName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
    flex: 1,
    marginRight: spacing.sm,
  },
  movementQuantity: {
    ...typography.body1,
    fontWeight: 'bold',
  },
  quantityPositive: {
    color: colors.success,
  },
  quantityNegative: {
    color: colors.warning,
  },
  movementDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  typeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
  },
  typeBadgeText: {
    ...typography.caption,
    fontWeight: '700',
    fontSize: 10,
  },
  movementPrice: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  movementFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  movementTime: {
    ...typography.caption,
    color: colors.textMuted,
  },
  movementUser: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  emptySubtext: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '90%',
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
  closeButton: {
    padding: spacing.xs,
  },
  modalBody: {
    padding: spacing.lg,
  },
  modalFooter: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  detailBanner: {
    alignItems: 'center',
    padding: spacing.xl,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.lg,
  },
  detailBannerIcon: {
    width: 56,
    height: 56,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  detailBannerIngredient: {
    ...typography.h5,
    color: colors.textPrimary,
    fontWeight: '700',
    textAlign: 'center',
  },
  detailBannerQuantity: {
    ...typography.h3,
    fontWeight: 'bold',
    marginTop: spacing.xs,
  },
  detailTypeBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    marginTop: spacing.sm,
  },
  detailTypeBadgeText: {
    ...typography.caption,
    color: '#FFF',
    fontWeight: '700',
  },
  detailGrid: {
    gap: spacing.sm,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  detailItemFull: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  detailItemContent: {
    flex: 1,
  },
  detailLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  detailValue: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  detailValueNotes: {
    ...typography.body2,
    color: colors.textPrimary,
    fontStyle: 'italic',
  },
  impactSection: {
    marginTop: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
  },
  impactTitle: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  impactBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  impactBefore: {
    flex: 1,
    alignItems: 'center',
  },
  impactAfter: {
    flex: 1,
    alignItems: 'center',
  },
  impactLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  impactValue: {
    ...typography.h5,
    color: colors.textPrimary,
    fontWeight: 'bold',
  },
  impactArrow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    gap: spacing.xs,
  },
  impactDiff: {
    ...typography.body2,
    color: '#FFF',
    fontWeight: 'bold',
  },
});

export default StockMovementsScreen;
