/**
 * Écran du menu pour prendre une commande
 * Design moderne et épuré
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  StatusBar,
  ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import Toast from 'react-native-toast-message';

import DatabaseService from '../../services/DatabaseService';
import SocketService from '../../services/SocketService';
import { fetchFromServer } from '../../utils/api';
import MenuItem from '../../components/MenuItem';
import ModifierSelector from '../../components/ModifierSelector';
import { Icon, Button, Input, Card, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { groupByCategory, filterItems, formatPrice } from '../../utils/helpers';
import { isSmallScreen, getGridColumns } from '../../utils/responsive';

const MenuScreen = ({ route, navigation, onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();
  const { tableNumber, tableName, billSessionId, isTakeaway, takeawayInfo, modifyingOrder, existingOrderId } = route.params;
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Tous');
  const [searchQuery, setSearchQuery] = useState('');
  // Si on modifie une commande, initialiser le panier avec les articles existants
  const [cart, setCart] = useState(modifyingOrder?.existingCart || []);
  const [showItemModal, setShowItemModal] = useState(false);
  const [showModifierModal, setShowModifierModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [itemQuantity, setItemQuantity] = useState(1);
  const [itemNotes, setItemNotes] = useState('');
  const [modifierGroups, setModifierGroups] = useState([]);
  const [itemAllergens, setItemAllergens] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true); // Pour la connexion internet

  const numColumns = getGridColumns(160);

  // Catégorie "Tous" en premier
  const allCategories = [
    { id: 'all', name: 'Tous' },
    ...categories
  ];

  useEffect(() => {
    loadMenu();
    setupListeners();

    // Verifier l'etat de connexion actuel
    setIsConnected(SocketService.isConnected());

    const handleSyncComplete = () => {
      loadMenu();
      setSyncing(false);
    };
    const handleConnected = () => setIsConnected(true);
    const handleDisconnected = () => setIsConnected(false);

    SocketService.on('sync_completed', handleSyncComplete);
    SocketService.on('connected', handleConnected);
    SocketService.on('disconnected', handleDisconnected);

    // Écouter les changements de connexion internet
    const unsubscribeNetInfo = NetInfo.addEventListener(state => {
      setIsOnline(state.isConnected && state.isInternetReachable !== false);
    });

    // Vérifier l'état initial de la connexion
    NetInfo.fetch().then(state => {
      setIsOnline(state.isConnected && state.isInternetReachable !== false);
    });

    return () => {
      unsubscribeNetInfo();
      SocketService.off('menu_updated', handleMenuUpdated);
      SocketService.off('menu_item_created', loadMenu);
      SocketService.off('menu_item_deleted', loadMenu);
      SocketService.off('sync_completed', handleSyncComplete);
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
  };

  const loadMenu = async () => {
    try {
      const items = await DatabaseService.getAllMenuItems();
      setMenuItems(items);

      const cats = await DatabaseService.getAllCategories();
      setCategories(cats);
    } catch (error) {
      console.error('Erreur lors du chargement du menu:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger le menu',
      });
    }
  };

  const setupListeners = () => {
    SocketService.on('menu_updated', handleMenuUpdated);
    SocketService.on('menu_item_created', loadMenu);
    SocketService.on('menu_item_deleted', loadMenu);
  };

  const handleMenuUpdated = async (item) => {
    await loadMenu();
  };

  const handleItemPress = async (item) => {
    if (!item.available) {
      Toast.show({
        type: 'error',
        text1: 'Article non disponible',
        text2: `${item.name} n'est pas disponible actuellement`,
      });
      return;
    }

    if (item.stock_quantity !== null && item.stock_quantity <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Rupture de stock',
        text2: `${item.name} est en rupture de stock`,
      });
      return;
    }

    setSelectedItem(item);
    setItemQuantity(1);
    setItemNotes('');

    try {
      const response = await fetchFromServer(`/api/menu/${item.id}/with-modifiers`);
      const data = await response.json();

      const groups = data.success ? (data.data?.modifier_groups || []) : [];
      const allergens = data.success ? (data.data?.allergens || []) : [];

      setModifierGroups(groups);
      setItemAllergens(allergens);

      if (groups.length > 0) {
        setShowModifierModal(true);
      } else {
        setShowItemModal(true);
      }
    } catch (error) {
      console.log('Erreur chargement modificateurs:', error);
      setModifierGroups([]);
      setItemAllergens([]);
      setShowItemModal(true);
    }
  };

  const addToCart = () => {
    if (!selectedItem) return;

    if (selectedItem.stock_quantity !== null && itemQuantity > selectedItem.stock_quantity) {
      Toast.show({
        type: 'error',
        text1: 'Stock insuffisant',
        text2: `Seulement ${selectedItem.stock_quantity} disponible(s)`,
      });
      return;
    }

    const cartItem = {
      ...selectedItem,
      quantity: itemQuantity,
      notes: itemNotes,
      total_price: selectedItem.price * itemQuantity,
      menu_item_id: selectedItem.id,
      selectedModifiers: [],
    };

    setCart(prev => [...prev, cartItem]);
    setShowItemModal(false);

    Toast.show({
      type: 'success',
      text1: 'Ajoute au panier',
      text2: `${itemQuantity}x ${selectedItem.name}`,
    });
  };

  const handleModifierConfirm = (itemWithModifiers) => {
    if (selectedItem.stock_quantity !== null && itemWithModifiers.quantity > selectedItem.stock_quantity) {
      Toast.show({
        type: 'error',
        text1: 'Stock insuffisant',
        text2: `Seulement ${selectedItem.stock_quantity} disponible(s)`,
      });
      return;
    }

    const cartItem = {
      ...itemWithModifiers,
      menu_item_id: selectedItem.id,
    };

    setCart(prev => [...prev, cartItem]);
    setShowModifierModal(false);

    Toast.show({
      type: 'success',
      text1: 'Ajoute au panier',
      text2: `${itemWithModifiers.quantity}x ${selectedItem.name}`,
    });
  };

  const goToCart = () => {
    if (cart.length === 0) {
      Toast.show({
        type: 'info',
        text1: 'Panier vide',
        text2: 'Ajoutez des articles avant de continuer',
      });
      return;
    }

    navigation.navigate('Cart', {
      tableNumber,
      tableName,
      billSessionId,
      cart,
      isTakeaway,
      takeawayInfo,
      modifyingOrder,
      existingOrderId,
    });
  };

  const filteredItems = filterItems(
    menuItems.filter(item =>
      selectedCategory === 'Tous' || item.category === selectedCategory
    ),
    searchQuery
  );

  const renderCategory = ({ item }) => (
    <TouchableOpacity
      style={[
        styles.categoryButton,
        selectedCategory === item.name && styles.categoryButtonActive
      ]}
      onPress={() => setSelectedCategory(item.name)}
      activeOpacity={0.7}
    >
      <Text style={[
        styles.categoryText,
        selectedCategory === item.name && styles.categoryTextActive
      ]}>
        {item.name}
      </Text>
    </TouchableOpacity>
  );

  const renderMenuItem = ({ item }) => (
    <View style={[styles.menuItemContainer, { width: `${100 / numColumns}%` }]}>
      <MenuItem item={item} onPress={handleItemPress} />
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Bannière de connexion */}
      {(!isOnline || !isConnected) && (
        <View style={styles.connectionBanner}>
          <Icon name="wifiOff" size={16} color={colors.textWhite} />
          <Text style={styles.connectionBannerText}>
            {!isOnline ? 'Pas de connexion internet' : 'Déconnecté du serveur'}
          </Text>
        </View>
      )}

      {/* En-tête */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrowLeft" size={20} color={colors.accent} />
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>Menu</Text>
          <Text style={styles.subtitle}>
            {isTakeaway
              ? (takeawayInfo?.order_type === 'delivery' ? 'Livraison' : 'A emporter')
              : `Table ${tableNumber}`
            }
          </Text>
        </View>
        <TouchableOpacity onPress={goToCart} style={styles.cartButton}>
          <Icon name="cart" size={20} color={colors.textWhite} />
          {cart.length > 0 && (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{cart.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Barre de recherche */}
      <View style={styles.searchContainer}>
        <Input
          placeholder="Rechercher un article..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          leftIcon="search"
          style={styles.searchInput}
        />
      </View>

      {/* Catégories avec "Tous" en premier */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoriesContainer}
        style={styles.categoriesList}
      >
        {allCategories.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[
              styles.categoryButton,
              selectedCategory === item.name && styles.categoryButtonActive
            ]}
            onPress={() => setSelectedCategory(item.name)}
            activeOpacity={0.7}
          >
            <Text style={[
              styles.categoryText,
              selectedCategory === item.name && styles.categoryTextActive
            ]}>
              {item.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Liste des articles */}
      <FlatList
        data={filteredItems}
        renderItem={renderMenuItem}
        keyExtractor={item => item.id}
        key={numColumns}
        numColumns={numColumns}
        contentContainerStyle={[styles.menuList, { paddingBottom: insets.bottom + spacing.lg }]}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name={menuItems.length === 0 ? 'utensils' : 'search'} size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>
              {menuItems.length === 0 ? 'Menu vide' : 'Aucun article trouve'}
            </Text>
            {menuItems.length === 0 && (
              <>
                <Text style={styles.emptySubText}>
                  {isConnected ? 'Synchronisez pour charger le menu' : 'Connexion au serveur requise'}
                </Text>
                {isConnected && (
                  <TouchableOpacity
                    style={styles.syncButton}
                    onPress={handleForceSync}
                    disabled={syncing}
                  >
                    <Icon name={syncing ? 'loader' : 'refreshCw'} size={16} color={colors.textWhite} />
                    <Text style={styles.syncButtonText}>Synchroniser</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        }
      />

      {/* Modal d'ajout d'article simple */}
      <Modal
        visible={showItemModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowItemModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: spacing.xl + insets.bottom }]}>
            {selectedItem && (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{selectedItem.name}</Text>
                  <TouchableOpacity onPress={() => setShowItemModal(false)}>
                    <Icon name="close" size={24} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.modalPrice}>{formatPrice(selectedItem.price)}</Text>

                {/* Afficher les allergènes s'il y en a */}
                {itemAllergens.length > 0 && (
                  <View style={styles.allergensContainer}>
                    <View style={styles.allergensHeader}>
                      <Icon name="alertTriangle" size={16} color={colors.warning} />
                      <Text style={styles.allergensLabel}>Allergenes</Text>
                    </View>
                    <View style={styles.allergensList}>
                      {itemAllergens.map(allergen => (
                        <Badge key={allergen.id} variant="warning" size="sm">
                          {allergen.name}
                        </Badge>
                      ))}
                    </View>
                  </View>
                )}

                {/* Quantité */}
                <View style={styles.quantityContainer}>
                  <Text style={styles.quantityLabel}>Quantite</Text>
                  <View style={styles.quantityControls}>
                    <TouchableOpacity
                      style={styles.quantityButton}
                      onPress={() => setItemQuantity(Math.max(1, itemQuantity - 1))}
                    >
                      <Icon name="minus" size={20} color={colors.textWhite} />
                    </TouchableOpacity>
                    <Text style={styles.quantityValue}>{itemQuantity}</Text>
                    <TouchableOpacity
                      style={styles.quantityButton}
                      onPress={() => setItemQuantity(itemQuantity + 1)}
                    >
                      <Icon name="plus" size={20} color={colors.textWhite} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Notes */}
                <Input
                  label="Notes speciales"
                  placeholder="Ex: Sans oignon, bien cuit..."
                  value={itemNotes}
                  onChangeText={setItemNotes}
                  multiline
                  numberOfLines={3}
                />

                {/* Boutons */}
                <View style={styles.modalButtons}>
                  <Button
                    title="Annuler"
                    variant="outline"
                    onPress={() => setShowItemModal(false)}
                    style={styles.cancelButton}
                  />
                  <Button
                    title={`Ajouter (${formatPrice(selectedItem.price * itemQuantity)})`}
                    onPress={addToCart}
                    icon="plus"
                    style={styles.addButton}
                  />
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal de sélection des modificateurs */}
      <ModifierSelector
        visible={showModifierModal}
        item={selectedItem}
        modifierGroups={modifierGroups}
        allergens={itemAllergens}
        onConfirm={handleModifierConfirm}
        onCancel={() => setShowModifierModal(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  connectionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.error,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  connectionBannerText: {
    ...typography.body2,
    color: colors.textWhite,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  backText: {
    ...typography.body2,
    color: colors.accent,
    fontWeight: '600',
  },
  headerCenter: {
    alignItems: 'center',
  },
  title: {
    ...typography.h5,
    fontSize: isSmallScreen ? 16 : typography.h5.fontSize,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  cartButton: {
    backgroundColor: colors.accent,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: colors.error,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartBadgeText: {
    color: colors.textWhite,
    fontSize: 11,
    fontWeight: 'bold',
  },
  searchContainer: {
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.xs : spacing.sm,
    backgroundColor: colors.surface,
  },
  searchInput: {
    marginBottom: 0,
  },
  categoriesList: {
    flexGrow: 0,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  categoriesContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  categoryButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.round,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
    marginRight: spacing.sm,
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  categoryText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#1E293B',
    fontWeight: '600',
    textAlign: 'center',
  },
  categoryTextActive: {
    color: colors.textWhite,
  },
  menuList: {
    padding: isSmallScreen ? spacing.xs : spacing.sm,
  },
  menuItemContainer: {
    padding: isSmallScreen ? 2 : spacing.xs,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.md,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  emptySubText: {
    ...typography.body2,
    color: colors.textMuted,
    textAlign: 'center',
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  syncButtonText: {
    ...typography.body2,
    color: colors.textWhite,
    fontWeight: '600',
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.xl,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  modalTitle: {
    ...typography.h4,
    color: colors.textPrimary,
  },
  modalPrice: {
    ...typography.h3,
    color: colors.accent,
    marginBottom: spacing.lg,
  },
  allergensContainer: {
    backgroundColor: colors.warningBg,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
  },
  allergensHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  allergensLabel: {
    ...typography.body2,
    fontWeight: '600',
    color: colors.warning,
  },
  allergensList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  quantityContainer: {
    marginBottom: spacing.lg,
  },
  quantityLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  quantityButton: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityValue: {
    ...typography.h3,
    color: colors.textPrimary,
    minWidth: 50,
    textAlign: 'center',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelButton: {
    flex: 1,
  },
  addButton: {
    flex: 2,
  },
});

export default MenuScreen;
