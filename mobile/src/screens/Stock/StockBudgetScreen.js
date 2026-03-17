/**
 * Ecran gestion des budgets stock par periode
 * Permet de creer des budgets par categorie et de suivre les depenses reelles
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl,
  StatusBar, Modal, ScrollView, ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Input, Button, DatePicker } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

// Categories disponibles pour les budgets
const CATEGORIES = [
  { value: 'ingredients', label: 'Ingredients' },
  { value: 'boissons', label: 'Boissons' },
  { value: 'emballages', label: 'Emballages' },
  { value: 'produits_entretien', label: 'Produits entretien' },
  { value: 'equipements', label: 'Equipements' },
  { value: 'autres', label: 'Autres' },
];

// Periodes disponibles
const PERIODS = [
  { value: 'monthly', label: 'Mensuel' },
  { value: 'quarterly', label: 'Trimestriel' },
  { value: 'yearly', label: 'Annuel' },
];

const StockBudgetScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [budgets, setBudgets] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  // Champs du formulaire - alignes avec l'API backend
  const [formCategory, setFormCategory] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formPeriod, setFormPeriod] = useState('monthly');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    loadData();
  }, []);

  /**
   * Charge les budgets et la comparaison budget vs reel depuis le backend
   */
  const loadData = async () => {
    try {
      const [budgetsRes, compRes] = await Promise.all([
        fetchFromServer('/api/stock/budgets'),
        fetchFromServer('/api/stock/budgets/vs-actual'),
      ]);

      const bData = await budgetsRes.json();
      const cData = await compRes.json();

      if (bData.success) {
        setBudgets(bData.data || []);
      }
      if (cData.success) {
        setComparison(cData.data);
      }
    } catch (error) {
      console.error('Erreur chargement budgets:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les budgets',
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

  const formatCurrency = (amount) => {
    return (amount || 0).toLocaleString() + ' ' + currency;
  };

  /**
   * Valide le formulaire avant soumission
   */
  const validateForm = () => {
    const errors = {};

    if (!formCategory) {
      errors.category = 'La categorie est requise';
    }

    if (!formAmount) {
      errors.amount = 'Le montant est requis';
    } else if (isNaN(parseFloat(formAmount)) || parseFloat(formAmount) <= 0) {
      errors.amount = 'Le montant doit etre un nombre positif';
    }

    if (!formStartDate) {
      errors.start_date = 'La date de debut est requise';
    }

    if (!formEndDate) {
      errors.end_date = 'La date de fin est requise';
    }

    if (formStartDate && formEndDate && new Date(formStartDate) >= new Date(formEndDate)) {
      errors.end_date = 'La date de fin doit etre apres la date de debut';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  /**
   * Cree un nouveau budget via POST /api/stock/budgets
   */
  const handleCreate = async () => {
    if (!validateForm()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur de validation',
        text2: 'Veuillez corriger les erreurs du formulaire',
      });
      return;
    }

    setCreating(true);
    try {
      // Payload conforme a l'API backend
      const payload = {
        category: formCategory,
        amount: parseFloat(formAmount),
        period: formPeriod,
        start_date: formStartDate,
        end_date: formEndDate,
      };

      const res = await fetchFromServer('/api/stock/budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Budget cree avec succes',
        });
        setShowCreateModal(false);
        resetForm();
        loadData();
      } else {
        throw new Error(data.error || 'Erreur lors de la creation');
      }
    } catch (error) {
      console.error('Erreur creation budget:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Echec de la creation du budget',
      });
    } finally {
      setCreating(false);
    }
  };

  /**
   * Remet le formulaire a zero
   */
  const resetForm = () => {
    setFormCategory('');
    setFormAmount('');
    setFormPeriod('monthly');
    setFormStartDate('');
    setFormEndDate('');
    setFormErrors({});
  };

  /**
   * Calcule le pourcentage d'utilisation du budget
   */
  const getUsagePercent = (budget) => {
    const allocated = budget.amount || budget.allocated_amount || 0;
    if (!allocated) return 0;
    const spent = budget.spent_amount || budget.actual || 0;
    return (spent / allocated) * 100;
  };

  /**
   * Retourne la couleur en fonction du pourcentage d'utilisation
   */
  const getUsageColor = (pct) => {
    if (pct > 100) return colors.error;
    if (pct > 80) return colors.warning;
    return colors.success;
  };

  /**
   * Retourne le label de la categorie
   */
  const getCategoryLabel = (category) => {
    const found = CATEGORIES.find(c => c.value === category);
    return found ? found.label : category;
  };

  /**
   * Retourne le label de la periode
   */
  const getPeriodLabel = (period) => {
    const found = PERIODS.find(p => p.value === period);
    return found ? found.label : period;
  };

  /**
   * Rendu d'un item budget dans la liste
   */
  const renderBudgetItem = ({ item }) => {
    const pct = getUsagePercent(item);
    const barColor = getUsageColor(pct);
    const allocated = item.amount || item.allocated_amount || 0;
    const spent = item.spent_amount || item.actual || 0;
    const period = item.period || item.period_type;
    const category = item.category || item.name;

    return (
      <Card variant="outlined" style={styles.budgetCard}>
        <View style={styles.budgetHeader}>
          <Text style={styles.budgetName}>{getCategoryLabel(category)}</Text>
          <Badge
            variant={period === 'monthly' ? 'info' : period === 'quarterly' ? 'warning' : 'secondary'}
            size="sm"
          >
            {getPeriodLabel(period)}
          </Badge>
        </View>

        {item.start_date && item.end_date && (
          <Text style={styles.dateRange}>
            Du {new Date(item.start_date).toLocaleDateString('fr-FR')} au{' '}
            {new Date(item.end_date).toLocaleDateString('fr-FR')}
          </Text>
        )}

        <View style={styles.budgetAmounts}>
          <Text style={styles.spentAmount}>{formatCurrency(spent)}</Text>
          <Text style={styles.allocatedAmount}>/ {formatCurrency(allocated)}</Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.min(pct, 100)}%`, backgroundColor: barColor },
            ]}
          />
        </View>

        <Text style={[styles.percentText, { color: barColor }]}>
          {pct.toFixed(1)}% utilise
        </Text>
      </Card>
    );
  };

  /**
   * Rendu de la section comparaison budget vs reel
   */
  const renderComparison = () => {
    if (!comparison) return null;

    const totalBudget = comparison.total_budget || 0;
    const totalSpent = comparison.total_spent || 0;
    const remaining = totalBudget - totalSpent;

    return (
      <Card style={styles.compCard}>
        <Text style={styles.compTitle}>Budget vs Reel (periode en cours)</Text>
        <View style={styles.compRow}>
          <View style={styles.compItem}>
            <Text style={styles.compLabel}>Budget</Text>
            <Text style={[styles.compValue, { color: colors.primary }]}>
              {formatCurrency(totalBudget)}
            </Text>
          </View>
          <View style={styles.compItem}>
            <Text style={styles.compLabel}>Depense</Text>
            <Text
              style={[
                styles.compValue,
                { color: totalSpent > totalBudget ? colors.error : colors.success },
              ]}
            >
              {formatCurrency(totalSpent)}
            </Text>
          </View>
          <View style={styles.compItem}>
            <Text style={styles.compLabel}>Reste</Text>
            <Text
              style={[
                styles.compValue,
                { color: remaining >= 0 ? colors.success : colors.error },
              ]}
            >
              {formatCurrency(remaining)}
            </Text>
          </View>
        </View>

        {/* Details par categorie si disponibles */}
        {comparison.by_category && comparison.by_category.length > 0 && (
          <View style={styles.categoryBreakdown}>
            <Text style={styles.breakdownTitle}>Par categorie</Text>
            {comparison.by_category.map((cat, index) => {
              const catPct = cat.budget ? (cat.spent / cat.budget) * 100 : 0;
              return (
                <View key={index} style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>
                    {getCategoryLabel(cat.category)}
                  </Text>
                  <Text
                    style={[
                      styles.breakdownValue,
                      { color: catPct > 100 ? colors.error : colors.textPrimary },
                    ]}
                  >
                    {formatCurrency(cat.spent)} / {formatCurrency(cat.budget)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Card>
    );
  };

  /**
   * Rendu du selecteur de categorie
   */
  const renderCategorySelector = () => (
    <View style={styles.selectorContainer}>
      <Text style={styles.fieldLabel}>Categorie *</Text>
      <View style={styles.categoryGrid}>
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.value}
            style={[
              styles.categoryBtn,
              formCategory === cat.value && styles.categoryBtnActive,
            ]}
            onPress={() => {
              setFormCategory(cat.value);
              setFormErrors({ ...formErrors, category: null });
            }}
          >
            <Text
              style={[
                styles.categoryText,
                formCategory === cat.value && styles.categoryTextActive,
              ]}
            >
              {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {formErrors.category && (
        <Text style={styles.errorText}>{formErrors.category}</Text>
      )}
    </View>
  );

  /**
   * Rendu du selecteur de periode
   */
  const renderPeriodSelector = () => (
    <View style={styles.selectorContainer}>
      <Text style={styles.fieldLabel}>Periode *</Text>
      <View style={styles.periodRow}>
        {PERIODS.map((p) => (
          <TouchableOpacity
            key={p.value}
            style={[
              styles.periodBtn,
              formPeriod === p.value && styles.periodBtnActive,
            ]}
            onPress={() => setFormPeriod(p.value)}
          >
            <Text
              style={[
                styles.periodText,
                formPeriod === p.value && styles.periodTextActive,
              ]}
            >
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Budgets Stock</Text>
        <View style={styles.placeholder} />
      </View>

      {/* Liste des budgets */}
      <FlatList
        data={budgets}
        keyExtractor={(item) => (item.id || Math.random()).toString()}
        renderItem={renderBudgetItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListHeaderComponent={renderComparison}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Chargement des budgets...</Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Icon name="wallet" size={48} color={colors.textMuted} />
              <Text style={styles.emptyText}>Aucun budget defini</Text>
              <Text style={styles.emptySubtext}>
                Appuyez sur + pour creer votre premier budget
              </Text>
            </View>
          )
        }
      />

      {/* Bouton flottant pour creer un budget */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowCreateModal(true)}
        activeOpacity={0.8}
      >
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>

      {/* Modal de creation de budget */}
      <Modal visible={showCreateModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => {
                setShowCreateModal(false);
                resetForm();
              }}
            >
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Nouveau budget</Text>
            <View style={styles.placeholder} />
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            {/* Selecteur de categorie */}
            {renderCategorySelector()}

            {/* Montant */}
            <Input
              label={`Montant alloue (${currency}) *`}
              value={formAmount}
              onChangeText={(text) => {
                setFormAmount(text);
                setFormErrors({ ...formErrors, amount: null });
              }}
              keyboardType="numeric"
              placeholder="Ex: 500000"
              error={formErrors.amount}
            />

            {/* Selecteur de periode */}
            {renderPeriodSelector()}

            {/* Date de debut */}
            <DatePicker
              label="Date de debut *"
              value={formStartDate}
              onChange={(date) => {
                setFormStartDate(date);
                setFormErrors({ ...formErrors, start_date: null });
              }}
              placeholder="Selectionner la date de debut"
            />
            {formErrors.start_date && (
              <Text style={styles.errorText}>{formErrors.start_date}</Text>
            )}

            {/* Date de fin */}
            <DatePicker
              label="Date de fin *"
              value={formEndDate}
              onChange={(date) => {
                setFormEndDate(date);
                setFormErrors({ ...formErrors, end_date: null });
              }}
              placeholder="Selectionner la date de fin"
              minDate={formStartDate}
            />
            {formErrors.end_date && (
              <Text style={styles.errorText}>{formErrors.end_date}</Text>
            )}

            {/* Bouton de creation */}
            <View style={styles.submitContainer}>
              <Button
                title={creating ? 'Creation en cours...' : 'Creer le budget'}
                onPress={handleCreate}
                loading={creating}
                disabled={creating}
                fullWidth
                icon="check"
              />

              <Button
                title="Annuler"
                variant="outline"
                onPress={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                style={styles.cancelButton}
                fullWidth
              />
            </View>
          </ScrollView>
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
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 80,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },

  // Carte comparaison
  compCard: {
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  compTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  compRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  compItem: {
    alignItems: 'center',
  },
  compLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  compValue: {
    ...typography.h6,
    fontWeight: 'bold',
    marginTop: 2,
  },
  categoryBreakdown: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  breakdownTitle: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  breakdownLabel: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  breakdownValue: {
    ...typography.body2,
    fontWeight: '600',
  },

  // Carte budget
  budgetCard: {
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  budgetName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  dateRange: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  budgetAmounts: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  spentAmount: {
    ...typography.h6,
    color: colors.textPrimary,
    fontWeight: 'bold',
  },
  allocatedAmount: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  progressFill: {
    height: 8,
    borderRadius: 4,
  },
  percentText: {
    ...typography.caption,
    fontWeight: '600',
    marginTop: spacing.xs,
  },

  // Etats vide et chargement
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.h6,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.body2,
    color: colors.textMuted,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },

  // FAB
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
  },

  // Modal
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  modalBody: {
    flex: 1,
    padding: spacing.lg,
  },

  // Formulaire
  selectorContainer: {
    marginBottom: spacing.lg,
  },
  fieldLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  categoryBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  categoryBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  categoryTextActive: {
    color: colors.surface,
  },
  periodRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  periodBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  periodText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  periodTextActive: {
    color: colors.surface,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
    marginTop: spacing.xs,
  },
  submitContainer: {
    marginTop: spacing.xl,
    marginBottom: spacing.xxl,
  },
  cancelButton: {
    marginTop: spacing.md,
  },
});

export default StockBudgetScreen;
