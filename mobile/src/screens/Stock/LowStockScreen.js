/**
 * Écran fusionné : Alertes Stock + Suggestions de Réapprovisionnement
 * 2 onglets : Alertes (stock bas/rupture) et Réappro (suggestions intelligentes)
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
  ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';
import SocketService from '../../services/SocketService';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const LowStockScreen = ({ navigation }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('alerts'); // alerts | reorder
  const [filter, setFilter] = useState('all'); // all, out_of_stock, low

  // Alertes
  const [items, setItems] = useState([]);

  // Réappro
  const [suggestions, setSuggestions] = useState([]);
  const [settingsModal, setSettingsModal] = useState(false);
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [reorderSettings, setReorderSettings] = useState({
    min_stock_level: '',
    max_stock_level: '',
    reorder_point: '',
    reorder_quantity: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadAllData();
    setupListeners();

    return () => {
      SocketService.off('stock_updated', handleStockUpdated);
    };
  }, []);

  const setupListeners = () => {
    SocketService.on('stock_updated', handleStockUpdated);
  };

  const handleStockUpdated = () => loadAllData();

  const loadAllData = async () => {
    try {
      const [lowStockRes, reorderRes] = await Promise.all([
        fetchFromServer('/api/stock/low-stock'),
        fetchFromServer('/api/stock/reorder-suggestions'),
      ]);

      const lowStockData = await lowStockRes.json();
      const reorderData = await reorderRes.json();

      if (lowStockData.success) {
        setItems(lowStockData.data || []);
      }
      if (reorderData.success) {
        setSuggestions(reorderData.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les donnees',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAllData();
  }, []);

  // === Alertes ===

  const getFilteredItems = () => {
    switch (filter) {
      case 'out_of_stock':
        return items.filter((i) => i.current_stock === 0);
      case 'low':
        return items.filter((i) => i.current_stock > 0);
      default:
        return items;
    }
  };

  const outOfStockCount = items.filter((i) => i.current_stock === 0).length;
  const lowStockCount = items.filter((i) => i.current_stock > 0).length;

  const renderAlertItem = ({ item }) => {
    const isOutOfStock = item.current_stock === 0;
    const percentRemaining =
      item.min_stock_level > 0
        ? Math.round((item.current_stock / item.min_stock_level) * 100)
        : 0;

    // Calculer la quantité suggérée pour atteindre le niveau optimal
    const suggestedQty = Math.max(
      (item.reorder_quantity || item.min_stock_level * 2 || 10) - item.current_stock,
      item.min_stock_level || 1
    );

    return (
      <TouchableOpacity
        style={styles.itemCard}
        onPress={() => navigation.navigate('StockEntry', {
          prefill: {
            ingredient_id: item.id,
            ingredient_name: item.name,
            quantity: suggestedQty,
            unit: item.unit,
            supplier: item.supplier || item.supplier_name,
          },
        })}
      >
        <View style={styles.itemHeader}>
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={styles.itemCategory}>
              {item.category || 'Non categorise'}
            </Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              isOutOfStock ? styles.statusDanger : styles.statusWarning,
            ]}
          >
            <Text style={styles.statusText}>
              {isOutOfStock ? 'RUPTURE' : 'STOCK BAS'}
            </Text>
          </View>
        </View>

        <View style={styles.stockInfoSection}>
          <View style={styles.stockRow}>
            <Text style={styles.stockLabel}>Stock actuel:</Text>
            <Text
              style={[
                styles.stockValue,
                isOutOfStock ? styles.stockDanger : styles.stockWarning,
              ]}
            >
              {item.current_stock} {item.unit}
            </Text>
          </View>
          <View style={styles.stockRow}>
            <Text style={styles.stockLabel}>Seuil minimum:</Text>
            <Text style={styles.stockValue}>
              {item.min_stock_level} {item.unit}
            </Text>
          </View>
        </View>

        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(percentRemaining, 100)}%` },
                isOutOfStock ? styles.progressDanger : styles.progressWarning,
              ]}
            />
          </View>
          <Text style={styles.progressText}>{percentRemaining}%</Text>
        </View>

        <View style={styles.actionRow}>
          <Text style={styles.actionHint}>Appuyez pour reapprovisionner</Text>
          <Text style={styles.actionArrow}>→</Text>
        </View>
      </TouchableOpacity>
    );
  };

  // === Réappro ===

  const openSettingsModal = (ingredient) => {
    setSelectedIngredient(ingredient);
    setReorderSettings({
      min_stock_level: String(ingredient.min_stock_level || ''),
      max_stock_level: String(ingredient.max_stock_level || ''),
      reorder_point: String(ingredient.reorder_point || ''),
      reorder_quantity: String(ingredient.reorder_quantity || ''),
    });
    setSettingsModal(true);
  };

  const handleSaveSettings = async () => {
    if (!selectedIngredient) return;

    setSaving(true);
    try {
      const response = await fetchFromServer(
        `/api/stock/ingredients/${selectedIngredient.id}/reorder-settings`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            min_stock_level: parseFloat(reorderSettings.min_stock_level) || 0,
            max_stock_level: parseFloat(reorderSettings.max_stock_level) || 0,
            reorder_point: parseFloat(reorderSettings.reorder_point) || 0,
            reorder_quantity: parseFloat(reorderSettings.reorder_quantity) || 0,
          }),
        }
      );

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Parametres mis a jour',
        });
        setSettingsModal(false);
        loadAllData();
      } else {
        throw new Error(data.error || 'Erreur lors de la sauvegarde');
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

  const handleCreatePurchase = (ingredient) => {
    navigation.navigate('StockEntry', {
      prefill: {
        ingredient_id: ingredient.id,
        ingredient_name: ingredient.name,
        quantity: ingredient.suggested_quantity,
        supplier: ingredient.supplier || ingredient.supplier_name,
      },
    });
  };

  const getUrgencyColor = (urgency) => {
    switch (urgency) {
      case 'critical':
        return colors.error;
      case 'urgent':
        return colors.warning;
      case 'warning':
        return colors.accent;
      default:
        return colors.success;
    }
  };

  const getUrgencyLabel = (urgency) => {
    switch (urgency) {
      case 'critical':
        return 'Critique';
      case 'urgent':
        return 'Urgent';
      case 'warning':
        return 'Attention';
      default:
        return 'Normal';
    }
  };

  const renderReorderItem = ({ item }) => {
    const urgencyColor = getUrgencyColor(item.urgency);
    const stockPercentage =
      !item.min_stock_level || item.min_stock_level === 0
        ? 100
        : Math.max(0, Math.min(100, (item.current_stock / item.min_stock_level) * 100));

    return (
      <Card style={styles.suggestionCard}>
        <View style={styles.cardHeader}>
          <View style={styles.ingredientInfo}>
            <Text style={styles.ingredientName}>{item.name}</Text>
            {item.category_name && (
              <Text style={styles.categoryName}>{item.category_name}</Text>
            )}
          </View>
          <Badge text={getUrgencyLabel(item.urgency)} color={urgencyColor} />
        </View>

        <View style={styles.reorderStockInfo}>
          <View style={styles.stockRow}>
            <Text style={styles.stockLabel}>Stock actuel</Text>
            <Text style={[styles.reorderStockValue, { color: urgencyColor }]}>
              {item.current_stock} {item.unit}
            </Text>
          </View>

          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${stockPercentage}%`,
                  backgroundColor: urgencyColor,
                },
              ]}
            />
          </View>

          <View style={styles.stockLevels}>
            <View style={styles.levelItem}>
              <Text style={styles.levelLabel}>Min</Text>
              <Text style={styles.levelValue}>{item.min_stock_level || 0}</Text>
            </View>
            {item.reorder_point > 0 && (
              <View style={styles.levelItem}>
                <Text style={styles.levelLabel}>Reappro</Text>
                <Text style={styles.levelValue}>{item.reorder_point}</Text>
              </View>
            )}
            {item.max_stock_level > 0 && (
              <View style={styles.levelItem}>
                <Text style={styles.levelLabel}>Max</Text>
                <Text style={styles.levelValue}>{item.max_stock_level}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.suggestionInfo}>
          <View style={styles.suggestionRow}>
            <Icon name="shopping-cart" size={16} color={colors.accent} />
            <Text style={styles.suggestionText}>
              Quantite suggeree:{' '}
              <Text style={styles.suggestionValue}>
                {item.suggested_quantity} {item.unit}
              </Text>
            </Text>
          </View>

          {item.supplier_name && (
            <View style={styles.suggestionRow}>
              <Icon name="truck" size={16} color={colors.textSecondary} />
              <Text style={styles.suggestionText}>
                Fournisseur: {item.supplier_name}
                {item.lead_time_days && ` (${item.lead_time_days}j)`}
              </Text>
            </View>
          )}

          {item.cost_per_unit > 0 && (
            <View style={styles.suggestionRow}>
              <Icon name="tag" size={16} color={colors.textSecondary} />
              <Text style={styles.suggestionText}>
                Cout estime:{' '}
                {((item.suggested_quantity || 0) * item.cost_per_unit).toLocaleString()}{' '}
                {currency}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.cardActions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.settingsButton]}
            onPress={() => openSettingsModal(item)}
          >
            <Icon name="settings" size={16} color={colors.textSecondary} />
            <Text style={styles.actionButtonText}>Parametres</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.orderButton]}
            onPress={() => handleCreatePurchase(item)}
          >
            <Icon name="plus" size={16} color={colors.surface} />
            <Text style={[styles.actionButtonText, { color: colors.surface }]}>
              Commander
            </Text>
          </TouchableOpacity>
        </View>
      </Card>
    );
  };

  const criticalCount = suggestions.filter((s) => s.urgency === 'critical').length;
  const urgentCount = suggestions.filter((s) => s.urgency === 'urgent').length;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="alertTriangle" size={isSmallScreen ? 18 : 22} color={colors.error} />
          <Text style={styles.title}>Stock & Reappro</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Onglets */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'alerts' && styles.tabActive]}
          onPress={() => setActiveTab('alerts')}
        >
          <Icon
            name="alertTriangle"
            size={16}
            color={activeTab === 'alerts' ? colors.primary : colors.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'alerts' && styles.tabTextActive]}>
            Alertes
          </Text>
          {items.length > 0 && (
            <View style={[styles.tabBadge, activeTab === 'alerts' && styles.tabBadgeActive]}>
              <Text style={[styles.tabBadgeText, activeTab === 'alerts' && styles.tabBadgeTextActive]}>
                {items.length}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'reorder' && styles.tabActive]}
          onPress={() => setActiveTab('reorder')}
        >
          <Icon
            name="refreshCw"
            size={16}
            color={activeTab === 'reorder' ? colors.primary : colors.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'reorder' && styles.tabTextActive]}>
            Reappro
          </Text>
          {suggestions.length > 0 && (
            <View style={[styles.tabBadge, activeTab === 'reorder' && styles.tabBadgeActive]}>
              <Text style={[styles.tabBadgeText, activeTab === 'reorder' && styles.tabBadgeTextActive]}>
                {suggestions.length}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Contenu onglet Alertes */}
      {activeTab === 'alerts' && (
        <>
          {/* Filtres alertes */}
          <View style={styles.summaryContainer}>
            <TouchableOpacity
              style={[styles.summaryCard, filter === 'all' && styles.summaryCardActive]}
              onPress={() => setFilter('all')}
            >
              <Text style={styles.summaryValue}>{items.length}</Text>
              <Text style={styles.summaryLabel}>Total</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.summaryCard,
                styles.summaryCardDanger,
                filter === 'out_of_stock' && styles.summaryCardActive,
              ]}
              onPress={() => setFilter('out_of_stock')}
            >
              <Text style={[styles.summaryValue, styles.summaryValueDanger]}>
                {outOfStockCount}
              </Text>
              <Text style={styles.summaryLabel}>Rupture</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.summaryCard,
                styles.summaryCardWarning,
                filter === 'low' && styles.summaryCardActive,
              ]}
              onPress={() => setFilter('low')}
            >
              <Text style={[styles.summaryValue, styles.summaryValueWarning]}>
                {lowStockCount}
              </Text>
              <Text style={styles.summaryLabel}>Bas</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={getFilteredItems()}
            keyExtractor={(item) => item.id}
            renderItem={renderAlertItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Icon name="checkCircle" size={48} color={colors.success} />
                <Text style={styles.emptyText}>Aucune alerte</Text>
                <Text style={styles.emptySubtext}>
                  Tous les stocks sont a un niveau acceptable
                </Text>
              </View>
            }
          />
        </>
      )}

      {/* Contenu onglet Reappro */}
      {activeTab === 'reorder' && (
        <>
          {/* Badges urgence */}
          {(criticalCount > 0 || urgentCount > 0) && (
            <View style={styles.urgencyContainer}>
              {criticalCount > 0 && (
                <View style={[styles.urgencyBadge, { backgroundColor: colors.error + '20' }]}>
                  <Icon name="alertCircle" size={16} color={colors.error} />
                  <Text style={[styles.urgencyText, { color: colors.error }]}>
                    {criticalCount} critique(s)
                  </Text>
                </View>
              )}
              {urgentCount > 0 && (
                <View style={[styles.urgencyBadge, { backgroundColor: colors.warning + '20' }]}>
                  <Icon name="alertTriangle" size={16} color={colors.warning} />
                  <Text style={[styles.urgencyText, { color: colors.warning }]}>
                    {urgentCount} urgent(s)
                  </Text>
                </View>
              )}
            </View>
          )}

          <FlatList
            data={suggestions}
            renderItem={renderReorderItem}
            keyExtractor={(item) => item.id}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Icon name="checkCircle" size={48} color={colors.success} />
                <Text style={styles.emptyText}>Tout est en ordre!</Text>
                <Text style={styles.emptySubtext}>
                  Aucun reapprovisionnement necessaire pour le moment
                </Text>
              </View>
            }
          />
        </>
      )}

      {/* Modal parametres reappro */}
      <Modal
        visible={settingsModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setSettingsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Parametres reappro</Text>
              <TouchableOpacity onPress={() => setSettingsModal(false)}>
                <Icon name="x" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {selectedIngredient && (
              <Text style={styles.modalSubtitle}>{selectedIngredient.name}</Text>
            )}

            <ScrollView style={styles.modalBody}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Stock minimum</Text>
                <Text style={styles.labelHint}>Seuil d'alerte pour stock bas</Text>
                <TextInput
                  style={styles.input}
                  value={reorderSettings.min_stock_level}
                  onChangeText={(text) =>
                    setReorderSettings({ ...reorderSettings, min_stock_level: text })
                  }
                  placeholder="0"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Point de reapprovisionnement</Text>
                <Text style={styles.labelHint}>Niveau declenchant une commande</Text>
                <TextInput
                  style={styles.input}
                  value={reorderSettings.reorder_point}
                  onChangeText={(text) =>
                    setReorderSettings({ ...reorderSettings, reorder_point: text })
                  }
                  placeholder="0"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Quantite de reapprovisionnement</Text>
                <Text style={styles.labelHint}>Quantite a commander par defaut</Text>
                <TextInput
                  style={styles.input}
                  value={reorderSettings.reorder_quantity}
                  onChangeText={(text) =>
                    setReorderSettings({ ...reorderSettings, reorder_quantity: text })
                  }
                  placeholder="0"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Stock maximum</Text>
                <Text style={styles.labelHint}>Capacite maximale de stockage</Text>
                <TextInput
                  style={styles.input}
                  value={reorderSettings.max_stock_level}
                  onChangeText={(text) =>
                    setReorderSettings({ ...reorderSettings, max_stock_level: text })
                  }
                  placeholder="0"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="decimal-pad"
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => setSettingsModal(false)}
                style={{ flex: 1, marginRight: spacing.sm }}
              />
              <Button
                title={saving ? 'Enregistrement...' : 'Enregistrer'}
                onPress={handleSaveSettings}
                disabled={saving}
                style={{ flex: 1 }}
              />
            </View>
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 40,
  },

  // Onglets
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.xs,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: colors.primary,
  },
  tabText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.primary,
  },
  tabBadge: {
    backgroundColor: colors.background,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 2,
  },
  tabBadgeActive: {
    backgroundColor: colors.primary + '20',
  },
  tabBadgeText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: 'bold',
    fontSize: 11,
  },
  tabBadgeTextActive: {
    color: colors.primary,
  },

  // Filtres alertes
  summaryContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  summaryCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryCardActive: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  summaryCardDanger: {
    backgroundColor: colors.errorBg,
    borderColor: colors.error,
  },
  summaryCardWarning: {
    backgroundColor: colors.warningBg || '#FFF3E0',
    borderColor: colors.warning,
  },
  summaryValue: {
    ...typography.h4,
    color: colors.textPrimary,
    fontWeight: 'bold',
  },
  summaryValueDanger: {
    color: colors.error,
  },
  summaryValueWarning: {
    color: colors.warning,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },

  // Badges urgence reappro
  urgencyContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
  },
  urgencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
  },
  urgencyText: {
    ...typography.caption,
    fontWeight: '600',
    marginLeft: spacing.xs,
  },

  // Liste
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },

  // Items alerte
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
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
  statusBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  statusDanger: {
    backgroundColor: colors.error,
  },
  statusWarning: {
    backgroundColor: colors.warning,
  },
  statusText: {
    ...typography.caption,
    color: colors.textWhite,
    fontWeight: 'bold',
  },
  stockInfoSection: {
    marginBottom: spacing.md,
  },
  stockRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  stockLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  stockValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  stockDanger: {
    color: colors.error,
  },
  stockWarning: {
    color: colors.warning,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: colors.background,
    borderRadius: 4,
    marginRight: spacing.sm,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressDanger: {
    backgroundColor: colors.error,
  },
  progressWarning: {
    backgroundColor: colors.warning,
  },
  progressText: {
    ...typography.caption,
    color: colors.textSecondary,
    width: 40,
    textAlign: 'right',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionHint: {
    ...typography.caption,
    color: colors.primary,
  },
  actionArrow: {
    ...typography.body1,
    color: colors.primary,
  },

  // Items reappro
  suggestionCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  categoryName: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  reorderStockInfo: {
    marginBottom: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  reorderStockValue: {
    ...typography.h6,
    fontWeight: 'bold',
  },
  stockLevels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  levelItem: {
    alignItems: 'center',
  },
  levelLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  levelValue: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  suggestionInfo: {
    marginBottom: spacing.md,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  suggestionText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },
  suggestionValue: {
    color: colors.accent,
    fontWeight: '600',
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  settingsButton: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  orderButton: {
    backgroundColor: colors.accent,
  },
  actionButtonText: {
    ...typography.caption,
    fontWeight: '600',
    marginLeft: spacing.xs,
    color: colors.textSecondary,
  },

  // Empty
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
    textAlign: 'center',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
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
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  modalSubtitle: {
    ...typography.body2,
    color: colors.accent,
    fontWeight: '600',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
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
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: 2,
  },
  labelHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    ...typography.body2,
    color: colors.textPrimary,
  },
});

export default LowStockScreen;
