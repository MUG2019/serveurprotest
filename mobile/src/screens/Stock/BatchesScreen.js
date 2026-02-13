/**
 * Ecran de gestion des lots (batches)
 * Permet de voir, filtrer, creer et gerer les lots de stock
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
  TextInput,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import LogoutButton from '../../components/LogoutButton';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import { Icon, Card, Button, Badge, DatePicker, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { exportToCSV } from '../../utils/export';

// Colonnes pour export CSV
const BATCH_EXPORT_COLUMNS = [
  { key: 'batch_number', label: 'Numero de lot' },
  { key: 'ingredient_name', label: 'Ingredient' },
  { key: 'quantity_remaining', label: 'Quantite restante' },
  { key: 'unit', label: 'Unite' },
  { key: 'status', label: 'Statut' },
  { key: 'expiry_date_formatted', label: 'Date expiration' },
  { key: 'received_date_formatted', label: 'Date reception' },
  { key: 'unit_cost', label: 'Cout unitaire' },
];

// Statuts des lots
const BATCH_STATUSES = [
  { key: 'all', label: 'Tous', icon: 'package', color: colors.primary },
  { key: 'active', label: 'Actifs', icon: 'check-circle', color: colors.success },
  { key: 'depleted', label: 'Epuises', icon: 'minus-circle', color: colors.textLight },
  { key: 'expired', label: 'Expires', icon: 'x-circle', color: colors.error },
  { key: 'recalled', label: 'Rappeles', icon: 'alert-triangle', color: colors.warning },
];

const BatchesScreen = ({ navigation, route, onLogout, currentUser }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [batches, setBatches] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [ingredientFilter, setIngredientFilter] = useState(null);

  // Modal de creation
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    ingredient_id: '',
    batch_number: '',
    quantity: '',
    expiry_date: '',
    received_date: new Date().toISOString().split('T')[0],
  });

  // Modal de detail
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [batchHistory, setBatchHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Modal de changement de statut
  const [statusModalVisible, setStatusModalVisible] = useState(false);

  // Modal selection ingredient
  const [ingredientModalVisible, setIngredientModalVisible] = useState(false);
  const [ingredientSearch, setIngredientSearch] = useState('');

  useEffect(() => {
    loadData();
    loadIngredients();
    setupListeners();

    // Check if coming from another screen with ingredient filter
    if (route?.params?.ingredientId) {
      setIngredientFilter(route.params.ingredientId);
    }

    return () => {
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
      SocketService.off('stock_updated', handleStockUpdated);
    };
  }, []);

  useEffect(() => {
    loadData();
  }, [statusFilter, ingredientFilter]);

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
      let url = '/api/stock/batches';
      const params = [];

      if (statusFilter && statusFilter !== 'all') {
        params.push(`status=${statusFilter}`);
      }
      if (ingredientFilter) {
        url = `/api/stock/batches/ingredient/${ingredientFilter}`;
      }

      if (params.length > 0 && !ingredientFilter) {
        url += '?' + params.join('&');
      }

      const response = await fetchFromServer(url);
      const data = await response.json();

      if (data.success) {
        // Format dates for export
        const formattedBatches = (data.data || []).map(batch => ({
          ...batch,
          expiry_date_formatted: formatDate(batch.expiry_date),
          received_date_formatted: formatDate(batch.received_date),
        }));
        setBatches(formattedBatches);
      }
    } catch (error) {
      console.error('Erreur chargement lots:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les lots',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadIngredients = async () => {
    try {
      const response = await fetchFromServer('/api/stock/ingredients');
      const data = await response.json();
      if (data.success) {
        setIngredients(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement ingredients:', error);
    }
  };

  const loadBatchDetail = async (batch) => {
    setSelectedBatch(batch);
    setDetailModalVisible(true);
    setLoadingHistory(true);

    try {
      const response = await fetchFromServer(`/api/stock/batches/${batch.id}`);
      const data = await response.json();

      if (data.success) {
        setSelectedBatch(data.data.batch || batch);
        setBatchHistory(data.data.history || []);
      }
    } catch (error) {
      console.error('Erreur chargement detail lot:', error);
    } finally {
      setLoadingHistory(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [statusFilter, ingredientFilter]);

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const getDaysUntilExpiry = (expiryDate) => {
    if (!expiryDate) return null;
    const now = Date.now();
    const diff = expiryDate - now;
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  };

  const getStatusBadge = (status) => {
    const statusConfig = BATCH_STATUSES.find(s => s.key === status) || BATCH_STATUSES[0];
    const variantMap = {
      active: 'success',
      depleted: 'default',
      expired: 'error',
      recalled: 'warning',
    };
    return {
      variant: variantMap[status] || 'default',
      label: statusConfig.label,
      icon: statusConfig.icon,
    };
  };

  const getExpiryColor = (days, status) => {
    if (status === 'expired') return colors.error;
    if (status === 'depleted') return colors.textLight;
    if (days === null) return colors.textLight;
    if (days <= 0) return colors.error;
    if (days <= 2) return colors.error;
    if (days <= 7) return colors.warning;
    return colors.success;
  };

  // --- Actions ---

  const openCreateModal = () => {
    setFormData({
      ingredient_id: '',
      batch_number: '',
      quantity: '',
      expiry_date: '',
      received_date: new Date().toISOString().split('T')[0],
    });
    setCreateModalVisible(true);
  };

  const handleCreate = async () => {
    if (!formData.ingredient_id) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Selectionnez un ingredient' });
      return;
    }
    if (!formData.quantity || parseFloat(formData.quantity) <= 0) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Entrez une quantite valide' });
      return;
    }

    setSaving(true);
    try {
      const response = await fetchFromServer('/api/stock/batches', {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: formData.ingredient_id,
          batch_number: formData.batch_number || `LOT-${Date.now()}`,
          quantity: parseFloat(formData.quantity),
          expiry_date: formData.expiry_date || null,
          received_date: formData.received_date || new Date().toISOString().split('T')[0],
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Lot cree avec succes' });
        setCreateModalVisible(false);
        loadData();
        SocketService.emit('stock_change', { type: 'batch_created' });
      } else {
        throw new Error(data.error || 'Erreur lors de la creation');
      }
    } catch (error) {
      console.error('Erreur creation lot:', error);
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleChangeStatus = async (newStatus) => {
    if (!selectedBatch) return;

    Alert.alert(
      'Changer le statut',
      `Voulez-vous marquer ce lot comme "${BATCH_STATUSES.find(s => s.key === newStatus)?.label}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: async () => {
            try {
              const response = await fetchFromServer(
                `/api/stock/batches/${selectedBatch.id}/status`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({ status: newStatus }),
                }
              );
              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succes',
                  text2: 'Statut mis a jour',
                });
                setStatusModalVisible(false);
                setDetailModalVisible(false);
                loadData();
                SocketService.emit('stock_change', { type: 'batch_status_changed' });
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({ type: 'error', text1: 'Erreur', text2: error.message });
            }
          },
        },
      ]
    );
  };

  const handleExport = () => {
    const dataToExport = getFilteredBatches();
    exportToCSV(dataToExport, BATCH_EXPORT_COLUMNS, 'lots_stock');
  };

  // --- Filtering ---

  const getFilteredBatches = () => {
    return batches.filter(batch => {
      // Status filter already applied by API, but double check for 'all'
      if (statusFilter !== 'all' && batch.status !== statusFilter) {
        return false;
      }

      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchBatchNumber = batch.batch_number?.toLowerCase().includes(query);
        const matchIngredient = batch.ingredient_name?.toLowerCase().includes(query);
        if (!matchBatchNumber && !matchIngredient) {
          return false;
        }
      }

      return true;
    });
  };

  const getSelectedIngredient = () => {
    return ingredients.find(i => i.id === formData.ingredient_id);
  };

  const getIngredientById = (id) => {
    return ingredients.find(i => i.id === id);
  };

  // --- Render Functions ---

  const renderBatchItem = ({ item }) => {
    const daysUntil = item.days_until_expiry ?? getDaysUntilExpiry(item.expiry_date);
    const expiryColor = getExpiryColor(daysUntil, item.status);
    const statusBadge = getStatusBadge(item.status);

    return (
      <Card style={styles.batchCard}>
        <TouchableOpacity
          style={styles.batchContent}
          onPress={() => loadBatchDetail(item)}
          activeOpacity={0.7}
        >
          {/* Header */}
          <View style={styles.batchHeader}>
            <View style={styles.batchInfo}>
              <Text style={styles.ingredientName}>{item.ingredient_name}</Text>
              <View style={styles.batchMeta}>
                <Icon name="hash" size={12} color={colors.textLight} />
                <Text style={styles.batchNumber}>{item.batch_number || 'Sans numero'}</Text>
              </View>
            </View>
            <Badge
              label={statusBadge.label}
              variant={statusBadge.variant}
              icon={statusBadge.icon}
              size="sm"
            />
          </View>

          {/* Details */}
          <View style={styles.batchDetails}>
            <View style={styles.detailRow}>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Quantite restante</Text>
                <Text style={styles.detailValue}>
                  {item.quantity_remaining} {item.unit}
                </Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Expiration</Text>
                <View style={styles.expiryContainer}>
                  <View style={[styles.expiryDot, { backgroundColor: expiryColor }]} />
                  <Text style={[styles.detailValue, { color: expiryColor }]}>
                    {formatDate(item.expiry_date)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.detailRow}>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Cout unitaire</Text>
                <Text style={styles.detailValue}>
                  {(item.unit_cost || 0).toLocaleString()} {currency}
                </Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Valeur</Text>
                <Text style={styles.detailValue}>
                  {((item.quantity_remaining || 0) * (item.unit_cost || 0)).toLocaleString()} {currency}
                </Text>
              </View>
            </View>
          </View>

          {/* Quick Actions */}
          <View style={styles.quickActions}>
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => {
                setSelectedBatch(item);
                setStatusModalVisible(true);
              }}
            >
              <Icon name="edit-3" size={14} color={colors.primary} />
              <Text style={styles.quickActionText}>Statut</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => loadBatchDetail(item)}
            >
              <Icon name="eye" size={14} color={colors.accent} />
              <Text style={[styles.quickActionText, { color: colors.accent }]}>Detail</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Card>
    );
  };

  const renderStatusFilters = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.filtersContainer}
      contentContainerStyle={styles.filtersContent}
    >
      {BATCH_STATUSES.map((status) => {
        const isActive = statusFilter === status.key;
        const count = status.key === 'all'
          ? batches.length
          : batches.filter(b => b.status === status.key).length;

        return (
          <TouchableOpacity
            key={status.key}
            style={[styles.filterChip, isActive && styles.filterChipActive]}
            onPress={() => setStatusFilter(status.key)}
          >
            <Icon
              name={status.icon}
              size={14}
              color={isActive ? colors.surface : status.color}
            />
            <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
              {status.label}
            </Text>
            <View style={[styles.filterCount, isActive && styles.filterCountActive]}>
              <Text style={[styles.filterCountText, isActive && styles.filterCountTextActive]}>
                {count}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  const renderIngredientSelector = () => {
    const filteredIngredients = ingredients.filter(ing =>
      ing.name.toLowerCase().includes(ingredientSearch.toLowerCase())
    );

    return (
      <Modal
        visible={ingredientModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIngredientModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '80%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Selectionner un ingredient</Text>
              <TouchableOpacity onPress={() => setIngredientModalVisible(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchContainer}>
              <Icon name="search" size={18} color={colors.textLight} />
              <TextInput
                style={styles.searchInput}
                value={ingredientSearch}
                onChangeText={setIngredientSearch}
                placeholder="Rechercher un ingredient..."
                placeholderTextColor={colors.textLight}
              />
            </View>

            <FlatList
              data={filteredIngredients}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.ingredientItem,
                    formData.ingredient_id === item.id && styles.ingredientItemSelected,
                  ]}
                  onPress={() => {
                    setFormData({ ...formData, ingredient_id: item.id });
                    setIngredientModalVisible(false);
                    setIngredientSearch('');
                  }}
                >
                  <View style={styles.ingredientItemInfo}>
                    <Text style={styles.ingredientItemName}>{item.name}</Text>
                    <Text style={styles.ingredientItemCategory}>
                      {item.category || 'Non categorise'} - {item.unit}
                    </Text>
                  </View>
                  {formData.ingredient_id === item.id && (
                    <Icon name="check" size={20} color={colors.accent} />
                  )}
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>Aucun ingredient trouve</Text>
                </View>
              }
            />
          </View>
        </View>
      </Modal>
    );
  };

  const renderCreateModal = () => {
    const selectedIngredient = getSelectedIngredient();

    return (
      <Modal
        visible={createModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Nouveau lot</Text>
              <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* Ingredient Selection */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Ingredient *</Text>
                <TouchableOpacity
                  style={styles.selectInput}
                  onPress={() => setIngredientModalVisible(true)}
                >
                  <Text style={selectedIngredient ? styles.selectInputText : styles.selectInputPlaceholder}>
                    {selectedIngredient ? selectedIngredient.name : 'Selectionner un ingredient'}
                  </Text>
                  <Icon name="chevron-down" size={18} color={colors.textLight} />
                </TouchableOpacity>
              </View>

              {/* Batch Number */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Numero de lot</Text>
                <TextInput
                  style={styles.input}
                  value={formData.batch_number}
                  onChangeText={(text) => setFormData({ ...formData, batch_number: text })}
                  placeholder="Ex: LOT-2024-001 (auto si vide)"
                  placeholderTextColor={colors.textLight}
                />
              </View>

              {/* Quantity */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Quantite *</Text>
                <View style={styles.inputWithUnit}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={formData.quantity}
                    onChangeText={(text) => setFormData({ ...formData, quantity: text })}
                    placeholder="0"
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                  />
                  <Text style={styles.unitLabel}>
                    {selectedIngredient?.unit || 'unite'}
                  </Text>
                </View>
              </View>

              {/* Expiry Date */}
              <DatePicker
                label="Date d'expiration"
                value={formData.expiry_date}
                onChange={(date) => setFormData({ ...formData, expiry_date: date })}
                placeholder="Selectionner une date"
                minDate={new Date().toISOString().split('T')[0]}
              />

              {/* Received Date */}
              <DatePicker
                label="Date de reception"
                value={formData.received_date}
                onChange={(date) => setFormData({ ...formData, received_date: date })}
                placeholder="Selectionner une date"
                maxDate={new Date().toISOString().split('T')[0]}
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => setCreateModalVisible(false)}
                style={{ flex: 1, marginRight: spacing.sm }}
              />
              <Button
                title={saving ? 'Creation...' : 'Creer le lot'}
                onPress={handleCreate}
                disabled={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderDetailModal = () => {
    if (!selectedBatch) return null;

    const daysUntil = selectedBatch.days_until_expiry ?? getDaysUntilExpiry(selectedBatch.expiry_date);
    const expiryColor = getExpiryColor(daysUntil, selectedBatch.status);
    const statusBadge = getStatusBadge(selectedBatch.status);

    return (
      <Modal
        visible={detailModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setDetailModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Detail du lot</Text>
                <Text style={styles.modalSubtitle}>
                  {selectedBatch.batch_number || 'Sans numero'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setDetailModalVisible(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* Ingredient Info */}
              <View style={styles.detailSection}>
                <View style={styles.detailSectionHeader}>
                  <Icon name="package" size={18} color={colors.accent} />
                  <Text style={styles.detailSectionTitle}>Ingredient</Text>
                </View>
                <Text style={styles.ingredientNameLarge}>{selectedBatch.ingredient_name}</Text>
                <Badge
                  label={statusBadge.label}
                  variant={statusBadge.variant}
                  icon={statusBadge.icon}
                  style={{ marginTop: spacing.xs }}
                />
              </View>

              {/* Quantities */}
              <View style={styles.detailSection}>
                <View style={styles.detailSectionHeader}>
                  <Icon name="bar-chart-2" size={18} color={colors.accent} />
                  <Text style={styles.detailSectionTitle}>Quantites</Text>
                </View>
                <View style={styles.detailGrid}>
                  <View style={styles.detailGridItem}>
                    <Text style={styles.detailGridLabel}>Quantite initiale</Text>
                    <Text style={styles.detailGridValue}>
                      {selectedBatch.quantity_initial || selectedBatch.quantity_remaining} {selectedBatch.unit}
                    </Text>
                  </View>
                  <View style={styles.detailGridItem}>
                    <Text style={styles.detailGridLabel}>Quantite restante</Text>
                    <Text style={[styles.detailGridValue, { color: colors.accent }]}>
                      {selectedBatch.quantity_remaining} {selectedBatch.unit}
                    </Text>
                  </View>
                  <View style={styles.detailGridItem}>
                    <Text style={styles.detailGridLabel}>Cout unitaire</Text>
                    <Text style={styles.detailGridValue}>
                      {(selectedBatch.unit_cost || 0).toLocaleString()} {currency}
                    </Text>
                  </View>
                  <View style={styles.detailGridItem}>
                    <Text style={styles.detailGridLabel}>Valeur totale</Text>
                    <Text style={styles.detailGridValue}>
                      {((selectedBatch.quantity_remaining || 0) * (selectedBatch.unit_cost || 0)).toLocaleString()} {currency}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Dates */}
              <View style={styles.detailSection}>
                <View style={styles.detailSectionHeader}>
                  <Icon name="calendar" size={18} color={colors.accent} />
                  <Text style={styles.detailSectionTitle}>Dates</Text>
                </View>
                <View style={styles.detailGrid}>
                  <View style={styles.detailGridItem}>
                    <Text style={styles.detailGridLabel}>Date de reception</Text>
                    <Text style={styles.detailGridValue}>
                      {formatDate(selectedBatch.received_date)}
                    </Text>
                  </View>
                  <View style={styles.detailGridItem}>
                    <Text style={styles.detailGridLabel}>Date d'expiration</Text>
                    <View style={styles.expiryContainer}>
                      <View style={[styles.expiryDot, { backgroundColor: expiryColor }]} />
                      <Text style={[styles.detailGridValue, { color: expiryColor }]}>
                        {formatDate(selectedBatch.expiry_date)}
                      </Text>
                    </View>
                  </View>
                </View>
                {daysUntil !== null && (
                  <Text style={[styles.expiryNote, { color: expiryColor }]}>
                    {daysUntil < 0
                      ? `Expire depuis ${Math.abs(daysUntil)} jour(s)`
                      : daysUntil === 0
                        ? 'Expire aujourd\'hui'
                        : `Expire dans ${daysUntil} jour(s)`}
                  </Text>
                )}
              </View>

              {/* History */}
              <View style={styles.detailSection}>
                <View style={styles.detailSectionHeader}>
                  <Icon name="clock" size={18} color={colors.accent} />
                  <Text style={styles.detailSectionTitle}>Historique</Text>
                </View>
                {loadingHistory ? (
                  <View style={styles.loadingHistory}>
                    <Icon name="loader" size={20} color={colors.accent} />
                    <Text style={styles.loadingHistoryText}>Chargement...</Text>
                  </View>
                ) : batchHistory.length > 0 ? (
                  batchHistory.map((entry, index) => (
                    <View key={index} style={styles.historyItem}>
                      <View style={styles.historyDot} />
                      <View style={styles.historyContent}>
                        <Text style={styles.historyText}>{entry.description || entry.type}</Text>
                        <Text style={styles.historyDate}>
                          {formatDate(entry.created_at)} - {entry.quantity} {selectedBatch.unit}
                        </Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.noHistory}>Aucun historique disponible</Text>
                )}
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title="Changer le statut"
                variant="outline"
                icon="edit-3"
                onPress={() => {
                  setDetailModalVisible(false);
                  setStatusModalVisible(true);
                }}
                style={{ flex: 1, marginRight: spacing.sm }}
              />
              <Button
                title="Fermer"
                onPress={() => setDetailModalVisible(false)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderStatusModal = () => {
    if (!selectedBatch) return null;

    const availableStatuses = BATCH_STATUSES.filter(s => s.key !== 'all' && s.key !== selectedBatch.status);

    return (
      <Modal
        visible={statusModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setStatusModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: 400 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Changer le statut</Text>
              <TouchableOpacity onPress={() => setStatusModalVisible(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.currentStatusContainer}>
              <Text style={styles.currentStatusLabel}>Statut actuel:</Text>
              <Badge
                label={getStatusBadge(selectedBatch.status).label}
                variant={getStatusBadge(selectedBatch.status).variant}
              />
            </View>

            <Text style={styles.statusSelectLabel}>Nouveau statut:</Text>
            {availableStatuses.map((status) => (
              <TouchableOpacity
                key={status.key}
                style={styles.statusOption}
                onPress={() => handleChangeStatus(status.key)}
              >
                <View style={[styles.statusOptionIcon, { backgroundColor: status.color + '20' }]}>
                  <Icon name={status.icon} size={18} color={status.color} />
                </View>
                <Text style={styles.statusOptionLabel}>{status.label}</Text>
                <Icon name="chevron-right" size={18} color={colors.textLight} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    );
  };

  // --- Main Render ---

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="loader" size={40} color={colors.accent} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  const filteredBatches = getFilteredBatches();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Gestion des Lots</Text>
            <Text style={styles.subtitle}>
              {filteredBatches.length} lot(s)
              {ingredientFilter && ` - ${getIngredientById(ingredientFilter)?.name || ''}`}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.exportButton} onPress={handleExport}>
            <Icon name="download" size={18} color={colors.primary} />
          </TouchableOpacity>
          <ConnectionIndicator connected={connected} />
          <LogoutButton onLogout={onLogout} />
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Icon name="search" size={18} color={colors.textLight} />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher par numero de lot ou ingredient..."
          placeholderTextColor={colors.textLight}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="x" size={18} color={colors.textLight} />
          </TouchableOpacity>
        )}
      </View>

      {/* Status Filters */}
      {renderStatusFilters()}

      {/* Ingredient Filter Badge */}
      {ingredientFilter && (
        <View style={styles.activeFilterContainer}>
          <Badge
            label={`Ingredient: ${getIngredientById(ingredientFilter)?.name || 'Inconnu'}`}
            variant="info"
            onClose={() => setIngredientFilter(null)}
          />
        </View>
      )}

      {/* Batches List */}
      <FlatList
        data={filteredBatches}
        renderItem={renderBatchItem}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="package" size={48} color={colors.textLight} />
            <Text style={styles.emptyText}>Aucun lot trouve</Text>
            <Text style={styles.emptySubtext}>
              {statusFilter !== 'all'
                ? 'Essayez de changer le filtre de statut'
                : 'Creez un nouveau lot pour commencer'}
            </Text>
          </View>
        }
      />

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={openCreateModal}>
        <Icon name="plus" size={24} color={colors.surface} />
      </TouchableOpacity>

      {/* Modals */}
      {renderIngredientSelector()}
      {renderCreateModal()}
      {renderDetailModal()}
      {renderStatusModal()}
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
    flex: 1,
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
  exportButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg || colors.primary + '15',
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textLight,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    paddingVertical: spacing.xs,
  },
  filtersContainer: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filtersContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    flexDirection: 'row',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  filterChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  filterChipText: {
    ...typography.small,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: colors.surface,
  },
  filterCount: {
    marginLeft: spacing.xs,
    backgroundColor: colors.border,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: borderRadius.round,
    minWidth: 20,
    alignItems: 'center',
  },
  filterCountActive: {
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  filterCountText: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterCountTextActive: {
    color: colors.surface,
  },
  activeFilterContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surface,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  batchCard: {
    marginBottom: spacing.md,
    padding: 0,
    overflow: 'hidden',
  },
  batchContent: {
    padding: spacing.md,
  },
  batchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  batchInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.h4,
    color: colors.text,
  },
  batchMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  batchNumber: {
    ...typography.caption,
    color: colors.textLight,
    marginLeft: spacing.xs,
  },
  batchDetails: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  detailRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  detailItem: {
    flex: 1,
  },
  detailLabel: {
    ...typography.caption,
    color: colors.textLight,
  },
  detailValue: {
    ...typography.body,
    color: colors.text,
    fontWeight: '500',
  },
  expiryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expiryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: spacing.xs,
  },
  quickActions: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  quickAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
  },
  quickActionText: {
    ...typography.small,
    color: colors.primary,
    marginLeft: spacing.xs,
    fontWeight: '500',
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
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.text,
  },
  modalSubtitle: {
    ...typography.caption,
    color: colors.textLight,
    marginTop: 2,
  },
  modalBody: {
    padding: spacing.md,
  },
  modalFooter: {
    flexDirection: 'row',
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  formGroup: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.label,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    ...typography.body,
    color: colors.text,
  },
  selectInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
  },
  selectInputText: {
    ...typography.body,
    color: colors.text,
  },
  selectInputPlaceholder: {
    ...typography.body,
    color: colors.textLight,
  },
  inputWithUnit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  unitLabel: {
    ...typography.body,
    color: colors.textLight,
    minWidth: 50,
  },

  // Ingredient selector
  ingredientItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  ingredientItemSelected: {
    backgroundColor: colors.accentBg,
  },
  ingredientItemInfo: {
    flex: 1,
  },
  ingredientItemName: {
    ...typography.body,
    color: colors.text,
    fontWeight: '500',
  },
  ingredientItemCategory: {
    ...typography.caption,
    color: colors.textLight,
    marginTop: 2,
  },

  // Detail modal
  detailSection: {
    marginBottom: spacing.lg,
  },
  detailSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  detailSectionTitle: {
    ...typography.h4,
    color: colors.text,
    marginLeft: spacing.xs,
  },
  ingredientNameLarge: {
    ...typography.h3,
    color: colors.text,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  detailGridItem: {
    width: '50%',
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.sm,
  },
  detailGridLabel: {
    ...typography.caption,
    color: colors.textLight,
  },
  detailGridValue: {
    ...typography.body,
    color: colors.text,
    fontWeight: '600',
  },
  expiryNote: {
    ...typography.small,
    fontWeight: '500',
    marginTop: spacing.xs,
  },
  loadingHistory: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  loadingHistoryText: {
    ...typography.body,
    color: colors.textLight,
    marginLeft: spacing.sm,
  },
  historyItem: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  historyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    marginTop: 6,
    marginRight: spacing.sm,
  },
  historyContent: {
    flex: 1,
  },
  historyText: {
    ...typography.body,
    color: colors.text,
  },
  historyDate: {
    ...typography.caption,
    color: colors.textLight,
    marginTop: 2,
  },
  noHistory: {
    ...typography.body,
    color: colors.textLight,
    fontStyle: 'italic',
  },

  // Status modal
  currentStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.sm,
  },
  currentStatusLabel: {
    ...typography.body,
    color: colors.textLight,
  },
  statusSelectLabel: {
    ...typography.label,
    color: colors.text,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statusOptionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  statusOptionLabel: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
});

export default BatchesScreen;
