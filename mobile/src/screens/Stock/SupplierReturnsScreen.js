/**
 * Ecran gestion des retours fournisseurs
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl,
  StatusBar, Alert, Modal, ScrollView, TextInput,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const REASONS = [
  { key: 'defective', label: 'Defectueux' },
  { key: 'expired', label: 'Expire' },
  { key: 'wrong_item', label: 'Mauvais article' },
  { key: 'overstock', label: 'Surstock' },
  { key: 'other', label: 'Autre' },
];

const SupplierReturnsScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [returns, setReturns] = useState([]);
  const [filter, setFilter] = useState('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedReturn, setSelectedReturn] = useState(null);

  const [suppliers, setSuppliers] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [formSupplierId, setFormSupplierId] = useState('');
  const [formReason, setFormReason] = useState('defective');
  const [formNotes, setFormNotes] = useState('');
  const [formItems, setFormItems] = useState([]);
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => { loadData(); }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?status=${filter}` : '';
      const res = await fetchFromServer(`/api/stock/supplier-returns${params}`);
      const data = await res.json();
      if (data.success) setReturns(data.data || []);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les retours' });
    } finally { setLoading(false); setRefreshing(false); }
  };

  const loadFormData = async () => {
    try {
      const [suppRes, ingRes] = await Promise.all([
        fetchFromServer('/api/stock/suppliers'),
        fetchFromServer('/api/stock/ingredients'),
      ]);
      const suppData = await suppRes.json();
      const ingData = await ingRes.json();
      if (suppData.success) setSuppliers(suppData.data || []);
      if (ingData.success) setIngredients(ingData.data || []);
    } catch (error) { /* ignore */ }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); loadData(); }, [filter]);
  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;
  const formatDate = (ts) => {
    if (!ts) return '-';
    return new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const getStatusBadge = (status) => {
    const map = {
      draft: { variant: 'secondary', label: 'Brouillon' },
      submitted: { variant: 'info', label: 'Soumis' },
      approved: { variant: 'warning', label: 'Approuve' },
      shipped: { variant: 'info', label: 'Expedie' },
      credit_received: { variant: 'success', label: 'Credit recu' },
      cancelled: { variant: 'error', label: 'Annule' },
    };
    const s = map[status] || { variant: 'secondary', label: status };
    return <Badge variant={s.variant} size="sm">{s.label}</Badge>;
  };

  const getReasonLabel = (reason) => REASONS.find(r => r.key === reason)?.label || reason;

  const getNextStatuses = (current) => {
    const t = {
      draft: ['submitted', 'cancelled'],
      submitted: ['approved', 'cancelled'],
      approved: ['shipped', 'cancelled'],
      shipped: ['credit_received'],
    };
    return t[current] || [];
  };

  const statusLabels = {
    submitted: 'Soumettre', approved: 'Approuver', shipped: 'Marquer expedie',
    credit_received: 'Credit recu', cancelled: 'Annuler',
  };

  const handleStatusChange = async (ret, newStatus) => {
    try {
      const response = await fetchFromServer(`/api/stock/supplier-returns/${ret.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Statut mis a jour' });
        setShowActionsModal(false);
        loadData();
      } else throw new Error(data.error);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec' });
    }
  };

  const handleCreate = async () => {
    if (!formSupplierId) { Toast.show({ type: 'error', text1: 'Erreur', text2: 'Selectionnez un fournisseur' }); return; }
    if (formItems.length === 0) { Toast.show({ type: 'error', text1: 'Erreur', text2: 'Ajoutez au moins un article' }); return; }
    setCreating(true);
    try {
      const response = await fetchFromServer('/api/stock/supplier-returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplier_id: formSupplierId, reason: formReason, notes: formNotes,
          items: formItems.map(i => ({
            ingredient_id: i.ingredient_id,
            quantity: parseFloat(i.quantity) || 0,
            unit_price: parseFloat(i.unit_price) || 0,
            reason: i.reason || formReason,
          })),
        }),
      });
      const data = await response.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Retour cree' });
        resetForm(); setShowCreateModal(false); loadData();
      } else throw new Error(data.error);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec' });
    } finally { setCreating(false); }
  };

  const resetForm = () => { setFormSupplierId(''); setFormReason('defective'); setFormNotes(''); setFormItems([]); };

  const addItem = (ingredient) => {
    if (formItems.find(i => i.ingredient_id === ingredient.id)) return;
    setFormItems([...formItems, {
      ingredient_id: ingredient.id, name: ingredient.name, unit: ingredient.unit,
      quantity: '', unit_price: ingredient.unit_price?.toString() || '', reason: formReason,
    }]);
    setShowIngredientPicker(false);
  };

  const updateItem = (index, field, value) => {
    const updated = [...formItems];
    updated[index] = { ...updated[index], [field]: value };
    setFormItems(updated);
  };

  const removeItem = (index) => setFormItems(formItems.filter((_, i) => i !== index));

  const renderReturnItem = ({ item }) => (
    <TouchableOpacity onPress={() => { setSelectedReturn(item); setShowActionsModal(true); }} activeOpacity={0.7}>
      <Card variant="outlined" style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardRef}>{item.reference || `RET-${item.id.substring(0, 8)}`}</Text>
            <Text style={styles.cardDate}>{formatDate(item.created_at)}</Text>
          </View>
          {getStatusBadge(item.status)}
        </View>
        <View style={styles.cardDetails}>
          <View style={styles.detailRow}>
            <Icon name="user" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>{item.supplier_name || 'Non specifie'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Icon name="alertTriangle" size={14} color={colors.warning} />
            <Text style={styles.detailText}>{getReasonLabel(item.reason)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Icon name="package" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>{item.items_count || 0} article(s)</Text>
          </View>
        </View>
        <View style={styles.cardFooter}>
          <Text style={styles.totalLabel}>Montant:</Text>
          <Text style={styles.totalAmount}>{formatCurrency(item.total_amount)}</Text>
        </View>
      </Card>
    </TouchableOpacity>
  );

  const renderFilters = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
      {['all', 'draft', 'submitted', 'approved', 'shipped', 'credit_received'].map(s => {
        const labels = { all: 'Tous', draft: 'Brouillon', submitted: 'Soumis', approved: 'Approuve', shipped: 'Expedie', credit_received: 'Credit recu' };
        return (
          <TouchableOpacity key={s} style={[styles.filterButton, filter === s && styles.filterButtonActive]} onPress={() => setFilter(s)}>
            <Text style={[styles.filterText, filter === s && styles.filterTextActive]}>{labels[s]}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  const renderActionsModal = () => {
    if (!selectedReturn) return null;
    const next = getNextStatuses(selectedReturn.status);
    return (
      <Modal visible={showActionsModal} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowActionsModal(false)}>
          <View style={styles.actionsSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{selectedReturn.reference || `RET-${selectedReturn.id.substring(0, 8)}`}</Text>
            {next.map(ns => (
              <TouchableOpacity key={ns}
                style={[styles.actionButton, ns === 'cancelled' && styles.actionButtonDanger]}
                onPress={() => {
                  if (ns === 'cancelled') {
                    Alert.alert('Annuler', 'Voulez-vous annuler ce retour ?', [
                      { text: 'Non', style: 'cancel' },
                      { text: 'Oui', style: 'destructive', onPress: () => handleStatusChange(selectedReturn, ns) },
                    ]);
                  } else { handleStatusChange(selectedReturn, ns); }
                }}
              >
                <Text style={[styles.actionButtonText, ns === 'cancelled' && styles.actionButtonTextDanger]}>{statusLabels[ns] || ns}</Text>
              </TouchableOpacity>
            ))}
            {next.length === 0 && <Text style={styles.noActionsText}>Aucune action disponible</Text>}
            <TouchableOpacity style={styles.cancelSheetButton} onPress={() => setShowActionsModal(false)}>
              <Text style={styles.cancelSheetText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  const renderCreateModal = () => {
    const selectedSupplier = suppliers.find(s => s.id === formSupplierId);
    return (
      <Modal visible={showCreateModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => { setShowCreateModal(false); resetForm(); }}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Nouveau retour</Text>
            <TouchableOpacity onPress={handleCreate} disabled={creating}>
              <Text style={[styles.saveText, creating && { opacity: 0.5 }]}>{creating ? '...' : 'Creer'}</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 40 }}>
            <Text style={styles.fieldLabel}>Fournisseur *</Text>
            <TouchableOpacity style={styles.pickerButton} onPress={() => setShowSupplierPicker(true)}>
              <Text style={selectedSupplier ? styles.pickerValue : styles.pickerPlaceholder}>
                {selectedSupplier ? selectedSupplier.name : 'Selectionnez un fournisseur'}
              </Text>
              <Icon name="chevronDown" size={16} color={colors.textSecondary} />
            </TouchableOpacity>

            <Text style={styles.fieldLabel}>Motif</Text>
            <View style={styles.reasonRow}>
              {REASONS.map(r => (
                <TouchableOpacity key={r.key}
                  style={[styles.reasonButton, formReason === r.key && styles.reasonButtonActive]}
                  onPress={() => setFormReason(r.key)}
                >
                  <Text style={[styles.reasonText, formReason === r.key && styles.reasonTextActive]}>{r.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Notes</Text>
            <TextInput style={[styles.textInput, { height: 80, textAlignVertical: 'top' }]}
              value={formNotes} onChangeText={setFormNotes} placeholder="Notes..." placeholderTextColor={colors.textMuted} multiline
            />

            <View style={styles.itemsHeader}>
              <Text style={styles.fieldLabel}>Articles *</Text>
              <TouchableOpacity style={styles.addItemButton} onPress={() => setShowIngredientPicker(true)}>
                <Icon name="add" size={16} color={colors.primary} />
                <Text style={styles.addItemText}>Ajouter</Text>
              </TouchableOpacity>
            </View>

            {formItems.length === 0 && <Text style={styles.noItemsText}>Aucun article</Text>}
            {formItems.map((item, index) => (
              <Card key={index} variant="outlined" style={styles.formItemCard}>
                <View style={styles.formItemHeader}>
                  <Text style={styles.formItemName}>{item.name}</Text>
                  <TouchableOpacity onPress={() => removeItem(index)}>
                    <Icon name="close" size={16} color={colors.error} />
                  </TouchableOpacity>
                </View>
                <View style={styles.formItemInputs}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Qte ({item.unit})</Text>
                    <TextInput style={styles.smallInput} value={item.quantity}
                      onChangeText={(v) => updateItem(index, 'quantity', v)} keyboardType="numeric" placeholder="0" placeholderTextColor={colors.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Prix ({currency})</Text>
                    <TextInput style={styles.smallInput} value={item.unit_price}
                      onChangeText={(v) => updateItem(index, 'unit_price', v)} keyboardType="numeric" placeholder="0" placeholderTextColor={colors.textMuted}
                    />
                  </View>
                </View>
              </Card>
            ))}
          </ScrollView>

          <Modal visible={showSupplierPicker} transparent animationType="slide">
            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowSupplierPicker(false)}>
              <View style={styles.pickerSheet}>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>Choisir un fournisseur</Text>
                <FlatList data={suppliers} keyExtractor={i => i.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity style={styles.pickerItem} onPress={() => { setFormSupplierId(item.id); setShowSupplierPicker(false); }}>
                      <Text style={styles.pickerItemText}>{item.name}</Text>
                      {item.id === formSupplierId && <Icon name="check" size={18} color={colors.success} />}
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={<Text style={styles.noItemsText}>Aucun fournisseur</Text>}
                />
              </View>
            </TouchableOpacity>
          </Modal>

          <Modal visible={showIngredientPicker} transparent animationType="slide">
            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowIngredientPicker(false)}>
              <View style={styles.pickerSheet}>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>Ajouter un article</Text>
                <FlatList data={ingredients.filter(ig => !formItems.find(fi => fi.ingredient_id === ig.id))}
                  keyExtractor={i => i.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity style={styles.pickerItem} onPress={() => addItem(item)}>
                      <View>
                        <Text style={styles.pickerItemText}>{item.name}</Text>
                        <Text style={styles.pickerItemSub}>{item.unit} - {formatCurrency(item.unit_price)}</Text>
                      </View>
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={<Text style={styles.noItemsText}>Aucun ingredient</Text>}
                />
              </View>
            </TouchableOpacity>
          </Modal>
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
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="refresh" size={isSmallScreen ? 20 : 24} color={colors.warning} />
          <Text style={styles.title}>Retours Fournisseurs</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {renderFilters()}

      <FlatList data={returns} keyExtractor={i => i.id} renderItem={renderReturnItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="refresh" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun retour</Text>
            <Text style={styles.emptySubtext}>Les retours fournisseurs apparaitront ici</Text>
          </View>
        }
      />

      <TouchableOpacity style={styles.fab} onPress={() => { loadFormData(); setShowCreateModal(true); }} activeOpacity={0.8}>
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>

      {renderActionsModal()}
      {renderCreateModal()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  loadingText: { ...typography.body1, color: colors.textSecondary, marginTop: spacing.md },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, ...shadows.sm,
  },
  backButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm },
  backButtonText: { ...typography.body1, color: colors.primary, marginLeft: spacing.xs },
  titleContainer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  filterScroll: { maxHeight: 50 },
  filterContainer: { paddingHorizontal: spacing.md, paddingVertical: spacing.md, gap: spacing.sm },
  filterButton: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  filterButtonActive: { backgroundColor: colors.warning, borderColor: colors.warning },
  filterText: { ...typography.body2, color: colors.textSecondary, fontWeight: '600' },
  filterTextActive: { color: colors.surface },
  listContent: { padding: spacing.md, paddingBottom: 100 },
  card: { marginBottom: spacing.md, padding: spacing.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  cardRef: { ...typography.body1, color: colors.textPrimary, fontWeight: '700' },
  cardDate: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  cardDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  detailText: { ...typography.caption, color: colors.textSecondary },
  cardFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border,
  },
  totalLabel: { ...typography.body2, color: colors.textSecondary },
  totalAmount: { ...typography.body1, color: colors.warning, fontWeight: 'bold' },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textPrimary, marginTop: spacing.md },
  emptySubtext: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  fab: {
    position: 'absolute', bottom: spacing.xl, right: spacing.xl,
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.warning,
    justifyContent: 'center', alignItems: 'center', ...shadows.lg,
  },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  actionsSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg, paddingBottom: spacing.xxl,
  },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.md },
  sheetTitle: { ...typography.h6, color: colors.textPrimary, textAlign: 'center', marginBottom: spacing.md },
  actionButton: {
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md, backgroundColor: colors.primaryBg, marginTop: spacing.sm,
  },
  actionButtonDanger: { backgroundColor: colors.errorBg },
  actionButtonText: { ...typography.body1, color: colors.primary, textAlign: 'center', fontWeight: '600' },
  actionButtonTextDanger: { color: colors.error },
  noActionsText: { ...typography.body2, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
  cancelSheetButton: { marginTop: spacing.lg, paddingVertical: spacing.md, alignItems: 'center' },
  cancelSheetText: { ...typography.body1, color: colors.textSecondary },
  modalContainer: { flex: 1, backgroundColor: colors.background },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  modalTitle: { ...typography.h6, color: colors.textPrimary },
  saveText: { ...typography.body1, color: colors.primary, fontWeight: '700' },
  modalBody: { flex: 1, padding: spacing.lg },
  fieldLabel: { ...typography.body2, color: colors.textPrimary, fontWeight: '600', marginTop: spacing.md, marginBottom: spacing.xs },
  pickerButton: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  pickerValue: { ...typography.body1, color: colors.textPrimary },
  pickerPlaceholder: { ...typography.body1, color: colors.textMuted },
  reasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  reasonButton: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  reasonButtonActive: { backgroundColor: colors.warning, borderColor: colors.warning },
  reasonText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  reasonTextActive: { color: colors.surface },
  textInput: {
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    ...typography.body1, color: colors.textPrimary,
  },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md },
  addItemButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm },
  addItemText: { ...typography.body2, color: colors.primary, fontWeight: '600' },
  noItemsText: { ...typography.body2, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
  formItemCard: { padding: spacing.sm, marginTop: spacing.sm },
  formItemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  formItemName: { ...typography.body2, color: colors.textPrimary, fontWeight: '600' },
  formItemInputs: { flexDirection: 'row', gap: spacing.sm },
  inputLabel: { ...typography.caption, color: colors.textSecondary, marginBottom: 2 },
  smallInput: {
    padding: spacing.sm, borderRadius: borderRadius.sm,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    ...typography.body2, color: colors.textPrimary,
  },
  pickerSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg, maxHeight: '60%',
  },
  pickerItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  pickerItemText: { ...typography.body1, color: colors.textPrimary },
  pickerItemSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
});

export default SupplierReturnsScreen;
