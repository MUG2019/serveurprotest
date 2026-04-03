/**
 * Composant de sélection des modificateurs pour un article
 * Permet de personnaliser les plats (cuisson, extras, sans...)
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import colors from '../theme/colors';
import typography from '../theme/typography';
import { formatPrice } from '../utils/helpers';
import { isSmallScreen } from '../utils/responsive';

const ModifierSelector = ({
  visible,
  item,
  modifierGroups = [],
  allergens = [],
  onConfirm,
  onCancel,
}) => {
  const insets = useSafeAreaInsets();
  const [quantity, setQuantity] = useState(1);
  const [selectedModifiers, setSelectedModifiers] = useState({});
  const [notes, setNotes] = useState('');
  const [totalPrice, setTotalPrice] = useState(0);

  // Réinitialiser lors de l'ouverture
  useEffect(() => {
    if (visible && item) {
      setQuantity(1);
      setNotes('');

      // Initialiser les sélections par défaut
      const defaults = {};
      modifierGroups.forEach(group => {
        defaults[group.id] = [];
        group.modifiers?.forEach(mod => {
          if (mod.is_default) {
            defaults[group.id].push(mod);
          }
        });
      });
      setSelectedModifiers(defaults);
    }
  }, [visible, item, modifierGroups]);

  // Calculer le prix total
  useEffect(() => {
    if (item) {
      let price = item.price * quantity;

      // Ajouter les prix des modificateurs
      Object.values(selectedModifiers).forEach(mods => {
        mods.forEach(mod => {
          price += (mod.price_adjustment || 0) * quantity;
        });
      });

      setTotalPrice(price);
    }
  }, [item, quantity, selectedModifiers]);

  const handleModifierSelect = (group, modifier) => {
    setSelectedModifiers(prev => {
      const current = prev[group.id] || [];
      const isSelected = current.some(m => m.id === modifier.id);

      if (group.max_selections === 1) {
        // Sélection unique - remplacer
        return {
          ...prev,
          [group.id]: isSelected ? [] : [modifier]
        };
      } else {
        // Sélection multiple
        if (isSelected) {
          // Désélectionner
          return {
            ...prev,
            [group.id]: current.filter(m => m.id !== modifier.id)
          };
        } else if (current.length < group.max_selections) {
          // Ajouter
          return {
            ...prev,
            [group.id]: [...current, modifier]
          };
        }
      }
      return prev;
    });
  };

  const isModifierSelected = (groupId, modifierId) => {
    return (selectedModifiers[groupId] || []).some(m => m.id === modifierId);
  };

  const validateSelection = () => {
    // Vérifier les groupes requis
    for (const group of modifierGroups) {
      if (group.is_required) {
        const selected = selectedModifiers[group.id] || [];
        if (selected.length < group.min_selections) {
          return false;
        }
      }
    }
    return true;
  };

  const handleConfirm = () => {
    if (!validateSelection()) {
      return;
    }

    // Construire la liste des modificateurs sélectionnés
    const allSelectedModifiers = [];
    Object.entries(selectedModifiers).forEach(([groupId, mods]) => {
      mods.forEach(mod => {
        allSelectedModifiers.push({
          id: mod.id,
          name: mod.name,
          price_adjustment: mod.price_adjustment || 0,
          group_id: groupId
        });
      });
    });

    onConfirm({
      ...item,
      quantity,
      total_price: totalPrice,
      selectedModifiers: allSelectedModifiers,
      notes: notes.trim() || null
    });
  };

  if (!item) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onCancel}
    >
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalContent}>
          {/* En-tête */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onCancel} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>Annuler</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {item.name}
            </Text>
            <View style={styles.headerRight} />
          </View>

          <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Info article */}
            <View style={styles.itemInfo}>
              <Text style={styles.itemPrice}>{formatPrice(item.price)}</Text>
              {item.description && (
                <Text style={styles.itemDescription}>{item.description}</Text>
              )}
            </View>

            {/* Allergènes */}
            {allergens && allergens.length > 0 && (
              <View style={styles.allergensContainer}>
                <Text style={styles.allergensTitle}>Allergènes:</Text>
                <View style={styles.allergensList}>
                  {allergens.map(allergen => (
                    <View key={allergen.id} style={styles.allergenBadge}>
                      <Text style={styles.allergenIcon}>{allergen.icon}</Text>
                      <Text style={styles.allergenName}>{allergen.name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Groupes de modificateurs */}
            {modifierGroups.map(group => (
              <View key={group.id} style={styles.modifierGroup}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupName}>{group.name}</Text>
                  {group.is_required && (
                    <Text style={styles.requiredBadge}>Requis</Text>
                  )}
                </View>
                {group.description && (
                  <Text style={styles.groupDescription}>{group.description}</Text>
                )}
                <Text style={styles.groupHint}>
                  {group.max_selections === 1
                    ? 'Sélectionnez une option'
                    : `Sélectionnez jusqu'à ${group.max_selections} options`
                  }
                </Text>

                <View style={styles.modifiersList}>
                  {group.modifiers?.map(modifier => {
                    const isSelected = isModifierSelected(group.id, modifier.id);
                    return (
                      <TouchableOpacity
                        key={modifier.id}
                        style={[
                          styles.modifierItem,
                          isSelected && styles.modifierItemSelected
                        ]}
                        onPress={() => handleModifierSelect(group, modifier)}
                        activeOpacity={0.7}
                      >
                        <View style={styles.modifierCheckbox}>
                          {isSelected && (
                            <Text style={styles.checkmark}>✓</Text>
                          )}
                        </View>
                        <Text style={[
                          styles.modifierName,
                          isSelected && styles.modifierNameSelected
                        ]}>
                          {modifier.name}
                        </Text>
                        {modifier.price_adjustment > 0 && (
                          <Text style={styles.modifierPrice}>
                            +{formatPrice(modifier.price_adjustment)}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ))}

            {/* Notes */}
            <View style={styles.notesContainer}>
              <Text style={styles.notesLabel}>Notes spéciales:</Text>
              <TextInput
                style={styles.notesInput}
                placeholder="Instructions particulières..."
                placeholderTextColor={colors.textLight}
                value={notes}
                onChangeText={setNotes}
                multiline
              />
            </View>
          </ScrollView>

          {/* Footer avec quantité et bouton d'ajout */}
          <View style={[styles.footer, { paddingBottom: (isSmallScreen ? 10 : 16) + insets.bottom }]}>
            <View style={styles.quantityContainer}>
              <TouchableOpacity
                style={styles.quantityButton}
                onPress={() => setQuantity(q => Math.max(1, q - 1))}
              >
                <Text style={styles.quantityButtonText}>−</Text>
              </TouchableOpacity>
              <Text style={styles.quantityText}>{quantity}</Text>
              <TouchableOpacity
                style={styles.quantityButton}
                onPress={() => setQuantity(q => q + 1)}
              >
                <Text style={styles.quantityButtonText}>+</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.addButton,
                !validateSelection() && styles.addButtonDisabled
              ]}
              onPress={handleConfirm}
              disabled={!validateSelection()}
              activeOpacity={0.8}
            >
              <Text style={styles.addButtonText}>
                Ajouter ({formatPrice(totalPrice)})
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: isSmallScreen ? 16 : 24,
    borderTopRightRadius: isSmallScreen ? 16 : 24,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: isSmallScreen ? 10 : 16,
    paddingVertical: isSmallScreen ? 10 : 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  closeButton: {
    padding: isSmallScreen ? 4 : 8,
  },
  closeButtonText: {
    color: colors.primary,
    fontSize: isSmallScreen ? 13 : 16,
    fontWeight: '600',
  },
  headerTitle: {
    ...typography.h5,
    fontSize: isSmallScreen ? 14 : typography.h5.fontSize,
    color: colors.textPrimary,
    flex: 1,
    textAlign: 'center',
    marginHorizontal: isSmallScreen ? 4 : 8,
  },
  headerRight: {
    width: isSmallScreen ? 40 : 60,
  },
  scrollContent: {
    paddingHorizontal: isSmallScreen ? 10 : 16,
  },
  itemInfo: {
    paddingVertical: isSmallScreen ? 10 : 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemPrice: {
    ...typography.price,
    fontSize: isSmallScreen ? 16 : typography.price.fontSize,
    color: colors.primary,
    marginBottom: isSmallScreen ? 4 : 8,
  },
  itemDescription: {
    ...typography.body2,
    fontSize: isSmallScreen ? 11 : typography.body2.fontSize,
    color: colors.textSecondary,
  },
  allergensContainer: {
    paddingVertical: isSmallScreen ? 8 : 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  allergensTitle: {
    ...typography.body1,
    fontSize: isSmallScreen ? 12 : typography.body1.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: isSmallScreen ? 4 : 8,
  },
  allergensList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: isSmallScreen ? 4 : 8,
  },
  allergenBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warning + '20',
    paddingHorizontal: isSmallScreen ? 6 : 10,
    paddingVertical: isSmallScreen ? 2 : 4,
    borderRadius: isSmallScreen ? 8 : 12,
  },
  allergenIcon: {
    fontSize: isSmallScreen ? 11 : 14,
    marginRight: isSmallScreen ? 2 : 4,
  },
  allergenName: {
    fontSize: isSmallScreen ? 10 : 12,
    color: colors.textSecondary,
  },
  modifierGroup: {
    paddingVertical: isSmallScreen ? 10 : 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupName: {
    ...typography.h6,
    fontSize: isSmallScreen ? 13 : typography.h6.fontSize,
    color: colors.textPrimary,
  },
  requiredBadge: {
    backgroundColor: colors.error + '20',
    color: colors.error,
    fontSize: isSmallScreen ? 10 : 12,
    fontWeight: '600',
    paddingHorizontal: isSmallScreen ? 6 : 8,
    paddingVertical: isSmallScreen ? 1 : 2,
    borderRadius: isSmallScreen ? 6 : 8,
  },
  groupDescription: {
    ...typography.body2,
    fontSize: isSmallScreen ? 10 : typography.body2.fontSize,
    color: colors.textSecondary,
    marginTop: isSmallScreen ? 2 : 4,
  },
  groupHint: {
    fontSize: isSmallScreen ? 10 : 12,
    color: colors.textLight,
    marginTop: isSmallScreen ? 2 : 4,
    marginBottom: isSmallScreen ? 8 : 12,
  },
  modifiersList: {
    gap: isSmallScreen ? 4 : 8,
  },
  modifierItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: isSmallScreen ? 8 : 12,
    borderRadius: isSmallScreen ? 8 : 10,
    borderWidth: isSmallScreen ? 1 : 2,
    borderColor: 'transparent',
  },
  modifierItemSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '10',
  },
  modifierCheckbox: {
    width: isSmallScreen ? 18 : 24,
    height: isSmallScreen ? 18 : 24,
    borderRadius: isSmallScreen ? 9 : 12,
    borderWidth: isSmallScreen ? 1 : 2,
    borderColor: colors.border,
    marginRight: isSmallScreen ? 8 : 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkmark: {
    color: colors.primary,
    fontSize: isSmallScreen ? 11 : 14,
    fontWeight: 'bold',
  },
  modifierName: {
    flex: 1,
    ...typography.body1,
    fontSize: isSmallScreen ? 12 : typography.body1.fontSize,
    color: colors.textPrimary,
  },
  modifierNameSelected: {
    fontWeight: '600',
  },
  modifierPrice: {
    ...typography.body2,
    fontSize: isSmallScreen ? 10 : typography.body2.fontSize,
    color: colors.success,
    fontWeight: '600',
  },
  notesContainer: {
    paddingVertical: isSmallScreen ? 10 : 16,
  },
  notesLabel: {
    ...typography.body1,
    fontSize: isSmallScreen ? 12 : typography.body1.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: isSmallScreen ? 4 : 8,
  },
  notesInput: {
    backgroundColor: colors.background,
    borderRadius: isSmallScreen ? 8 : 10,
    padding: isSmallScreen ? 8 : 12,
    fontSize: isSmallScreen ? 12 : 15,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: isSmallScreen ? 60 : 80,
    textAlignVertical: 'top',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: isSmallScreen ? 10 : 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: isSmallScreen ? 8 : 16,
  },
  quantityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: isSmallScreen ? 8 : 10,
    padding: isSmallScreen ? 2 : 4,
  },
  quantityButton: {
    width: isSmallScreen ? 30 : 40,
    height: isSmallScreen ? 30 : 40,
    borderRadius: isSmallScreen ? 6 : 8,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityButtonText: {
    color: colors.textWhite,
    fontSize: isSmallScreen ? 16 : 20,
    fontWeight: 'bold',
  },
  quantityText: {
    fontSize: isSmallScreen ? 14 : 18,
    fontWeight: 'bold',
    color: colors.textPrimary,
    paddingHorizontal: isSmallScreen ? 10 : 16,
  },
  addButton: {
    flex: 1,
    backgroundColor: colors.success,
    paddingVertical: isSmallScreen ? 10 : 14,
    borderRadius: isSmallScreen ? 8 : 10,
    alignItems: 'center',
  },
  addButtonDisabled: {
    backgroundColor: colors.disabled,
  },
  addButtonText: {
    ...typography.buttonLarge,
    fontSize: isSmallScreen ? 13 : typography.buttonLarge.fontSize,
    color: colors.textWhite,
  },
});

export default ModifierSelector;
