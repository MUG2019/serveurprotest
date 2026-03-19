/**
 * Écran de gestion des pertes de stock
 * Design moderne, simple et intuitif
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
  TextInput,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const StockWasteScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [wasteList, setWasteList] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Formulaire
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [wasteRes, ingredientsRes] = await Promise.all([
        fetchFromServer('/api/stock/waste?limit=50'),
        fetchFromServer('/api/stock/ingredients'),
      ]);

      const wasteData = await wasteRes.json();
      const ingredientsData = await ingredientsRes.json();

      if (wasteData.success) setWasteList(wasteData.data || []);
      if (ingredientsData.success) setIngredients(ingredientsData.data || []);
    } catch (error) {
      console.error('Erreur chargement:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const resetForm = () => {
    setSelectedIngredient(null);
    setQuantity('');
    setReason('');
    setNotes('');
    setShowForm(false);
  };

  const handleSubmit = async () => {
    if (!selectedIngredient) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Selectionnez un ingredient' });
      return;
    }
    if (!quantity || parseFloat(quantity) <= 0) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Entrez une quantite valide' });
      return;
    }
    if (!reason.trim()) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Entrez une raison' });
      return;
    }

    setSaving(true);
    try {
      const response = await fetchFromServer('/api/stock/waste', {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: selectedIngredient.id,
          quantity: parseFloat(quantity),
          reason: reason.trim(),
          notes: notes.trim() || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Perte enregistree' });
        resetForm();
        loadData();
      } else {
        throw new Error(data.message || 'Erreur');
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message });
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Écran de sélection d'ingrédient
  if (showForm && !selectedIngredient) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={resetForm} style={styles.backBtn}>
            <Icon name="arrowLeft" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Choisir un ingredient</Text>
          <View style={{ width: 40 }} />
        </View>

        <FlatList
          data={ingredients}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.ingredientCard}
              onPress={() => setSelectedIngredient(item)}
            >
              <View style={styles.ingredientIcon}>
                <Icon name="package" size={20} color={colors.primary} />
              </View>
              <View style={styles.ingredientInfo}>
                <Text style={styles.ingredientName}>{item.name}</Text>
                <Text style={styles.ingredientStock}>
                  Stock: {item.current_stock || 0} {item.unit}
                </Text>
              </View>
              <Icon name="chevronRight" size={20} color={colors.textLight} />
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Icon name="package" size={48} color={colors.textLight} />
              <Text style={styles.emptyText}>Aucun ingredient</Text>
            </View>
          }
        />
      </SafeAreaView>
    );
  }

  // Écran du formulaire de perte
  if (showForm && selectedIngredient) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={() => setSelectedIngredient(null)} style={styles.backBtn}>
            <Icon name="arrowLeft" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Nouvelle perte</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={styles.formContainer} keyboardShouldPersistTaps="handled">
          {/* Ingrédient sélectionné */}
          <TouchableOpacity
            style={styles.selectedIngredient}
            onPress={() => setSelectedIngredient(null)}
          >
            <View style={styles.ingredientIcon}>
              <Icon name="package" size={20} color={colors.primary} />
            </View>
            <View style={styles.ingredientInfo}>
              <Text style={styles.ingredientName}>{selectedIngredient.name}</Text>
              <Text style={styles.ingredientStock}>
                Stock actuel: {selectedIngredient.current_stock || 0} {selectedIngredient.unit}
              </Text>
            </View>
            <Text style={styles.changeText}>Changer</Text>
          </TouchableOpacity>

          {/* Quantité */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Quantite perdue *</Text>
            <View style={styles.quantityRow}>
              <TextInput
                style={styles.quantityInput}
                value={quantity}
                onChangeText={setQuantity}
                placeholder="0"
                placeholderTextColor={colors.textLight}
                keyboardType="decimal-pad"
              />
              <Text style={styles.unitText}>{selectedIngredient.unit}</Text>
            </View>
          </View>

          {/* Raison */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Raison *</Text>
            <View style={styles.reasonChips}>
              {['Perime', 'Endommage', 'Erreur preparation', 'Autre'].map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.chip, reason === r && styles.chipActive]}
                  onPress={() => setReason(r)}
                >
                  <Text style={[styles.chipText, reason === r && styles.chipTextActive]}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {reason === 'Autre' && (
              <TextInput
                style={styles.textInput}
                value={reason === 'Autre' ? '' : reason}
                onChangeText={setReason}
                placeholder="Preciser la raison..."
                placeholderTextColor={colors.textLight}
              />
            )}
          </View>

          {/* Notes */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Notes (optionnel)</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Details supplementaires..."
              placeholderTextColor={colors.textLight}
              multiline
              numberOfLines={3}
            />
          </View>

          {/* Boutons */}
          <View style={styles.formButtons}>
            <Button
              title="Annuler"
              variant="outline"
              onPress={resetForm}
              style={styles.cancelBtn}
            />
            <Button
              title={saving ? 'Enregistrement...' : 'Enregistrer'}
              onPress={handleSubmit}
              disabled={saving}
              style={styles.submitBtn}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Écran principal - Liste des pertes
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrowLeft" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pertes de stock</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.loadingState}>
          <Icon name="loader" size={32} color={colors.primary} />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      ) : (
        <FlatList
          data={wasteList}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          renderItem={({ item }) => (
            <Card style={styles.wasteCard}>
              <View style={styles.wasteHeader}>
                <View style={styles.wasteIcon}>
                  <Icon name="trash" size={18} color={colors.error} />
                </View>
                <View style={styles.wasteInfo}>
                  <Text style={styles.wasteName}>{item.ingredient_name}</Text>
                  <Text style={styles.wasteDate}>{formatDate(item.created_at)}</Text>
                </View>
                <Text style={styles.wasteQty}>-{Math.abs(item.quantity)} {item.ingredient_unit}</Text>
              </View>
              <View style={styles.wasteFooter}>
                <View style={styles.reasonBadge}>
                  <Text style={styles.reasonText}>{item.reference || item.waste_reason_name || 'N/A'}</Text>
                </View>
                <Text style={styles.wasteCost}>{(item.total_cost || 0).toLocaleString()} {currency}</Text>
              </View>
            </Card>
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Icon name="trash" size={48} color={colors.textLight} />
              <Text style={styles.emptyText}>Aucune perte enregistree</Text>
              <Text style={styles.emptySubtext}>Appuyez sur + pour en ajouter une</Text>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setShowForm(true)}>
        <Icon name="plus" size={24} color="#FFF" />
      </TouchableOpacity>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    padding: spacing.xs,
  },
  headerTitle: {
    ...typography.h3,
    color: colors.text,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    ...typography.body,
    color: colors.textLight,
    marginTop: spacing.sm,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xl * 2,
  },
  emptyText: {
    ...typography.h4,
    color: colors.textLight,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textLight,
    marginTop: spacing.xs,
  },
  // Carte de perte
  wasteCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  wasteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  wasteIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.errorBg || '#FFEBEE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  wasteInfo: {
    flex: 1,
  },
  wasteName: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
  },
  wasteDate: {
    ...typography.caption,
    color: colors.textLight,
  },
  wasteQty: {
    ...typography.body,
    fontWeight: '700',
    color: colors.error,
  },
  wasteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  reasonBadge: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  reasonText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  wasteCost: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  // Sélection ingrédient
  ingredientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
  },
  ingredientIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryBg || '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
  },
  ingredientStock: {
    ...typography.caption,
    color: colors.textLight,
  },
  // Formulaire
  formContainer: {
    flex: 1,
    padding: spacing.md,
  },
  selectedIngredient: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  changeText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  inputGroup: {
    marginBottom: spacing.lg,
  },
  inputLabel: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quantityInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    ...typography.h3,
    color: colors.text,
  },
  unitText: {
    ...typography.body,
    color: colors.textSecondary,
    marginLeft: spacing.md,
    minWidth: 50,
  },
  reasonChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.body,
    color: colors.text,
  },
  chipTextActive: {
    color: '#FFF',
  },
  textInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    ...typography.body,
    color: colors.text,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  formButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  cancelBtn: {
    flex: 1,
  },
  submitBtn: {
    flex: 1,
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
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
});

export default StockWasteScreen;
