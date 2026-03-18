/**
 * Ecran de gestion des tables du restaurant
 * Supporte les zones et les noms de tables texte
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { isSmallScreen } from '../../utils/responsive';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const TablesManagementScreen = ({ navigation }) => {
  const [tables, setTables] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [saving, setSaving] = useState(false);
  const [selectedZoneFilter, setSelectedZoneFilter] = useState('all');
  const [formData, setFormData] = useState({
    table_name: '',
    zone_id: '',
    capacity: '4',
  });

  useEffect(() => {
    loadData();
    setupListeners();

    return () => {
      SocketService.off('table_updated', handleTableUpdated);
      SocketService.off('table_created', handleTableCreated);
      SocketService.off('table_deleted', handleTableDeleted);
      SocketService.off('tables_reset', handleTablesReset);
    };
  }, []);

  const loadData = async () => {
    try {
      const [tablesRes, zonesRes] = await Promise.all([
        fetchFromServer(`/api/tables`),
        fetchFromServer(`/api/zones`),
      ]);

      const tablesData = await tablesRes.json();
      const zonesData = await zonesRes.json();

      if (tablesData.success) {
        setTables(tablesData.data);
      }
      if (zonesData.success) {
        setZones(zonesData.data);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les donnees',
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

  const setupListeners = () => {
    SocketService.on('table_updated', handleTableUpdated);
    SocketService.on('table_created', handleTableCreated);
    SocketService.on('table_deleted', handleTableDeleted);
    SocketService.on('tables_reset', handleTablesReset);
  };

  const handleTableUpdated = (table) => {
    setTables(prev => prev.map(t => t.id === table.id ? table : t));
  };

  const handleTableCreated = (table) => {
    setTables(prev => [...prev, table]);
  };

  const handleTableDeleted = ({ id }) => {
    setTables(prev => prev.filter(t => t.id !== id));
  };

  const handleTablesReset = ({ tables: newTables }) => {
    setTables(newTables);
  };

  const handleAdd = () => {
    setEditingTable(null);
    setFormData({
      table_name: '',
      zone_id: zones.length > 0 ? zones[0].id : '',
      capacity: '4',
    });
    setShowModal(true);
  };

  const handleEdit = (table) => {
    setEditingTable(table);
    setFormData({
      table_name: table.table_name || '',
      zone_id: table.zone_id || '',
      capacity: (table.capacity || 4).toString(),
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formData.table_name.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom de la table est requis',
      });
      return;
    }

    // Verifier si le nom existe deja
    const existingTable = tables.find(
      t => t.table_name.toLowerCase() === formData.table_name.trim().toLowerCase() &&
           (!editingTable || t.id !== editingTable.id)
    );

    if (existingTable) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Ce nom de table existe deja',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingTable
        ? `/api/tables/${editingTable.id}`
        : `/api/tables`;

      const response = await fetchFromServer(url, {
        method: editingTable ? 'PATCH' : 'POST',
        body: JSON.stringify({
          table_name: formData.table_name.trim(),
          zone_id: formData.zone_id || null,
          capacity: parseInt(formData.capacity) || 4,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingTable ? 'Table modifiee' : 'Table creee',
        });
        setShowModal(false);
        loadData();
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

  const handleResetTable = async (table) => {
    try {
            const response = await fetchFromServer(`/api/tables/${table.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'free' }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Table liberee',
          text2: `${table.table_name} est maintenant libre`,
        });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de liberer la table',
      });
    }
  };

  const handleDeleteTable = (table) => {
    Alert.alert(
      'Supprimer la table',
      `Voulez-vous vraiment supprimer "${table.table_name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/tables/${table.id}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({ type: 'success', text1: 'Table supprimee' });
                loadData();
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

  const handleResetAll = () => {
    Alert.alert(
      'Reinitialiser toutes les tables',
      'Toutes les tables seront marquees comme libres. Continuer ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Reinitialiser',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/tables/reset`, {
                method: 'POST',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Tables reinitialisees',
                  text2: 'Toutes les tables sont libres',
                });
                loadData();
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible de reinitialiser',
              });
            }
          },
        },
      ]
    );
  };

  const getStatusVariant = (status) => {
    switch (status) {
      case 'free': return 'success';
      case 'occupied': return 'warning';
      case 'waiting_payment': return 'info';
      default: return 'default';
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'free': return 'Libre';
      case 'occupied': return 'Occupee';
      case 'waiting_payment': return 'Attente paiement';
      default: return status;
    }
  };

  const filteredTables = selectedZoneFilter === 'all'
    ? tables
    : selectedZoneFilter === 'none'
    ? tables.filter(t => !t.zone_id)
    : tables.filter(t => t.zone_id === selectedZoneFilter);

  const renderTable = ({ item }) => (
    <Card style={styles.tableCard} variant="outlined" padding="none">
      {item.zone_color && (
        <View style={[styles.zoneStripe, { backgroundColor: item.zone_color }]} />
      )}
      <View style={styles.tableContent}>
        <View style={styles.tableHeader}>
          <Text style={styles.tableName}>{item.table_name}</Text>
          <Badge
            label={getStatusLabel(item.status)}
            variant={getStatusVariant(item.status)}
            size="sm"
          />
        </View>

        <View style={styles.tableMeta}>
          {item.zone_name && (
            <Text style={styles.zoneLabel}>{item.zone_name}</Text>
          )}
          <View style={styles.capacityContainer}>
            <Icon name="users" size={12} color={colors.textTertiary} />
            <Text style={styles.capacityLabel}>{item.capacity || 4} places</Text>
          </View>
        </View>

        <View style={styles.tableActions}>
          <Button
            size="sm"
            variant="secondary"
            icon="edit"
            title={isSmallScreen ? '' : 'Modifier'}
            onPress={() => handleEdit(item)}
            style={styles.actionBtn}
          />
          <Button
            size="sm"
            variant="outline"
            icon="refresh"
            title={isSmallScreen ? '' : 'Liberer'}
            onPress={() => handleResetTable(item)}
            style={styles.actionBtn}
          />
          <Button
            size="sm"
            variant="danger"
            icon="delete"
            onPress={() => handleDeleteTable(item)}
            style={styles.deleteBtn}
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
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Tables</Text>
        <Button
          size="sm"
          variant="primary"
          icon="add"
          title="Ajouter"
          onPress={handleAdd}
        />
      </View>

      {/* Filtre par zone */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          <TouchableOpacity
            style={[styles.filterChip, selectedZoneFilter === 'all' && styles.filterChipActive]}
            onPress={() => setSelectedZoneFilter('all')}
          >
            <Text style={[styles.filterChipText, selectedZoneFilter === 'all' && styles.filterChipTextActive]}>
              Toutes ({tables.length})
            </Text>
          </TouchableOpacity>
          {zones.map(zone => {
            const count = tables.filter(t => t.zone_id === zone.id).length;
            return (
              <TouchableOpacity
                key={zone.id}
                style={[
                  styles.filterChip,
                  selectedZoneFilter === zone.id && styles.filterChipActive,
                  { borderColor: zone.color },
                ]}
                onPress={() => setSelectedZoneFilter(zone.id)}
              >
                <View style={[styles.filterDot, { backgroundColor: zone.color }]} />
                <Text style={[styles.filterChipText, selectedZoneFilter === zone.id && styles.filterChipTextActive]}>
                  {zone.name} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={[styles.filterChip, selectedZoneFilter === 'none' && styles.filterChipActive]}
            onPress={() => setSelectedZoneFilter('none')}
          >
            <Text style={[styles.filterChipText, selectedZoneFilter === 'none' && styles.filterChipTextActive]}>
              Sans zone ({tables.filter(t => !t.zone_id).length})
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Action reinitialiser */}
      <Button
        variant="outline"
        icon="refresh"
        title="Reinitialiser toutes les tables"
        onPress={handleResetAll}
        style={styles.resetAllBtn}
      />

      <FlatList
        data={filteredTables}
        renderItem={renderTable}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        numColumns={2}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="table" size={48} color={colors.textTertiary} />
            <Text style={styles.emptyText}>Aucune table</Text>
            <Text style={styles.emptySubText}>Appuyez sur "Ajouter" pour creer une table</Text>
          </View>
        }
      />

      {/* Modal d'ajout/modification */}
      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Card style={styles.modalContent} variant="elevated" padding="lg">
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingTable ? 'Modifier la table' : 'Nouvelle table'}
              </Text>
              <TouchableOpacity
                onPress={() => setShowModal(false)}
                style={styles.closeButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Input
                label="Nom de la table *"
                value={formData.table_name}
                onChangeText={(text) => setFormData({ ...formData, table_name: text })}
                placeholder="Ex: T1, A3, VIP1, Terrasse-2..."
                leftIcon="table"
              />

              <Text style={styles.label}>Zone</Text>
              <View style={styles.zoneSelector}>
                <TouchableOpacity
                  style={[
                    styles.zoneOption,
                    !formData.zone_id && styles.zoneOptionSelected,
                  ]}
                  onPress={() => setFormData({ ...formData, zone_id: '' })}
                >
                  <Text style={[styles.zoneOptionText, !formData.zone_id && styles.zoneOptionTextSelected]}>
                    Aucune
                  </Text>
                </TouchableOpacity>
                {zones.map(zone => (
                  <TouchableOpacity
                    key={zone.id}
                    style={[
                      styles.zoneOption,
                      formData.zone_id === zone.id && styles.zoneOptionSelected,
                      { borderLeftColor: zone.color, borderLeftWidth: 4 },
                    ]}
                    onPress={() => setFormData({ ...formData, zone_id: zone.id })}
                  >
                    <Text style={[styles.zoneOptionText, formData.zone_id === zone.id && styles.zoneOptionTextSelected]}>
                      {zone.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Input
                label="Capacite (nombre de places)"
                value={formData.capacity}
                onChangeText={(text) => setFormData({ ...formData, capacity: text })}
                placeholder="4"
                keyboardType="number-pad"
                leftIcon="users"
              />
            </ScrollView>

            <View style={styles.modalButtons}>
              <Button
                variant="ghost"
                title="Annuler"
                onPress={() => setShowModal(false)}
                style={styles.cancelButton}
              />
              <Button
                variant="primary"
                title={saving ? 'Enregistrement...' : 'Enregistrer'}
                onPress={handleSave}
                disabled={saving}
                loading={saving}
                icon="save"
                style={styles.saveButton}
              />
            </View>
          </Card>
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
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
  },
  backText: {
    ...typography.body1,
    color: colors.primary,
    marginLeft: spacing.xs,
  },
  title: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  filterBar: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
  },
  filterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    flexDirection: 'row',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.textWhite,
  },
  filterDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  resetAllBtn: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  list: {
    padding: spacing.lg,
  },
  tableCard: {
    flex: 0.5,
    margin: spacing.xs + 2,
    overflow: 'hidden',
  },
  zoneStripe: {
    height: 6,
  },
  tableContent: {
    padding: spacing.md,
  },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  tableName: {
    ...typography.h5,
    color: colors.textPrimary,
    flex: 1,
    marginRight: spacing.sm,
  },
  tableMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  zoneLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  capacityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  capacityLabel: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  tableActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  actionBtn: {
    flex: 1,
  },
  deleteBtn: {
    paddingHorizontal: spacing.sm,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
    marginTop: spacing.md,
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
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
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
  zoneSelector: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  zoneOption: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  zoneOptionSelected: {
    backgroundColor: colors.primaryBg,
    borderColor: colors.primary,
  },
  zoneOptionText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  zoneOptionTextSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  cancelButton: {
    flex: 1,
  },
  saveButton: {
    flex: 1,
  },
});

export default TablesManagementScreen;
