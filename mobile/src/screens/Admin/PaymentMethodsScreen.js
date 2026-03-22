/**
 * Ecran de gestion des methodes de paiement
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Switch,
  Alert,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import { isSmallScreen } from '../../utils/responsive';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const PaymentMethodsScreen = ({ navigation }) => {
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingMethod, setEditingMethod] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    type: 'cash',
    enabled: true,
  });

  useEffect(() => {
    loadPaymentMethods();
  }, []);

  const loadPaymentMethods = async () => {
    try {
      // Inclure les méthodes inactives pour l'écran d'administration
      const response = await fetchFromServer(`/api/payment-methods?includeInactive=true`);
      const data = await response.json();

      if (data.success) {
        setMethods(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les methodes de paiement',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingMethod(null);
    setFormData({ name: '', type: 'cash', enabled: true });
    setShowModal(true);
  };

  const handleEdit = (method) => {
    setEditingMethod(method);
    setFormData({
      name: method.name,
      type: method.type || 'cash',
      enabled: method.is_active === 1 || method.is_active === true,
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
      const url = editingMethod
        ? `/api/payment-methods/${editingMethod.id}`
        : `/api/payment-methods`;

      const response = await fetchFromServer(url, {
        method: editingMethod ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          type: formData.type,
          is_active: formData.enabled ? 1 : 0,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingMethod ? 'Methode modifiee' : 'Methode creee',
        });
        setShowModal(false);
        loadPaymentMethods();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur sauvegarde:', error);

      // Vérifier si c'est une erreur de nom dupliqué
      const errorMessage = error.message || '';
      if (errorMessage.includes('UNIQUE constraint failed') ||
          errorMessage.includes('payment_methods.name') ||
          errorMessage.includes('ce nom existe déjà')) {
        Toast.show({
          type: 'error',
          text1: 'Nom deja utilise',
          text2: 'Une methode avec ce nom existe deja',
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: errorMessage || 'Impossible de sauvegarder',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (method) => {
    Alert.alert(
      'Supprimer',
      `Voulez-vous supprimer "${method.name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/payment-methods/${method.id}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({ type: 'success', text1: 'Supprime' });
                loadPaymentMethods();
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

  const getTypeIcon = (type) => {
    switch (type) {
      case 'cash':
        return 'cash';
      case 'card':
        return 'payment';
      case 'mobile':
        return 'phone';
      default:
        return 'more';
    }
  };

  const renderMethod = ({ item }) => {
    const isActive = item.is_active === 1 || item.is_active === true;
    return (
      <Card variant="elevated" style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardInfo}>
            <View style={styles.methodNameRow}>
              <Icon
                name={getTypeIcon(item.type)}
                size={20}
                color={colors.primary}
                style={styles.methodIcon}
              />
              <Text style={styles.methodName}>{item.name}</Text>
            </View>
            <Text style={styles.methodType}>
              {item.type === 'cash' ? 'Especes' : item.type === 'card' ? 'Carte' : item.type === 'mobile' ? 'Mobile' : 'Autre'}
            </Text>
          </View>
          <Badge
            label={isActive ? 'Actif' : 'Inactif'}
            variant={isActive ? 'success' : 'error'}
            icon={isActive ? 'checkCircle' : 'xCircle'}
          />
        </View>
        <View style={styles.cardActions}>
          <Button
            title="Modifier"
            variant="outline"
            size="sm"
            icon="edit"
            onPress={() => handleEdit(item)}
            style={styles.actionButton}
          />
          <Button
            title="Supprimer"
            variant="danger"
            size="sm"
            icon="delete"
            onPress={() => handleDelete(item)}
            style={styles.actionButton}
          />
        </View>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="refresh" size={48} color={colors.primary} />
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
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="payment" size={isSmallScreen ? 20 : 24} color={colors.primary} style={styles.titleIcon} />
          <Text style={styles.title}>Methodes de Paiement</Text>
        </View>
        <Button
          title={isSmallScreen ? '' : 'Ajouter'}
          icon="add"
          size="sm"
          onPress={handleAdd}
        />
      </View>

      <FlatList
        data={methods}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderMethod}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="payment" size={64} color={colors.textTertiary} />
            <Text style={styles.emptyText}>Aucune methode de paiement</Text>
            <Text style={styles.emptySubText}>Ajoutez-en une pour commencer</Text>
            <Button
              title="Ajouter une methode"
              icon="add"
              onPress={handleAdd}
              style={styles.emptyButton}
            />
          </View>
        }
      />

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
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingMethod ? 'Modifier la methode' : 'Nouvelle methode'}
              </Text>
              <TouchableOpacity
                onPress={() => setShowModal(false)}
                style={styles.closeButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Input
                label="Nom"
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="Ex: Especes, Carte bancaire..."
                leftIcon="payment"
              />

              <Text style={styles.label}>Type</Text>
              <View style={styles.typeSelector}>
                {['cash', 'card', 'mobile', 'other'].map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.typeButton, formData.type === type && styles.typeButtonActive]}
                    onPress={() => setFormData({ ...formData, type })}
                  >
                    <Icon
                      name={getTypeIcon(type)}
                      size={18}
                      color={formData.type === type ? colors.textWhite : colors.textSecondary}
                      style={styles.typeIcon}
                    />
                    <Text style={[styles.typeButtonText, formData.type === type && styles.typeButtonTextActive]}>
                      {type === 'cash' ? 'Especes' : type === 'card' ? 'Carte' : type === 'mobile' ? 'Mobile' : 'Autre'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.switchRow}>
                <View style={styles.switchLabel}>
                  <Icon name="toggle" size={20} color={colors.textSecondary} style={styles.switchIcon} />
                  <Text style={styles.label}>Active</Text>
                </View>
                <Switch
                  value={formData.enabled}
                  onValueChange={(value) => setFormData({ ...formData, enabled: value })}
                  trackColor={{ false: colors.border, true: colors.primaryLight }}
                  thumbColor={formData.enabled ? colors.primary : colors.textLight}
                />
              </View>

              <View style={styles.modalButtons}>
                <Button
                  title="Annuler"
                  variant="ghost"
                  onPress={() => setShowModal(false)}
                  style={styles.modalButton}
                />
                <Button
                  title={saving ? 'Enregistrement...' : 'Enregistrer'}
                  icon={saving ? 'refresh' : 'save'}
                  onPress={handleSave}
                  disabled={saving}
                  loading={saving}
                  style={styles.modalButton}
                />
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
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  titleIcon: {
    marginRight: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    marginBottom: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  cardInfo: {
    flex: 1,
    marginRight: spacing.md,
  },
  methodNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  methodIcon: {
    marginRight: spacing.sm,
  },
  methodName: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  methodType: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginLeft: spacing.xl + spacing.sm,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  actionButton: {
    minWidth: isSmallScreen ? 100 : 120,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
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
  closeButton: {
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
  typeSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  typeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  typeButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeIcon: {
    marginRight: spacing.xs,
  },
  typeButtonText: {
    ...typography.buttonSmall,
    color: colors.textSecondary,
  },
  typeButtonTextActive: {
    color: colors.textWhite,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xl,
    paddingVertical: spacing.sm,
  },
  switchLabel: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchIcon: {
    marginRight: spacing.sm,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  modalButton: {
    flex: 1,
  },
});

export default PaymentMethodsScreen;
