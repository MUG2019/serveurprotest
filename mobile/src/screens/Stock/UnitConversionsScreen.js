/**
 * Ecran gestion des conversions d'unites
 * CRUD complet + outil de conversion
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
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button, Input } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

// Liste des unites disponibles
const UNITS = [
  { value: 'kg', label: 'Kilogramme (kg)' },
  { value: 'g', label: 'Gramme (g)' },
  { value: 'L', label: 'Litre (L)' },
  { value: 'ml', label: 'Millilitre (ml)' },
  { value: 'unite', label: 'Unite' },
  { value: 'piece', label: 'Piece' },
  { value: 'boite', label: 'Boite' },
  { value: 'sachet', label: 'Sachet' },
  { value: 'bouteille', label: 'Bouteille' },
];

const UnitConversionsScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [conversions, setConversions] = useState([]);
  const [ingredients, setIngredients] = useState([]);

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [showUnitPicker, setShowUnitPicker] = useState(null); // 'from' | 'to' | 'convertFrom' | 'convertTo'
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [creating, setCreating] = useState(false);
  const [converting, setConverting] = useState(false);

  // Create form state
  const [fromUnit, setFromUnit] = useState('');
  const [toUnit, setToUnit] = useState('');
  const [conversionFactor, setConversionFactor] = useState('');
  const [selectedIngredientId, setSelectedIngredientId] = useState(null);
  const [selectedIngredientName, setSelectedIngredientName] = useState('');

  // Convert tool state
  const [convertFromUnit, setConvertFromUnit] = useState('');
  const [convertToUnit, setConvertToUnit] = useState('');
  const [convertQuantity, setConvertQuantity] = useState('');
  const [convertIngredientId, setConvertIngredientId] = useState(null);
  const [convertIngredientName, setConvertIngredientName] = useState('');
  const [convertResult, setConvertResult] = useState(null);

  useEffect(() => {
    loadData();
    loadIngredients();
  }, []);

  const loadData = async () => {
    try {
      const res = await fetchFromServer('/api/stock/unit-conversions');
      const data = await res.json();
      if (data.success) {
        setConversions(data.data || []);
      } else {
        throw new Error(data.error || 'Erreur inconnue');
      }
    } catch (error) {
      console.error('Erreur chargement conversions:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les conversions',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadIngredients = async () => {
    try {
      const res = await fetchFromServer('/api/stock/ingredients');
      const data = await res.json();
      if (data.success) {
        setIngredients(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement ingredients:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const resetCreateForm = () => {
    setFromUnit('');
    setToUnit('');
    setConversionFactor('');
    setSelectedIngredientId(null);
    setSelectedIngredientName('');
  };

  const resetConvertForm = () => {
    setConvertFromUnit('');
    setConvertToUnit('');
    setConvertQuantity('');
    setConvertIngredientId(null);
    setConvertIngredientName('');
    setConvertResult(null);
  };

  const openCreateModal = () => {
    resetCreateForm();
    setShowCreateModal(true);
  };

  const openConvertModal = () => {
    resetConvertForm();
    setShowConvertModal(true);
  };

  const handleCreate = async () => {
    if (!fromUnit || !toUnit || !conversionFactor) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Unite source, unite cible et facteur sont requis',
      });
      return;
    }

    const factor = parseFloat(conversionFactor);
    if (isNaN(factor) || factor <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le facteur doit etre un nombre positif',
      });
      return;
    }

    if (fromUnit === toUnit) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Les unites source et cible doivent etre differentes',
      });
      return;
    }

    setCreating(true);
    try {
      const payload = {
        from_unit: fromUnit,
        to_unit: toUnit,
        conversion_factor: factor,
      };

      if (selectedIngredientId) {
        payload.ingredient_id = selectedIngredientId;
      }

      const res = await fetchFromServer('/api/stock/unit-conversions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Conversion ajoutee',
        });
        setShowCreateModal(false);
        resetCreateForm();
        loadData();
      } else {
        throw new Error(data.error || 'Echec de la creation');
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Echec de la creation',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = (conversion) => {
    const ingredientInfo = conversion.ingredient_name
      ? ` (${conversion.ingredient_name})`
      : ' (globale)';

    Alert.alert(
      'Supprimer la conversion',
      `Supprimer la conversion ${conversion.from_unit} → ${conversion.to_unit}${ingredientInfo} ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await fetchFromServer(`/api/stock/unit-conversions/${conversion.id}`, {
                method: 'DELETE',
              });
              const data = await res.json();
              if (data.success) {
                Toast.show({ type: 'success', text1: 'Conversion supprimee' });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message || 'Echec de la suppression',
              });
            }
          },
        },
      ]
    );
  };

  const handleConvert = async () => {
    if (!convertFromUnit || !convertToUnit || !convertQuantity) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Tous les champs sont requis',
      });
      return;
    }

    const qty = parseFloat(convertQuantity);
    if (isNaN(qty) || qty <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'La quantite doit etre un nombre positif',
      });
      return;
    }

    setConverting(true);
    try {
      const payload = {
        from_unit: convertFromUnit,
        to_unit: convertToUnit,
        quantity: qty,
      };

      if (convertIngredientId) {
        payload.ingredient_id = convertIngredientId;
      }

      const res = await fetchFromServer('/api/stock/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setConvertResult(data.data);
      } else {
        throw new Error(data.error || 'Conversion impossible');
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Conversion impossible',
      });
      setConvertResult(null);
    } finally {
      setConverting(false);
    }
  };

  const selectUnit = (unit, target) => {
    switch (target) {
      case 'from':
        setFromUnit(unit);
        break;
      case 'to':
        setToUnit(unit);
        break;
      case 'convertFrom':
        setConvertFromUnit(unit);
        break;
      case 'convertTo':
        setConvertToUnit(unit);
        break;
    }
    setShowUnitPicker(null);
  };

  const selectIngredient = (ingredient, forConvert = false) => {
    if (forConvert) {
      setConvertIngredientId(ingredient?.id || null);
      setConvertIngredientName(ingredient?.name || '');
    } else {
      setSelectedIngredientId(ingredient?.id || null);
      setSelectedIngredientName(ingredient?.name || '');
    }
    setShowIngredientPicker(false);
  };

  const getUnitLabel = (value) => {
    const unit = UNITS.find(u => u.value === value);
    return unit ? unit.label : value || 'Selectionner';
  };

  const renderConversionItem = ({ item }) => (
    <Card variant="outlined" style={styles.conversionCard}>
      <View style={styles.conversionHeader}>
        <View style={styles.conversionInfo}>
          <Text style={styles.conversionText}>
            1 <Text style={styles.unitHighlight}>{item.from_unit}</Text>
            {' = '}
            <Text style={styles.factorHighlight}>{item.conversion_factor}</Text>
            {' '}
            <Text style={styles.unitHighlight}>{item.to_unit}</Text>
          </Text>
          {item.ingredient_name ? (
            <View style={styles.ingredientBadge}>
              <Icon name="tag" size={12} color={colors.info} />
              <Text style={styles.ingredientText}>{item.ingredient_name}</Text>
            </View>
          ) : (
            <Badge variant="secondary" size="sm" style={styles.globalBadge}>
              Globale
            </Badge>
          )}
        </View>
        <TouchableOpacity
          onPress={() => handleDelete(item)}
          style={styles.deleteButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="trash" size={18} color={colors.error} />
        </TouchableOpacity>
      </View>
    </Card>
  );

  const renderUnitPicker = () => (
    <Modal visible={!!showUnitPicker} transparent animationType="fade">
      <TouchableOpacity
        style={styles.pickerOverlay}
        activeOpacity={1}
        onPress={() => setShowUnitPicker(null)}
      >
        <View style={styles.pickerContainer}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Selectionner une unite</Text>
            <TouchableOpacity onPress={() => setShowUnitPicker(null)}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.pickerList}>
            {UNITS.map((unit) => (
              <TouchableOpacity
                key={unit.value}
                style={styles.pickerItem}
                onPress={() => selectUnit(unit.value, showUnitPicker)}
              >
                <Text style={styles.pickerItemText}>{unit.label}</Text>
                <Text style={styles.pickerItemValue}>{unit.value}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  const renderIngredientPicker = (forConvert = false) => (
    <Modal visible={showIngredientPicker} transparent animationType="fade">
      <TouchableOpacity
        style={styles.pickerOverlay}
        activeOpacity={1}
        onPress={() => setShowIngredientPicker(false)}
      >
        <View style={styles.pickerContainer}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Selectionner un ingredient</Text>
            <TouchableOpacity onPress={() => setShowIngredientPicker(false)}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.pickerList}>
            <TouchableOpacity
              style={styles.pickerItem}
              onPress={() => selectIngredient(null, forConvert)}
            >
              <Text style={[styles.pickerItemText, { fontStyle: 'italic' }]}>
                Aucun (conversion globale)
              </Text>
            </TouchableOpacity>
            {ingredients.map((ingredient) => (
              <TouchableOpacity
                key={ingredient.id}
                style={styles.pickerItem}
                onPress={() => selectIngredient(ingredient, forConvert)}
              >
                <Text style={styles.pickerItemText}>{ingredient.name}</Text>
                {ingredient.category_name && (
                  <Text style={styles.pickerItemSubtext}>{ingredient.category_name}</Text>
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </TouchableOpacity>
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

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="refresh" size={20} color={colors.primary} />
          <Text style={styles.title}>Conversions</Text>
        </View>
        <TouchableOpacity onPress={openConvertModal} style={styles.convertButton}>
          <Icon name="calculator" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Info banner */}
      <View style={styles.infoBanner}>
        <Icon name="info" size={16} color={colors.info} />
        <Text style={styles.infoText}>
          Definissez les conversions entre unites de mesure
        </Text>
      </View>

      {/* Conversions list */}
      <FlatList
        data={conversions}
        keyExtractor={(item) => item.id?.toString()}
        renderItem={renderConversionItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="refresh" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune conversion</Text>
            <Text style={styles.emptySubtext}>
              Ajoutez des conversions pour faciliter la gestion des unites
            </Text>
          </View>
        }
      />

      {/* FAB */}
      <TouchableOpacity
        style={styles.fab}
        onPress={openCreateModal}
        activeOpacity={0.8}
      >
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>

      {/* Create Modal */}
      <Modal visible={showCreateModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => { setShowCreateModal(false); resetCreateForm(); }}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Nouvelle conversion</Text>
            <TouchableOpacity onPress={handleCreate} disabled={creating}>
              <Text style={[styles.saveText, creating && { opacity: 0.5 }]}>
                {creating ? '...' : 'Ajouter'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {/* From Unit Selector */}
            <Text style={styles.fieldLabel}>Unite source *</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowUnitPicker('from')}
            >
              <Text style={[styles.selectorText, !fromUnit && styles.selectorPlaceholder]}>
                {getUnitLabel(fromUnit)}
              </Text>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            {/* To Unit Selector */}
            <Text style={styles.fieldLabel}>Unite cible *</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowUnitPicker('to')}
            >
              <Text style={[styles.selectorText, !toUnit && styles.selectorPlaceholder]}>
                {getUnitLabel(toUnit)}
              </Text>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            {/* Conversion Factor */}
            <Input
              label="Facteur de conversion *"
              placeholder="Ex: 1000 (1 kg = 1000 g)"
              value={conversionFactor}
              onChangeText={setConversionFactor}
              keyboardType="numeric"
              helper={fromUnit && toUnit && conversionFactor
                ? `1 ${fromUnit} = ${conversionFactor} ${toUnit}`
                : 'Combien d\'unites cibles dans 1 unite source'}
            />

            {/* Ingredient Selector (optional) */}
            <Text style={styles.fieldLabel}>Ingredient (optionnel)</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowIngredientPicker(true)}
            >
              <Text style={[styles.selectorText, !selectedIngredientName && styles.selectorPlaceholder]}>
                {selectedIngredientName || 'Conversion globale'}
              </Text>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>
            <Text style={styles.helperText}>
              Laissez vide pour une conversion applicable a tous les ingredients
            </Text>

            {/* Preview */}
            {fromUnit && toUnit && conversionFactor && (
              <View style={styles.previewContainer}>
                <Text style={styles.previewLabel}>Apercu</Text>
                <Card style={styles.previewCard}>
                  <Text style={styles.previewText}>
                    1 <Text style={styles.unitHighlight}>{fromUnit}</Text>
                    {' = '}
                    <Text style={styles.factorHighlight}>{conversionFactor}</Text>
                    {' '}
                    <Text style={styles.unitHighlight}>{toUnit}</Text>
                  </Text>
                  {selectedIngredientName && (
                    <Text style={styles.previewIngredient}>
                      Pour: {selectedIngredientName}
                    </Text>
                  )}
                </Card>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Convert Tool Modal */}
      <Modal visible={showConvertModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => { setShowConvertModal(false); resetConvertForm(); }}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Convertir</Text>
            <View style={{ width: 60 }} />
          </View>

          <ScrollView style={styles.modalBody}>
            {/* Quantity */}
            <Input
              label="Quantite *"
              placeholder="Ex: 2.5"
              value={convertQuantity}
              onChangeText={setConvertQuantity}
              keyboardType="numeric"
            />

            {/* From Unit */}
            <Text style={styles.fieldLabel}>De (unite source) *</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowUnitPicker('convertFrom')}
            >
              <Text style={[styles.selectorText, !convertFromUnit && styles.selectorPlaceholder]}>
                {getUnitLabel(convertFromUnit)}
              </Text>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            {/* To Unit */}
            <Text style={styles.fieldLabel}>Vers (unite cible) *</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowUnitPicker('convertTo')}
            >
              <Text style={[styles.selectorText, !convertToUnit && styles.selectorPlaceholder]}>
                {getUnitLabel(convertToUnit)}
              </Text>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            {/* Ingredient (optional for specific conversion) */}
            <Text style={styles.fieldLabel}>Ingredient (optionnel)</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setShowIngredientPicker(true)}
            >
              <Text style={[styles.selectorText, !convertIngredientName && styles.selectorPlaceholder]}>
                {convertIngredientName || 'Utiliser conversion globale'}
              </Text>
              <Icon name="chevronRight" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            {/* Convert Button */}
            <Button
              title="Convertir"
              onPress={handleConvert}
              loading={converting}
              fullWidth
              icon="refresh"
              style={styles.convertBtn}
            />

            {/* Result */}
            {convertResult && (
              <Card style={styles.resultCard}>
                <View style={styles.resultHeader}>
                  <Icon name="check" size={24} color={colors.success} />
                  <Text style={styles.resultTitle}>Resultat</Text>
                </View>
                <Text style={styles.resultText}>
                  <Text style={styles.resultValue}>{convertResult.original_quantity}</Text>
                  {' '}
                  <Text style={styles.resultUnit}>{convertResult.from_unit}</Text>
                  {' = '}
                  <Text style={styles.resultValue}>{convertResult.converted_quantity}</Text>
                  {' '}
                  <Text style={styles.resultUnit}>{convertResult.to_unit}</Text>
                </Text>
                {convertResult.conversion_factor && (
                  <Text style={styles.resultFactor}>
                    Facteur utilise: {convertResult.conversion_factor}
                  </Text>
                )}
              </Card>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Unit Picker Modal */}
      {renderUnitPicker()}

      {/* Ingredient Picker Modal */}
      {renderIngredientPicker(showConvertModal)}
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
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  convertButton: {
    padding: spacing.sm,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.infoBg,
  },
  infoText: {
    ...typography.caption,
    color: colors.info,
    flex: 1,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  conversionCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  conversionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  conversionInfo: {
    flex: 1,
  },
  conversionText: {
    ...typography.body1,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  unitHighlight: {
    fontWeight: '700',
    color: colors.primary,
  },
  factorHighlight: {
    fontWeight: '700',
    color: colors.success,
    fontSize: 18,
  },
  ingredientBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  ingredientText: {
    ...typography.caption,
    color: colors.info,
  },
  globalBadge: {
    marginTop: spacing.xs,
    alignSelf: 'flex-start',
  },
  deleteButton: {
    padding: spacing.sm,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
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
  saveText: {
    ...typography.body1,
    color: colors.primary,
    fontWeight: '700',
  },
  modalBody: {
    flex: 1,
    padding: spacing.lg,
  },
  fieldLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.sm,
  },
  selectorText: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  selectorPlaceholder: {
    color: colors.textMuted,
  },
  helperText: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  previewContainer: {
    marginTop: spacing.lg,
  },
  previewLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  previewCard: {
    padding: spacing.md,
    backgroundColor: colors.successBg,
  },
  previewText: {
    ...typography.body1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  previewIngredient: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  convertBtn: {
    marginTop: spacing.lg,
  },
  resultCard: {
    marginTop: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.successBg,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  resultTitle: {
    ...typography.h6,
    color: colors.success,
  },
  resultText: {
    ...typography.body1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  resultValue: {
    fontWeight: '700',
    fontSize: 20,
    color: colors.success,
  },
  resultUnit: {
    fontWeight: '600',
    color: colors.primary,
  },
  resultFactor: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  pickerContainer: {
    width: '100%',
    maxHeight: '70%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pickerTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  pickerList: {
    maxHeight: 400,
  },
  pickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pickerItemText: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  pickerItemValue: {
    ...typography.body2,
    color: colors.textMuted,
  },
  pickerItemSubtext: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});

export default UnitConversionsScreen;
