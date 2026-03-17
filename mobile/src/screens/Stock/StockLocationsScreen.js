/**
 * Ecran gestion multi-emplacement + transferts
 * - GET /api/stock/locations - Liste des emplacements
 * - POST /api/stock/locations - Creation emplacement
 * - PUT /api/stock/locations/:id - Edition emplacement
 * - GET /api/stock/transfers - Liste des transferts
 * - POST /api/stock/transfers - Creation transfert
 * - PATCH /api/stock/transfers/:id/execute - Execution transfert
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl,
  StatusBar, Modal, ScrollView, TextInput, Alert, Switch, ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

// Types d'emplacement disponibles
const LOCATION_TYPES = [
  { value: 'warehouse', label: 'Entrepot', icon: 'package' },
  { value: 'kitchen', label: 'Cuisine', icon: 'restaurant' },
  { value: 'bar', label: 'Bar', icon: 'local-bar' },
  { value: 'storage', label: 'Stockage', icon: 'inventory' },
  { value: 'other', label: 'Autre', icon: 'more-horiz' },
];

const getTypeLabel = (type) => {
  const found = LOCATION_TYPES.find(t => t.value === type);
  return found ? found.label : type;
};

const getTypeIcon = (type) => {
  const found = LOCATION_TYPES.find(t => t.value === type);
  return found ? found.icon : 'place';
};

const StockLocationsScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState('locations'); // locations, transfers

  // Data
  const [locations, setLocations] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [ingredients, setIngredients] = useState([]);

  // Location stock detail
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [locationStock, setLocationStock] = useState([]);
  const [showStockModal, setShowStockModal] = useState(false);
  const [loadingStock, setLoadingStock] = useState(false);

  // Modals
  const [showCreateLocation, setShowCreateLocation] = useState(false);
  const [showCreateTransfer, setShowCreateTransfer] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);

  // Location form
  const [locName, setLocName] = useState('');
  const [locType, setLocType] = useState('storage');
  const [locDesc, setLocDesc] = useState('');
  const [locActive, setLocActive] = useState(true);

  // Transfer form
  const [fromLocation, setFromLocation] = useState('');
  const [toLocation, setToLocation] = useState('');
  const [transferIngredient, setTransferIngredient] = useState(null);
  const [transferQuantity, setTransferQuantity] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [transferItems, setTransferItems] = useState([]);
  const [showIngPicker, setShowIngPicker] = useState(false);
  const [searchIngredient, setSearchIngredient] = useState('');

  // Load data on tab change
  useEffect(() => {
    loadData();
  }, [tab]);

  // Load locations for transfer form
  useEffect(() => {
    if (showCreateTransfer && locations.length === 0) {
      loadLocations();
    }
  }, [showCreateTransfer]);

  /**
   * Charge les donnees selon l'onglet actif
   */
  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'locations') {
        await loadLocations();
      } else {
        await loadTransfers();
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les donnees'
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  /**
   * GET /api/stock/locations - Charge la liste des emplacements
   */
  const loadLocations = async () => {
    try {
      const res = await fetchFromServer('/api/stock/locations');
      const data = await res.json();
      if (data.success) {
        setLocations(data.data || []);
      } else {
        throw new Error(data.error || 'Erreur serveur');
      }
    } catch (error) {
      console.error('Erreur chargement emplacements:', error);
      throw error;
    }
  };

  /**
   * GET /api/stock/transfers - Charge la liste des transferts
   */
  const loadTransfers = async () => {
    try {
      const res = await fetchFromServer('/api/stock/transfers');
      const data = await res.json();
      if (data.success) {
        setTransfers(data.data || []);
      } else {
        throw new Error(data.error || 'Erreur serveur');
      }
    } catch (error) {
      console.error('Erreur chargement transferts:', error);
      throw error;
    }
  };

  /**
   * Charge le stock d'un emplacement specifique
   */
  const loadLocationStock = async (location) => {
    setLoadingStock(true);
    setSelectedLocation(location);
    setShowStockModal(true);
    try {
      const res = await fetchFromServer(`/api/stock/locations/${location.id}/stock`);
      const data = await res.json();
      if (data.success) {
        setLocationStock(data.data || []);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger le stock'
      });
    } finally {
      setLoadingStock(false);
    }
  };

  /**
   * Charge la liste des ingredients pour le selecteur
   */
  const loadIngredients = async () => {
    try {
      const res = await fetchFromServer('/api/stock/ingredients');
      const data = await res.json();
      if (data.success) {
        setIngredients(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement ingredients:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [tab]);

  const formatCurrency = (amount) => {
    return (amount || 0).toLocaleString() + ' ' + currency;
  };

  // ============ LOCATION FORM ============

  const resetLocationForm = () => {
    setLocName('');
    setLocType('storage');
    setLocDesc('');
    setLocActive(true);
    setEditingLocation(null);
  };

  /**
   * Ouvre le modal d'edition avec les donnees de l'emplacement
   */
  const openEditLocation = (location) => {
    setEditingLocation(location);
    setLocName(location.name || '');
    setLocType(location.type || 'storage');
    setLocDesc(location.description || '');
    setLocActive(location.is_active !== false);
    setShowCreateLocation(true);
  };

  /**
   * POST /api/stock/locations - Creation d'un emplacement
   * PUT /api/stock/locations/:id - Modification d'un emplacement
   */
  const handleSaveLocation = async () => {
    // Validation
    if (!locName.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom est requis'
      });
      return;
    }

    setCreating(true);
    try {
      const url = editingLocation
        ? `/api/stock/locations/${editingLocation.id}`
        : '/api/stock/locations';
      const method = editingLocation ? 'PUT' : 'POST';

      const payload = {
        name: locName.trim(),
        type: locType,
        description: locDesc.trim(),
        is_active: locActive,
      };

      const res = await fetchFromServer(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingLocation ? 'Emplacement modifie' : 'Emplacement cree'
        });
        setShowCreateLocation(false);
        resetLocationForm();
        loadData();
      } else {
        throw new Error(data.error || 'Erreur serveur');
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Echec de l\'operation'
      });
    } finally {
      setCreating(false);
    }
  };

  // ============ TRANSFER FORM ============

  const resetTransferForm = () => {
    setFromLocation('');
    setToLocation('');
    setTransferIngredient(null);
    setTransferQuantity('');
    setTransferNotes('');
    setTransferItems([]);
    setSearchIngredient('');
  };

  /**
   * Ajoute un ingredient au transfert
   */
  const addTransferItem = (ingredient) => {
    if (transferItems.find(i => i.ingredient_id === ingredient.id)) {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Cet ingredient est deja ajoute'
      });
      return;
    }
    setTransferItems([
      ...transferItems,
      {
        ingredient_id: ingredient.id,
        name: ingredient.name,
        unit: ingredient.unit,
        quantity: '',
      },
    ]);
    setShowIngPicker(false);
    setSearchIngredient('');
  };

  /**
   * Supprime un ingredient du transfert
   */
  const removeTransferItem = (index) => {
    setTransferItems(transferItems.filter((_, i) => i !== index));
  };

  /**
   * Met a jour la quantite d'un ingredient
   */
  const updateTransferItemQuantity = (index, quantity) => {
    const updated = [...transferItems];
    updated[index] = { ...updated[index], quantity };
    setTransferItems(updated);
  };

  /**
   * POST /api/stock/transfers - Creation d'un transfert
   */
  const handleCreateTransfer = async () => {
    // Validations
    if (!fromLocation) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Selectionnez l\'emplacement d\'origine'
      });
      return;
    }

    if (!toLocation) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Selectionnez l\'emplacement de destination'
      });
      return;
    }

    if (fromLocation === toLocation) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Origine et destination doivent etre differentes'
      });
      return;
    }

    if (transferItems.length === 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Ajoutez au moins un article'
      });
      return;
    }

    // Verifier que toutes les quantites sont valides
    const invalidItems = transferItems.filter(
      item => !item.quantity || parseFloat(item.quantity) <= 0
    );
    if (invalidItems.length > 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Toutes les quantites doivent etre superieures a 0'
      });
      return;
    }

    setCreating(true);
    try {
      const payload = {
        from_location_id: fromLocation,
        to_location_id: toLocation,
        notes: transferNotes.trim(),
        items: transferItems.map(item => ({
          ingredient_id: item.ingredient_id,
          quantity: parseFloat(item.quantity),
        })),
      };

      const res = await fetchFromServer('/api/stock/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Transfert cree avec succes'
        });
        setShowCreateTransfer(false);
        resetTransferForm();
        setTab('transfers');
        loadData();
      } else {
        throw new Error(data.error || 'Erreur serveur');
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Echec de la creation'
      });
    } finally {
      setCreating(false);
    }
  };

  /**
   * PATCH /api/stock/transfers/:id/execute - Execute un transfert
   */
  const handleExecuteTransfer = (transfer) => {
    Alert.alert(
      'Executer le transfert',
      `Confirmer l'execution du transfert ${transfer.reference || `TR-${transfer.id.substring(0, 8)}`} ?\n\nCette action va deplacer les articles de ${transfer.from_location_name} vers ${transfer.to_location_name}.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Executer',
          style: 'default',
          onPress: async () => {
            try {
              const res = await fetchFromServer(
                `/api/stock/transfers/${transfer.id}/execute`,
                { method: 'PATCH' }
              );
              const data = await res.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succes',
                  text2: 'Transfert execute avec succes'
                });
                loadData();
              } else {
                throw new Error(data.error || 'Erreur serveur');
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message || 'Echec de l\'execution'
              });
            }
          },
        },
      ]
    );
  };

  // ============ RENDER FUNCTIONS ============

  /**
   * Rendu d'un item emplacement
   */
  const renderLocationItem = ({ item }) => (
    <Card variant="outlined" style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.locationInfo}>
          <View style={styles.locationIconContainer}>
            <Icon name={getTypeIcon(item.type)} size={20} color={colors.primary} />
          </View>
          <View style={styles.locationDetails}>
            <Text style={styles.cardTitle}>{item.name}</Text>
            {item.description ? (
              <Text style={styles.cardDesc} numberOfLines={2}>
                {item.description}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.badgeContainer}>
          <Badge
            variant={item.is_active ? 'success' : 'secondary'}
            size="sm"
          >
            {item.is_active ? 'Actif' : 'Inactif'}
          </Badge>
          <Badge
            variant="info"
            size="sm"
            style={styles.typeBadge}
          >
            {getTypeLabel(item.type)}
          </Badge>
        </View>
      </View>

      <View style={styles.locationStats}>
        {item.items_count !== undefined && (
          <View style={styles.statItem}>
            <Icon name="package" size={14} color={colors.textSecondary} />
            <Text style={styles.statText}>{item.items_count} article(s)</Text>
          </View>
        )}
        {item.total_value !== undefined && (
          <View style={styles.statItem}>
            <Icon name="money" size={14} color={colors.textSecondary} />
            <Text style={styles.statText}>{formatCurrency(item.total_value)}</Text>
          </View>
        )}
      </View>

      <View style={styles.locationActions}>
        <TouchableOpacity
          style={styles.locationBtn}
          onPress={() => loadLocationStock(item)}
        >
          <Icon name="package" size={14} color={colors.primary} />
          <Text style={styles.locationBtnText}>Voir stock</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.locationBtn}
          onPress={() => openEditLocation(item)}
        >
          <Icon name="edit" size={14} color={colors.info} />
          <Text style={[styles.locationBtnText, { color: colors.info }]}>
            Modifier
          </Text>
        </TouchableOpacity>
      </View>
    </Card>
  );

  /**
   * Rendu d'un item transfert
   */
  const renderTransferItem = ({ item }) => {
    const getStatusColor = (status) => {
      switch (status) {
        case 'completed': return 'success';
        case 'pending': return 'warning';
        case 'cancelled': return 'error';
        default: return 'secondary';
      }
    };

    const getStatusLabel = (status) => {
      switch (status) {
        case 'completed': return 'Termine';
        case 'pending': return 'En attente';
        case 'cancelled': return 'Annule';
        default: return status;
      }
    };

    return (
      <Card variant="outlined" style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>
              {item.reference || `TR-${item.id.substring(0, 8)}`}
            </Text>
            <View style={styles.transferRoute}>
              <Text style={styles.transferLocation}>
                {item.from_location_name}
              </Text>
              <Icon name="arrow-right" size={14} color={colors.textSecondary} />
              <Text style={styles.transferLocation}>
                {item.to_location_name}
              </Text>
            </View>
          </View>
          <Badge variant={getStatusColor(item.status)} size="sm">
            {getStatusLabel(item.status)}
          </Badge>
        </View>

        {item.notes && (
          <Text style={styles.transferNotes} numberOfLines={2}>
            {item.notes}
          </Text>
        )}

        <View style={styles.cardFooter}>
          <View style={styles.transferMeta}>
            <Text style={styles.cardSub}>
              {item.items_count || 0} article(s)
            </Text>
            {item.created_at && (
              <Text style={styles.cardSub}>
                {new Date(item.created_at).toLocaleDateString('fr-FR')}
              </Text>
            )}
          </View>
          {item.status === 'pending' && (
            <TouchableOpacity
              style={styles.executeBtn}
              onPress={() => handleExecuteTransfer(item)}
            >
              <Icon name="check" size={14} color={colors.success} />
              <Text style={styles.executeBtnText}>Executer</Text>
            </TouchableOpacity>
          )}
        </View>
      </Card>
    );
  };

  /**
   * Selecteur d'emplacement pour le formulaire de transfert
   */
  const renderLocationPicker = (value, setter, label, excludeId = null) => (
    <View style={styles.pickerSection}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.locPickerRow}
      >
        {locations
          .filter(loc => loc.is_active && loc.id !== excludeId)
          .map(loc => (
            <TouchableOpacity
              key={loc.id}
              style={[
                styles.locPickerBtn,
                value === loc.id && styles.locPickerBtnActive,
              ]}
              onPress={() => setter(loc.id)}
            >
              <Icon
                name={getTypeIcon(loc.type)}
                size={14}
                color={value === loc.id ? colors.surface : colors.textSecondary}
              />
              <Text
                style={[
                  styles.locPickerText,
                  value === loc.id && styles.locPickerTextActive,
                ]}
              >
                {loc.name}
              </Text>
            </TouchableOpacity>
          ))}
      </ScrollView>
    </View>
  );

  /**
   * Filtre les ingredients selon la recherche
   */
  const filteredIngredients = ingredients.filter(ing => {
    const matchesSearch = !searchIngredient ||
      ing.name.toLowerCase().includes(searchIngredient.toLowerCase());
    const notAlreadyAdded = !transferItems.find(ti => ti.ingredient_id === ing.id);
    return matchesSearch && notAlreadyAdded;
  });

  // ============ MAIN RENDER ============

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Emplacements</Text>
        <View style={styles.placeholder} />
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'locations' && styles.tabBtnActive]}
          onPress={() => setTab('locations')}
        >
          <Icon
            name="place"
            size={16}
            color={tab === 'locations' ? colors.surface : colors.textSecondary}
          />
          <Text style={[styles.tabText, tab === 'locations' && styles.tabTextActive]}>
            Emplacements
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'transfers' && styles.tabBtnActive]}
          onPress={() => setTab('transfers')}
        >
          <Icon
            name="swap"
            size={16}
            color={tab === 'transfers' ? colors.surface : colors.textSecondary}
          />
          <Text style={[styles.tabText, tab === 'transfers' && styles.tabTextActive]}>
            Transferts
          </Text>
        </TouchableOpacity>
      </View>

      {/* List */}
      <FlatList
        data={tab === 'locations' ? locations : transfers}
        keyExtractor={item => item.id}
        renderItem={tab === 'locations' ? renderLocationItem : renderTransferItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Chargement...</Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Icon
                name={tab === 'locations' ? 'place' : 'swap'}
                size={48}
                color={colors.textMuted}
              />
              <Text style={styles.emptyText}>
                {tab === 'locations'
                  ? 'Aucun emplacement'
                  : 'Aucun transfert'}
              </Text>
              <Text style={styles.emptySubtext}>
                {tab === 'locations'
                  ? 'Creez votre premier emplacement'
                  : 'Creez votre premier transfert'}
              </Text>
            </View>
          )
        }
      />

      {/* FAB */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => {
          if (tab === 'locations') {
            resetLocationForm();
            setShowCreateLocation(true);
          } else {
            loadIngredients();
            loadLocations();
            resetTransferForm();
            setShowCreateTransfer(true);
          }
        }}
        activeOpacity={0.8}
      >
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>

      {/* ============ STOCK DETAIL MODAL ============ */}
      <Modal visible={showStockModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowStockModal(false)}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              Stock - {selectedLocation?.name}
            </Text>
            <View style={{ width: 24 }} />
          </View>

          {loadingStock ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <FlatList
              data={locationStock}
              keyExtractor={item => item.id || item.ingredient_id}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <Card variant="outlined" style={styles.stockItemCard}>
                  <View style={styles.stockItemRow}>
                    <View style={styles.stockItemInfo}>
                      <Text style={styles.stockItemName}>
                        {item.name || item.ingredient_name}
                      </Text>
                      {item.category && (
                        <Text style={styles.stockItemCategory}>
                          {item.category}
                        </Text>
                      )}
                    </View>
                    <View style={styles.stockItemQtyContainer}>
                      <Text style={styles.stockItemQty}>
                        {item.quantity} {item.unit}
                      </Text>
                    </View>
                  </View>
                </Card>
              )}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Icon name="package" size={48} color={colors.textMuted} />
                  <Text style={styles.emptyText}>Aucun stock</Text>
                </View>
              }
            />
          )}
        </View>
      </Modal>

      {/* ============ CREATE/EDIT LOCATION MODAL ============ */}
      <Modal visible={showCreateLocation} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => {
                setShowCreateLocation(false);
                resetLocationForm();
              }}
            >
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {editingLocation ? 'Modifier emplacement' : 'Nouvel emplacement'}
            </Text>
            <TouchableOpacity
              onPress={handleSaveLocation}
              disabled={creating}
            >
              <Text style={[styles.saveText, creating && styles.saveTextDisabled]}>
                {creating ? 'Enregistrement...' : 'Enregistrer'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Nom */}
            <View style={styles.formGroup}>
              <Text style={styles.fieldLabel}>Nom *</Text>
              <TextInput
                style={styles.textInput}
                value={locName}
                onChangeText={setLocName}
                placeholder="Ex: Cuisine principale, Cave a vin..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="sentences"
              />
            </View>

            {/* Type */}
            <View style={styles.formGroup}>
              <Text style={styles.fieldLabel}>Type</Text>
              <View style={styles.typeGrid}>
                {LOCATION_TYPES.map(type => (
                  <TouchableOpacity
                    key={type.value}
                    style={[
                      styles.typeBtn,
                      locType === type.value && styles.typeBtnActive,
                    ]}
                    onPress={() => setLocType(type.value)}
                  >
                    <Icon
                      name={type.icon}
                      size={18}
                      color={locType === type.value ? colors.surface : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.typeText,
                        locType === type.value && styles.typeTextActive,
                      ]}
                    >
                      {type.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Description */}
            <View style={styles.formGroup}>
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={locDesc}
                onChangeText={setLocDesc}
                placeholder="Description de l'emplacement..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            {/* Statut Actif */}
            <View style={styles.formGroup}>
              <Text style={styles.fieldLabel}>Statut</Text>
              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={styles.switchLabel}>
                    {locActive ? 'Actif' : 'Inactif'}
                  </Text>
                  <Text style={styles.switchDescription}>
                    {locActive
                      ? 'L\'emplacement peut recevoir des transferts'
                      : 'L\'emplacement est desactive'}
                  </Text>
                </View>
                <Switch
                  value={locActive}
                  onValueChange={setLocActive}
                  trackColor={{
                    false: colors.border,
                    true: colors.primaryLight
                  }}
                  thumbColor={locActive ? colors.primary : colors.textMuted}
                />
              </View>
            </View>
          </ScrollView>

          {/* Footer avec bouton */}
          <View style={styles.modalFooter}>
            <Button
              title={editingLocation ? 'Enregistrer les modifications' : 'Creer l\'emplacement'}
              onPress={handleSaveLocation}
              loading={creating}
              disabled={creating || !locName.trim()}
              style={styles.submitButton}
            />
          </View>
        </View>
      </Modal>

      {/* ============ CREATE TRANSFER MODAL ============ */}
      <Modal visible={showCreateTransfer} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => {
                setShowCreateTransfer(false);
                resetTransferForm();
              }}
            >
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Nouveau transfert</Text>
            <TouchableOpacity
              onPress={handleCreateTransfer}
              disabled={creating}
            >
              <Text style={[styles.saveText, creating && styles.saveTextDisabled]}>
                {creating ? 'Creation...' : 'Creer'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Origine */}
            {renderLocationPicker(
              fromLocation,
              setFromLocation,
              'Emplacement d\'origine *',
              toLocation
            )}

            {/* Destination */}
            {renderLocationPicker(
              toLocation,
              setToLocation,
              'Emplacement de destination *',
              fromLocation
            )}

            {/* Notes */}
            <View style={styles.formGroup}>
              <Text style={styles.fieldLabel}>Notes</Text>
              <TextInput
                style={styles.textInput}
                value={transferNotes}
                onChangeText={setTransferNotes}
                placeholder="Raison du transfert, remarques..."
                placeholderTextColor={colors.textMuted}
              />
            </View>

            {/* Articles */}
            <View style={styles.formGroup}>
              <View style={styles.itemsHeader}>
                <Text style={styles.fieldLabel}>Articles a transferer *</Text>
                <TouchableOpacity
                  style={styles.addItemBtn}
                  onPress={() => setShowIngPicker(true)}
                >
                  <Icon name="add" size={16} color={colors.primary} />
                  <Text style={styles.addItemText}>Ajouter</Text>
                </TouchableOpacity>
              </View>

              {transferItems.length === 0 ? (
                <View style={styles.noItemsContainer}>
                  <Icon name="package" size={32} color={colors.textMuted} />
                  <Text style={styles.noItemsText}>
                    Aucun article ajoute
                  </Text>
                </View>
              ) : (
                transferItems.map((item, idx) => (
                  <Card key={idx} variant="outlined" style={styles.formItemCard}>
                    <View style={styles.formItemHeader}>
                      <View style={styles.formItemInfo}>
                        <Text style={styles.formItemName}>{item.name}</Text>
                        <Text style={styles.formItemUnit}>{item.unit}</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => removeTransferItem(idx)}
                        style={styles.removeItemBtn}
                      >
                        <Icon name="close" size={16} color={colors.error} />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.quantityRow}>
                      <Text style={styles.quantityLabel}>Quantite:</Text>
                      <TextInput
                        style={styles.quantityInput}
                        value={item.quantity}
                        onChangeText={(v) => updateTransferItemQuantity(idx, v)}
                        keyboardType="numeric"
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                      />
                      <Text style={styles.quantityUnit}>{item.unit}</Text>
                    </View>
                  </Card>
                ))
              )}
            </View>
          </ScrollView>

          {/* Footer */}
          <View style={styles.modalFooter}>
            <Button
              title="Creer le transfert"
              onPress={handleCreateTransfer}
              loading={creating}
              disabled={creating || !fromLocation || !toLocation || transferItems.length === 0}
              style={styles.submitButton}
            />
          </View>

          {/* ============ INGREDIENT PICKER MODAL ============ */}
          <Modal visible={showIngPicker} transparent animationType="slide">
            <TouchableOpacity
              style={styles.pickerOverlay}
              activeOpacity={1}
              onPress={() => setShowIngPicker(false)}
            >
              <View
                style={styles.pickerSheet}
                onStartShouldSetResponder={() => true}
              >
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>Selectionner un ingredient</Text>

                {/* Recherche */}
                <View style={styles.searchContainer}>
                  <Icon name="search" size={18} color={colors.textMuted} />
                  <TextInput
                    style={styles.searchInput}
                    value={searchIngredient}
                    onChangeText={setSearchIngredient}
                    placeholder="Rechercher..."
                    placeholderTextColor={colors.textMuted}
                  />
                  {searchIngredient ? (
                    <TouchableOpacity onPress={() => setSearchIngredient('')}>
                      <Icon name="close" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </View>

                <FlatList
                  data={filteredIngredients}
                  keyExtractor={item => item.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.pickerItem}
                      onPress={() => addTransferItem(item)}
                    >
                      <View style={styles.pickerItemInfo}>
                        <Text style={styles.pickerItemText}>{item.name}</Text>
                        {item.category && (
                          <Text style={styles.pickerItemCategory}>
                            {item.category}
                          </Text>
                        )}
                      </View>
                      <Text style={styles.pickerItemSub}>{item.unit}</Text>
                    </TouchableOpacity>
                  )}
                  ListEmptyComponent={
                    <View style={styles.pickerEmpty}>
                      <Text style={styles.pickerEmptyText}>
                        Aucun ingredient trouve
                      </Text>
                    </View>
                  }
                />
              </View>
            </TouchableOpacity>
          </Modal>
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
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 80,
  },

  // Tabs
  tabRow: {
    flexDirection: 'row',
    padding: spacing.sm,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.surface,
  },

  // List
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  emptySubtext: {
    ...typography.body2,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },

  // Card
  card: {
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardTitle: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  cardDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  cardSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },

  // Location item
  locationInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  locationIconContainer: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  locationDetails: {
    flex: 1,
  },
  badgeContainer: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  typeBadge: {
    marginTop: spacing.xs,
  },
  locationStats: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  locationActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  locationBtnText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },

  // Transfer item
  transferRoute: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  transferLocation: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  transferNotes: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
    marginTop: spacing.sm,
  },
  transferMeta: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  executeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.successBg,
  },
  executeBtnText: {
    ...typography.caption,
    color: colors.success,
    fontWeight: '600',
  },

  // FAB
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

  // Modal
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
  saveTextDisabled: {
    opacity: 0.5,
  },
  modalBody: {
    flex: 1,
  },
  modalBodyContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  modalFooter: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  submitButton: {
    width: '100%',
  },

  // Form
  formGroup: {
    marginBottom: spacing.lg,
  },
  fieldLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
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
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },

  // Type selector
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  typeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  typeBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  typeTextActive: {
    color: colors.surface,
  },

  // Switch
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchInfo: {
    flex: 1,
    marginRight: spacing.md,
  },
  switchLabel: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  switchDescription: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Location picker
  pickerSection: {
    marginBottom: spacing.lg,
  },
  locPickerRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  locPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  locPickerBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  locPickerText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  locPickerTextActive: {
    color: colors.surface,
  },

  // Items
  itemsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  addItemText: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  noItemsContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    marginTop: spacing.sm,
  },
  noItemsText: {
    ...typography.body2,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  formItemCard: {
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  formItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  formItemInfo: {
    flex: 1,
  },
  formItemName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  formItemUnit: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  removeItemBtn: {
    padding: spacing.xs,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  quantityLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    marginRight: spacing.sm,
  },
  quantityInput: {
    flex: 1,
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    ...typography.body1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  quantityUnit: {
    ...typography.body2,
    color: colors.textSecondary,
    marginLeft: spacing.sm,
    minWidth: 40,
  },

  // Stock item
  stockItemCard: {
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  stockItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stockItemInfo: {
    flex: 1,
  },
  stockItemName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  stockItemCategory: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  stockItemQtyContainer: {
    backgroundColor: colors.primaryLight,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
  },
  stockItemQty: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },

  // Ingredient picker
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
    maxHeight: '70%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    padding: spacing.sm,
    ...typography.body1,
    color: colors.textPrimary,
  },
  pickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pickerItemInfo: {
    flex: 1,
  },
  pickerItemText: {
    ...typography.body1,
    color: colors.textPrimary,
  },
  pickerItemCategory: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  pickerItemSub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginLeft: spacing.md,
  },
  pickerEmpty: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  pickerEmptyText: {
    ...typography.body2,
    color: colors.textMuted,
  },
});

export default StockLocationsScreen;
