/**
 * Ecran de gestion des unites de conditionnement
 * Permet de definir les conversions entre unite d'achat et unite de consommation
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
  Alert,
  Modal,
  ScrollView,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useFormatPrice } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const PackagingUnitsScreen = ({ navigation }) => {
  const formatPrice = useFormatPrice();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [packagingUnits, setPackagingUnits] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);

  // Form state
  const [formIngredientId, setFormIngredientId] = useState('');
  const [formIngredientName, setFormIngredientName] = useState('');
  const [formPurchaseUnit, setFormPurchaseUnit] = useState('');
  const [formPurchaseUnitLabel, setFormPurchaseUnitLabel] = useState('');
  const [formConsumptionUnit, setFormConsumptionUnit] = useState('');
  const [formConsumptionUnitLabel, setFormConsumptionUnitLabel] = useState('');
  const [formUnitsPerPackage, setFormUnitsPerPackage] = useState('');
  const [formCostPerPackage, setFormCostPerPackage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [unitsRes, ingredientsRes] = await Promise.all([
        fetchFromServer('/api/stock/packaging-units'),
        fetchFromServer('/api/stock/ingredients'),
      ]);
      const unitsData = await unitsRes.json();
      const ingredientsData = await ingredientsRes.json();
      if (unitsData.success) setPackagingUnits(unitsData.data || []);
      if (ingredientsData.success) setIngredients(ingredientsData.data || []);
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({ type: 'error', text1: 'Erreur de chargement' });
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
    setSelectedUnit(null);
    setFormIngredientId('');
    setFormIngredientName('');
    setFormPurchaseUnit('');
    setFormPurchaseUnitLabel('');
    setFormConsumptionUnit('');
    setFormConsumptionUnitLabel('');
    setFormUnitsPerPackage('');
    setFormCostPerPackage('');
    setShowModal(true);
  };

  const openEditModal = (unit) => {
    setSelectedUnit(unit);
    setFormIngredientId(unit.ingredient_id);
    setFormIngredientName(unit.ingredient_name);
    setFormPurchaseUnit(unit.purchase_unit);
    setFormPurchaseUnitLabel(unit.purchase_unit_label || '');
    setFormConsumptionUnit(unit.consumption_unit);
    setFormConsumptionUnitLabel(unit.consumption_unit_label || '');
    setFormUnitsPerPackage(String(unit.units_per_package));
    setFormCostPerPackage(String(unit.cost_per_package || 0));
    setShowModal(true);
  };

  const selectIngredient = (ingredient) => {
    setFormIngredientId(ingredient.id);
    setFormIngredientName(ingredient.name);
    setFormConsumptionUnit(ingredient.unit);
    setShowIngredientPicker(false);
  };

  const calculateCostPerUnit = () => {
    const units = parseFloat(formUnitsPerPackage) || 0;
    const cost = parseFloat(formCostPerPackage) || 0;
    return units > 0 ? cost / units : 0;
  };

  const saveUnit = async () => {
    if (!formIngredientId) {
      Toast.show({ type: 'error', text1: 'Sélectionnez un ingrédient' });
      return;
    }
    if (!formPurchaseUnit || !formConsumptionUnit) {
      Toast.show({ type: 'error', text1: 'Unités requises' });
      return;
    }
    if (!formUnitsPerPackage || parseFloat(formUnitsPerPackage) <= 0) {
      Toast.show({ type: 'error', text1: 'Nombre d\'unités invalide' });
      return;
    }

    setSaving(true);
    try {
      const body = {
        ingredient_id: formIngredientId,
        purchase_unit: formPurchaseUnit,
        purchase_unit_label: formPurchaseUnitLabel || null,
        consumption_unit: formConsumptionUnit,
        consumption_unit_label: formConsumptionUnitLabel || null,
        units_per_package: parseFloat(formUnitsPerPackage),
        cost_per_package: parseFloat(formCostPerPackage) || 0,
        is_default: 1,
      };

      const url = selectedUnit ? `/api/stock/packaging-units/${selectedUnit.id}` : '/api/stock/packaging-units';
      const method = selectedUnit ? 'PUT' : 'POST';

      const res = await fetchFromServer(url, { method, body: JSON.stringify(body) });
      const data = await res.json();

      if (data.success) {
        Toast.show({ type: 'success', text1: selectedUnit ? 'Mis à jour' : 'Créé' });
        setShowModal(false);
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message });
    } finally {
      setSaving(false);
    }
  };

  const deleteUnit = (unit) => {
    Alert.alert('Supprimer', `Supprimer ce conditionnement pour "${unit.ingredient_name}" ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await fetchFromServer(`/api/stock/packaging-units/${unit.id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
              Toast.show({ type: 'success', text1: 'Supprimé' });
              loadData();
            }
          } catch (error) {
            Toast.show({ type: 'error', text1: 'Erreur' });
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }) => (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.ingredientName}>{item.ingredient_name}</Text>
        <View style={styles.actions}>
          <TouchableOpacity onPress={() => openEditModal(item)} style={styles.actionBtn}>
            <Icon name="edit-2" size={16} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => deleteUnit(item)} style={styles.actionBtn}>
            <Icon name="trash-2" size={16} color={colors.error} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.conversionRow}>
        <View style={styles.unitBox}>
          <Text style={styles.unitLabel}>Achat</Text>
          <Text style={styles.unitValue}>{item.purchase_unit_label || item.purchase_unit}</Text>
          <Text style={styles.unitCost}>{formatPrice(item.cost_per_package || 0)}</Text>
        </View>

        <Icon name="arrow-right" size={20} color={colors.textLight} />

        <View style={styles.unitBox}>
          <Text style={styles.unitLabel}>Consommation</Text>
          <Text style={styles.unitValue}>{item.units_per_package} {item.consumption_unit_label || item.consumption_unit}</Text>
          <Text style={styles.unitCost}>{formatPrice(item.cost_per_unit || 0)}/unité</Text>
        </View>
      </View>
    </Card>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-left" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Conditionnements</Text>
        <TouchableOpacity onPress={openCreateModal} style={styles.addBtn}>
          <Icon name="plus" size={24} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.infoBox}>
        <Icon name="info" size={16} color={colors.info} />
        <Text style={styles.infoText}>
          Définissez les conversions entre unité d'achat (ex: carton) et unité de consommation (ex: pièce)
        </Text>
      </View>

      <FlatList
        data={packagingUnits}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="package" size={48} color={colors.textLight} />
            <Text style={styles.emptyText}>Aucun conditionnement défini</Text>
            <Button title="Ajouter" onPress={openCreateModal} style={{ marginTop: spacing.md }} />
          </View>
        }
      />

      {/* Create/Edit Modal */}
      <Modal visible={showModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{selectedUnit ? 'Modifier' : 'Nouveau conditionnement'}</Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.inputLabel}>Ingrédient *</Text>
              <TouchableOpacity style={styles.pickerBtn} onPress={() => setShowIngredientPicker(true)}>
                <Text style={formIngredientName ? styles.pickerValue : styles.pickerPlaceholder}>
                  {formIngredientName || 'Sélectionner un ingrédient'}
                </Text>
                <Icon name="chevron-down" size={20} color={colors.textLight} />
              </TouchableOpacity>

              <View style={styles.sectionHeader}>
                <Icon name="shopping-bag" size={16} color={colors.primary} />
                <Text style={styles.sectionTitle}>Unité d'achat</Text>
              </View>

              <TextInput
                style={styles.input}
                value={formPurchaseUnit}
                onChangeText={setFormPurchaseUnit}
                placeholder="Ex: carton, sac, bidon"
              />
              <TextInput
                style={styles.input}
                value={formPurchaseUnitLabel}
                onChangeText={setFormPurchaseUnitLabel}
                placeholder="Label (ex: Carton de 12)"
              />
              <TextInput
                style={styles.input}
                value={formCostPerPackage}
                onChangeText={setFormCostPerPackage}
                placeholder="Coût par conditionnement"
                keyboardType="decimal-pad"
              />

              <View style={styles.sectionHeader}>
                <Icon name="box" size={16} color={colors.success} />
                <Text style={styles.sectionTitle}>Unité de consommation</Text>
              </View>

              <TextInput
                style={styles.input}
                value={formConsumptionUnit}
                onChangeText={setFormConsumptionUnit}
                placeholder="Ex: piece, kg, L"
              />
              <TextInput
                style={styles.input}
                value={formConsumptionUnitLabel}
                onChangeText={setFormConsumptionUnitLabel}
                placeholder="Label (optionnel)"
              />
              <TextInput
                style={styles.input}
                value={formUnitsPerPackage}
                onChangeText={setFormUnitsPerPackage}
                placeholder="Nombre d'unités par conditionnement"
                keyboardType="decimal-pad"
              />

              {formUnitsPerPackage && formCostPerPackage && (
                <View style={styles.preview}>
                  <Text style={styles.previewLabel}>Coût par unité calculé:</Text>
                  <Text style={styles.previewValue}>{formatPrice(calculateCostPerUnit())}</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button title="Annuler" variant="outline" onPress={() => setShowModal(false)} style={{ flex: 1, marginRight: spacing.sm }} />
              <Button title={saving ? 'Enregistrement...' : 'Enregistrer'} onPress={saveUnit} disabled={saving} style={{ flex: 1, marginLeft: spacing.sm }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Ingredient Picker Modal */}
      <Modal visible={showIngredientPicker} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '70%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Sélectionner un ingrédient</Text>
              <TouchableOpacity onPress={() => setShowIngredientPicker(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={ingredients.filter(i => i.is_active !== 0)}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.pickerItem} onPress={() => selectIngredient(item)}>
                  <Text style={styles.pickerItemName}>{item.name}</Text>
                  <Text style={styles.pickerItemUnit}>{item.unit}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  backBtn: { padding: spacing.xs },
  title: { ...typography.h2, color: colors.text },
  addBtn: { padding: spacing.xs },
  infoBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.info + '15', margin: spacing.md, padding: spacing.md, borderRadius: borderRadius.md },
  infoText: { ...typography.caption, color: colors.info, marginLeft: spacing.sm, flex: 1 },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
  card: { marginBottom: spacing.md, padding: spacing.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  ingredientName: { ...typography.h4, color: colors.text },
  actions: { flexDirection: 'row' },
  actionBtn: { padding: spacing.xs, marginLeft: spacing.sm },
  conversionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  unitBox: { flex: 1, alignItems: 'center', padding: spacing.sm, backgroundColor: colors.background, borderRadius: borderRadius.sm },
  unitLabel: { ...typography.caption, color: colors.textLight },
  unitValue: { ...typography.bodyBold, color: colors.text, marginTop: spacing.xs },
  unitCost: { ...typography.caption, color: colors.primary, marginTop: spacing.xs },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xl * 2 },
  emptyText: { ...typography.body, color: colors.textLight, marginTop: spacing.md },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.lg, borderTopRightRadius: borderRadius.lg, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  modalTitle: { ...typography.h3, color: colors.text },
  modalBody: { padding: spacing.md },
  modalFooter: { flexDirection: 'row', padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  inputLabel: { ...typography.label, color: colors.textLight, marginBottom: spacing.xs, marginTop: spacing.sm },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, ...typography.body, color: colors.text, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm },
  pickerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.background, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderColor: colors.border },
  pickerValue: { ...typography.body, color: colors.text },
  pickerPlaceholder: { ...typography.body, color: colors.textLight },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, marginBottom: spacing.sm },
  sectionTitle: { ...typography.labelBold, color: colors.text, marginLeft: spacing.sm },
  preview: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.success + '15', padding: spacing.md, borderRadius: borderRadius.md, marginTop: spacing.md },
  previewLabel: { ...typography.body, color: colors.text },
  previewValue: { ...typography.bodyBold, color: colors.success },
  pickerItem: { padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  pickerItemName: { ...typography.body, color: colors.text },
  pickerItemUnit: { ...typography.caption, color: colors.textLight },
});

export default PackagingUnitsScreen;
