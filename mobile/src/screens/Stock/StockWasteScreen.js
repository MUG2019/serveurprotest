/**
 * Écran de gestion des pertes de stock
 * Permet d'enregistrer et suivre les pertes avec catégorisation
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
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import LogoutButton from '../../components/LogoutButton';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import { Icon, Card, Button, Badge } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { exportToCSV, EXPORT_COLUMNS } from '../../utils/export';

const StockWasteScreen = ({ navigation, route, onLogout, currentUser }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [wasteList, setWasteList] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [stats, setStats] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [filter, setFilter] = useState('all'); // all, pending, approved, rejected
  const [searchQuery, setSearchQuery] = useState('');
  const [formData, setFormData] = useState({
    ingredient_id: '',
    reason: '',
    quantity: '',
    batch_number: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [prefillApplied, setPrefillApplied] = useState(false);
  const [ingredientPickerVisible, setIngredientPickerVisible] = useState(false);
  const [ingredientSearchQuery, setIngredientSearchQuery] = useState('');

  // Gérer le prefill depuis la page des expirations
  useEffect(() => {
    if (route?.params?.prefill && !prefillApplied && ingredients.length > 0) {
      const { ingredient_id, batch_number, quantity } = route.params.prefill;
      setFormData(prev => ({
        ...prev,
        ingredient_id: ingredient_id || '',
        batch_number: batch_number || '',
        quantity: quantity ? String(quantity) : '',
        reason: 'Périmé', // Raison par défaut pour les expirations
      }));
      setModalVisible(true);
      setPrefillApplied(true);
    }
  }, [route?.params?.prefill, prefillApplied, ingredients]);

  useEffect(() => {
    loadData();
    setupListeners();

    return () => {
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
      SocketService.off('stock_updated', handleStockUpdated);
      SocketService.off('waste_created', handleWasteChange);
      SocketService.off('waste_updated', handleWasteChange);
    };
  }, []);

  const setupListeners = () => {
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);
    SocketService.on('stock_updated', handleStockUpdated);
    SocketService.on('waste_created', handleWasteChange);
    SocketService.on('waste_updated', handleWasteChange);
    setConnected(SocketService.isConnected());
  };

  const handleConnected = () => setConnected(true);
  const handleDisconnected = () => setConnected(false);
  const handleStockUpdated = () => loadData();
  const handleWasteChange = () => loadData();

  const loadData = async () => {
    try {
      const [wasteRes, ingredientsRes, statsRes] = await Promise.all([
        fetchFromServer('/api/stock/waste?limit=100'),
        fetchFromServer('/api/stock/ingredients'),
        fetchFromServer('/api/stock/waste/stats'),
      ]);

      const wasteData = await wasteRes.json();
      const ingredientsData = await ingredientsRes.json();
      const statsData = await statsRes.json();

      if (wasteData.success) setWasteList(wasteData.data || []);
      if (ingredientsData.success) {
        console.log('[StockWaste] Ingredients loaded:', ingredientsData.data?.length || 0);
        setIngredients(ingredientsData.data || []);
      }
      if (statsData.success) setStats(statsData.data);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les données',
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

  const openCreateModal = () => {
    setFormData({
      ingredient_id: '',
      reason: '',
      quantity: '',
      batch_number: '',
      notes: '',
    });
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!formData.ingredient_id || !formData.reason.trim() || !formData.quantity) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Veuillez remplir tous les champs obligatoires',
      });
      return;
    }

    const quantity = parseFloat(formData.quantity);
    if (isNaN(quantity) || quantity <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'La quantité doit être un nombre positif',
      });
      return;
    }

    setSaving(true);
    try {
      const response = await fetchFromServer('/api/stock/waste', {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: formData.ingredient_id,
          reason: formData.reason.trim(),
          quantity: quantity,
          batch_number: formData.batch_number || null,
          notes: formData.notes || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succès',
          text2: 'Perte enregistrée',
        });
        setModalVisible(false);
        loadData();
      } else {
        throw new Error(data.error || 'Erreur lors de l\'enregistrement');
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message,
      });
    } finally {
      setSaving(false);
    }
  };

  const getFilteredWaste = () => {
    let filtered = wasteList;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.ingredient_name?.toLowerCase().includes(q) ||
          item.waste_reason_name?.toLowerCase().includes(q) ||
          item.batch_number?.toLowerCase().includes(q)
      );
    }
    return filtered;
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'critical':
        return colors.error;
      case 'high':
        return colors.warning;
      case 'medium':
        return colors.accent;
      default:
        return colors.textLight;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved':
        return colors.success;
      case 'rejected':
        return colors.error;
      case 'pending':
        return colors.warning;
      default:
        return colors.textLight;
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'approved':
        return 'Approuvé';
      case 'rejected':
        return 'Rejeté';
      case 'pending':
        return 'En attente';
      default:
        return status;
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

  const renderWasteItem = ({ item }) => (
    <Card style={styles.wasteCard}>
      <View style={styles.wasteHeader}>
        <View style={styles.wasteInfo}>
          <Text style={styles.ingredientName}>{item.ingredient_name}</Text>
          <Text style={styles.wasteQuantity}>
            -{item.quantity} {item.ingredient_unit}
          </Text>
        </View>
        <Badge
          text={getStatusLabel(item.status)}
          color={getStatusColor(item.status)}
        />
      </View>

      <View style={styles.wasteDetails}>
        <View style={styles.reasonBadge}>
          <Icon
            name="alert-circle"
            size={14}
            color={getSeverityColor(item.severity)}
          />
          <Text
            style={[styles.reasonText, { color: getSeverityColor(item.severity) }]}
          >
            {item.waste_reason_name}
          </Text>
        </View>

        <View style={styles.wasteMeta}>
          <Text style={styles.metaText}>
            Coût: {(item.total_cost || 0).toLocaleString()} {currency}
          </Text>
          <Text style={styles.metaText}>
            Par: {item.created_by_name || 'N/A'}
          </Text>
          <Text style={styles.metaText}>{formatDate(item.created_at)}</Text>
        </View>

        {item.notes && (
          <Text style={styles.notes} numberOfLines={2}>
            {item.notes}
          </Text>
        )}
      </View>
    </Card>
  );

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
            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            activeOpacity={0.6}
          >
            <Icon name="arrowLeft" size={24} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Pertes de Stock</Text>
            <Text style={styles.subtitle}>Suivi des pertes et gaspillages</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.exportButton}
            onPress={() => exportToCSV(getFilteredWaste(), EXPORT_COLUMNS.waste, 'pertes_stock')}
          >
            <Icon name="download" size={18} color={colors.primary} />
          </TouchableOpacity>
          <ConnectionIndicator connected={connected} />
          <LogoutButton onLogout={onLogout} />
        </View>
      </View>

      {/* Statistiques */}
      {stats && (
        <View style={styles.statsContainer}>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{stats.total_count || 0}</Text>
            <Text style={styles.statLabel}>Total pertes</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.error }]}>
              {(stats.total_value || 0).toLocaleString()}
            </Text>
            <Text style={styles.statLabel}>Valeur ({currency})</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.warning }]}>
              {stats.pendingCount || 0}
            </Text>
            <Text style={styles.statLabel}>En attente</Text>
          </Card>
        </View>
      )}

      {/* Barre de recherche */}
      <View style={styles.searchContainer}>
        <Icon name="search" size={18} color={colors.textLight} />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher par ingredient, raison..."
          placeholderTextColor={colors.textLight}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="x" size={18} color={colors.textLight} />
          </TouchableOpacity>
        )}
      </View>

      {/* Liste des pertes */}
      <FlatList
        data={getFilteredWaste()}
        renderItem={renderWasteItem}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="trash-2" size={48} color={colors.textLight} />
            <Text style={styles.emptyText}>Aucune perte enregistrée</Text>
          </View>
        }
      />

      {/* Bouton d'ajout */}
      <TouchableOpacity style={styles.fab} onPress={openCreateModal}>
        <Icon name="plus" size={24} color={colors.surface} />
      </TouchableOpacity>

      {/* Modal d'enregistrement */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Enregistrer une perte</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
              contentContainerStyle={styles.modalBodyContent}
            >
              <View style={styles.formGroup}>
                <Text style={styles.label}>Ingredient * ({ingredients.length} disponibles)</Text>
                <TouchableOpacity
                  style={styles.selectButton}
                  onPress={() => {
                    console.log('[StockWaste] Opening picker, ingredients:', ingredients.length);
                    setIngredientPickerVisible(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    styles.selectButtonText,
                    !formData.ingredient_id && { color: colors.textLight }
                  ]}>
                    {formData.ingredient_id
                      ? ingredients.find(i => i.id === formData.ingredient_id)?.name || 'Selectionner...'
                      : 'Cliquez pour selectionner...'}
                  </Text>
                  <Icon name="chevronDown" size={20} color={colors.textLight} />
                </TouchableOpacity>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Raison de la perte *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.reason}
                  onChangeText={(text) =>
                    setFormData({ ...formData, reason: text })
                  }
                  placeholder="Ex: Perime, Endommage, Erreur de preparation..."
                  placeholderTextColor={colors.textLight}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Quantite perdue *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.quantity}
                  onChangeText={(text) =>
                    setFormData({ ...formData, quantity: text })
                  }
                  placeholder="0"
                  placeholderTextColor={colors.textLight}
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Numero de lot (optionnel)</Text>
                <TextInput
                  style={styles.input}
                  value={formData.batch_number}
                  onChangeText={(text) =>
                    setFormData({ ...formData, batch_number: text })
                  }
                  placeholder="Numero de lot"
                  placeholderTextColor={colors.textLight}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Notes (optionnel)</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  value={formData.notes}
                  onChangeText={(text) =>
                    setFormData({ ...formData, notes: text })
                  }
                  placeholder="Details supplementaires..."
                  placeholderTextColor={colors.textLight}
                  multiline
                  numberOfLines={3}
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => setModalVisible(false)}
                style={{ flex: 1, marginRight: spacing.sm }}
              />
              <Button
                title={saving ? 'Enregistrement...' : 'Enregistrer'}
                onPress={handleSave}
                disabled={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal de sélection d'ingrédient */}
      {ingredientPickerVisible && console.log('[StockWaste] Picker visible, rendering modal')}
      <Modal
        visible={ingredientPickerVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIngredientPickerVisible(false)}
        onShow={() => console.log('[StockWaste] Modal onShow called')}
      >
        <View style={[styles.pickerModalOverlay, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
          <View style={[styles.pickerModalContent, { backgroundColor: '#FFFFFF' }]}>
            <View style={styles.pickerModalHeader}>
              <Text style={[styles.pickerModalTitle, { color: '#000000' }]}>Selectionner ({ingredients.length})</Text>
              <TouchableOpacity
                onPress={() => {
                  setIngredientPickerVisible(false);
                  setIngredientSearchQuery('');
                }}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                style={{ padding: 5 }}
              >
                <Icon name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Barre de recherche */}
            <View style={styles.pickerSearchContainer}>
              <Icon name="search" size={18} color={colors.textLight} />
              <TextInput
                style={styles.pickerSearchInput}
                value={ingredientSearchQuery}
                onChangeText={setIngredientSearchQuery}
                placeholder="Rechercher..."
                placeholderTextColor={colors.textLight}
              />
            </View>

            <FlatList
              data={ingredients}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingBottom: 20 }}
              ListHeaderComponent={() => (
                <Text style={{ padding: 10, color: '#666' }}>
                  {ingredients.length} ingredient(s) disponible(s)
                </Text>
              )}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.pickerItem,
                    formData.ingredient_id === item.id && styles.pickerItemSelected
                  ]}
                  onPress={() => {
                    console.log('[StockWaste] Selected ingredient:', item.name);
                    setFormData(prev => ({ ...prev, ingredient_id: item.id }));
                    setIngredientPickerVisible(false);
                    setIngredientSearchQuery('');
                  }}
                >
                  <View style={styles.pickerItemContent}>
                    <Text style={[
                      styles.pickerItemText,
                      formData.ingredient_id === item.id && styles.pickerItemTextSelected
                    ]}>
                      {item.name}
                    </Text>
                    <Text style={styles.pickerItemSubtext}>
                      Stock: {item.current_stock || 0} {item.unit}
                    </Text>
                  </View>
                  {formData.ingredient_id === item.id && (
                    <Icon name="check" size={20} color={colors.primary} />
                  )}
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyPickerContainer}>
                  <Icon name="package" size={40} color={colors.textLight} />
                  <Text style={styles.emptyPickerText}>
                    {ingredients.length === 0 ? 'Chargement...' : 'Aucun ingredient trouve'}
                  </Text>
                </View>
              }
            />
          </View>
        </View>
      </Modal>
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
  statsContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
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
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    paddingVertical: spacing.xs,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  filterButton: {
    flex: 1,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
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
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  wasteCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  wasteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  wasteInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.h4,
    color: colors.text,
  },
  wasteQuantity: {
    ...typography.body,
    color: colors.error,
    fontWeight: '600',
  },
  wasteDetails: {
    marginTop: spacing.sm,
  },
  reasonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  reasonText: {
    ...typography.small,
    marginLeft: spacing.xs,
    fontWeight: '500',
  },
  wasteMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  metaText: {
    ...typography.caption,
    color: colors.textLight,
  },
  notes: {
    ...typography.small,
    color: colors.textLight,
    fontStyle: 'italic',
    marginTop: spacing.sm,
  },
  rejectionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.error + '10',
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    marginTop: spacing.sm,
  },
  rejectionText: {
    ...typography.small,
    color: colors.error,
    marginLeft: spacing.xs,
    flex: 1,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  approveButton: {
    backgroundColor: colors.success,
  },
  rejectButton: {
    backgroundColor: colors.error,
  },
  actionButtonText: {
    ...typography.body,
    color: colors.surface,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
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
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.text,
  },
  modalBody: {
    padding: spacing.md,
    maxHeight: '70%',
  },
  modalBodyContent: {
    paddingBottom: spacing.xl,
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
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  addReasonBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  addReasonText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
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
  multilineInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  pickerContainer: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
  },
  picker: {
    height: 50,
    color: colors.text,
  },
  selectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    minHeight: 50,
  },
  selectButtonText: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
  pickerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  pickerModalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '70%',
    minHeight: 300,
  },
  pickerModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pickerModalTitle: {
    ...typography.h4,
    color: colors.text,
  },
  pickerSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  pickerSearchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    paddingVertical: spacing.xs,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pickerItemSelected: {
    backgroundColor: colors.primaryBg || colors.primary + '15',
  },
  pickerItemContent: {
    flex: 1,
  },
  pickerItemText: {
    ...typography.body,
    color: colors.text,
  },
  pickerItemTextSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  pickerItemSubtext: {
    ...typography.caption,
    color: colors.textLight,
    marginTop: 2,
  },
  emptyPickerContainer: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  emptyPickerText: {
    ...typography.body,
    color: colors.textLight,
    marginTop: spacing.md,
  },
  emptyPickerSubtext: {
    ...typography.caption,
    color: colors.textLight,
    marginTop: spacing.xs,
  },
});

export default StockWasteScreen;
