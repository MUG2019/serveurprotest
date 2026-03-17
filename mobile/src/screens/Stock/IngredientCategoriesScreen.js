/**
 * Ecran gestion des categories d'ingredients
 * CRUD complet pour les categories dynamiques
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
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const IngredientCategoriesScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#3B82F6');

  const COLORS = [
    '#3B82F6', // blue
    '#10B981', // green
    '#F59E0B', // yellow
    '#EF4444', // red
    '#8B5CF6', // purple
    '#EC4899', // pink
    '#6366F1', // indigo
    '#14B8A6', // teal
    '#F97316', // orange
    '#6B7280', // gray
  ];

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const res = await fetchFromServer('/api/stock/categories');
      const data = await res.json();
      if (data.success) {
        const cats = data.data || [];
        // Si aucune catégorie, initialiser les catégories par défaut
        if (cats.length === 0) {
          await initDefaultCategories();
        } else {
          setCategories(cats);
        }
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les categories',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const initDefaultCategories = async () => {
    try {
      const res = await fetchFromServer('/api/stock/categories/init-defaults', {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        setCategories(data.data || []);
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Categories par defaut initialisees',
        });
      }
    } catch (error) {
      console.error('Erreur initialisation categories:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const resetForm = () => {
    setName('');
    setDescription('');
    setColor('#3B82F6');
    setEditingCategory(null);
  };

  const openCreateModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (category) => {
    setEditingCategory(category);
    setName(category.name || '');
    setDescription(category.description || '');
    setColor(category.color || '#3B82F6');
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Le nom est requis' });
      return;
    }

    setSaving(true);
    try {
      const url = editingCategory
        ? `/api/stock/categories/${editingCategory.id}`
        : '/api/stock/categories';
      const method = editingCategory ? 'PUT' : 'POST';

      const res = await fetchFromServer(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          color: color,
        }),
      });

      const data = await res.json();
      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingCategory ? 'Categorie modifiee' : 'Categorie creee',
        });
        setShowModal(false);
        resetForm();
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Echec de l\'operation',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (category) => {
    Alert.alert(
      'Supprimer',
      `Supprimer la categorie "${category.name}" ?`,
      [
        { text: 'Non', style: 'cancel' },
        {
          text: 'Oui',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await fetchFromServer(`/api/stock/categories/${category.id}`, {
                method: 'DELETE',
              });
              const data = await res.json();
              if (data.success) {
                Toast.show({ type: 'success', text1: 'Supprime' });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message || 'Echec suppression',
              });
            }
          },
        },
      ]
    );
  };

  const renderCategoryItem = ({ item }) => (
    <TouchableOpacity
      onPress={() => openEditModal(item)}
      onLongPress={() => handleDelete(item)}
      activeOpacity={0.7}
    >
      <Card variant="outlined" style={styles.categoryCard}>
        <View style={styles.categoryHeader}>
          <View style={[styles.colorDot, { backgroundColor: item.color || colors.primary }]} />
          <View style={styles.categoryInfo}>
            <Text style={styles.categoryName}>{item.name}</Text>
            {item.description ? (
              <Text style={styles.categoryDesc}>{item.description}</Text>
            ) : null}
          </View>
          <View style={styles.categoryMeta}>
            <Badge variant="secondary" size="sm">
              {item.ingredients_count || 0} ingredient(s)
            </Badge>
          </View>
        </View>
        <View style={styles.categoryActions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => openEditModal(item)}
          >
            <Icon name="edit" size={16} color={colors.primary} />
            <Text style={styles.actionText}>Modifier</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => handleDelete(item)}
          >
            <Icon name="trash" size={16} color={colors.error} />
            <Text style={[styles.actionText, { color: colors.error }]}>Supprimer</Text>
          </TouchableOpacity>
        </View>
      </Card>
    </TouchableOpacity>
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
          <Icon name="tag" size={22} color={colors.primary} />
          <Text style={styles.title}>Categories</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Info banner */}
      <View style={styles.infoBanner}>
        <Icon name="info" size={16} color={colors.info} />
        <Text style={styles.infoText}>
          Appuyez pour modifier, maintenez pour supprimer
        </Text>
      </View>

      {/* Categories list */}
      <FlatList
        data={categories}
        keyExtractor={(item) => item.id}
        renderItem={renderCategoryItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="tag" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune categorie</Text>
            <Text style={styles.emptySubtext}>
              Creez des categories pour organiser vos ingredients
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

      {/* Create/Edit Modal */}
      <Modal visible={showModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => { setShowModal(false); resetForm(); }}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {editingCategory ? 'Modifier categorie' : 'Nouvelle categorie'}
            </Text>
            <TouchableOpacity onPress={handleSave} disabled={saving}>
              <Text style={[styles.saveText, saving && { opacity: 0.5 }]}>
                {saving ? '...' : 'Enregistrer'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <Text style={styles.fieldLabel}>Nom *</Text>
            <TextInput
              style={styles.textInput}
              value={name}
              onChangeText={setName}
              placeholder="Ex: Viandes, Legumes, Boissons..."
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput
              style={[styles.textInput, { height: 80, textAlignVertical: 'top' }]}
              value={description}
              onChangeText={setDescription}
              placeholder="Description optionnelle..."
              placeholderTextColor={colors.textMuted}
              multiline
            />

            <Text style={styles.fieldLabel}>Couleur</Text>
            <View style={styles.colorPicker}>
              {COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.colorOption,
                    { backgroundColor: c },
                    color === c && styles.colorOptionSelected,
                  ]}
                  onPress={() => setColor(c)}
                >
                  {color === c && (
                    <Icon name="check" size={16} color="#fff" />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.previewContainer}>
              <Text style={styles.fieldLabel}>Apercu</Text>
              <View style={styles.previewCard}>
                <View style={[styles.colorDot, { backgroundColor: color }]} />
                <Text style={styles.previewName}>{name || 'Nom de la categorie'}</Text>
              </View>
            </View>
          </ScrollView>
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
    width: 80,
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
  categoryCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  colorDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: spacing.sm,
    marginTop: 2,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  categoryDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  categoryMeta: {
    marginLeft: spacing.sm,
  },
  categoryActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  deleteBtn: {},
  actionText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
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
  textInput: {
    padding: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...typography.body1,
    color: colors.textPrimary,
  },
  colorPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  colorOption: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorOptionSelected: {
    borderColor: colors.textPrimary,
  },
  previewContainer: {
    marginTop: spacing.lg,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
});

export default IngredientCategoriesScreen;
