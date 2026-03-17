/**
 * Ecran gestion des recettes / fiches techniques
 * CRUD recettes, gestion ingredients, calcul food cost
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const RecipesScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [recipes, setRecipes] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPortions, setFormPortions] = useState('');
  const [formPrepTime, setFormPrepTime] = useState('');
  const [formSellingPrice, setFormSellingPrice] = useState('');
  const [formMenuItemId, setFormMenuItemId] = useState('');
  const [formIngredients, setFormIngredients] = useState([]);

  // Ingredient picker
  const [ingredients, setIngredients] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [showMenuItemPicker, setShowMenuItemPicker] = useState(false);

  // Destock
  const [destocking, setDestocking] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const res = await fetchFromServer('/api/stock/recipes');
      const data = await res.json();
      if (data.success) setRecipes(data.data || []);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les recettes' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadFormData = async () => {
    try {
      const [ingRes, menuRes] = await Promise.all([
        fetchFromServer('/api/stock/ingredients'),
        fetchFromServer('/api/menu-items'),
      ]);
      const ingData = await ingRes.json();
      const menuData = await menuRes.json();
      if (ingData.success) setIngredients(ingData.data || []);
      if (menuData.success) setMenuItems(menuData.data || []);
    } catch (error) {
      console.error('Erreur chargement formulaire:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;

  const getFoodCostColor = (pct) => {
    if (pct < 30) return colors.success;
    if (pct <= 35) return colors.warning;
    return colors.error;
  };

  const getFoodCostVariant = (pct) => {
    if (pct < 30) return 'success';
    if (pct <= 35) return 'warning';
    return 'error';
  };

  const resetForm = () => {
    setFormName('');
    setFormDescription('');
    setFormPortions('');
    setFormPrepTime('');
    setFormSellingPrice('');
    setFormMenuItemId('');
    setFormIngredients([]);
    setEditingRecipe(null);
  };

  const openCreateModal = () => {
    resetForm();
    loadFormData();
    setShowFormModal(true);
  };

  const openEditModal = async (recipe) => {
    resetForm();
    await loadFormData();
    setEditingRecipe(recipe);
    setFormName(recipe.name || '');
    setFormDescription(recipe.description || '');
    setFormPortions(String(recipe.portions || ''));
    setFormPrepTime(String(recipe.preparation_time || ''));
    setFormSellingPrice(String(recipe.selling_price || ''));
    setFormMenuItemId(recipe.menu_item_id || '');
    setFormIngredients(
      (recipe.ingredients || []).map((i) => ({
        ingredient_id: i.ingredient_id,
        name: i.ingredient_name || i.name,
        quantity: String(i.quantity || ''),
        unit: i.unit || '',
      }))
    );
    setShowFormModal(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Le nom est requis' });
      return;
    }
    if (formIngredients.length === 0) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Ajoutez au moins un ingredient' });
      return;
    }

    setSaving(true);
    try {
      const body = {
        name: formName.trim(),
        description: formDescription.trim() || null,
        portions: parseInt(formPortions) || 1,
        preparation_time: parseInt(formPrepTime) || null,
        selling_price: parseFloat(formSellingPrice) || 0,
        menu_item_id: formMenuItemId || null,
        ingredients: formIngredients.map((i) => ({
          ingredient_id: i.ingredient_id,
          quantity: parseFloat(i.quantity) || 0,
          unit: i.unit,
        })),
      };

      const url = editingRecipe
        ? `/api/stock/recipes/${editingRecipe.id}`
        : '/api/stock/recipes';
      const method = editingRecipe ? 'PUT' : 'POST';

      const response = await fetchFromServer(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingRecipe ? 'Recette modifiee' : 'Recette creee',
        });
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

  const handleDelete = (recipe) => {
    Alert.alert(
      'Supprimer la recette',
      `Voulez-vous vraiment supprimer "${recipe.name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await fetchFromServer(`/api/stock/recipes/${recipe.id}`, {
                method: 'DELETE',
              });
              const data = await res.json();
              if (data.success) {
                Toast.show({ type: 'success', text1: 'Succes', text2: 'Recette supprimee' });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec suppression' });
            }
          },
        },
      ]
    );
  };

  const handleDestock = async (recipe) => {
    Alert.alert(
      'Destocker',
      `Destocker les ingredients pour "${recipe.name}" (${recipe.portions || 1} portion(s)) ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Destocker',
          onPress: async () => {
            setDestocking(recipe.id);
            try {
              const res = await fetchFromServer(`/api/stock/recipes/${recipe.id}/destock`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
              });
              const data = await res.json();
              if (data.success) {
                Toast.show({ type: 'success', text1: 'Succes', text2: 'Ingredients destockes' });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec destockage' });
            } finally {
              setDestocking(null);
            }
          },
        },
      ]
    );
  };

  const addIngredient = (ingredient) => {
    if (formIngredients.find((i) => i.ingredient_id === ingredient.id)) return;
    setFormIngredients([
      ...formIngredients,
      {
        ingredient_id: ingredient.id,
        name: ingredient.name,
        quantity: '',
        unit: ingredient.unit || '',
      },
    ]);
    setShowIngredientPicker(false);
  };

  const updateIngredient = (index, field, value) => {
    const updated = [...formIngredients];
    updated[index] = { ...updated[index], [field]: value };
    setFormIngredients(updated);
  };

  const removeIngredient = (index) => {
    setFormIngredients(formIngredients.filter((_, i) => i !== index));
  };

  const renderRecipeItem = ({ item }) => {
    const foodCost = item.food_cost_percentage || 0;
    return (
      <Card variant="outlined" style={styles.recipeCard}>
        <View style={styles.recipeHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.recipeName}>{item.name}</Text>
            {item.description ? (
              <Text style={styles.recipeDescription} numberOfLines={2}>
                {item.description}
              </Text>
            ) : null}
          </View>
          <Badge variant={getFoodCostVariant(foodCost)} size="sm">
            {foodCost.toFixed(1)}%
          </Badge>
        </View>

        <View style={styles.recipeDetails}>
          <View style={styles.detailRow}>
            <Icon name="package" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>{item.portions || 1} portion(s)</Text>
          </View>
          {item.preparation_time ? (
            <View style={styles.detailRow}>
              <Icon name="clock" size={14} color={colors.textSecondary} />
              <Text style={styles.detailText}>{item.preparation_time} min</Text>
            </View>
          ) : null}
          <View style={styles.detailRow}>
            <Icon name="file" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>
              {(item.ingredients_count || item.ingredients?.length || 0)} ingredient(s)
            </Text>
          </View>
        </View>

        <View style={styles.recipeFooter}>
          <View>
            <Text style={styles.costLabel}>Cout/portion</Text>
            <Text style={[styles.costValue, { color: getFoodCostColor(foodCost) }]}>
              {formatCurrency(item.cost_per_portion)}
            </Text>
          </View>
          <View>
            <Text style={styles.costLabel}>Prix de vente</Text>
            <Text style={styles.sellingPrice}>{formatCurrency(item.selling_price)}</Text>
          </View>
        </View>

        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleDestock(item)}
            disabled={destocking === item.id}
          >
            <Icon name="download" size={16} color={colors.primary} />
            <Text style={styles.actionBtnText}>
              {destocking === item.id ? '...' : 'Destocker'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => openEditModal(item)}>
            <Icon name="edit" size={16} color={colors.info} />
            <Text style={[styles.actionBtnText, { color: colors.info }]}>Modifier</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => handleDelete(item)}>
            <Icon name="close" size={16} color={colors.error} />
            <Text style={[styles.actionBtnText, { color: colors.error }]}>Supprimer</Text>
          </TouchableOpacity>
        </View>
      </Card>
    );
  };

  const renderFormModal = () => {
    const selectedMenuItem = menuItems.find((m) => m.id === formMenuItemId);

    return (
      <Modal visible={showFormModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => { setShowFormModal(false); resetForm(); }}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {editingRecipe ? 'Modifier la recette' : 'Nouvelle recette'}
            </Text>
            <TouchableOpacity onPress={handleSave} disabled={saving}>
              <Text style={[styles.saveText, saving && { opacity: 0.5 }]}>
                {saving ? '...' : 'Enregistrer'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 40 }}>
            <Text style={styles.fieldLabel}>Nom *</Text>
            <TextInput
              style={styles.textInput}
              value={formName}
              onChangeText={setFormName}
              placeholder="Nom de la recette"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput
              style={[styles.textInput, { height: 80, textAlignVertical: 'top' }]}
              value={formDescription}
              onChangeText={setFormDescription}
              placeholder="Description..."
              placeholderTextColor={colors.textMuted}
              multiline
            />

            <View style={styles.rowInputs}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Portions</Text>
                <TextInput
                  style={styles.textInput}
                  value={formPortions}
                  onChangeText={setFormPortions}
                  placeholder="1"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Temps prep. (min)</Text>
                <TextInput
                  style={styles.textInput}
                  value={formPrepTime}
                  onChangeText={setFormPrepTime}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Prix de vente ({currency})</Text>
            <TextInput
              style={styles.textInput}
              value={formSellingPrice}
              onChangeText={setFormSellingPrice}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
            />

            <Text style={styles.fieldLabel}>Article du menu (optionnel)</Text>
            <TouchableOpacity style={styles.pickerButton} onPress={() => setShowMenuItemPicker(true)}>
              <Text style={selectedMenuItem ? styles.pickerValue : styles.pickerPlaceholder}>
                {selectedMenuItem ? selectedMenuItem.name : 'Associer un article du menu'}
              </Text>
              <Icon name="chevronDown" size={16} color={colors.textSecondary} />
            </TouchableOpacity>

            {/* Ingredients */}
            <View style={styles.itemsHeader}>
              <Text style={styles.fieldLabel}>Ingredients *</Text>
              <TouchableOpacity style={styles.addItemButton} onPress={() => setShowIngredientPicker(true)}>
                <Icon name="add" size={16} color={colors.primary} />
                <Text style={styles.addItemText}>Ajouter</Text>
              </TouchableOpacity>
            </View>

            {formIngredients.length === 0 && (
              <Text style={styles.noItemsText}>Aucun ingredient ajoute</Text>
            )}

            {formIngredients.map((item, index) => (
              <Card key={index} variant="outlined" style={styles.formItemCard}>
                <View style={styles.formItemHeader}>
                  <Text style={styles.formItemName}>{item.name}</Text>
                  <TouchableOpacity onPress={() => removeIngredient(index)}>
                    <Icon name="close" size={16} color={colors.error} />
                  </TouchableOpacity>
                </View>
                <View style={styles.formItemInputs}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Quantite</Text>
                    <TextInput
                      style={styles.smallInput}
                      value={item.quantity}
                      onChangeText={(v) => updateIngredient(index, 'quantity', v)}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Unite</Text>
                    <TextInput
                      style={styles.smallInput}
                      value={item.unit}
                      onChangeText={(v) => updateIngredient(index, 'unit', v)}
                      placeholder="kg, L, pcs..."
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                </View>
              </Card>
            ))}
          </ScrollView>

          {/* Ingredient Picker */}
          <Modal visible={showIngredientPicker} transparent animationType="slide">
            <TouchableOpacity style={styles.overlayBg} activeOpacity={1} onPress={() => setShowIngredientPicker(false)}>
              <View style={styles.pickerSheet}>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>Ajouter un ingredient</Text>
                <FlatList
                  data={ingredients.filter((ig) => !formIngredients.find((fi) => fi.ingredient_id === ig.id))}
                  keyExtractor={(i) => i.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity style={styles.pickerItem} onPress={() => addIngredient(item)}>
                      <View>
                        <Text style={styles.pickerItemText}>{item.name}</Text>
                        <Text style={styles.pickerItemSub}>{item.unit}</Text>
                      </View>
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={<Text style={styles.noItemsText}>Aucun ingredient disponible</Text>}
                />
              </View>
            </TouchableOpacity>
          </Modal>

          {/* Menu Item Picker */}
          <Modal visible={showMenuItemPicker} transparent animationType="slide">
            <TouchableOpacity style={styles.overlayBg} activeOpacity={1} onPress={() => setShowMenuItemPicker(false)}>
              <View style={styles.pickerSheet}>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>Choisir un article du menu</Text>
                <TouchableOpacity
                  style={styles.pickerItem}
                  onPress={() => { setFormMenuItemId(''); setShowMenuItemPicker(false); }}
                >
                  <Text style={[styles.pickerItemText, { color: colors.textMuted }]}>Aucun</Text>
                </TouchableOpacity>
                <FlatList
                  data={menuItems}
                  keyExtractor={(i) => i.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.pickerItem}
                      onPress={() => { setFormMenuItemId(item.id); setShowMenuItemPicker(false); }}
                    >
                      <Text style={styles.pickerItemText}>{item.name}</Text>
                      {item.id === formMenuItemId && <Icon name="check" size={18} color={colors.success} />}
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={<Text style={styles.noItemsText}>Aucun article</Text>}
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

  const filteredRecipes = recipes.filter((r) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return r.name?.toLowerCase().includes(q) || r.description?.toLowerCase().includes(q);
  });

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="file" size={24} color={colors.primary} />
          <Text style={styles.title}>Recettes</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.searchContainer}>
        <Icon name="search" size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher une recette..."
          placeholderTextColor={colors.textMuted}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="close" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={filteredRecipes}
        keyExtractor={(item) => item.id}
        renderItem={renderRecipeItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="file" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune recette</Text>
            <Text style={styles.emptySubtext}>Creez votre premiere fiche technique</Text>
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
  searchContainer: {
    flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginVertical: spacing.sm,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs,
    backgroundColor: colors.surface, borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border, gap: spacing.sm,
  },
  searchInput: { flex: 1, ...typography.body1, color: colors.textPrimary, paddingVertical: spacing.xs },
  listContent: { padding: spacing.md, paddingBottom: 100 },
  recipeCard: { marginBottom: spacing.md, padding: spacing.md },
  recipeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  recipeName: { ...typography.body1, color: colors.textPrimary, fontWeight: '700' },
  recipeDescription: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  recipeDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  detailText: { ...typography.caption, color: colors.textSecondary },
  recipeFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border,
  },
  costLabel: { ...typography.caption, color: colors.textSecondary },
  costValue: { ...typography.body1, fontWeight: 'bold' },
  sellingPrice: { ...typography.body1, color: colors.primary, fontWeight: 'bold' },
  actionButtons: {
    flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.sm,
    paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border,
  },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.xs },
  actionBtnText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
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
  pickerButton: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  pickerValue: { ...typography.body1, color: colors.textPrimary },
  pickerPlaceholder: { ...typography.body1, color: colors.textMuted },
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
  pickerItemSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
});

export default RecipesScreen;
