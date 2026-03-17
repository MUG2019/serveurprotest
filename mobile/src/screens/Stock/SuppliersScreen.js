/**
 * Écran de gestion des fournisseurs
 * Permet d'ajouter, modifier et consulter les fournisseurs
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
  TextInput,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import LogoutButton from '../../components/LogoutButton';
import ConnectionIndicator from '../../components/ConnectionIndicator';
import { Icon, Card, Button, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';
import { exportToCSV, EXPORT_COLUMNS } from '../../utils/export';

const SuppliersScreen = ({ navigation, onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    contact_name: '',
    phone: '',
    email: '',
    address: '',
    payment_terms: '',
    delivery_days: '',
    lead_time_days: '1',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
    setupListeners();

    return () => {
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
      SocketService.off('supplier_created', handleSupplierChange);
      SocketService.off('supplier_updated', handleSupplierChange);
      SocketService.off('supplier_deleted', handleSupplierChange);
    };
  }, []);

  const setupListeners = () => {
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);
    SocketService.on('supplier_created', handleSupplierChange);
    SocketService.on('supplier_updated', handleSupplierChange);
    SocketService.on('supplier_deleted', handleSupplierChange);
    setConnected(SocketService.isConnected());
  };

  const handleConnected = () => setConnected(true);
  const handleDisconnected = () => setConnected(false);
  const handleSupplierChange = () => loadData();

  const loadData = async () => {
    try {
      const response = await fetchFromServer('/api/stock/suppliers');
      const data = await response.json();

      if (data.success) {
        setSuppliers(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement fournisseurs:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les fournisseurs',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingSupplier(null);
    setFormData({
      name: '',
      contact_name: '',
      phone: '',
      email: '',
      address: '',
      payment_terms: '',
      delivery_days: '',
      lead_time_days: '1',
      notes: '',
    });
    setModalVisible(true);
  };

  const openEditModal = (supplier) => {
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name || '',
      contact_name: supplier.contact_name || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      payment_terms: supplier.payment_terms || '',
      delivery_days: supplier.delivery_days || '',
      lead_time_days: String(supplier.lead_time_days || 1),
      notes: supplier.notes || '',
    });
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom du fournisseur est requis',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingSupplier
        ? `/api/stock/suppliers/${editingSupplier.id}`
        : '/api/stock/suppliers';
      const method = editingSupplier ? 'PUT' : 'POST';

      const response = await fetchFromServer(url, {
        method,
        body: JSON.stringify({
          ...formData,
          lead_time_days: parseInt(formData.lead_time_days) || 1,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succès',
          text2: editingSupplier ? 'Fournisseur modifié' : 'Fournisseur créé',
        });
        setModalVisible(false);
        loadData();
      } else {
        throw new Error(data.error || 'Erreur lors de la sauvegarde');
      }
    } catch (error) {
      console.error('Erreur sauvegarde:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (supplier) => {
    Alert.alert(
      'Supprimer le fournisseur',
      `Voulez-vous vraiment désactiver "${supplier.name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetchFromServer(
                `/api/stock/suppliers/${supplier.id}`,
                { method: 'DELETE' }
              );
              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succès',
                  text2: 'Fournisseur supprimé',
                });
                loadData();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message,
              });
            }
          },
        },
      ]
    );
  };

  const renderSupplier = ({ item }) => (
    <Card style={styles.supplierCard}>
      <TouchableOpacity
        style={styles.supplierContent}
        onPress={() => openEditModal(item)}
      >
        <View style={styles.supplierHeader}>
          <View style={styles.supplierIcon}>
            <Icon name="truck" size={20} color={colors.accent} />
          </View>
          <View style={styles.supplierInfo}>
            <Text style={styles.supplierName}>{item.name}</Text>
            {item.contact_name && (
              <Text style={styles.supplierContact}>{item.contact_name}</Text>
            )}
          </View>
          {item.rating > 0 && (
            <Badge
              text={`${item.rating}/5`}
              color={item.rating >= 4 ? colors.success : colors.warning}
            />
          )}
        </View>

        <View style={styles.supplierDetails}>
          {item.phone && (
            <View style={styles.detailRow}>
              <Icon name="phone" size={14} color={colors.textLight} />
              <Text style={styles.detailText}>{item.phone}</Text>
            </View>
          )}
          {item.email && (
            <View style={styles.detailRow}>
              <Icon name="mail" size={14} color={colors.textLight} />
              <Text style={styles.detailText}>{item.email}</Text>
            </View>
          )}
          {item.lead_time_days && (
            <View style={styles.detailRow}>
              <Icon name="clock" size={14} color={colors.textLight} />
              <Text style={styles.detailText}>
                Délai: {item.lead_time_days} jour(s)
              </Text>
            </View>
          )}
        </View>

        <View style={styles.supplierStats}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{item.total_orders || 0}</Text>
            <Text style={styles.statLabel}>Commandes</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              {(item.total_purchases || 0).toLocaleString()}
            </Text>
            <Text style={styles.statLabel}>Total achats</Text>
          </View>
        </View>
      </TouchableOpacity>

      {(item.overall_score > 0 || item.quality_score > 0) && (
        <View style={styles.scoreRow}>
          <Text style={styles.scoreLabel}>Score:</Text>
          <Text style={[styles.scoreValue, { color: (item.overall_score || 0) >= 4 ? colors.success : (item.overall_score || 0) >= 3 ? colors.warning : colors.error }]}>
            {(item.overall_score || 0).toFixed(1)}/5
          </Text>
          <TouchableOpacity
            style={styles.evalLink}
            onPress={() => navigation.navigate('SupplierEvaluations', { supplierId: item.id })}
          >
            <Text style={styles.evalLinkText}>Voir evaluations →</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.supplierActions}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => openEditModal(item)}
        >
          <Icon name="edit-2" size={16} color={colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => navigation.navigate('SupplierEvaluations', { supplierId: item.id })}
        >
          <Icon name="star" size={16} color={colors.warning} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.deleteButton]}
          onPress={() => handleDelete(item)}
        >
          <Icon name="trash-2" size={16} color={colors.error} />
        </TouchableOpacity>
      </View>
    </Card>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Icon name="loader" size={40} color={colors.accent} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tête */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Fournisseurs</Text>
            <Text style={styles.subtitle}>{suppliers.length} fournisseur(s)</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.exportButton}
            onPress={() => exportToCSV(suppliers, EXPORT_COLUMNS.suppliers, 'fournisseurs')}
          >
            <Icon name="download" size={18} color={colors.primary} />
          </TouchableOpacity>
          <ConnectionIndicator connected={connected} />
          <LogoutButton onLogout={onLogout} />
        </View>
      </View>

      {/* Barre de recherche */}
      <View style={styles.searchContainer}>
        <Icon name="search" size={18} color={colors.textLight} />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher un fournisseur..."
          placeholderTextColor={colors.textLight}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="x" size={18} color={colors.textLight} />
          </TouchableOpacity>
        )}
      </View>

      {/* Liste des fournisseurs */}
      <FlatList
        data={suppliers.filter(s =>
          s.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.contact_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.phone?.includes(searchQuery) ||
          s.email?.toLowerCase().includes(searchQuery.toLowerCase())
        )}
        renderItem={renderSupplier}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="truck" size={48} color={colors.textLight} />
            <Text style={styles.emptyText}>Aucun fournisseur</Text>
            <Text style={styles.emptySubtext}>
              Ajoutez vos fournisseurs pour mieux gérer vos achats
            </Text>
          </View>
        }
      />

      {/* Bouton d'ajout */}
      <TouchableOpacity style={styles.fab} onPress={openCreateModal}>
        <Icon name="plus" size={24} color={colors.surface} />
      </TouchableOpacity>

      {/* Modal de création/édition */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingSupplier ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
              contentContainerStyle={styles.modalBodyContent}
            >
              <View style={styles.formGroup}>
                <Text style={styles.label}>Nom *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.name}
                  onChangeText={(text) => setFormData({ ...formData, name: text })}
                  placeholder="Nom du fournisseur"
                  placeholderTextColor={colors.textLight}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Contact</Text>
                <TextInput
                  style={styles.input}
                  value={formData.contact_name}
                  onChangeText={(text) =>
                    setFormData({ ...formData, contact_name: text })
                  }
                  placeholder="Nom du contact"
                  placeholderTextColor={colors.textLight}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Téléphone</Text>
                <TextInput
                  style={styles.input}
                  value={formData.phone}
                  onChangeText={(text) => setFormData({ ...formData, phone: text })}
                  placeholder="Numéro de téléphone"
                  placeholderTextColor={colors.textLight}
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={formData.email}
                  onChangeText={(text) => setFormData({ ...formData, email: text })}
                  placeholder="Email"
                  placeholderTextColor={colors.textLight}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Adresse</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  value={formData.address}
                  onChangeText={(text) =>
                    setFormData({ ...formData, address: text })
                  }
                  placeholder="Adresse complète"
                  placeholderTextColor={colors.textLight}
                  multiline
                  numberOfLines={2}
                />
              </View>

              <View style={styles.formRow}>
                <View style={[styles.formGroup, { flex: 1, marginRight: spacing.sm }]}>
                  <Text style={styles.label}>Délai livraison (jours)</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.lead_time_days}
                    onChangeText={(text) =>
                      setFormData({ ...formData, lead_time_days: text })
                    }
                    placeholder="1"
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.label}>Jours de livraison</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.delivery_days}
                    onChangeText={(text) =>
                      setFormData({ ...formData, delivery_days: text })
                    }
                    placeholder="Lun-Ven"
                    placeholderTextColor={colors.textLight}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Conditions de paiement</Text>
                <TextInput
                  style={styles.input}
                  value={formData.payment_terms}
                  onChangeText={(text) =>
                    setFormData({ ...formData, payment_terms: text })
                  }
                  placeholder="Ex: Net 30 jours"
                  placeholderTextColor={colors.textLight}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Notes</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  value={formData.notes}
                  onChangeText={(text) => setFormData({ ...formData, notes: text })}
                  placeholder="Notes additionnelles"
                  placeholderTextColor={colors.textLight}
                  multiline
                  numberOfLines={3}
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => setModalVisible(false)}
                style={{ flex: 1, marginRight: spacing.sm }}
              />
              <Button
                title={saving ? 'Enregistrement...' : 'Enregistrer'}
                onPress={handleSave}
                disabled={saving}
                style={{ flex: 1 }}
              />
            </View>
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
    marginTop: spacing.md,
    ...typography.body,
    color: colors.textLight,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    padding: spacing.sm,
    marginRight: spacing.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  exportButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg || colors.primary + '15',
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textLight,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    paddingVertical: spacing.xs,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  supplierCard: {
    marginBottom: spacing.md,
    padding: 0,
    overflow: 'hidden',
  },
  supplierContent: {
    padding: spacing.md,
  },
  supplierHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  supplierIcon: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.md,
    backgroundColor: colors.accent + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  supplierInfo: {
    flex: 1,
  },
  supplierName: {
    ...typography.h4,
    color: colors.text,
  },
  supplierContact: {
    ...typography.caption,
    color: colors.textLight,
  },
  supplierDetails: {
    marginBottom: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  detailText: {
    ...typography.small,
    color: colors.textLight,
    marginLeft: spacing.xs,
  },
  supplierStats: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    marginTop: spacing.sm,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h4,
    color: colors.accent,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textLight,
  },
  supplierActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  actionButton: {
    flex: 1,
    padding: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButton: {
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  scoreLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  scoreValue: {
    ...typography.body1,
    fontWeight: '700',
  },
  evalLink: {
    marginLeft: 'auto',
  },
  evalLinkText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xl * 2,
  },
  emptyText: {
    ...typography.h3,
    color: colors.textLight,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textLight,
    textAlign: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xl,
  },
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.text,
  },
  modalBody: {
    padding: spacing.md,
    maxHeight: '70%',
  },
  modalBodyContent: {
    paddingBottom: spacing.xl,
  },
  modalFooter: {
    flexDirection: 'row',
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  formGroup: {
    marginBottom: spacing.md,
  },
  formRow: {
    flexDirection: 'row',
  },
  label: {
    ...typography.label,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    ...typography.body,
    color: colors.text,
  },
  multilineInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});

export default SuppliersScreen;
