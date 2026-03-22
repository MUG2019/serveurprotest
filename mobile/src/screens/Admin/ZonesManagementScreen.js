/**
 * Ecran de gestion des zones du restaurant
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  RefreshControl,
  Alert,
  ScrollView,
  StatusBar,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { Icon, Button, Card, Input } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';

const ZONE_COLORS = [
  '#3498db', // Bleu
  '#2ecc71', // Vert
  '#e74c3c', // Rouge
  '#f39c12', // Orange
  '#9b59b6', // Violet
  '#1abc9c', // Turquoise
  '#e67e22', // Orange fonce
  '#34495e', // Gris
];

const ZonesManagementScreen = ({ navigation, currentUser }) => {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingZone, setEditingZone] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    color: '#3498db',
  });

  useEffect(() => {
    loadZones();
  }, []);

  const loadZones = async () => {
    try {
            const response = await fetchFromServer(`/api/zones`);
      const data = await response.json();

      if (data.success) {
        setZones(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les zones',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadZones();
  }, []);

  const handleAdd = () => {
    setEditingZone(null);
    setFormData({
      name: '',
      description: '',
      color: '#3498db',
    });
    setShowModal(true);
  };

  const handleEdit = (zone) => {
    setEditingZone(zone);
    setFormData({
      name: zone.name || '',
      description: zone.description || '',
      color: zone.color || '#3498db',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom de la zone est requis',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingZone
        ? `/api/zones/${editingZone.id}`
        : `/api/zones`;

      const response = await fetchFromServer(url, {
        method: editingZone ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim(),
          color: formData.color,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingZone ? 'Zone modifiee' : 'Zone creee',
        });
        setShowModal(false);
        loadZones();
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

  const handleDelete = (zone) => {
    Alert.alert(
      'Supprimer la zone',
      `Voulez-vous supprimer la zone "${zone.name}" ?\n\nLes tables de cette zone seront conservees mais n'auront plus de zone assignee.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/zones/${zone.id}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({ type: 'success', text1: 'Zone supprimee' });
                loadZones();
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

  const renderZone = ({ item }) => (
    <View style={styles.zoneCard}>
      <View style={[styles.colorIndicator, { backgroundColor: item.color || '#3498db' }]} />
      <View style={styles.zoneInfo}>
        <Text style={styles.zoneName}>{item.name}</Text>
        {item.description && (
          <Text style={styles.zoneDescription}>{item.description}</Text>
        )}
      </View>
      <View style={styles.zoneActions}>
        <TouchableOpacity style={styles.editBtn} onPress={() => handleEdit(item)}>
          <Text style={styles.editBtnText}>Modifier</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)}>
          <Text style={styles.deleteBtnText}>X</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Zones</Text>
        <Button
          title="Ajouter"
          icon="plus"
          onPress={handleAdd}
          size="small"
        />
      </View>

      {/* Info */}
      <View style={styles.infoCard}>
        <View style={styles.infoIconContainer}>
          <Icon name="info" size={16} color={colors.info} />
        </View>
        <Text style={styles.infoText}>
          Les zones permettent d'organiser les tables par espace (Terrasse, Salle, VIP, etc.)
          et d'assigner des serveurs a chaque zone.
        </Text>
      </View>

      <FlatList
        data={zones}
        keyExtractor={(item) => item.id}
        renderItem={renderZone}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>🗺️</Text>
            <Text style={styles.emptyText}>Aucune zone</Text>
            <Text style={styles.emptySubText}>
              Creez des zones pour organiser vos tables
            </Text>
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
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>
                {editingZone ? 'Modifier la zone' : 'Nouvelle zone'}
              </Text>
              <TouchableOpacity
                onPress={() => setShowModal(false)}
                style={styles.modalCloseButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="x" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Nom de la zone *</Text>
              <TextInput
                style={styles.input}
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="Ex: Terrasse, Salle principale, VIP..."
                placeholderTextColor={colors.textLight}
              />

              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={formData.description}
                onChangeText={(text) => setFormData({ ...formData, description: text })}
                placeholder="Description optionnelle..."
                placeholderTextColor={colors.textLight}
                multiline
                numberOfLines={2}
              />

              <Text style={styles.label}>Couleur</Text>
              <View style={styles.colorPicker}>
                {ZONE_COLORS.map((color) => (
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
                      <Text style={styles.colorCheckmark}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setShowModal(false)}
                >
                  <Text style={styles.cancelButtonText}>Annuler</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                  onPress={handleSave}
                  disabled={saving}
                >
                  <Text style={styles.saveButtonText}>
                    {saving ? 'Enregistrement...' : 'Enregistrer'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
    padding: spacing.sm,
  },
  backText: {
    ...typography.body1,
    color: colors.primary,
  },
  title: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  addButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  addButtonText: {
    ...typography.buttonSmall,
    color: colors.textWhite,
  },
  infoCard: {
    flexDirection: 'row',
    margin: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.infoBg,
    borderRadius: borderRadius.lg,
    gap: spacing.md,
  },
  infoIcon: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.info,
    backgroundColor: colors.surface,
    width: 24,
    height: 24,
    borderRadius: 12,
    textAlign: 'center',
    lineHeight: 24,
  },
  infoText: {
    ...typography.body2,
    color: colors.info,
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: 0,
  },
  zoneCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  colorIndicator: {
    width: 8,
    height: 50,
    borderRadius: 4,
    marginRight: spacing.lg,
  },
  zoneInfo: {
    flex: 1,
  },
  zoneName: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  zoneDescription: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  zoneActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  editBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primaryBg,
    borderRadius: borderRadius.sm,
  },
  editBtnText: {
    ...typography.caption,
    color: colors.primary,
  },
  deleteBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.errorBg,
    borderRadius: borderRadius.sm,
  },
  deleteBtnText: {
    ...typography.caption,
    color: colors.error,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textTertiary,
    marginTop: spacing.sm,
    textAlign: 'center',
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
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  modalTitle: {
    ...typography.h4,
    color: colors.textPrimary,
    flex: 1,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    ...typography.body1,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  textArea: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  colorPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  colorOption: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorOptionSelected: {
    borderWidth: 3,
    borderColor: colors.textWhite,
    ...shadows.md,
  },
  colorCheckmark: {
    color: colors.textWhite,
    fontSize: 18,
    fontWeight: '700',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  cancelButtonText: {
    ...typography.button,
    color: colors.textSecondary,
  },
  saveButton: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: colors.disabled,
  },
  saveButtonText: {
    ...typography.button,
    color: colors.textWhite,
  },
});

export default ZonesManagementScreen;
