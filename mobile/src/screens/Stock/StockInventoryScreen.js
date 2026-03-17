/**
 * Écran d'inventaire
 * Permet de faire un inventaire complet et d'ajuster les stocks
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  StatusBar,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const StockInventoryScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ingredients, setIngredients] = useState([]);
  const [inventoryData, setInventoryData] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [hasChanges, setHasChanges] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [showSessions, setShowSessions] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [selectedSession, setSelectedSession] = useState(null);
  const [sessionDetail, setSessionDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    loadIngredients();
    loadSessions();
    startSession();
  }, []);

  const startSession = async () => {
    try {
      const res = await fetchFromServer('/api/stock/inventory-sessions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `Inventaire ${new Date().toLocaleDateString('fr-FR')}` }),
      });
      const data = await res.json();
      if (data.success) setSessionId(data.data?.id);
    } catch (error) { /* session is optional, continue without */ }
  };

  const loadSessions = async () => {
    try {
      const res = await fetchFromServer('/api/stock/inventory-sessions');
      const data = await res.json();
      if (data.success) setSessions(data.data || []);
    } catch (error) { /* ignore */ }
  };

  const loadSessionDetail = async (session) => {
    setSelectedSession(session);
    setLoadingDetail(true);
    try {
      const res = await fetchFromServer(`/api/stock/inventory-sessions/${session.id}`);
      const data = await res.json();
      if (data.success) {
        setSessionDetail(data.data);
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger le detail de la session',
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const openHistoryModal = () => {
    loadSessions();
    setShowHistoryModal(true);
    setSelectedSession(null);
    setSessionDetail(null);
  };

  const closeHistoryModal = () => {
    setShowHistoryModal(false);
    setSelectedSession(null);
    setSessionDetail(null);
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'completed':
        return 'Termine';
      case 'in_progress':
        return 'En cours';
      default:
        return status;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
        return colors.success;
      case 'in_progress':
        return colors.warning;
      default:
        return colors.textSecondary;
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const completeSession = async () => {
    if (!sessionId) return;
    try {
      await fetchFromServer(`/api/stock/inventory-sessions/${sessionId}/complete`, { method: 'PATCH' });
    } catch (error) { /* ignore */ }
  };

  const loadIngredients = async () => {
    try {
            const response = await fetchFromServer(`/api/stock/ingredients`);
      const data = await response.json();

      if (data.success) {
        const items = data.data || [];
        setIngredients(items);

        // Initialiser inventoryData avec les valeurs actuelles
        const initial = {};
        items.forEach(item => {
          initial[item.id] = {
            currentStock: item.current_stock,
            newStock: String(item.current_stock),
            hasChanged: false,
          };
        });
        setInventoryData(initial);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les ingrédients',
      });
    } finally {
      setLoading(false);
    }
  };

  const updateInventory = (ingredientId, value) => {
    const numValue = parseFloat(value) || 0;
    const currentStock = inventoryData[ingredientId]?.currentStock || 0;
    const hasChanged = numValue !== currentStock;

    setInventoryData(prev => ({
      ...prev,
      [ingredientId]: {
        ...prev[ingredientId],
        newStock: value,
        hasChanged,
      },
    }));

    // Vérifier s'il y a des changements globaux
    const anyChanges = Object.values({
      ...inventoryData,
      [ingredientId]: { ...inventoryData[ingredientId], newStock: value, hasChanged },
    }).some(item => item.hasChanged);

    setHasChanges(anyChanges);
  };

  const getChangedItems = () => {
    return ingredients.filter(ing => {
      const data = inventoryData[ing.id];
      if (!data) return false;
      const newValue = parseFloat(data.newStock) || 0;
      return newValue !== data.currentStock;
    });
  };

  const handleSubmit = () => {
    const changes = getChangedItems();
    if (changes.length === 0) {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Aucune modification à enregistrer',
      });
      return;
    }

    setShowConfirmModal(true);
  };

  const submitInventory = async () => {
    setShowConfirmModal(false);
    setSaving(true);

    try {
      const changes = getChangedItems().map(ing => {
        const data = inventoryData[ing.id];
        const newStock = parseFloat(data.newStock) || 0;
        const difference = newStock - data.currentStock;

        return {
          ingredient_id: ing.id,
          new_stock: newStock,
          difference,
          notes: `Inventaire: ${data.currentStock} → ${newStock}`,
        };
      });

      const response = await fetchFromServer(`/api/stock/inventory`, {
        method: 'POST',
        body: JSON.stringify({ adjustments: changes }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succès',
          text2: `${changes.length} ajustement(s) enregistré(s)`,
        });
        SocketService.emit('stock_change', { type: 'inventory_adjustment' });
        await completeSession();
        navigation.goBack();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur soumission:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible d\'enregistrer',
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredIngredients = ingredients.filter(ing =>
    ing.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderItem = ({ item }) => {
    const data = inventoryData[item.id] || { currentStock: 0, newStock: '0', hasChanged: false };
    const difference = (parseFloat(data.newStock) || 0) - data.currentStock;

    return (
      <View style={[styles.itemCard, data.hasChanged && styles.itemCardChanged]}>
        <View style={styles.itemHeader}>
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={styles.itemCategory}>{item.category || 'Non catégorisé'}</Text>
          </View>
          {data.hasChanged && (
            <View style={[
              styles.diffBadge,
              difference > 0 ? styles.diffBadgePositive : styles.diffBadgeNegative
            ]}>
              <Text style={styles.diffBadgeText}>
                {difference > 0 ? '+' : ''}{difference.toFixed(1)}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.stockRow}>
          <View style={styles.stockColumn}>
            <Text style={styles.stockLabel}>Stock théorique</Text>
            <Text style={styles.stockTheoretical}>
              {data.currentStock} {item.unit}
            </Text>
          </View>

          <View style={styles.stockColumn}>
            <Text style={styles.stockLabel}>Stock réel</Text>
            <View style={styles.inputContainer}>
              <TextInput
                style={[
                  styles.stockInput,
                  data.hasChanged && (
                    difference > 0 ? styles.inputPositive : styles.inputNegative
                  )
                ]}
                value={data.newStock}
                onChangeText={(text) => updateInventory(item.id, text)}
                keyboardType="numeric"
                selectTextOnFocus
              />
              <Text style={styles.unitLabel}>{item.unit}</Text>
            </View>
          </View>
        </View>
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

  const changedItems = getChangedItems();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="clipboard" size={isSmallScreen ? 18 : 22} color={colors.primary} />
          <Text style={styles.title}>Inventaire</Text>
        </View>
        <TouchableOpacity onPress={openHistoryModal} style={styles.historyButton}>
          <Icon name="clock" size={20} color={colors.primary} />
          <Text style={styles.historyButtonText}>Historique</Text>
        </TouchableOpacity>
      </View>

      {/* Barre de recherche */}
      <View style={styles.searchContainer}>
        <Input
          placeholder="Rechercher un ingrédient..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          leftIcon="search"
        />
      </View>

      {/* Résumé des changements */}
      {hasChanges && (
        <View style={styles.changesBar}>
          <Text style={styles.changesText}>
            {changedItems.length} modification(s) en attente
          </Text>
        </View>
      )}

      {/* Liste des ingrédients */}
      <FlatList
        data={filteredIngredients}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📦</Text>
            <Text style={styles.emptyText}>Aucun ingrédient</Text>
          </View>
        }
      />

      {/* Bouton de validation */}
      {hasChanges && (
        <View style={styles.footer}>
          <Button
            title={saving ? 'Enregistrement...' : `Valider l'inventaire (${changedItems.length} modification(s))`}
            onPress={handleSubmit}
            disabled={saving}
            icon={saving ? 'loader' : 'check'}
            style={styles.submitButton}
          />
        </View>
      )}

      {/* Modal de confirmation */}
      <Modal
        visible={showConfirmModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowConfirmModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Confirmer l'inventaire</Text>
            <Text style={styles.modalText}>
              Vous allez enregistrer {changedItems.length} ajustement(s) de stock.
            </Text>

            <View style={styles.modalChanges}>
              {changedItems.slice(0, 5).map(item => {
                const data = inventoryData[item.id];
                const diff = (parseFloat(data.newStock) || 0) - data.currentStock;
                return (
                  <View key={item.id} style={styles.modalChangeItem}>
                    <Text style={styles.modalChangeName}>{item.name}</Text>
                    <Text style={[
                      styles.modalChangeDiff,
                      diff > 0 ? styles.diffPositive : styles.diffNegative
                    ]}>
                      {diff > 0 ? '+' : ''}{diff.toFixed(1)} {item.unit}
                    </Text>
                  </View>
                );
              })}
              {changedItems.length > 5 && (
                <Text style={styles.modalMoreText}>
                  Et {changedItems.length - 5} autre(s)...
                </Text>
              )}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setShowConfirmModal(false)}
              >
                <Text style={styles.modalCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmButton}
                onPress={submitInventory}
              >
                <Text style={styles.modalConfirmText}>Confirmer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Historique des sessions */}
      <Modal
        visible={showHistoryModal}
        animationType="slide"
        transparent={true}
        onRequestClose={closeHistoryModal}
      >
        <View style={styles.historyModalOverlay}>
          <View style={styles.historyModalContent}>
            {/* Header du modal */}
            <View style={styles.historyModalHeader}>
              {selectedSession ? (
                <TouchableOpacity
                  onPress={() => {
                    setSelectedSession(null);
                    setSessionDetail(null);
                  }}
                  style={styles.historyBackButton}
                >
                  <Icon name="arrowLeft" size={20} color={colors.primary} />
                </TouchableOpacity>
              ) : (
                <View style={styles.historyBackButton} />
              )}
              <Text style={styles.historyModalTitle}>
                {selectedSession ? selectedSession.name : 'Historique des inventaires'}
              </Text>
              <TouchableOpacity onPress={closeHistoryModal} style={styles.historyCloseButton}>
                <Icon name="x" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Contenu du modal */}
            {selectedSession ? (
              // Vue detail d'une session
              <View style={styles.sessionDetailContainer}>
                {loadingDetail ? (
                  <View style={styles.loadingDetailContainer}>
                    <Icon name="loader" size={32} color={colors.primary} />
                    <Text style={styles.loadingDetailText}>Chargement...</Text>
                  </View>
                ) : sessionDetail ? (
                  <>
                    {/* Info de la session */}
                    <View style={styles.sessionDetailInfo}>
                      <View style={styles.sessionDetailRow}>
                        <Text style={styles.sessionDetailLabel}>Date de creation</Text>
                        <Text style={styles.sessionDetailValue}>
                          {formatDate(sessionDetail.created_at)}
                        </Text>
                      </View>
                      {sessionDetail.completed_at && (
                        <View style={styles.sessionDetailRow}>
                          <Text style={styles.sessionDetailLabel}>Date de cloture</Text>
                          <Text style={styles.sessionDetailValue}>
                            {formatDate(sessionDetail.completed_at)}
                          </Text>
                        </View>
                      )}
                      <View style={styles.sessionDetailRow}>
                        <Text style={styles.sessionDetailLabel}>Statut</Text>
                        <Badge
                          label={getStatusLabel(sessionDetail.status)}
                          color={getStatusColor(sessionDetail.status)}
                        />
                      </View>
                      <View style={styles.sessionDetailRow}>
                        <Text style={styles.sessionDetailLabel}>Nombre d'ajustements</Text>
                        <Text style={styles.sessionDetailValue}>
                          {sessionDetail.adjustments?.length || 0}
                        </Text>
                      </View>
                    </View>

                    {/* Liste des ajustements */}
                    {sessionDetail.adjustments && sessionDetail.adjustments.length > 0 && (
                      <View style={styles.adjustmentsSection}>
                        <Text style={styles.adjustmentsSectionTitle}>Ajustements</Text>
                        <FlatList
                          data={sessionDetail.adjustments}
                          keyExtractor={(item, index) => `adj-${item.id || index}-${index}`}
                          renderItem={({ item }) => (
                            <View style={styles.adjustmentItem}>
                              <View style={styles.adjustmentItemLeft}>
                                <Text style={styles.adjustmentItemName}>
                                  {item.ingredient_name || item.ingredient?.name || 'Ingredient'}
                                </Text>
                                {item.notes && (
                                  <Text style={styles.adjustmentItemNotes}>{item.notes}</Text>
                                )}
                              </View>
                              <View style={styles.adjustmentItemRight}>
                                <Text style={[
                                  styles.adjustmentItemDiff,
                                  item.difference > 0 ? styles.diffPositive : styles.diffNegative
                                ]}>
                                  {item.difference > 0 ? '+' : ''}{item.difference} {item.unit || ''}
                                </Text>
                                <Text style={styles.adjustmentItemStock}>
                                  Stock: {item.new_stock}
                                </Text>
                              </View>
                            </View>
                          )}
                          style={styles.adjustmentsList}
                          contentContainerStyle={styles.adjustmentsListContent}
                        />
                      </View>
                    )}

                    {(!sessionDetail.adjustments || sessionDetail.adjustments.length === 0) && (
                      <View style={styles.noAdjustmentsContainer}>
                        <Icon name="inbox" size={48} color={colors.textSecondary} />
                        <Text style={styles.noAdjustmentsText}>Aucun ajustement</Text>
                      </View>
                    )}
                  </>
                ) : (
                  <View style={styles.loadingDetailContainer}>
                    <Text style={styles.loadingDetailText}>Erreur de chargement</Text>
                  </View>
                )}
              </View>
            ) : (
              // Liste des sessions
              <FlatList
                data={sessions}
                keyExtractor={(item, index) => `session-${item.id}-${index}`}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.sessionItem}
                    onPress={() => {
                      if (item.status === 'completed') {
                        loadSessionDetail(item);
                      }
                    }}
                    disabled={item.status !== 'completed'}
                  >
                    <View style={styles.sessionItemLeft}>
                      <Text style={styles.sessionItemName}>{item.name}</Text>
                      <Text style={styles.sessionItemDate}>{formatDate(item.created_at)}</Text>
                    </View>
                    <View style={styles.sessionItemRight}>
                      <Badge
                        label={getStatusLabel(item.status)}
                        color={getStatusColor(item.status)}
                      />
                      <View style={styles.sessionItemMeta}>
                        <Text style={styles.sessionItemCount}>
                          {item.adjustments_count || 0} ajust.
                        </Text>
                        {item.status === 'completed' && (
                          <Icon name="chevronRight" size={16} color={colors.textSecondary} />
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                )}
                contentContainerStyle={styles.sessionsList}
                ListEmptyComponent={
                  <View style={styles.emptyHistoryContainer}>
                    <Icon name="inbox" size={48} color={colors.textSecondary} />
                    <Text style={styles.emptyHistoryText}>Aucune session d'inventaire</Text>
                  </View>
                }
              />
            )}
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
  },
  backButton: {
    padding: spacing.sm,
  },
  backButtonText: {
    ...typography.body1,
    color: colors.primary,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 60,
  },
  historyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    backgroundColor: colors.primaryLight || colors.background,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  historyButtonText: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchInput: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body1,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  changesBar: {
    backgroundColor: colors.warningBg || '#FFF3E0',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.warning,
  },
  changesText: {
    ...typography.body2,
    color: colors.warning,
    fontWeight: '600',
    textAlign: 'center',
  },
  listContent: {
    padding: spacing.lg,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  itemCardChanged: {
    borderColor: colors.warning,
    borderWidth: 2,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  itemCategory: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  diffBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  diffBadgePositive: {
    backgroundColor: colors.successBg || '#E8F5E9',
  },
  diffBadgeNegative: {
    backgroundColor: colors.errorBg,
  },
  diffBadgeText: {
    ...typography.caption,
    fontWeight: 'bold',
  },
  stockRow: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  stockColumn: {
    flex: 1,
  },
  stockLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  stockTheoretical: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
    paddingVertical: spacing.sm,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stockInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body1,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
    fontWeight: '600',
  },
  inputPositive: {
    borderColor: colors.success,
    backgroundColor: colors.successBg || '#E8F5E9',
  },
  inputNegative: {
    borderColor: colors.error,
    backgroundColor: colors.errorBg,
  },
  unitLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    marginLeft: spacing.sm,
    minWidth: 40,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  footer: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  submitButton: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: colors.textSecondary,
  },
  submitButtonText: {
    ...typography.body1,
    color: colors.textWhite,
    fontWeight: 'bold',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  modalText: {
    ...typography.body1,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  modalChanges: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  modalChangeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  modalChangeName: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  modalChangeDiff: {
    ...typography.body2,
    fontWeight: 'bold',
  },
  diffPositive: {
    color: colors.success,
  },
  diffNegative: {
    color: colors.error,
  },
  modalMoreText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalCancelText: {
    ...typography.body1,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  modalConfirmButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  modalConfirmText: {
    ...typography.body1,
    color: colors.textWhite,
    fontWeight: 'bold',
  },
  // History Modal styles
  historyModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  historyModalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '85%',
    minHeight: '50%',
  },
  historyModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyBackButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyModalTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    flex: 1,
    textAlign: 'center',
  },
  historyCloseButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sessionsList: {
    padding: spacing.lg,
  },
  sessionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sessionItemLeft: {
    flex: 1,
  },
  sessionItemName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  sessionItemDate: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  sessionItemRight: {
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  sessionItemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sessionItemCount: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  emptyHistoryContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyHistoryText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  // Session Detail styles
  sessionDetailContainer: {
    flex: 1,
  },
  loadingDetailContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  loadingDetailText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  sessionDetailInfo: {
    padding: spacing.lg,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sessionDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  sessionDetailLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  sessionDetailValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  adjustmentsSection: {
    flex: 1,
  },
  adjustmentsSectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  adjustmentsList: {
    flex: 1,
  },
  adjustmentsListContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  adjustmentItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  adjustmentItemLeft: {
    flex: 1,
  },
  adjustmentItemName: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  adjustmentItemNotes: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  adjustmentItemRight: {
    alignItems: 'flex-end',
  },
  adjustmentItemDiff: {
    ...typography.body2,
    fontWeight: 'bold',
  },
  adjustmentItemStock: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  noAdjustmentsContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  noAdjustmentsText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});

export default StockInventoryScreen;
