/**
 * Ecran de gestion des categories de menu
 * Design moderne avec composants UI
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Alert,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { isSmallScreen } from '../../utils/responsive';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const CategoriesManagementScreen = ({ navigation }) => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    color: '#6366F1',
    icon: 'utensils',
  });

  // Icon options using Icon component names
  const iconOptions = [
    { name: 'utensils', label: 'Utensils' },
    { name: 'plate', label: 'Plate' },
    { name: 'cart', label: 'Cart' },
    { name: 'package', label: 'Package' },
    { name: 'star', label: 'Star' },
    { name: 'heart', label: 'Heart' },
    { name: 'zap', label: 'Zap' },
    { name: 'award', label: 'Award' },
    { name: 'gift', label: 'Gift' },
    { name: 'tag', label: 'Tag' },
  ];
  const colorOptions = ['#6366F1', '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#EC4899'];

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
            const response = await fetchFromServer(`/api/categories`);
      const data = await response.json();

      if (data.success) {
        setCategories(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les categories',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingCategory(null);
    setFormData({ name: '', color: '#6366F1', icon: 'utensils' });
    setShowModal(true);
  };

  const handleEdit = (category) => {
    setEditingCategory(category);
    setFormData({
      name: category.name,
      color: category.color || '#6366F1',
      icon: category.icon || 'utensils',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom est requis',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingCategory
        ? `/api/categories/${editingCategory.id}`
        : `/api/categories`;

      const response = await fetchFromServer(url, {
        method: editingCategory ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          color: formData.color,
          icon: formData.icon,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingCategory ? 'Categorie modifiee' : 'Categorie creee',
        });
        setShowModal(false);
        loadCategories();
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

  const handleDelete = (category) => {
    Alert.alert(
      'Supprimer',
      `Voulez-vous supprimer "${category.name}" ?\nLes plats de cette categorie ne seront plus categorises.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/categories/${category.id}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({ type: 'success', text1: 'Supprime' });
                loadCategories();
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

  const renderCategory = ({ item, index }) => (
    <Card
      style={[styles.card, { borderLeftColor: item.color || colors.primary }]}
    >
      <View style={styles.cardContent}>
        <View style={styles.cardLeft}>
          <View style={[styles.iconContainer, { backgroundColor: `${item.color || colors.primary}20` }]}>
            <Icon
              name={item.icon || 'utensils'}
              size={24}
              color={item.color || colors.primary}
            />
          </View>
          <View>
            <Text style={styles.cardName}>{item.name}</Text>
            <Badge label={`Position: ${index + 1}`} size="sm" variant="outline" />
          </View>
        </View>
        <View style={styles.cardActions}>
          <Button
            variant="ghost"
            size="sm"
            icon="edit"
            onPress={() => handleEdit(item)}
          />
          <Button
            variant="ghost"
            size="sm"
            icon="delete"
            onPress={() => handleDelete(item)}
            style={styles.deleteButton}
          />
        </View>
      </View>
    </Card>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="loader" size={48} color={colors.primary} />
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
          {!isSmallScreen && <Text style={styles.backText}>Retour</Text>}
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="list" size={20} color={colors.textPrimary} />
          <Text style={styles.title}>Categories Menu</Text>
        </View>
        <Button
          variant="primary"
          size="sm"
          icon="add"
          title={isSmallScreen ? '' : 'Ajouter'}
          onPress={handleAdd}
        />
      </View>

      <FlatList
        data={categories}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderCategory}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="list" size={48} color={colors.textTertiary} />
            <Text style={styles.emptyText}>Aucune categorie</Text>
            <Text style={styles.emptySubText}>Creez des categories pour organiser votre menu</Text>
            <Button
              variant="outline"
              icon="add"
              title="Creer une categorie"
              onPress={handleAdd}
              style={styles.emptyButton}
            />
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
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingCategory ? 'Modifier la categorie' : 'Nouvelle categorie'}
              </Text>
              <TouchableOpacity
                onPress={() => setShowModal(false)}
                style={styles.modalCloseButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Input
              label="Nom *"
              value={formData.name}
              onChangeText={(text) => setFormData({ ...formData, name: text })}
              placeholder="Ex: Entrees, Plats, Boissons..."
            />

            <Text style={styles.label}>Icone</Text>
            <View style={styles.optionsRow}>
              {iconOptions.map((iconItem) => (
                <TouchableOpacity
                  key={iconItem.name}
                  style={[
                    styles.iconOption,
                    formData.icon === iconItem.name && styles.iconOptionSelected,
                  ]}
                  onPress={() => setFormData({ ...formData, icon: iconItem.name })}
                >
                  <Icon
                    name={iconItem.name}
                    size={20}
                    color={formData.icon === iconItem.name ? colors.primary : colors.textSecondary}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Couleur</Text>
            <View style={styles.optionsRow}>
              {colorOptions.map((color) => (
                <TouchableOpacity
                  key={color}
                  style={[
                    styles.colorOption,
                    { backgroundColor: color },
                    formData.color === color && styles.colorOptionSelected,
                  ]}
                  onPress={() => setFormData({ ...formData, color })}
                >
                  {formData.color === color && (
                    <Icon name="check" size={16} color={colors.textWhite} />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            {/* Apercu */}
            <View style={styles.previewContainer}>
              <Text style={styles.previewLabel}>Apercu:</Text>
              <Card style={[styles.previewCard, { borderLeftColor: formData.color }]}>
                <View style={styles.previewContent}>
                  <View style={[styles.previewIconContainer, { backgroundColor: `${formData.color}20` }]}>
                    <Icon name={formData.icon} size={20} color={formData.color} />
                  </View>
                  <Text style={styles.previewName}>{formData.name || 'Nom de la categorie'}</Text>
                </View>
              </Card>
            </View>

            <View style={styles.modalButtons}>
              <Button
                variant="outline"
                title="Annuler"
                onPress={() => setShowModal(false)}
                style={styles.modalButton}
              />
              <Button
                variant="primary"
                title={saving ? 'Enregistrement...' : 'Enregistrer'}
                onPress={handleSave}
                disabled={saving}
                loading={saving}
                icon={saving ? undefined : 'save'}
                style={styles.modalButton}
              />
            </View>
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
    gap: spacing.xs,
  },
  backText: {
    ...typography.body1,
    color: colors.primary,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    marginBottom: spacing.md,
    borderLeftWidth: 4,
  },
  cardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardName: {
    ...typography.h5,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  deleteButton: {
    opacity: 0.7,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
    marginTop: spacing.lg,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textTertiary,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: spacing.xl,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.xl,
    paddingTop: spacing.xxxl,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xxl,
    ...shadows.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  modalTitle: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  iconOption: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  iconOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryBg,
  },
  colorOption: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.round,
    borderWidth: 3,
    borderColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorOptionSelected: {
    borderColor: colors.textPrimary,
  },
  previewContainer: {
    marginBottom: spacing.lg,
  },
  previewLabel: {
    ...typography.caption,
    color: colors.textTertiary,
    marginBottom: spacing.sm,
  },
  previewCard: {
    borderLeftWidth: 4,
  },
  previewContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  previewIconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewName: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  modalButton: {
    flex: 1,
  },
});

export default CategoriesManagementScreen;
