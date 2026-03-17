/**
 * Ecran controle qualite a la reception
 * Liste des controles, creation avec formulaire complet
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
  TextInput,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const STATUSES = [
  { key: 'all', label: 'Tous' },
  { key: 'pending', label: 'En attente' },
  { key: 'passed', label: 'Conforme' },
  { key: 'failed', label: 'Non conforme' },
  { key: 'partial', label: 'Partiel' },
];

const VISUAL_OPTIONS = ['ok', 'damaged', 'discolored', 'other'];
const PACKAGING_OPTIONS = ['ok', 'damaged', 'open', 'other'];
const EXPIRY_OPTIONS = ['ok', 'near_expiry', 'expired'];

const VISUAL_LABELS = { ok: 'OK', damaged: 'Endommage', discolored: 'Decolore', other: 'Autre' };
const PACKAGING_LABELS = { ok: 'OK', damaged: 'Endommage', open: 'Ouvert', other: 'Autre' };
const EXPIRY_LABELS = { ok: 'OK', near_expiry: 'Proche expiration', expired: 'Expire' };

const QualityCheckScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checks, setChecks] = useState([]);
  const [filter, setFilter] = useState('all');
  const [showFormModal, setShowFormModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ingredients, setIngredients] = useState([]);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);

  // Form
  const [formIngredientId, setFormIngredientId] = useState('');
  const [formIngredientName, setFormIngredientName] = useState('');
  const [formTemperature, setFormTemperature] = useState('');
  const [formVisualCheck, setFormVisualCheck] = useState('ok');
  const [formPackagingCheck, setFormPackagingCheck] = useState('ok');
  const [formExpiryCheck, setFormExpiryCheck] = useState('ok');
  const [formOrderedQty, setFormOrderedQty] = useState('');
  const [formReceivedQty, setFormReceivedQty] = useState('');
  const [formAcceptedQty, setFormAcceptedQty] = useState('');
  const [formRejectedQty, setFormRejectedQty] = useState('');
  const [formRejectionReason, setFormRejectionReason] = useState('');
  const [formNotes, setFormNotes] = useState('');

  useEffect(() => {
    loadData();
  }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?status=${filter}` : '';
      const res = await fetchFromServer(`/api/stock/quality-checks${params}`);
      const data = await res.json();
      if (data.success) setChecks(data.data || []);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les controles' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadIngredients = async () => {
    try {
      const res = await fetchFromServer('/api/stock/ingredients');
      const data = await res.json();
      if (data.success) setIngredients(data.data || []);
    } catch (error) {
      console.error('Erreur chargement ingredients:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [filter]);

  const resetForm = () => {
    setFormIngredientId('');
    setFormIngredientName('');
    setFormTemperature('');
    setFormVisualCheck('ok');
    setFormPackagingCheck('ok');
    setFormExpiryCheck('ok');
    setFormOrderedQty('');
    setFormReceivedQty('');
    setFormAcceptedQty('');
    setFormRejectedQty('');
    setFormRejectionReason('');
    setFormNotes('');
  };

  const openCreateModal = () => {
    resetForm();
    loadIngredients();
    setShowFormModal(true);
  };

  const handleSave = async () => {
    if (!formIngredientId) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Selectionnez un ingredient' });
      return;
    }

    setSaving(true);
    try {
      const body = {
        ingredient_id: formIngredientId,
        temperature: formTemperature ? parseFloat(formTemperature) : null,
        visual_check: formVisualCheck,
        packaging_check: formPackagingCheck,
        expiry_check: formExpiryCheck,
        ordered_quantity: parseFloat(formOrderedQty) || 0,
        received_quantity: parseFloat(formReceivedQty) || 0,
        accepted_quantity: parseFloat(formAcceptedQty) || 0,
        rejected_quantity: parseFloat(formRejectedQty) || 0,
        rejection_reason: formRejectionReason || null,
        notes: formNotes || null,
      };

      const res = await fetchFromServer('/api/stock/quality-checks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Controle enregistre' });
        setShowFormModal(false);
        resetForm();
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec enregistrement' });
    } finally {
      setSaving(false);
    }
  };

  const getStatusBadge = (status) => {
    const map = {
      pending: { variant: 'warning', label: 'En attente' },
      passed: { variant: 'success', label: 'Conforme' },
      failed: { variant: 'error', label: 'Non conforme' },
      partial: { variant: 'info', label: 'Partiel' },
    };
    const s = map[status] || { variant: 'secondary', label: status };
    return <Badge variant={s.variant} size="sm">{s.label}</Badge>;
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  const renderOptionButtons = (options, labels, selected, onSelect) => (
    <View style={styles.optionsRow}>
      {options.map((opt) => (
        <TouchableOpacity
          key={opt}
          style={[
            styles.optionButton,
            selected === opt && styles.optionButtonActive,
            opt !== 'ok' && selected === opt && {
              backgroundColor: opt === 'expired' || opt === 'damaged' ? colors.error : colors.warning,
              borderColor: opt === 'expired' || opt === 'damaged' ? colors.error : colors.warning,
            },
          ]}
          onPress={() => onSelect(opt)}
        >
          <Text style={[styles.optionText, selected === opt && styles.optionTextActive]}>
            {labels[opt]}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderCheckItem = ({ item }) => (
    <Card variant="outlined" style={styles.checkCard}>
      <View style={styles.checkHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.checkName}>{item.ingredient_name || 'Ingredient'}</Text>
          <Text style={styles.checkDate}>{formatDate(item.created_at)}</Text>
        </View>
        {getStatusBadge(item.status)}
      </View>

      <View style={styles.checkDetails}>
        {item.temperature != null && (
          <View style={styles.detailRow}>
            <Icon name="thermometer" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>{item.temperature}C</Text>
          </View>
        )}
        <View style={styles.detailRow}>
          <Icon name="eye" size={14} color={colors.textSecondary} />
          <Text style={styles.detailText}>Visuel: {VISUAL_LABELS[item.visual_check] || item.visual_check}</Text>
        </View>
        <View style={styles.detailRow}>
          <Icon name="package" size={14} color={colors.textSecondary} />
          <Text style={styles.detailText}>Emballage: {PACKAGING_LABELS[item.packaging_check] || item.packaging_check}</Text>
        </View>
        <View style={styles.detailRow}>
          <Icon name="clock" size={14} color={colors.textSecondary} />
          <Text style={styles.detailText}>DLC: {EXPIRY_LABELS[item.expiry_check] || item.expiry_check}</Text>
        </View>
      </View>

      <View style={styles.qtyRow}>
        <Text style={styles.qtyText}>Cmd: {item.ordered_quantity || 0}</Text>
        <Text style={styles.qtyText}>Recu: {item.received_quantity || 0}</Text>
        <Text style={[styles.qtyText, { color: colors.success }]}>Accept: {item.accepted_quantity || 0}</Text>
        {(item.rejected_quantity || 0) > 0 && (
          <Text style={[styles.qtyText, { color: colors.error }]}>Rejete: {item.rejected_quantity}</Text>
        )}
      </View>

      {item.rejection_reason ? (
        <View style={styles.rejectionBox}>
          <Text style={styles.rejectionText}>Rejet: {item.rejection_reason}</Text>
        </View>
      ) : null}

      {item.notes ? (
        <Text style={styles.notesText} numberOfLines={2}>{item.notes}</Text>
      ) : null}
    </Card>
  );

  const renderFilters = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
      {STATUSES.map((s) => (
        <TouchableOpacity
          key={s.key}
          style={[styles.filterButton, filter === s.key && styles.filterButtonActive]}
          onPress={() => setFilter(s.key)}
        >
          <Text style={[styles.filterText, filter === s.key && styles.filterTextActive]}>{s.label}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderFormModal = () => (
    <Modal visible={showFormModal} animationType="slide" statusBarTranslucent={true}>
      <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={() => { setShowFormModal(false); resetForm(); }}>
            <Icon name="close" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Nouveau controle</Text>
          <TouchableOpacity onPress={handleSave} disabled={saving}>
            <Text style={[styles.saveText, saving && { opacity: 0.5 }]}>
              {saving ? '...' : 'Enregistrer'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 40 }}>
          <Text style={styles.fieldLabel}>Ingredient *</Text>
          <TouchableOpacity style={styles.pickerButton} onPress={() => setShowIngredientPicker(true)}>
            <Text style={formIngredientId ? styles.pickerValue : styles.pickerPlaceholder}>
              {formIngredientName || 'Selectionnez un ingredient'}
            </Text>
            <Icon name="chevronDown" size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          <Text style={styles.fieldLabel}>Temperature (C)</Text>
          <TextInput
            style={styles.textInput}
            value={formTemperature}
            onChangeText={setFormTemperature}
            placeholder="Ex: 4.5"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
          />

          <Text style={styles.fieldLabel}>Controle visuel</Text>
          {renderOptionButtons(VISUAL_OPTIONS, VISUAL_LABELS, formVisualCheck, setFormVisualCheck)}

          <Text style={styles.fieldLabel}>Controle emballage</Text>
          {renderOptionButtons(PACKAGING_OPTIONS, PACKAGING_LABELS, formPackagingCheck, setFormPackagingCheck)}

          <Text style={styles.fieldLabel}>Controle DLC</Text>
          {renderOptionButtons(EXPIRY_OPTIONS, EXPIRY_LABELS, formExpiryCheck, setFormExpiryCheck)}

          <View style={styles.rowInputs}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Qte commandee</Text>
              <TextInput
                style={styles.textInput}
                value={formOrderedQty}
                onChangeText={setFormOrderedQty}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Qte recue</Text>
              <TextInput
                style={styles.textInput}
                value={formReceivedQty}
                onChangeText={setFormReceivedQty}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
              />
            </View>
          </View>

          <View style={styles.rowInputs}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Qte acceptee</Text>
              <TextInput
                style={styles.textInput}
                value={formAcceptedQty}
                onChangeText={setFormAcceptedQty}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Qte rejetee</Text>
              <TextInput
                style={styles.textInput}
                value={formRejectedQty}
                onChangeText={setFormRejectedQty}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
              />
            </View>
          </View>

          <Text style={styles.fieldLabel}>Raison du rejet</Text>
          <TextInput
            style={styles.textInput}
            value={formRejectionReason}
            onChangeText={setFormRejectionReason}
            placeholder="Si applicable..."
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.fieldLabel}>Notes</Text>
          <TextInput
            style={[styles.textInput, { height: 80, textAlignVertical: 'top' }]}
            value={formNotes}
            onChangeText={setFormNotes}
            placeholder="Observations..."
            placeholderTextColor={colors.textMuted}
            multiline
          />
        </ScrollView>

        {/* Ingredient picker */}
        <Modal visible={showIngredientPicker} transparent animationType="slide">
          <TouchableOpacity style={styles.overlayBg} activeOpacity={1} onPress={() => setShowIngredientPicker(false)}>
            <View style={styles.pickerSheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>Choisir un ingredient</Text>
              <FlatList
                data={ingredients}
                keyExtractor={(i) => i.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.pickerItem}
                    onPress={() => {
                      setFormIngredientId(item.id);
                      setFormIngredientName(item.name);
                      setShowIngredientPicker(false);
                    }}
                  >
                    <Text style={styles.pickerItemText}>{item.name}</Text>
                    {item.id === formIngredientId && <Icon name="check" size={18} color={colors.success} />}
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
          <Icon name="check" size={24} color={colors.primary} />
          <Text style={styles.title}>Controle Qualite</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {renderFilters()}

      <FlatList
        data={checks}
        keyExtractor={(item) => item.id}
        renderItem={renderCheckItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="check" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun controle</Text>
            <Text style={styles.emptySubtext}>Enregistrez un controle qualite</Text>
          </View>
        }
      />

      <TouchableOpacity style={styles.fab} onPress={openCreateModal} activeOpacity={0.8}>
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>

      {renderFormModal()}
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
  filterContainer: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  filterButton: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  filterButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { ...typography.body2, color: colors.textSecondary, fontWeight: '600' },
  filterTextActive: { color: colors.surface },
  listContent: { padding: spacing.md, paddingBottom: 100 },
  checkCard: { marginBottom: spacing.md, padding: spacing.md },
  checkHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  checkName: { ...typography.body1, color: colors.textPrimary, fontWeight: '700' },
  checkDate: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  checkDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  detailText: { ...typography.caption, color: colors.textSecondary },
  qtyRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md,
    paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border,
  },
  qtyText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  rejectionBox: {
    backgroundColor: colors.error + '10', padding: spacing.sm,
    borderRadius: borderRadius.sm, marginTop: spacing.sm,
  },
  rejectionText: { ...typography.caption, color: colors.error },
  notesText: { ...typography.caption, color: colors.textSecondary, fontStyle: 'italic', marginTop: spacing.xs },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textPrimary, marginTop: spacing.md },
  emptySubtext: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  fab: {
    position: 'absolute', bottom: spacing.xl, right: spacing.xl,
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center', ...shadows.lg,
  },
  // Modal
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
  textInput: {
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    ...typography.body1, color: colors.textPrimary,
  },
  rowInputs: { flexDirection: 'row', gap: spacing.sm },
  optionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  optionButton: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  optionTextActive: { color: colors.surface },
  pickerButton: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  pickerValue: { ...typography.body1, color: colors.textPrimary },
  pickerPlaceholder: { ...typography.body1, color: colors.textMuted },
  noItemsText: { ...typography.body2, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
  overlayBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  pickerSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg, maxHeight: '60%',
  },
  sheetHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', marginBottom: spacing.md,
  },
  sheetTitle: { ...typography.h6, color: colors.textPrimary, textAlign: 'center', marginBottom: spacing.md },
  pickerItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  pickerItemText: { ...typography.body1, color: colors.textPrimary },
});

export default QualityCheckScreen;
