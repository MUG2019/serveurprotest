/**
 * Ecran de sortie de stock
 * Pour enregistrer les sorties d'ingredients vers la cuisine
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
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const StockOutputScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ingredients, setIngredients] = useState([]);
  const [items, setItems] = useState([]);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [destination, setDestination] = useState('cuisine');
  const [recipientName, setRecipientName] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const scrollViewRef = useRef(null);

  useEffect(() => {
    loadIngredients();
  }, []);

  const loadIngredients = async () => {
    try {
      const response = await fetchFromServer('/api/stock/ingredients');
      const data = await response.json();

      if (data.success) {
        // Filtrer pour n'afficher que les ingredients avec du stock
        const withStock = (data.data || []).filter(i => i.current_stock > 0);
        setIngredients(withStock);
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

  const addItem = (ingredient) => {
    const exists = items.find(i => i.ingredient_id === ingredient.id);
    if (exists) {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Cet ingredient est deja dans la liste',
      });
      setShowIngredientPicker(false);
      return;
    }

    setItems([
      ...items,
      {
        ingredient_id: ingredient.id,
        ingredient_name: ingredient.name,
        unit: ingredient.unit,
        available_stock: ingredient.current_stock,
        quantity: '',
      },
    ]);
    setShowIngredientPicker(false);
  };

  const updateItem = (index, field, value) => {
    const newItems = [...items];
    newItems[index][field] = value;
    setItems(newItems);
  };

  const removeItem = (index) => {
    const newItems = [...items];
    newItems.splice(index, 1);
    setItems(newItems);
  };

  const validateItems = () => {
    if (items.length === 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Ajoutez au moins un ingredient',
      });
      return false;
    }

    for (let item of items) {
      const qty = parseFloat(item.quantity);
      if (!item.quantity || qty <= 0) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: `Quantite invalide pour ${item.ingredient_name}`,
        });
        return false;
      }
      if (qty > item.available_stock) {
        Toast.show({
          type: 'error',
          text1: 'Stock insuffisant',
          text2: `${item.ingredient_name}: ${item.available_stock} ${item.unit} disponible`,
        });
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateItems()) return;

    const itemsList = items.map(i => `- ${i.ingredient_name}: ${i.quantity} ${i.unit}`).join('\n');

    Alert.alert(
      'Confirmer la sortie',
      `Voulez-vous enregistrer cette sortie de stock ?\n\nDestination: ${destination}\n${recipientName ? `Destinataire: ${recipientName}\n` : ''}\n${itemsList}`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: submitOutput,
        },
      ]
    );
  };

  const submitOutput = async () => {
    setSaving(true);

    try {
      const payload = {
        destination,
        recipient_name: recipientName.trim() || null,
        reason: reason.trim() || null,
        notes: notes.trim() || null,
        items: items.map(i => ({
          ingredient_id: i.ingredient_id,
          quantity: parseFloat(i.quantity),
        })),
      };

      const response = await fetchFromServer('/api/stock/outputs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: `Sortie #${data.data.reference} enregistree`,
        });
        SocketService.emit('stock_change', { type: 'stock_output' });
        navigation.goBack();
      } else {
        if (data.insufficient_stock) {
          const details = data.insufficient_stock.map(i =>
            `${i.name}: ${i.available} ${i.unit} dispo (demande: ${i.requested})`
          ).join('\n');
          Alert.alert('Stock insuffisant', details);
        } else {
          throw new Error(data.error);
        }
      }
    } catch (error) {
      console.error('Erreur soumission:', error);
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

  const renderItemEntry = (item, index) => (
    <Card key={index} variant="outlined" style={styles.itemCard}>
      <View style={styles.itemHeader}>
        <View style={styles.itemInfo}>
          <Text style={styles.itemName}>{item.ingredient_name}</Text>
          <Text style={styles.itemStock}>
            Stock disponible: {item.available_stock} {item.unit}
          </Text>
        </View>
        <TouchableOpacity onPress={() => removeItem(index)} style={styles.removeButton}>
          <Icon name="close" size={18} color={colors.error} />
        </TouchableOpacity>
      </View>

      <View style={styles.quantityRow}>
        <Text style={styles.quantityLabel}>Quantite a sortir ({item.unit})</Text>
        <Input
          value={item.quantity}
          onChangeText={(text) => updateItem(index, 'quantity', text)}
          placeholder="0"
          keyboardType="numeric"
          style={styles.quantityInput}
        />
      </View>

      {parseFloat(item.quantity) > item.available_stock && (
        <View style={styles.warningBanner}>
          <Icon name="alertTriangle" size={14} color={colors.error} />
          <Text style={styles.warningText}>Stock insuffisant!</Text>
        </View>
      )}
    </Card>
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

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="upload" size={isSmallScreen ? 20 : 24} color={colors.warning} />
          <Text style={styles.title}>Sortie de Stock</Text>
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
        >
          {/* Informations de sortie */}
          <Card variant="elevated" style={styles.section}>
            <Text style={styles.sectionTitle}>Informations de sortie</Text>

            <View style={styles.destinationRow}>
              <Text style={styles.fieldLabel}>Destination</Text>
              <View style={styles.destinationButtons}>
                <TouchableOpacity
                  style={[styles.destButton, destination === 'cuisine' && styles.destButtonActive]}
                  onPress={() => setDestination('cuisine')}
                >
                  <Icon name="coffee" size={16} color={destination === 'cuisine' ? colors.surface : colors.textSecondary} />
                  <Text style={[styles.destButtonText, destination === 'cuisine' && styles.destButtonTextActive]}>
                    Cuisine
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.destButton, destination === 'bar' && styles.destButtonActive]}
                  onPress={() => setDestination('bar')}
                >
                  <Icon name="coffee" size={16} color={destination === 'bar' ? colors.surface : colors.textSecondary} />
                  <Text style={[styles.destButtonText, destination === 'bar' && styles.destButtonTextActive]}>
                    Bar
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.destButton, destination === 'autre' && styles.destButtonActive]}
                  onPress={() => setDestination('autre')}
                >
                  <Icon name="more" size={16} color={destination === 'autre' ? colors.surface : colors.textSecondary} />
                  <Text style={[styles.destButtonText, destination === 'autre' && styles.destButtonTextActive]}>
                    Autre
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <Input
              label="Destinataire (optionnel)"
              value={recipientName}
              onChangeText={setRecipientName}
              placeholder="Nom du destinataire"
              leftIcon="user"
            />

            <Input
              label="Motif (optionnel)"
              value={reason}
              onChangeText={setReason}
              placeholder="Ex: Preparation service midi"
              leftIcon="file"
            />

            <Input
              label="Notes (optionnel)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes supplementaires..."
              multiline
              numberOfLines={2}
            />
          </Card>

          {/* Articles a sortir */}
          <Card variant="elevated" style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Ingredients a sortir</Text>
              <Button
                title="Ajouter"
                icon="add"
                size="sm"
                onPress={() => setShowIngredientPicker(true)}
              />
            </View>

            {items.length === 0 ? (
              <View style={styles.emptyItems}>
                <Icon name="package" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>Aucun ingredient selectionne</Text>
                <Text style={styles.emptySubtext}>
                  Appuyez sur "Ajouter" pour selectionner des ingredients
                </Text>
              </View>
            ) : (
              items.map((item, index) => renderItemEntry(item, index))
            )}
          </Card>

          {/* Bouton de validation */}
          {items.length > 0 && (
            <Button
              title="Valider la sortie de stock"
              icon={saving ? undefined : 'check'}
              loading={saving}
              disabled={saving}
              fullWidth
              size="lg"
              style={styles.submitButton}
              onPress={handleSubmit}
            />
          )}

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
              <TouchableOpacity onPress={() => setShowIngredientPicker(false)}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearch}>
              <Input
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Rechercher..."
                leftIcon="search"
                style={styles.searchInput}
              />
            </View>

            <FlatList
              data={filteredIngredients}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.ingredientItem}
                  onPress={() => addItem(item)}
                >
                  <View style={styles.ingredientInfo}>
                    <Text style={styles.ingredientName}>{item.name}</Text>
                    <Text style={styles.ingredientStock}>
                      Stock: {item.current_stock} {item.unit}
                    </Text>
                  </View>
                  <Badge
                    variant={item.current_stock <= (item.min_stock_level || 5) ? 'warning' : 'success'}
                    size="sm"
                  >
                    {item.current_stock} {item.unit}
                  </Badge>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyList}>
                  <Icon name="search" size={32} color={colors.textMuted} />
                  <Text style={styles.emptyListText}>
                    {searchQuery ? 'Aucun ingredient trouve' : 'Aucun ingredient en stock'}
                  </Text>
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
  fieldLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  destinationRow: {
    marginBottom: spacing.md,
  },
  destinationButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  destButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  destButtonActive: {
    backgroundColor: colors.warning,
    borderColor: colors.warning,
  },
  destButtonText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  destButtonTextActive: {
    color: colors.surface,
  },
  emptyItems: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  itemCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  itemStock: {
    ...typography.caption,
    color: colors.success,
    marginTop: 2,
  },
  removeButton: {
    padding: spacing.xs,
  },
  quantityRow: {
    marginTop: spacing.sm,
  },
  quantityLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  quantityInput: {
    marginBottom: 0,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.errorBg,
    borderRadius: borderRadius.sm,
  },
  warningText: {
    ...typography.caption,
    color: colors.error,
    fontWeight: '600',
  },
  submitButton: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
    backgroundColor: colors.warning,
  },
  // Modal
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
  modalSearch: {
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchInput: {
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
  ingredientStock: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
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

export default StockOutputScreen;
