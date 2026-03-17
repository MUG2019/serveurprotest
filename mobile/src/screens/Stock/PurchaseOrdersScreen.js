/**
 * Ecran gestion des commandes d'achat (Purchase Orders)
 * Workflow complet: brouillon -> soumis -> approuve -> recu -> facture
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
  Alert,
  Modal,
  ScrollView,
  TextInput,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button, DatePicker } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const STATUSES = [
  { key: 'all', label: 'Toutes' },
  { key: 'draft', label: 'Brouillon' },
  { key: 'submitted', label: 'Soumise' },
  { key: 'approved', label: 'Approuvee' },
  { key: 'received', label: 'Recue' },
  { key: 'invoiced', label: 'Facturee' },
];

const PRIORITIES = [
  { key: 'normal', label: 'Normale', color: colors.info },
  { key: 'high', label: 'Haute', color: colors.warning },
  { key: 'urgent', label: 'Urgente', color: colors.error },
];

const PurchaseOrdersScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Create form state
  const [suppliers, setSuppliers] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [formSupplierId, setFormSupplierId] = useState('');
  const [formPriority, setFormPriority] = useState('normal');
  const [formNotes, setFormNotes] = useState('');
  const [formExpectedDate, setFormExpectedDate] = useState('');
  const [formItems, setFormItems] = useState([]);
  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  const [showIngredientPicker, setShowIngredientPicker] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveItems, setReceiveItems] = useState([]);
  const [receiving, setReceiving] = useState(false);

  useEffect(() => {
    loadData();
  }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?status=${filter}` : '';
      const [ordersRes, statsRes] = await Promise.all([
        fetchFromServer(`/api/stock/purchase-orders${params}`),
        fetchFromServer('/api/stock/purchase-orders/stats'),
      ]);

      const ordersData = await ordersRes.json();
      const statsData = await statsRes.json();

      if (ordersData.success) setOrders(ordersData.data || []);
      if (statsData.success) setStats(statsData.data);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les commandes' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadFormData = async () => {
    try {
      const [suppRes, ingRes] = await Promise.all([
        fetchFromServer('/api/stock/suppliers'),
        fetchFromServer('/api/stock/ingredients'),
      ]);
      const suppData = await suppRes.json();
      const ingData = await ingRes.json();
      if (suppData.success) setSuppliers(suppData.data || []);
      if (ingData.success) setIngredients(ingData.data || []);
    } catch (error) {
      console.error('Erreur chargement formulaire:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [filter]);

  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
    });
  };

  const getStatusBadge = (status) => {
    const map = {
      draft: { variant: 'secondary', label: 'Brouillon' },
      submitted: { variant: 'info', label: 'Soumise' },
      approved: { variant: 'warning', label: 'Approuvee' },
      partially_received: { variant: 'warning', label: 'Partielle' },
      received: { variant: 'success', label: 'Recue' },
      invoiced: { variant: 'success', label: 'Facturee' },
      cancelled: { variant: 'error', label: 'Annulee' },
    };
    const s = map[status] || { variant: 'secondary', label: status };
    return <Badge variant={s.variant} size="sm">{s.label}</Badge>;
  };

  const getPriorityBadge = (priority) => {
    const p = PRIORITIES.find(pr => pr.key === priority) || PRIORITIES[0];
    const variant = priority === 'urgent' ? 'error' : priority === 'high' ? 'warning' : 'info';
    return <Badge variant={variant} size="sm">{p.label}</Badge>;
  };

  const getNextStatuses = (currentStatus) => {
    const transitions = {
      draft: ['submitted', 'cancelled'],
      submitted: ['approved', 'cancelled'],
      approved: ['received', 'partially_received', 'cancelled'],
      partially_received: ['received'],
      received: ['invoiced'],
    };
    return transitions[currentStatus] || [];
  };

  const statusLabels = {
    submitted: 'Soumettre',
    approved: 'Approuver',
    partially_received: 'Reception partielle',
    received: 'Marquer recue',
    invoiced: 'Marquer facturee',
    cancelled: 'Annuler',
  };

  const openReceiveModal = async (order) => {
    setShowActionsModal(false);
    try {
      const res = await fetchFromServer(`/api/stock/purchase-orders/${order.id}`);
      const data = await res.json();
      if (data.success && data.data?.items) {
        setReceiveItems(data.data.items.map(i => ({
          id: i.id, ingredient_id: i.ingredient_id, name: i.ingredient_name || i.name,
          unit: i.unit, ordered_qty: i.quantity || i.ordered_quantity,
          already_received: i.received_quantity || 0,
          receive_qty: '',
        })));
        setShowReceiveModal(true);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les articles' });
    }
  };

  const handleReceive = async () => {
    const items = receiveItems.filter(i => parseFloat(i.receive_qty) > 0).map(i => ({
      item_id: i.id, ingredient_id: i.ingredient_id, received_quantity: parseFloat(i.receive_qty),
    }));
    if (items.length === 0) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Saisissez au moins une quantite' }); return;
    }
    setReceiving(true);
    try {
      const res = await fetchFromServer(`/api/stock/purchase-orders/${selectedOrder.id}/receive`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ received_items: items }),
      });
      const data = await res.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Reception enregistree' });
        setShowReceiveModal(false); loadData();
      } else throw new Error(data.error);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec reception' });
    } finally { setReceiving(false); }
  };

  const handleStatusChange = async (order, newStatus) => {
    try {
      const response = await fetchFromServer(`/api/stock/purchase-orders/${order.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: `Commande ${statusLabels[newStatus] || newStatus}` });
        setShowActionsModal(false);
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Impossible de modifier le statut' });
    }
  };

  const handleCreate = async () => {
    if (!formSupplierId) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Selectionnez un fournisseur' });
      return;
    }
    if (formItems.length === 0) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Ajoutez au moins un article' });
      return;
    }

    setCreating(true);
    try {
      const response = await fetchFromServer('/api/stock/purchase-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplier_id: formSupplierId,
          priority: formPriority,
          expected_delivery_date: formExpectedDate || null,
          notes: formNotes,
          items: formItems.map(i => ({
            ingredient_id: i.ingredient_id,
            quantity: parseFloat(i.quantity) || 0,
            unit_price: parseFloat(i.unit_price) || 0,
          })),
        }),
      });
      const data = await response.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Commande creee' });
        resetForm();
        setShowCreateModal(false);
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Impossible de creer' });
    } finally {
      setCreating(false);
    }
  };

  const resetForm = () => {
    setFormSupplierId('');
    setFormPriority('normal');
    setFormNotes('');
    setFormExpectedDate('');
    setFormItems([]);
  };

  const addItem = (ingredient) => {
    if (formItems.find(i => i.ingredient_id === ingredient.id)) return;
    setFormItems([...formItems, {
      ingredient_id: ingredient.id,
      name: ingredient.name,
      unit: ingredient.unit,
      quantity: '',
      unit_price: ingredient.unit_price?.toString() || '',
    }]);
    setShowIngredientPicker(false);
  };

  const updateItem = (index, field, value) => {
    const updated = [...formItems];
    updated[index] = { ...updated[index], [field]: value };
    setFormItems(updated);
  };

  const removeItem = (index) => {
    setFormItems(formItems.filter((_, i) => i !== index));
  };

  const renderOrderItem = ({ item }) => (
    <TouchableOpacity
      onPress={() => {
        setSelectedOrder(item);
        setShowActionsModal(true);
      }}
      activeOpacity={0.7}
    >
      <Card variant="outlined" style={styles.orderCard}>
        <View style={styles.orderHeader}>
          <View style={styles.orderInfo}>
            <Text style={styles.orderRef}>
              {item.reference || `CMD-${item.id.substring(0, 8)}`}
            </Text>
            <Text style={styles.orderDate}>{formatDate(item.created_at)}</Text>
          </View>
          <View style={styles.badgeRow}>
            {getPriorityBadge(item.priority)}
            {getStatusBadge(item.status)}
          </View>
        </View>

        <View style={styles.orderDetails}>
          <View style={styles.detailRow}>
            <Icon name="user" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>{item.supplier_name || 'Non specifie'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Icon name="package" size={14} color={colors.textSecondary} />
            <Text style={styles.detailText}>{item.items_count || 0} article(s)</Text>
          </View>
          {item.expected_delivery_date && (
            <View style={styles.detailRow}>
              <Icon name="clock" size={14} color={colors.textSecondary} />
              <Text style={styles.detailText}>Livraison: {formatDate(item.expected_delivery_date)}</Text>
            </View>
          )}
        </View>

        <View style={styles.orderFooter}>
          <View>
            <Text style={styles.totalLabel}>Total HT</Text>
            <Text style={styles.totalAmount}>{formatCurrency(item.total_amount)}</Text>
          </View>
          {item.total_with_tax > 0 && item.total_with_tax !== item.total_amount && (
            <View>
              <Text style={styles.totalLabel}>Total TTC</Text>
              <Text style={styles.totalAmountTTC}>{formatCurrency(item.total_with_tax)}</Text>
            </View>
          )}
        </View>
      </Card>
    </TouchableOpacity>
  );

  const renderStats = () => {
    if (!stats) return null;
    // Calculer les commandes en cours (brouillon + soumise + approuvée)
    const pendingCount = (stats.draft_count || 0) + (stats.submitted_count || 0) + (stats.approved_count || 0);
    // Utiliser grand_total pour le montant total
    const totalAmount = stats.grand_total || stats.total_amount || 0;
    return (
      <View style={styles.statsContainer}>
        <Card style={[styles.statCard, { backgroundColor: colors.primaryBg }]}>
          <Text style={[styles.statValue, { color: colors.primary }]}>{stats.total || 0}</Text>
          <Text style={styles.statLabel}>Commandes</Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.warningBg }]}>
          <Text style={[styles.statValue, { color: colors.warning }]}>{pendingCount}</Text>
          <Text style={styles.statLabel}>En cours</Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.successBg }]}>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {formatCurrency(totalAmount)}
          </Text>
          <Text style={styles.statLabel}>Montant total</Text>
        </Card>
      </View>
    );
  };

  const renderFilters = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
      {STATUSES.map(s => (
        <TouchableOpacity
          key={s.key}
          style={[styles.filterButton, filter === s.key && styles.filterButtonActive]}
          onPress={() => setFilter(s.key)}
        >
          <Text style={[styles.filterText, filter === s.key && styles.filterTextActive]}>{s.label}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderActionsModal = () => {
    if (!selectedOrder) return null;
    const nextStatuses = getNextStatuses(selectedOrder.status);

    return (
      <Modal visible={showActionsModal} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowActionsModal(false)}>
          <View style={styles.actionsSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>
              {selectedOrder.reference || `CMD-${selectedOrder.id.substring(0, 8)}`}
            </Text>
            <Text style={styles.sheetSubtitle}>{selectedOrder.supplier_name}</Text>

            {nextStatuses.length > 0 ? (
              nextStatuses.map(ns => (
                <TouchableOpacity
                  key={ns}
                  style={[styles.actionButton, ns === 'cancelled' && styles.actionButtonDanger]}
                  onPress={() => {
                    if (ns === 'cancelled') {
                      Alert.alert('Annuler', 'Voulez-vous annuler cette commande ?', [
                        { text: 'Non', style: 'cancel' },
                        { text: 'Oui', style: 'destructive', onPress: () => handleStatusChange(selectedOrder, ns) },
                      ]);
                    } else if (ns === 'received' || ns === 'partially_received') {
                      openReceiveModal(selectedOrder);
                    } else {
                      handleStatusChange(selectedOrder, ns);
                    }
                  }}
                >
                  <Text style={[styles.actionButtonText, ns === 'cancelled' && styles.actionButtonTextDanger]}>
                    {statusLabels[ns] || ns}
                  </Text>
                </TouchableOpacity>
              ))
            ) : (
              <Text style={styles.noActionsText}>Aucune action disponible</Text>
            )}

            <TouchableOpacity style={styles.cancelSheetButton} onPress={() => setShowActionsModal(false)}>
              <Text style={styles.cancelSheetText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  const renderCreateModal = () => {
    const selectedSupplier = suppliers.find(s => s.id === formSupplierId);

    return (
      <Modal visible={showCreateModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => { setShowCreateModal(false); resetForm(); }}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Nouvelle commande</Text>
            <TouchableOpacity onPress={handleCreate} disabled={creating}>
              <Text style={[styles.saveText, creating && { opacity: 0.5 }]}>
                {creating ? '...' : 'Creer'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 40 }}>
            {/* Supplier */}
            <Text style={styles.fieldLabel}>Fournisseur *</Text>
            <TouchableOpacity style={styles.pickerButton} onPress={() => setShowSupplierPicker(true)}>
              <Text style={selectedSupplier ? styles.pickerValue : styles.pickerPlaceholder}>
                {selectedSupplier ? selectedSupplier.name : 'Selectionnez un fournisseur'}
              </Text>
              <Icon name="chevronDown" size={16} color={colors.textSecondary} />
            </TouchableOpacity>

            {/* Priority */}
            <Text style={styles.fieldLabel}>Priorite</Text>
            <View style={styles.priorityRow}>
              {PRIORITIES.map(p => (
                <TouchableOpacity
                  key={p.key}
                  style={[styles.priorityButton, formPriority === p.key && { backgroundColor: p.color, borderColor: p.color }]}
                  onPress={() => setFormPriority(p.key)}
                >
                  <Text style={[styles.priorityText, formPriority === p.key && { color: '#fff' }]}>{p.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Expected date */}
            <DatePicker
              label="Date livraison prevue"
              value={formExpectedDate}
              onChange={setFormExpectedDate}
              placeholder="Selectionner une date"
              minDate={new Date().toISOString().split('T')[0]}
              style={{ marginTop: spacing.md }}
            />

            {/* Notes */}
            <Text style={styles.fieldLabel}>Notes</Text>
            <TextInput
              style={[styles.textInput, { height: 80, textAlignVertical: 'top' }]}
              value={formNotes}
              onChangeText={setFormNotes}
              placeholder="Notes optionnelles..."
              placeholderTextColor={colors.textMuted}
              multiline
            />

            {/* Items */}
            <View style={styles.itemsHeader}>
              <Text style={styles.fieldLabel}>Articles *</Text>
              <TouchableOpacity style={styles.addItemButton} onPress={() => setShowIngredientPicker(true)}>
                <Icon name="add" size={16} color={colors.primary} />
                <Text style={styles.addItemText}>Ajouter</Text>
              </TouchableOpacity>
            </View>

            {formItems.length === 0 && (
              <Text style={styles.noItemsText}>Aucun article ajoute</Text>
            )}

            {formItems.map((item, index) => (
              <Card key={index} variant="outlined" style={styles.formItemCard}>
                <View style={styles.formItemHeader}>
                  <Text style={styles.formItemName}>{item.name}</Text>
                  <TouchableOpacity onPress={() => removeItem(index)}>
                    <Icon name="close" size={16} color={colors.error} />
                  </TouchableOpacity>
                </View>
                <View style={styles.formItemInputs}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Quantite ({item.unit})</Text>
                    <TextInput
                      style={styles.smallInput}
                      value={item.quantity}
                      onChangeText={(v) => updateItem(index, 'quantity', v)}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Prix unit. ({currency})</Text>
                    <TextInput
                      style={styles.smallInput}
                      value={item.unit_price}
                      onChangeText={(v) => updateItem(index, 'unit_price', v)}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                </View>
              </Card>
            ))}
          </ScrollView>

          {/* Supplier Picker Modal */}
          <Modal visible={showSupplierPicker} transparent animationType="slide">
            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowSupplierPicker(false)}>
              <View style={styles.pickerSheet}>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>Choisir un fournisseur</Text>
                <FlatList
                  data={suppliers}
                  keyExtractor={i => i.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.pickerItem}
                      onPress={() => { setFormSupplierId(item.id); setShowSupplierPicker(false); }}
                    >
                      <Text style={styles.pickerItemText}>{item.name}</Text>
                      {item.id === formSupplierId && <Icon name="check" size={18} color={colors.success} />}
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={<Text style={styles.noItemsText}>Aucun fournisseur</Text>}
                />
              </View>
            </TouchableOpacity>
          </Modal>

          {/* Ingredient Picker Modal */}
          <Modal visible={showIngredientPicker} transparent animationType="slide">
            <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowIngredientPicker(false)}>
              <View style={styles.pickerSheet}>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>Ajouter un article</Text>
                <FlatList
                  data={ingredients.filter(ig => !formItems.find(fi => fi.ingredient_id === ig.id))}
                  keyExtractor={i => i.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity style={styles.pickerItem} onPress={() => addItem(item)}>
                      <View>
                        <Text style={styles.pickerItemText}>{item.name}</Text>
                        <Text style={styles.pickerItemSub}>{item.unit} - {formatCurrency(item.unit_price)}</Text>
                      </View>
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={<Text style={styles.noItemsText}>Aucun ingredient disponible</Text>}
                />
              </View>
            </TouchableOpacity>
          </Modal>
        </View>
      </Modal>
    );
  };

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

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="file" size={isSmallScreen ? 20 : 24} color={colors.primary} />
          <Text style={styles.title}>Commandes d'achat</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {renderStats()}

      {/* Barre de recherche */}
      <View style={styles.searchContainer}>
        <Icon name="search" size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher (ref, fournisseur...)"
          placeholderTextColor={colors.textMuted}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="close" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {renderFilters()}

      <FlatList
        data={orders.filter(o => {
          const q = searchQuery.toLowerCase();
          if (!q) return true;
          return (
            o.reference?.toLowerCase().includes(q) ||
            o.supplier_name?.toLowerCase().includes(q) ||
            o.id?.toLowerCase().includes(q)
          );
        })}
        keyExtractor={(item) => item.id}
        renderItem={renderOrderItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="file" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune commande</Text>
            <Text style={styles.emptySubtext}>Creez votre premiere commande d'achat</Text>
          </View>
        }
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => { loadFormData(); setShowCreateModal(true); }}
        activeOpacity={0.8}
      >
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>

      {renderActionsModal()}
      {renderCreateModal()}

      {/* Receive modal */}
      <Modal visible={showReceiveModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowReceiveModal(false)}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Reception articles</Text>
            <TouchableOpacity onPress={handleReceive} disabled={receiving}>
              <Text style={[styles.saveText, receiving && { opacity: 0.5 }]}>{receiving ? '...' : 'Valider'}</Text>
            </TouchableOpacity>
          </View>
          <FlatList data={receiveItems} keyExtractor={(i, idx) => i.id || String(idx)}
            contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
            ListHeaderComponent={
              <Text style={{ ...typography.body2, color: colors.textSecondary, marginBottom: spacing.md }}>
                Saisissez les quantites recues pour chaque article
              </Text>
            }
            renderItem={({ item, index }) => (
              <Card variant="outlined" style={{ padding: spacing.md, marginBottom: spacing.sm }}>
                <Text style={{ ...typography.body1, color: colors.textPrimary, fontWeight: '600' }}>{item.name}</Text>
                <Text style={{ ...typography.caption, color: colors.textSecondary, marginTop: 2 }}>
                  Commande: {item.ordered_qty} {item.unit} | Deja recu: {item.already_received} {item.unit}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, gap: spacing.sm }}>
                  <Text style={{ ...typography.body2, color: colors.textSecondary }}>Qte recue:</Text>
                  <TextInput
                    style={{
                      flex: 1, padding: spacing.sm, borderRadius: borderRadius.sm,
                      backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
                      ...typography.body1, color: colors.textPrimary,
                    }}
                    value={item.receive_qty}
                    onChangeText={v => {
                      const u = [...receiveItems]; u[index] = { ...u[index], receive_qty: v }; setReceiveItems(u);
                    }}
                    keyboardType="numeric"
                    placeholder={String(item.ordered_qty - item.already_received)}
                    placeholderTextColor={colors.textMuted}
                  />
                  <Text style={{ ...typography.caption, color: colors.textSecondary }}>{item.unit}</Text>
                </View>
              </Card>
            )}
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  loadingText: { ...typography.body1, color: colors.textSecondary, marginTop: spacing.md },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, ...shadows.sm,
  },
  backButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm },
  backButtonText: { ...typography.body1, color: colors.primary, marginLeft: spacing.xs },
  titleContainer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body1,
    color: colors.textPrimary,
    paddingVertical: spacing.xs,
  },
  statsContainer: { flexDirection: 'row', padding: spacing.md, gap: spacing.sm },
  statCard: { flex: 1, padding: spacing.sm, alignItems: 'center' },
  statValue: { ...typography.h6, fontWeight: 'bold' },
  statLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  filterScroll: { maxHeight: 50 },
  filterContainer: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  filterButton: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  filterButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { ...typography.body2, color: colors.textSecondary, fontWeight: '600' },
  filterTextActive: { color: colors.surface },
  listContent: { padding: spacing.md, paddingBottom: 100 },
  orderCard: { marginBottom: spacing.md, padding: spacing.md },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  orderInfo: { flex: 1 },
  orderRef: { ...typography.body1, color: colors.textPrimary, fontWeight: '700' },
  orderDate: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: spacing.xs },
  orderDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  detailText: { ...typography.caption, color: colors.textSecondary },
  orderFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border,
  },
  totalLabel: { ...typography.caption, color: colors.textSecondary },
  totalAmount: { ...typography.body1, color: colors.primary, fontWeight: 'bold' },
  totalAmountTTC: { ...typography.body1, color: colors.success, fontWeight: 'bold' },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textPrimary, marginTop: spacing.md },
  emptySubtext: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  fab: {
    position: 'absolute', bottom: spacing.xl, right: spacing.xl,
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center', ...shadows.lg,
  },
  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  actionsSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg, paddingBottom: spacing.xxl,
  },
  sheetHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', marginBottom: spacing.md,
  },
  sheetTitle: { ...typography.h6, color: colors.textPrimary, textAlign: 'center' },
  sheetSubtitle: { ...typography.body2, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md },
  actionButton: {
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md, backgroundColor: colors.primaryBg, marginTop: spacing.sm,
  },
  actionButtonDanger: { backgroundColor: colors.errorBg },
  actionButtonText: { ...typography.body1, color: colors.primary, textAlign: 'center', fontWeight: '600' },
  actionButtonTextDanger: { color: colors.error },
  noActionsText: { ...typography.body2, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
  cancelSheetButton: { marginTop: spacing.lg, paddingVertical: spacing.md, alignItems: 'center' },
  cancelSheetText: { ...typography.body1, color: colors.textSecondary },
  // Create modal
  modalContainer: { flex: 1, backgroundColor: colors.background },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  modalTitle: { ...typography.h6, color: colors.textPrimary },
  saveText: { ...typography.body1, color: colors.primary, fontWeight: '700' },
  modalBody: { flex: 1, padding: spacing.lg },
  fieldLabel: { ...typography.body2, color: colors.textPrimary, fontWeight: '600', marginTop: spacing.md, marginBottom: spacing.xs },
  pickerButton: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  pickerValue: { ...typography.body1, color: colors.textPrimary },
  pickerPlaceholder: { ...typography.body1, color: colors.textMuted },
  priorityRow: { flexDirection: 'row', gap: spacing.sm },
  priorityButton: {
    flex: 1, paddingVertical: spacing.sm, alignItems: 'center',
    borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  priorityText: { ...typography.body2, color: colors.textSecondary, fontWeight: '600' },
  textInput: {
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    ...typography.body1, color: colors.textPrimary,
  },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md },
  addItemButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm },
  addItemText: { ...typography.body2, color: colors.primary, fontWeight: '600' },
  noItemsText: { ...typography.body2, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
  formItemCard: { padding: spacing.sm, marginTop: spacing.sm },
  formItemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  formItemName: { ...typography.body2, color: colors.textPrimary, fontWeight: '600' },
  formItemInputs: { flexDirection: 'row', gap: spacing.sm },
  inputLabel: { ...typography.caption, color: colors.textSecondary, marginBottom: 2 },
  smallInput: {
    padding: spacing.sm, borderRadius: borderRadius.sm,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    ...typography.body2, color: colors.textPrimary,
  },
  // Picker sheet
  pickerSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg, maxHeight: '60%',
  },
  pickerItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  pickerItemText: { ...typography.body1, color: colors.textPrimary },
  pickerItemSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
});

export default PurchaseOrdersScreen;
