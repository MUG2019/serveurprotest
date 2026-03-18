/**
 * Ecran de gestion des depenses
 * Design moderne et épuré
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  RefreshControl,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import DateRangePickerModal from '../../components/DateRangePickerModal';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';
import { useCurrency } from '../../context/AppContext';

const ExpensesScreen = ({ navigation, currentUser }) => {
  const currency = useCurrency();
  const [expenses, setExpenses] = useState([]);
  const [filteredExpenses, setFilteredExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [formData, setFormData] = useState({
    category_id: '',
    amount: '',
    description: '',
  });
  const [filter, setFilter] = useState('today');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [appliedDateRange, setAppliedDateRange] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    applyFilter();
  }, [filter, expenses, appliedDateRange]);

  const applyFilter = () => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    let filtered = [...expenses];

    switch (filter) {
      case 'today':
        const startOfDay = new Date().setHours(0, 0, 0, 0);
        filtered = filtered.filter(e => new Date(e.created_at).getTime() >= startOfDay);
        break;
      case 'week':
        filtered = filtered.filter(e => new Date(e.created_at).getTime() >= now - 7 * dayMs);
        break;
      case 'month':
        filtered = filtered.filter(e => new Date(e.created_at).getTime() >= now - 30 * dayMs);
        break;
      case 'year':
        filtered = filtered.filter(e => new Date(e.created_at).getTime() >= now - 365 * dayMs);
        break;
      case 'custom':
        if (appliedDateRange) {
          const startDate = new Date(appliedDateRange.start);
          startDate.setHours(0, 0, 0, 0);
          const endDate = new Date(appliedDateRange.end);
          endDate.setHours(23, 59, 59, 999);
          filtered = filtered.filter(e => {
            const eTime = new Date(e.created_at).getTime();
            return eTime >= startDate.getTime() && eTime <= endDate.getTime();
          });
        }
        break;
    }

    setFilteredExpenses(filtered);
  };

  const formatDateDisplay = (date) => {
    if (!date) return '';
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const handleDateRangeApply = (startDate, endDate) => {
    setAppliedDateRange({
      start: startDate,
      end: endDate,
      startDisplay: formatDateDisplay(startDate),
      endDisplay: formatDateDisplay(endDate),
    });
    setFilter('custom');
    setShowDatePicker(false);
  };

  const getFilterLabel = () => {
    if (filter === 'custom' && appliedDateRange) {
      return `${appliedDateRange.startDisplay} - ${appliedDateRange.endDisplay}`;
    }
    return null;
  };

  const loadData = async () => {
    try {
      const [expensesRes, categoriesRes, statsRes] = await Promise.all([
        fetchFromServer(`/api/expenses?limit=100`),
        fetchFromServer(`/api/expense-categories`),
        fetchFromServer(`/api/expenses/stats`),
      ]);

      const expensesData = await expensesRes.json();
      const categoriesData = await categoriesRes.json();
      const statsData = await statsRes.json();

      if (expensesData.success) setExpenses(expensesData.data);
      if (categoriesData.success) setCategories(categoriesData.data);
      if (statsData.success) setStats(statsData.data);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les depenses',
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

  const handleAdd = () => {
    setEditingExpense(null);
    setFormData({
      category_id: categories.length > 0 ? categories[0].id.toString() : '',
      amount: '',
      description: '',
    });
    setShowModal(true);
  };

  const handleEdit = (expense) => {
    setEditingExpense(expense);
    setFormData({
      category_id: expense.category_id?.toString() || '',
      amount: expense.amount?.toString() || '',
      description: expense.description || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    const amountNum = parseFloat(formData.amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Montant invalide',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingExpense
        ? `/api/expenses/${editingExpense.id}`
        : `/api/expenses`;

      const response = await fetchFromServer(url, {
        method: editingExpense ? 'PATCH' : 'POST',
        body: JSON.stringify({
          category_id: parseInt(formData.category_id) || null,
          amount: amountNum,
          description: formData.description.trim(),
          created_by: currentUser?.id || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingExpense ? 'Depense modifiee' : 'Depense ajoutee',
        });
        setShowModal(false);
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de sauvegarder',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (expense) => {
    Alert.alert(
      'Supprimer',
      'Voulez-vous supprimer cette depense ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/expenses/${expense.id}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({ type: 'success', text1: 'Supprime' });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible de supprimer',
              });
            }
          },
        },
      ]
    );
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const getCategoryName = (categoryId) => {
    const cat = categories.find((c) => c.id === categoryId);
    return cat?.name || 'Non categorise';
  };

  const totalExpenses = filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  const renderExpense = ({ item }) => (
    <Card style={styles.expenseCard}>
      <View style={styles.expenseInfo}>
        <Badge variant="outline" size="sm">{getCategoryName(item.category_id)}</Badge>
        <Text style={styles.expenseDescription}>{item.description || 'Sans description'}</Text>
        <View style={styles.expenseDateRow}>
          <Icon name="calendar" size={12} color={colors.textMuted} />
          <Text style={styles.expenseDate}>{formatDate(item.created_at)}</Text>
        </View>
      </View>
      <View style={styles.expenseRight}>
        <Text style={styles.expenseAmount}>{formatCurrency(item.amount)}</Text>
        <View style={styles.expenseActions}>
          <TouchableOpacity style={styles.editBtn} onPress={() => handleEdit(item)}>
            <Icon name="edit" size={14} color={colors.accent} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)}>
            <Icon name="trash" size={14} color={colors.error} />
          </TouchableOpacity>
        </View>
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

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.accent} />
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="trendingDown" size={20} color={colors.error} />
          <Text style={styles.title}>Depenses</Text>
        </View>
        <Button title="Ajouter" size="sm" icon="plus" onPress={handleAdd} />
      </View>

      {/* Filtres */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {[
            { key: 'today', label: "Aujourd'hui" },
            { key: 'week', label: '7 jours' },
            { key: 'month', label: '30 jours' },
            { key: 'year', label: '1 an' },
            { key: 'all', label: 'Tout' },
          ].map(f => (
            <TouchableOpacity
              key={f.key}
              style={[
                styles.filterChip,
                filter === f.key && styles.filterChipActive
              ]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[
                styles.filterChipText,
                filter === f.key && styles.filterChipTextActive
              ]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[
              styles.filterChip,
              styles.filterChipCustom,
              filter === 'custom' && styles.filterChipActive
            ]}
            onPress={() => setShowDatePicker(true)}
          >
            <Icon
              name="calendar"
              size={14}
              color={filter === 'custom' ? colors.textWhite : colors.textPrimary}
              style={{ marginRight: spacing.xs }}
            />
            <Text style={[
              styles.filterChipText,
              filter === 'custom' && styles.filterChipTextActive
            ]}>
              {filter === 'custom' && appliedDateRange ? getFilterLabel() : 'Personnalise'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Total */}
      <Card style={styles.totalCard}>
        <View style={styles.totalIconContainer}>
          <Icon name="trendingDown" size={24} color={colors.error} />
        </View>
        <View style={styles.totalInfo}>
          <Text style={styles.totalLabel}>Total des depenses ({filteredExpenses.length})</Text>
          <Text style={styles.totalValue}>{formatCurrency(totalExpenses)}</Text>
        </View>
      </Card>

      <FlatList
        data={filteredExpenses}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderExpense}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="inbox" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune depense</Text>
            <Text style={styles.emptySubText}>Ajoutez votre premiere depense</Text>
          </View>
        }
      />

      {/* Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <ScrollView
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Card style={styles.modalContent}>
              <View style={styles.modalHeaderRow}>
                <TouchableOpacity
                  onPress={() => setShowModal(false)}
                  style={styles.modalCloseButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Icon name="x" size={24} color={colors.textSecondary} />
                </TouchableOpacity>
                <View style={{ flex: 1 }} />
              </View>
              <View style={styles.modalHeader}>
                <Icon name={editingExpense ? 'edit' : 'plus'} size={24} color={colors.accent} />
                <Text style={styles.modalTitle}>
                  {editingExpense ? 'Modifier la depense' : 'Nouvelle depense'}
                </Text>
              </View>

              <Text style={styles.label}>Categorie</Text>
              <View style={styles.categorySelector}>
                {categories.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.categoryChip,
                      formData.category_id === cat.id.toString() && styles.categoryChipActive,
                    ]}
                    onPress={() => setFormData({ ...formData, category_id: cat.id.toString() })}
                  >
                    <Icon
                      name="folder"
                      size={12}
                      color={formData.category_id === cat.id.toString() ? colors.textWhite : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.categoryChipText,
                        formData.category_id === cat.id.toString() && styles.categoryChipTextActive,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Input
                label={`Montant (${currency}) *`}
                value={formData.amount}
                onChangeText={(text) => setFormData({ ...formData, amount: text })}
                placeholder="0"
                keyboardType="numeric"
                leftIcon="dollarSign"
              />

              <Input
                label="Description"
                value={formData.description}
                onChangeText={(text) => setFormData({ ...formData, description: text })}
                placeholder="Description de la depense..."
                multiline
                numberOfLines={3}
                leftIcon="fileText"
              />

              <View style={styles.modalButtons}>
                <Button
                  title="Annuler"
                  variant="outline"
                  onPress={() => setShowModal(false)}
                  style={styles.cancelButton}
                />
                <Button
                  title={saving ? 'Enregistrement...' : 'Enregistrer'}
                  onPress={handleSave}
                  loading={saving}
                  disabled={saving}
                  icon="check"
                  style={styles.saveButton}
                />
              </View>
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal selection de date personnalisee */}
      <DateRangePickerModal
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        onApply={handleDateRangeApply}
        initialStartDate={appliedDateRange?.start || new Date()}
        initialEndDate={appliedDateRange?.end || new Date()}
      />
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
    gap: spacing.md,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  backText: {
    ...typography.body2,
    color: colors.accent,
    fontWeight: '600',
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
  totalCard: {
    margin: isSmallScreen ? spacing.sm : spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.errorBg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  totalIconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.round,
    backgroundColor: colors.error + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  totalInfo: {
    flex: 1,
  },
  totalLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  totalValue: {
    ...typography.h4,
    color: colors.error,
    fontWeight: '700',
  },
  listContent: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
    paddingTop: spacing.sm,
  },
  expenseCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  expenseInfo: {
    flex: 1,
    gap: spacing.xs,
  },
  expenseDescription: {
    ...typography.body2,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  expenseDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  expenseDate: {
    ...typography.caption,
    color: colors.textMuted,
  },
  expenseRight: {
    alignItems: 'flex-end',
    marginLeft: spacing.md,
  },
  expenseAmount: {
    ...typography.h5,
    color: colors.error,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  expenseActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.round,
    backgroundColor: colors.errorBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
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
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    paddingTop: spacing.xxxl,
  },
  modalContent: {
    padding: spacing.lg,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  categorySelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  categoryChipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  categoryChipTextActive: {
    color: colors.textWhite,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelButton: {
    flex: 1,
  },
  saveButton: {
    flex: 1,
  },
  filterBar: {
    paddingVertical: spacing.sm,
  },
  filterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    flexDirection: 'row',
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  filterChipCustom: {
    borderStyle: 'dashed',
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.textWhite,
    fontWeight: '700',
  },
  datePickerOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  datePickerScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  datePickerContainer: {
    width: '100%',
    maxWidth: 400,
    padding: spacing.lg,
  },
  datePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  datePickerTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  datePickerButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  datePickerCancelBtn: {
    flex: 1,
  },
  datePickerApplyBtn: {
    flex: 1,
  },
});

export default ExpensesScreen;
