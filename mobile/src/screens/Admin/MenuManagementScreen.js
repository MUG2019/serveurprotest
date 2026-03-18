/**
 * Écran de gestion du menu et du stock
 * Affichage en grille avec 3 items par ligne
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, Modal, ScrollView, KeyboardAvoidingView, Platform, StatusBar, Image, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import * as ImagePicker from 'expo-image-picker';

import DatabaseService from '../../services/DatabaseService';
import SocketService from '../../services/SocketService';
import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import { isSmallScreen } from '../../utils/responsive';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const { width: screenWidth } = Dimensions.get('window');

// Responsive columns: 2 on small phones, 3 on large phones/small tablets, 4 on tablets
const getNumColumns = () => {
  if (screenWidth < 420) return 2;
  if (screenWidth < 768) return 3;
  return 4;
};

const NUM_COLUMNS = getNumColumns();
const ITEM_MARGIN = spacing.sm;
const CONTAINER_PADDING = spacing.md;
const ITEM_WIDTH = (screenWidth - (CONTAINER_PADDING * 2) - (ITEM_MARGIN * (NUM_COLUMNS - 1))) / NUM_COLUMNS;

const MenuManagementScreen = () => {
  const currency = useCurrency();
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Tous');
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    price: '',
    description: '',
    stock_quantity: '',
    image_url: '',
  });
  const [saving, setSaving] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    loadData();

    const handleSync = () => {
      loadData();
      setSyncing(false);
      Toast.show({
        type: 'success',
        text1: 'Synchronisation terminee',
        text2: `${menuItems.length} articles charges`,
      });
    };
    const handleMenuUpdate = () => loadData();
    const handleConnected = () => setIsConnected(true);
    const handleDisconnected = () => setIsConnected(false);

    // Verifier l'etat de connexion actuel
    setIsConnected(SocketService.isConnected());

    SocketService.on('sync_completed', handleSync);
    SocketService.on('menu_updated', handleMenuUpdate);
    SocketService.on('menu_item_created', handleMenuUpdate);
    SocketService.on('menu_item_deleted', handleMenuUpdate);
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);

    return () => {
      SocketService.off('sync_completed', handleSync);
      SocketService.off('menu_updated', handleMenuUpdate);
      SocketService.off('menu_item_created', handleMenuUpdate);
      SocketService.off('menu_item_deleted', handleMenuUpdate);
      SocketService.off('connected', handleConnected);
      SocketService.off('disconnected', handleDisconnected);
    };
  }, []);

  const handleForceSync = () => {
    if (!isConnected) {
      Toast.show({
        type: 'error',
        text1: 'Non connecte',
        text2: 'Verifiez la connexion au serveur',
      });
      return;
    }
    setSyncing(true);
    SocketService.requestSync();
    Toast.show({
      type: 'info',
      text1: 'Synchronisation...',
      text2: 'Recuperation des donnees du serveur',
    });
  };

  const handleDebug = async () => {
    try {
      const dbState = await DatabaseService.debugDatabase();
      Alert.alert(
        'Etat de la base de donnees',
        `Articles menu: ${dbState.menuItems}\nCategories: ${dbState.categories}\nTables: ${dbState.tables}\nDB prete: ${dbState.dbReady ? 'Oui' : 'Non'}${dbState.error ? '\nErreur: ' + dbState.error : ''}`,
        [
          { text: 'OK' },
          { text: 'Recharger', onPress: loadData },
        ]
      );
    } catch (error) {
      Alert.alert('Erreur', error.message);
    }
  };

  const loadData = async () => {
    try {
      const [items, cats] = await Promise.all([
        DatabaseService.getAllMenuItems(),
        DatabaseService.getAllCategories(),
      ]);

      setMenuItems(items);
      setCategories(['Tous', ...cats.map(c => c.name)]);
    } catch (error) {
      console.error('Erreur lors du chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger le menu',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAddNew = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      category: categories[1] || '',
      price: '',
      description: '',
      stock_quantity: '',
      image_url: '',
    });
    setShowEditModal(true);
  };

  const handleEdit = (item) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category: item.category,
      price: item.price.toString(),
      description: item.description || '',
      stock_quantity: item.stock_quantity !== null ? item.stock_quantity.toString() : '',
      image_url: item.image_url || '',
    });
    setShowEditModal(true);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      Alert.alert(
        'Permission requise',
        'L\'accès à la galerie est nécessaire pour ajouter une image.',
        [{ text: 'OK' }]
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
      setFormData({ ...formData, image_url: base64Image });

      Toast.show({
        type: 'success',
        text1: 'Image selectionnee',
      });
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();

    if (status !== 'granted') {
      Alert.alert(
        'Permission requise',
        'L\'accès à la caméra est nécessaire pour prendre une photo.',
        [{ text: 'OK' }]
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
      setFormData({ ...formData, image_url: base64Image });

      Toast.show({
        type: 'success',
        text1: 'Photo prise',
      });
    }
  };

  const showImageOptions = () => {
    Alert.alert(
      'Ajouter une image',
      'Choisissez la source de l\'image',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Galerie', onPress: pickImage },
        { text: 'Camera', onPress: takePhoto },
        formData.image_url ? { text: 'Supprimer', onPress: () => setFormData({ ...formData, image_url: '' }), style: 'destructive' } : null,
      ].filter(Boolean)
    );
  };

  const handleSave = async () => {
    if (!formData.name.trim() || !formData.category || !formData.price) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Nom, categorie et prix sont requis',
      });
      return;
    }

    const price = parseFloat(formData.price);
    if (isNaN(price) || price < 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Prix invalide',
      });
      return;
    }

    let stockQty = null;
    if (formData.stock_quantity.trim()) {
      stockQty = parseInt(formData.stock_quantity);
      if (isNaN(stockQty) || stockQty < 0) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Quantite de stock invalide',
        });
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        category: formData.category,
        price,
        description: formData.description.trim() || null,
        stock_quantity: stockQty,
        available: stockQty === null || stockQty > 0 ? 1 : 0,
        image_url: formData.image_url || null,
      };
      const endpoint = editingItem
        ? `/api/menu/${editingItem.id}`
        : `/api/menu`;

      const response = await fetchFromServer(endpoint, {
        method: editingItem ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.success) {
        await loadData();
        Toast.show({
          type: 'success',
          text1: editingItem ? 'Article modifie' : 'Article ajoute',
        });
        setShowEditModal(false);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de sauvegarder',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStock = (item) => {
    Alert.prompt(
      'Mettre a jour le stock',
      `${item.name}\nStock actuel: ${item.stock_quantity !== null ? item.stock_quantity : 'Illimite'}`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Valider',
          onPress: async (value) => {
            const quantity = value === '' ? null : parseInt(value);

            if (quantity !== null && (isNaN(quantity) || quantity < 0)) {
              Toast.show({
                type: 'error',
                text1: 'Quantite invalide',
              });
              return;
            }

            try {
                            const response = await fetchFromServer(`/api/menu/${item.id}/stock`, {
                method: 'PATCH',
                body: JSON.stringify({ quantity }),
              });

              const data = await response.json();

              if (data.success) {
                await loadData();
                Toast.show({
                  type: 'success',
                  text1: 'Stock mis a jour',
                });
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              console.error('Erreur:', error);
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: 'Impossible de mettre a jour le stock',
              });
            }
          },
        },
      ],
      'plain-text',
      item.stock_quantity !== null ? item.stock_quantity.toString() : ''
    );
  };

  const handleToggleAvailability = async (item) => {
    try {
      const newAvailable = item.available ? 0 : 1;

            const response = await fetchFromServer(`/api/menu/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ available: newAvailable }),
      });

      const data = await response.json();

      if (data.success) {
        await loadData();
        Toast.show({
          type: 'success',
          text1: newAvailable ? 'Article active' : 'Article desactive',
        });
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de modifier la disponibilite',
      });
    }
  };

  const handleDelete = (item) => {
    Alert.alert(
      'Supprimer l\'article',
      `Voulez-vous vraiment supprimer "${item.name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/menu/${item.id}`, {
                method: 'DELETE',
              });

              const data = await response.json();

              if (data.success) {
                await loadData();
                Toast.show({
                  type: 'success',
                  text1: 'Article supprime',
                });
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              console.error('Erreur:', error);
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

  const showItemActions = (item) => {
    Alert.alert(
      item.name,
      `Prix: ${new Intl.NumberFormat('fr-FR').format(item.price)} ${currency}`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Modifier', onPress: () => handleEdit(item) },
        { text: 'Stock', onPress: () => handleUpdateStock(item) },
        {
          text: item.available ? 'Desactiver' : 'Activer',
          onPress: () => handleToggleAvailability(item)
        },
        { text: 'Supprimer', onPress: () => handleDelete(item), style: 'destructive' },
      ]
    );
  };

  const filteredItems = selectedCategory === 'Tous'
    ? menuItems
    : menuItems.filter(item => item.category === selectedCategory);

  const lowStockItems = menuItems.filter(item =>
    item.stock_quantity !== null && item.stock_quantity <= 5
  );

  const renderGridItem = ({ item, index }) => {
    const isLastInRow = (index + 1) % NUM_COLUMNS === 0;

    return (
      <TouchableOpacity
        style={[
          styles.gridItem,
          !isLastInRow && { marginRight: ITEM_MARGIN }
        ]}
        onPress={() => handleEdit(item)}
        onLongPress={() => showItemActions(item)}
        activeOpacity={0.7}
      >
        {/* Image */}
        <View style={styles.gridImageContainer}>
          {item.image_url ? (
            <Image source={{ uri: item.image_url }} style={styles.gridImage} />
          ) : (
            <View style={styles.gridNoImage}>
              <Icon name="image" size={20} color={colors.textMuted} />
            </View>
          )}

          {/* Badge indisponible */}
          {!item.available && (
            <View style={styles.unavailableBadge}>
              <Icon name="xCircle" size={10} color={colors.textWhite} />
            </View>
          )}

          {/* Badge stock */}
          {item.stock_quantity !== null && (
            <View style={[
              styles.stockBadgeOverlay,
              item.stock_quantity === 0
                ? styles.stockBadgeOverlayError
                : item.stock_quantity <= 5
                  ? styles.stockBadgeOverlayWarning
                  : styles.stockBadgeOverlaySuccess
            ]}>
              <Text style={styles.stockBadgeOverlayText}>{item.stock_quantity}</Text>
            </View>
          )}
        </View>

        {/* Infos */}
        <View style={styles.gridInfo}>
          <Text style={styles.gridName} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.gridCategory} numberOfLines={1}>{item.category}</Text>
          <Text style={styles.gridPrice}>{new Intl.NumberFormat('fr-FR').format(item.price)} {currency}</Text>
        </View>

        {/* Actions rapides */}
        <View style={styles.gridActions}>
          <TouchableOpacity
            style={styles.gridActionButton}
            onPress={() => handleEdit(item)}
          >
            <Icon name="edit" size={14} color={colors.info} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.gridActionButton}
            onPress={() => handleToggleAvailability(item)}
          >
            <Icon
              name={item.available ? 'eye' : 'eyeOff'}
              size={14}
              color={item.available ? colors.success : colors.warning}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.gridActionButton}
            onPress={() => handleDelete(item)}
          >
            <Icon name="trash2" size={14} color={colors.error} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={40} color={colors.accent} />
        <Text style={styles.loadingText}>Chargement du menu...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Icon name="utensils" size={isSmallScreen ? 20 : 24} color={colors.accent} />
            <Text style={styles.title}>Gestion du Menu</Text>
            {/* Indicateur de connexion */}
            <View style={[
              styles.connectionDot,
              { backgroundColor: isConnected ? colors.success : colors.error }
            ]} />
          </View>
          <Text style={styles.subtitle}>
            {menuItems.length} article(s) {isConnected ? '• Connecte' : '• Hors ligne'}
          </Text>
        </View>
        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={styles.debugButton}
            onPress={handleDebug}
          >
            <Icon name="database" size={16} color={colors.textWhite} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.syncButton, syncing && styles.syncButtonDisabled]}
            onPress={handleForceSync}
            disabled={syncing}
          >
            <Icon name={syncing ? 'loader' : 'refreshCw'} size={18} color={colors.textWhite} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.addButtonSmall} onPress={handleAddNew}>
            <Icon name="plus" size={20} color={colors.textWhite} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Alerte stock faible */}
      {lowStockItems.length > 0 && (
        <View style={styles.alertBanner}>
          <View style={styles.alertIconContainer}>
            <Icon name="alertTriangle" size={16} color={colors.warning} />
          </View>
          <Text style={styles.alertText}>
            {lowStockItems.length} article(s) en stock faible
          </Text>
        </View>
      )}

      {/* Filtres categories */}
      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {categories.map(cat => (
            <TouchableOpacity
              key={cat}
              style={[
                styles.filterChip,
                selectedCategory === cat && styles.filterChipActive
              ]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text style={[
                styles.filterChipText,
                selectedCategory === cat && styles.filterChipTextActive
              ]}>
                {cat}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Grille des articles */}
      <FlatList
        data={filteredItems}
        renderItem={renderGridItem}
        keyExtractor={item => String(item.id)}
        numColumns={NUM_COLUMNS}
        contentContainerStyle={styles.gridList}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconContainer}>
              <Icon name="utensils" size={40} color={colors.textMuted} />
            </View>
            <Text style={styles.emptyText}>Aucun article</Text>
            {!isConnected ? (
              <>
                <Text style={styles.emptySubText}>Vous etes hors ligne</Text>
                <Text style={styles.emptySubTextSmall}>
                  Connectez-vous au serveur pour synchroniser le menu
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.emptySubText}>Appuyez sur le bouton sync pour charger le menu</Text>
                <TouchableOpacity
                  style={styles.emptyActionButton}
                  onPress={handleForceSync}
                  disabled={syncing}
                >
                  <Icon name="refreshCw" size={16} color={colors.textWhite} />
                  <Text style={styles.emptyActionButtonText}>Synchroniser</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        }
      />

      {/* Modal d'edition */}
      <Modal
        visible={showEditModal}
        animationType="slide"
        onRequestClose={() => setShowEditModal(false)}
      >
        <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1 }}
          >
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setShowEditModal(false)}
                style={styles.modalCloseButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="x" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>
                {editingItem ? 'Modifier l\'article' : 'Nouvel article'}
              </Text>
              <View style={{ width: 40 }} />
            </View>

            <ScrollView
              style={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Selecteur d'image */}
              <TouchableOpacity style={styles.imagePicker} onPress={showImageOptions}>
                {formData.image_url ? (
                  <>
                    <Image source={{ uri: formData.image_url }} style={styles.imagePreview} />
                    <View style={styles.imageEditOverlay}>
                      <Icon name="camera" size={24} color={colors.textWhite} />
                      <Text style={styles.imageEditText}>Modifier</Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.imagePickerPlaceholder}>
                    <View style={styles.imagePickerIconContainer}>
                      <Icon name="camera" size={32} color={colors.accent} />
                    </View>
                    <Text style={styles.imagePickerText}>Ajouter une photo</Text>
                    <Text style={styles.imagePickerSubtext}>Galerie ou camera</Text>
                  </View>
                )}
              </TouchableOpacity>

              {/* Formulaire */}
              <Card style={styles.formCard}>
                <Input
                  label="Nom de l'article"
                  value={formData.name}
                  onChangeText={(text) => setFormData({ ...formData, name: text })}
                  placeholder="Ex: Pizza Margherita"
                />

                <Text style={styles.formLabel}>Categorie</Text>
                {categories.filter(c => c !== 'Tous').length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.categorySelector}
                    contentContainerStyle={styles.categorySelectorContent}
                  >
                    {categories.filter(c => c !== 'Tous').map(cat => (
                      <TouchableOpacity
                        key={cat}
                        style={[
                          styles.categorySelectorChip,
                          formData.category === cat && styles.categorySelectorChipActive
                        ]}
                        onPress={() => setFormData({ ...formData, category: cat })}
                      >
                        <Text style={[
                          styles.categorySelectorText,
                          formData.category === cat && styles.categorySelectorTextActive
                        ]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                ) : (
                  <View style={styles.noCategoriesWarning}>
                    <Icon name="alertTriangle" size={16} color={colors.warning} />
                    <Text style={styles.noCategoriesText}>
                      Aucune categorie disponible
                    </Text>
                  </View>
                )}

                <Input
                  label={`Prix (${currency})`}
                  value={formData.price}
                  onChangeText={(text) => setFormData({ ...formData, price: text })}
                  placeholder="Ex: 5000"
                  keyboardType="decimal-pad"
                />

                <Input
                  label="Description (optionnel)"
                  value={formData.description}
                  onChangeText={(text) => setFormData({ ...formData, description: text })}
                  placeholder="Description de l'article"
                  multiline
                  numberOfLines={3}
                  style={styles.textArea}
                />

                <Input
                  label="Quantite en stock (vide = illimite)"
                  value={formData.stock_quantity}
                  onChangeText={(text) => setFormData({ ...formData, stock_quantity: text })}
                  placeholder="Ex: 50"
                  keyboardType="number-pad"
                />
              </Card>

              {/* Bouton sauvegarder */}
              <TouchableOpacity
                style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                onPress={handleSave}
                disabled={saving}
              >
                <Icon name={saving ? 'loader' : 'check'} size={20} color={colors.textWhite} />
                <Text style={styles.saveButtonText}>
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </Text>
              </TouchableOpacity>

              <View style={{ height: 100 }} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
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
    gap: spacing.md,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? spacing.md : spacing.xl,
    paddingVertical: isSmallScreen ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  headerLeft: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginLeft: isSmallScreen ? 28 : 32,
  },
  addButtonSmall: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  syncButton: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.round,
    backgroundColor: colors.info,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  debugButton: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.round,
    backgroundColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncButtonDisabled: {
    opacity: 0.6,
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: spacing.xs,
  },
  emptySubTextSmall: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xl,
  },
  emptyActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  emptyActionButtonText: {
    ...typography.body2,
    color: colors.textWhite,
    fontWeight: '600',
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warningBg,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.warning,
  },
  alertIconContainer: {
    width: 28,
    height: 28,
    borderRadius: borderRadius.round,
    backgroundColor: colors.warning + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  alertText: {
    ...typography.caption,
    color: colors.textPrimary,
    flex: 1,
  },
  filterBar: {
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterScroll: {
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
    flexDirection: 'row',
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontSize: isSmallScreen ? 12 : 14,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.textWhite,
    fontWeight: '700',
  },
  // Grid styles
  gridList: {
    padding: CONTAINER_PADDING,
    paddingBottom: spacing.xxl,
  },
  gridItem: {
    width: ITEM_WIDTH,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  gridImageContainer: {
    width: '100%',
    height: ITEM_WIDTH * 0.6,
    backgroundColor: colors.background,
    position: 'relative',
  },
  gridImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  gridNoImage: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  unavailableBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: colors.error,
    borderRadius: borderRadius.round,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockBadgeOverlay: {
    position: 'absolute',
    top: 4,
    right: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: borderRadius.sm,
    minWidth: 18,
    alignItems: 'center',
  },
  stockBadgeOverlaySuccess: {
    backgroundColor: colors.success,
  },
  stockBadgeOverlayWarning: {
    backgroundColor: colors.warning,
  },
  stockBadgeOverlayError: {
    backgroundColor: colors.error,
  },
  stockBadgeOverlayText: {
    color: colors.textWhite,
    fontWeight: '800',
    fontSize: 9,
  },
  gridInfo: {
    padding: spacing.sm,
  },
  gridName: {
    fontSize: isSmallScreen ? 12 : 13,
    color: colors.textPrimary,
    fontWeight: '700',
    lineHeight: isSmallScreen ? 16 : 18,
    minHeight: isSmallScreen ? 32 : 36,
  },
  gridCategory: {
    fontSize: isSmallScreen ? 10 : 11,
    color: colors.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  gridPrice: {
    fontSize: isSmallScreen ? 12 : 14,
    color: colors.accent,
    fontWeight: '800',
    marginTop: 3,
    marginBottom: spacing.xs,
  },
  gridActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  gridActionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    width: '100%',
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  emptyText: {
    ...typography.h6,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textMuted,
  },
  // Modal styles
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
    paddingTop: Platform.OS === 'android' ? spacing.lg : spacing.md,
    minHeight: 56,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  modalContent: {
    flex: 1,
    padding: spacing.lg,
  },
  imagePicker: {
    width: '100%',
    height: 180,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    marginBottom: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  imagePickerPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePickerIconContainer: {
    width: 56,
    height: 56,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  imagePickerText: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  imagePickerSubtext: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  imagePreview: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imageEditOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  imageEditText: {
    ...typography.body2,
    color: colors.textWhite,
    fontWeight: '600',
  },
  formCard: {
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  formLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  categorySelector: {
    marginBottom: spacing.md,
  },
  categorySelectorContent: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  categorySelectorChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
  },
  categorySelectorChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  categorySelectorText: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  categorySelectorTextActive: {
    color: colors.textWhite,
  },
  noCategoriesWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningBg,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  noCategoriesText: {
    ...typography.body2,
    color: colors.warning,
    flex: 1,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.lg,
    gap: spacing.sm,
    ...shadows.md,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    ...typography.body1,
    color: colors.textWhite,
    fontWeight: '700',
  },
});

export default MenuManagementScreen;
