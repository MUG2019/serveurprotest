/**
 * Ecran d'entree de stock
 * Enregistrement des achats et approvisionnements
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  FlatList,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input, DatePicker } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import { isSmallScreen } from '../../utils/responsive';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const StockEntryScreen = ({ navigation, route }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ingredients, setIngredients] = useState([]);
  const [entries, setEntries] = useState([]);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [supplier, setSupplier] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [paid, setPaid] = useState(true);
  const [prefillApplied, setPrefillApplied] = useState(false);

  // Récupérer les données pré-remplies depuis la navigation
  const prefill = route?.params?.prefill;

  useEffect(() => {
    loadIngredients();
  }, []);

  // Appliquer le pré-remplissage après le chargement des ingrédients
  useEffect(() => {
    if (prefill && !prefillApplied && ingredients.length > 0) {
      // Pré-remplir le fournisseur si disponible
      if (prefill.supplier) {
        setSupplier(prefill.supplier);
      }

      // Trouver l'ingrédient et l'ajouter aux entrées
      const ingredient = ingredients.find(i => i.id === prefill.ingredient_id);
      if (ingredient) {
        setEntries([{
          ingredient_id: ingredient.id,
          ingredient_name: ingredient.name,
          unit: prefill.unit || ingredient.unit,
          quantity: String(prefill.quantity || ''),
          unit_price: String(ingredient.cost_per_unit || ingredient.unit_price || 0),
          batch_number: '',
          expiry_date: '',
        }]);
      } else if (prefill.ingredient_name) {
        // Si l'ingrédient n'est pas trouvé par ID, créer une entrée avec les données disponibles
        setEntries([{
          ingredient_id: prefill.ingredient_id,
          ingredient_name: prefill.ingredient_name,
          unit: prefill.unit || 'unité',
          quantity: String(prefill.quantity || ''),
          unit_price: '0',
          batch_number: '',
          expiry_date: '',
        }]);
      }

      setPrefillApplied(true);
    }
  }, [prefill, prefillApplied, ingredients]);

  const loadIngredients = async () => {
    try {
            const response = await fetchFromServer(`/api/stock/ingredients`);
      const data = await response.json();

      if (data.success) {
        setIngredients(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les ingredients',
      });
    } finally {
      setLoading(false);
    }
  };

  const scrollViewRef = useRef(null);

  const addEntry = (ingredient) => {
    const exists = entries.find(e => e.ingredient_id === ingredient.id);
    if (exists) {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Cet ingredient est deja dans la liste',
      });
      setShowIngredientPicker(false);
      return;
    }

    setEntries([
      ...entries,
      {
        ingredient_id: ingredient.id,
        ingredient_name: ingredient.name,
        unit: ingredient.unit,
        quantity: '',
        unit_price: String(ingredient.cost_per_unit || ingredient.unit_price || 0),
        batch_number: '',
        expiry_date: '',
      },
    ]);
    setShowIngredientPicker(false);
  };

  const handleInputFocus = (yOffset) => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: yOffset, animated: true });
    }, 300);
  };

  const updateEntry = (index, field, value) => {
    const newEntries = [...entries];
    newEntries[index][field] = value;
    setEntries(newEntries);
  };

  const removeEntry = (index) => {
    const newEntries = [...entries];
    newEntries.splice(index, 1);
    setEntries(newEntries);
  };

  const calculateTotal = () => {
    return entries.reduce((sum, entry) => {
      const qty = parseFloat(entry.quantity) || 0;
      const price = parseFloat(entry.unit_price) || 0;
      return sum + (qty * price);
    }, 0);
  };

  const validateEntries = () => {
    if (entries.length === 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Ajoutez au moins un ingredient',
      });
      return false;
    }

    for (let entry of entries) {
      if (!entry.quantity || parseFloat(entry.quantity) <= 0) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: `Quantite invalide pour ${entry.ingredient_name}`,
        });
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateEntries()) return;

    const total = calculateTotal();
    const paidMessage = paid && total > 0
      ? '\n\nCe montant sera deduit de la caisse stock'
      : '\n\nAchat a credit (pas de deduction)';

    Alert.alert(
      'Confirmer l\'entree',
      `Voulez-vous enregistrer cette entree de stock ?\n\nTotal: ${total.toLocaleString()} ${currency}${paidMessage}`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: submitEntries,
        },
      ]
    );
  };

  const submitEntries = async () => {
    setSaving(true);

    try {
      const payload = {
        supplier: supplier.trim() || null,
        reference: reference.trim() || null,
        notes: notes.trim() || null,
        paid: paid,
        entries: entries.map(e => ({
          ingredient_id: e.ingredient_id,
          quantity: parseFloat(e.quantity),
          unit_price: parseFloat(e.unit_price) || 0,
          batch_number: e.batch_number?.trim() || null,
          expiry_date: e.expiry_date?.trim() || null,
        })),
      };

      const response = await fetchFromServer(`/api/stock/entries`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        const message = paid && data.totalAmount > 0
          ? `Entree enregistree - ${data.totalAmount.toLocaleString()} ${currency} deduit de la caisse`
          : 'Entree de stock enregistree';
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: message,
        });
        SocketService.emit('stock_change', { type: 'stock_entry' });
        navigation.goBack();
      } else {
        throw new Error(data.message || data.error || 'Erreur serveur');
      }
    } catch (error) {
      console.error('Erreur soumission:', error);
      console.error('Erreur détails:', JSON.stringify(error));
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

  const renderEntryItem = (entry, index) => (
    <Card key={index} variant="outlined" style={styles.entryCard}>
      <View style={styles.entryHeader}>
        <Text style={styles.entryName}>{entry.ingredient_name}</Text>
        <TouchableOpacity onPress={() => removeEntry(index)} style={styles.removeButtonTouch}>
          <Icon name="close" size={18} color={colors.error} />
        </TouchableOpacity>
      </View>

      <View style={styles.entryFields}>
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Quantite ({entry.unit})</Text>
          <Input
            value={entry.quantity}
            onChangeText={(text) => updateEntry(index, 'quantity', text)}
            placeholder="0"
            keyboardType="numeric"
            style={styles.fieldInputContainer}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Prix unitaire ({currency})</Text>
          <Input
            value={entry.unit_price}
            onChangeText={(text) => updateEntry(index, 'unit_price', text)}
            placeholder="0"
            keyboardType="numeric"
            style={styles.fieldInputContainer}
          />
        </View>
      </View>

      <View style={styles.entryFields}>
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>N Lot (optionnel)</Text>
          <Input
            value={entry.batch_number}
            onChangeText={(text) => updateEntry(index, 'batch_number', text)}
            placeholder="LOT-001"
            style={styles.fieldInputContainer}
          />
        </View>

        <View style={styles.fieldGroup}>
          <DatePicker
            label="Date expiration"
            value={entry.expiry_date}
            onChange={(date) => updateEntry(index, 'expiry_date', date)}
            placeholder="Selectionner"
            minDate={new Date().toISOString().split('T')[0]}
            style={styles.fieldInputContainer}
          />
        </View>
      </View>

      <View style={styles.entryTotal}>
        <Text style={styles.entryTotalLabel}>Sous-total:</Text>
        <Text style={styles.entryTotalValue}>
          {((parseFloat(entry.quantity) || 0) * (parseFloat(entry.unit_price) || 0)).toLocaleString()} {currency}
        </Text>
      </View>
    </Card>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="refresh" size={32} color={colors.primary} style={styles.loaderIcon} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="download" size={isSmallScreen ? 20 : 24} color={colors.primary} style={styles.titleIcon} />
          <Text style={styles.title}>Entree de Stock</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.content}
          contentContainerStyle={[styles.contentContainer, { paddingBottom: spacing.lg + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={true}
        >
          {/* Informations generales */}
          <Card variant="elevated" style={styles.section}>
            <Text style={styles.sectionTitle}>Informations generales</Text>

            <Input
              label="Fournisseur (optionnel)"
              value={supplier}
              onChangeText={setSupplier}
              placeholder="Nom du fournisseur"
              leftIcon="user"
            />

            <Input
              label="Reference / N Facture (optionnel)"
              value={reference}
              onChangeText={setReference}
              placeholder="Ex: FACT-001"
              leftIcon="file"
            />

            <Input
              label="Notes (optionnel)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes supplementaires..."
              multiline
              numberOfLines={3}
            />

            {/* Option Paye */}
            <View style={styles.paidRow}>
              <View style={styles.paidInfo}>
                <View style={styles.paidLabelRow}>
                  <Icon name="cash" size={18} color={paid ? colors.success : colors.textSecondary} style={styles.paidIcon} />
                  <Text style={styles.paidLabel}>Paye (deduit de la caisse stock)</Text>
                </View>
                <Text style={styles.paidHint}>
                  {paid ? 'Le montant sera deduit de la caisse stock' : 'Achat a credit - pas de deduction'}
                </Text>
              </View>
              <Switch
                value={paid}
                onValueChange={setPaid}
                trackColor={{ false: colors.border, true: colors.successLight || colors.success + '50' }}
                thumbColor={paid ? colors.success : colors.textLight}
              />
            </View>
          </Card>

          {/* Liste des entrees */}
          <Card variant="elevated" style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Ingredients a ajouter</Text>
              <Button
                title="Ajouter"
                icon="add"
                size="sm"
                onPress={() => setShowIngredientPicker(true)}
              />
            </View>

            {entries.length === 0 ? (
              <View style={styles.emptyEntries}>
                <Icon name="package" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>Aucun ingredient ajoute</Text>
                <Text style={styles.emptySubtext}>
                  Appuyez sur "Ajouter" pour selectionner des ingredients
                </Text>
              </View>
            ) : (
              entries.map((entry, index) => renderEntryItem(entry, index))
            )}
          </Card>

          {/* Total */}
          {entries.length > 0 && (
            <Card variant="outlined" style={styles.totalSection}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>TOTAL</Text>
                <Text style={styles.totalValue}>{calculateTotal().toLocaleString()} {currency}</Text>
              </View>
            </Card>
          )}

          {/* Bouton de validation */}
          {entries.length > 0 && (
            <Button
              title="Valider l'entree de stock"
              icon={saving ? undefined : 'check'}
              loading={saving}
              disabled={saving}
              fullWidth
              size="lg"
              style={styles.submitButton}
              onPress={handleSubmit}
            />
          )}

          {/* Espace supplementaire pour le clavier */}
          <View style={{ height: 100 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal selection ingredient */}
      <Modal
        visible={showIngredientPicker}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowIngredientPicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Selectionner un ingredient</Text>
              <TouchableOpacity onPress={() => setShowIngredientPicker(false)} style={styles.modalCloseButton}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearch}>
              <Input
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Rechercher..."
                leftIcon="search"
                style={styles.searchInputContainer}
              />
            </View>

            <FlatList
              data={filteredIngredients}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.ingredientItem}
                  onPress={() => addEntry(item)}
                >
                  <View style={styles.ingredientInfo}>
                    <Text style={styles.ingredientName}>{item.name}</Text>
                    <View style={styles.ingredientDetails}>
                      <Badge variant="secondary" size="sm">
                        {item.category}
                      </Badge>
                      <Text style={styles.ingredientStock}>
                        Stock: {item.current_stock} {item.unit}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.ingredientPrice}>
                    {(item.cost_per_unit || item.unit_price || 0).toLocaleString()} {currency}/{item.unit}
                  </Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyList}>
                  <Icon name="search" size={32} color={colors.textMuted} />
                  <Text style={styles.emptyListText}>Aucun ingredient trouve</Text>
                </View>
              }
            />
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
  keyboardAvoid: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loaderIcon: {
    marginBottom: spacing.md,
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
  },
  titleIcon: {
    marginRight: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 60,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  paidRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.successBg || colors.success + '10',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.success + '30',
  },
  paidInfo: {
    flex: 1,
    marginRight: spacing.md,
  },
  paidLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paidIcon: {
    marginRight: spacing.sm,
  },
  paidLabel: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  paidHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    marginLeft: spacing.md + 18,
  },
  emptyEntries: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  entryCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  entryName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  removeButtonTouch: {
    padding: spacing.xs,
  },
  entryFields: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  fieldGroup: {
    flex: 1,
  },
  fieldLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  fieldInputContainer: {
    marginBottom: 0,
  },
  entryTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  entryTotalLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  entryTotalValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  totalSection: {
    backgroundColor: colors.primaryBg,
    borderColor: colors.primary,
    marginBottom: spacing.lg,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    ...typography.h5,
    color: colors.primary,
  },
  totalValue: {
    ...typography.h4,
    color: colors.primary,
    fontWeight: 'bold',
  },
  submitButton: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
    backgroundColor: colors.success,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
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
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  modalCloseButton: {
    padding: spacing.xs,
  },
  modalSearch: {
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchInputContainer: {
    marginBottom: 0,
  },
  ingredientItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  ingredientDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
    gap: spacing.sm,
  },
  ingredientStock: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  ingredientPrice: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  emptyList: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  emptyListText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});

export default StockEntryScreen;
