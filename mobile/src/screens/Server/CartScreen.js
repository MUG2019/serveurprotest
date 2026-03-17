/**
 * Écran du panier pour valider la commande
 * Design moderne et épuré
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import AsyncStorage from '@react-native-async-storage/async-storage';

import SocketService from '../../services/SocketService';
import DatabaseService from '../../services/DatabaseService';
import NotificationService from '../../services/NotificationService';
import ConnectionManager from '../../services/ConnectionManager';
import LogoutButton from '../../components/LogoutButton';
import { Icon, Button, Input, Card, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatPrice, calculateOrderTotal, generateId } from '../../utils/helpers';
import { STORAGE_KEYS } from '../../utils/constants';
import { isSmallScreen } from '../../utils/responsive';
import { fetchFromServer } from '../../utils/api';

const CartScreen = ({ route, navigation, onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();
  const { tableNumber, tableName, billSessionId, cart: initialCart, isTakeaway, takeawayInfo, modifyingOrder, existingOrderId } = route.params;
  const [cart, setCart] = useState(initialCart);
  const [generalNotes, setGeneralNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Vérifier si on modifie une commande existante
  const isModifying = modifyingOrder?.orderId != null;
  // Vérifier si on ajoute à une commande existante (status "new")
  const isAddingToExisting = existingOrderId != null;

  const updateQuantity = (index, delta) => {
    const newCart = [...cart];
    const newQuantity = Math.max(1, newCart[index].quantity + delta);
    newCart[index] = {
      ...newCart[index],
      quantity: newQuantity,
      total_price: newCart[index].price * newQuantity,
    };
    setCart(newCart);
  };

  const removeItem = (index) => {
    Alert.alert(
      'Supprimer l\'article',
      'Retirer cet article du panier?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            const newCart = cart.filter((_, i) => i !== index);
            setCart(newCart);
            Toast.show({
              type: 'info',
              text1: 'Article supprime',
            });
          },
        },
      ]
    );
  };

  const validateOrder = async () => {
    if (cart.length === 0) {
      Toast.show({
        type: 'info',
        text1: 'Panier vide',
        text2: 'Ajoutez des articles avant de valider',
      });
      return;
    }

    // Si on modifie une commande existante, mettre à jour au lieu de créer
    if (isModifying) {
      updateExistingOrder();
      return;
    }

    // Si on ajoute à une commande existante (status "new"), ajouter les articles
    if (isAddingToExisting) {
      addToExistingOrder();
      return;
    }

    // Soumettre directement la commande
    // Le paiement se fera à l'encaissement (BillSessionScreen ou TakeawayOrderScreen)
    if (!isTakeaway) {
      submitOrder();
    } else {
      submitTakeawayOrder();
    }
  };

  const addToExistingOrder = async () => {
    setSubmitting(true);

    try {
      const items = cart.map(item => ({
        id: generateId(),
        menu_item_id: item.menu_item_id || item.id,
        name: item.name,
        category: item.category,
        quantity: item.quantity,
        unit_price: item.price,
        total_price: item.total_price,
        notes: item.notes || null,
        modifiers: item.selectedModifiers || [],
      }));

      const response = await fetchFromServer(`/api/orders/${existingOrderId}/add-items`, {
        method: 'POST',
        body: JSON.stringify({ items }),
      });

      const data = await response.json();

      if (data.success) {
        await NotificationService.vibrate('success');

        Toast.show({
          type: 'success',
          text1: 'Articles ajoutés',
          text2: 'La commande a été mise à jour',
        });

        // Retourner à la sélection des tables
        navigation.navigate('TableSelection');
      } else {
        throw new Error(data.error || 'Erreur lors de l\'ajout');
      }

    } catch (error) {
      console.error('Erreur lors de l\'ajout d\'articles:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible d\'ajouter les articles',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const updateExistingOrder = async () => {
    setSubmitting(true);

    try {
      const updates = {
        items: cart.map(item => ({
          id: generateId(),
          menu_item_id: item.menu_item_id || item.id,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unit_price: item.price,
          total_price: item.total_price,
          notes: item.notes || null,
          modifiers: item.selectedModifiers || [],
        })),
        general_notes: generalNotes || null,
        total_amount: calculateOrderTotal(cart),
      };

      const response = await fetchFromServer(`/api/orders/${modifyingOrder.orderId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });

      const data = await response.json();

      if (data.success) {
        await NotificationService.vibrate('success');

        Toast.show({
          type: 'success',
          text1: 'Commande modifiée',
          text2: 'La commande a été mise à jour',
        });

        // Retourner à la liste des commandes
        navigation.navigate('ActiveOrders');
      } else {
        throw new Error(data.error || 'Erreur de mise à jour');
      }

    } catch (error) {
      console.error('Erreur lors de la modification:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de modifier la commande',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const submitOrder = async () => {
    setSubmitting(true);

    try {
      const deviceInfoStr = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_INFO);
      const deviceInfo = deviceInfoStr ? JSON.parse(deviceInfoStr) : {};

      const order = {
        id: generateId(),
        table_number: tableNumber || tableName || '0',
        table_name: tableName || (tableNumber ? tableNumber.toString() : '0'),
        bill_session_id: billSessionId || null,
        total_amount: calculateOrderTotal(cart),
        general_notes: generalNotes || null,
        status: 'new',
        priority: 0,
        device_id: deviceInfo.deviceId || 'unknown',
        server_name: currentUser?.name || deviceInfo.deviceName || 'Serveur',
        created_at: Date.now(),
        updated_at: Date.now(),
        order_type: 'dine_in',
        // Pas de paiement à la création pour les commandes sur place
        // Le paiement se fera via l'addition (BillSessionScreen)
        payment_method_id: null,
        payment_method_name: null,
        payment_status: 'pending',
        items: cart.map(item => ({
          id: generateId(),
          menu_item_id: item.menu_item_id || item.id,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unit_price: item.price,
          total_price: item.total_price,
          notes: item.notes || null,
          modifiers: item.selectedModifiers || [],
        })),
      };

      await SocketService.createOrder(order);

      // Mettre à jour le statut de la table (API en mode cloud, DatabaseService en mode local)
      if (ConnectionManager.isCloudMode()) {
        // En mode cloud, trouver l'ID de la table et utiliser l'API
        try {
          const tablesResponse = await fetchFromServer('/api/tables');
          const tablesData = await tablesResponse.json();
          if (tablesData.success && tablesData.data) {
            const table = tablesData.data.find(t =>
              t.table_number == tableNumber || t.name == tableNumber || t.table_name == tableNumber
            );
            if (table) {
              await fetchFromServer(`/api/tables/${table.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status: 'occupied' }),
              });
            }
          }
        } catch (tableError) {
          console.log('Erreur mise à jour table (non bloquant):', tableError.message);
        }
      } else {
        await DatabaseService.updateTableStatus(tableNumber, 'occupied');
      }

      await NotificationService.vibrate('success');

      Toast.show({
        type: 'success',
        text1: 'Commande envoyee',
        text2: `Commande pour la table ${tableNumber} envoyee en cuisine`,
      });

      navigation.navigate('TableSelection');

    } catch (error) {
      console.error('Erreur lors de la validation de la commande:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible d\'envoyer la commande',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const submitTakeawayOrder = async () => {
    setSubmitting(true);

    try {
      const deviceInfoStr = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_INFO);
      const deviceInfo = deviceInfoStr ? JSON.parse(deviceInfoStr) : {};
      const orderType = takeawayInfo?.order_type === 'delivery' ? 'delivery' : 'takeaway';

      const order = {
        id: generateId(),
        table_number: takeawayInfo?.order_type === 'pickup' ? 'EMPORTER' : 'LIVRAISON',
        table_name: takeawayInfo?.order_type === 'pickup' ? 'A emporter' : 'Livraison',
        bill_session_id: null,
        total_amount: calculateOrderTotal(cart),
        general_notes: generalNotes || takeawayInfo?.notes || null,
        status: 'new',
        priority: 1,
        device_id: deviceInfo.deviceId || 'unknown',
        server_name: currentUser?.name || deviceInfo.deviceName || 'Serveur',
        created_at: Date.now(),
        updated_at: Date.now(),
        order_type: orderType,
        // Le paiement se fera à l'encaissement via TakeawayOrderScreen
        payment_method_id: null,
        payment_method_name: null,
        payment_status: 'pending',
        customer_name: takeawayInfo?.customer_name || null,
        customer_phone: takeawayInfo?.customer_phone || null,
        delivery_address: takeawayInfo?.delivery_address || null,
        items: cart.map(item => ({
          id: generateId(),
          menu_item_id: item.menu_item_id || item.id,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unit_price: item.price,
          total_price: item.total_price,
          notes: item.notes || null,
          modifiers: item.selectedModifiers || [],
        })),
      };

      await SocketService.createOrder(order);

            await fetchFromServer(`/api/takeaway-orders`, {
        method: 'POST',
        body: JSON.stringify({
          order_id: order.id,
          customer_name: takeawayInfo?.customer_name,
          customer_phone: takeawayInfo?.customer_phone,
          order_type: takeawayInfo?.order_type || 'pickup',
          delivery_address: takeawayInfo?.delivery_address,
          notes: takeawayInfo?.notes,
          status: 'pending',
        }),
      });

      await NotificationService.vibrate('success');

      Toast.show({
        type: 'success',
        text1: 'Commande envoyee',
        text2: `Commande ${takeawayInfo?.order_type === 'delivery' ? 'livraison' : 'a emporter'} pour ${takeawayInfo?.customer_name}`,
      });

      navigation.navigate('TakeawayOrders');

    } catch (error) {
      console.error('Erreur lors de la validation:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible d\'envoyer la commande',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const total = calculateOrderTotal(cart);

  const renderCartItem = ({ item, index }) => (
    <Card style={styles.cartItem}>
      <View style={styles.itemHeader}>
        <View style={styles.itemInfo}>
          <Text style={styles.itemName}>{item.name}</Text>
          {item.selectedModifiers && item.selectedModifiers.length > 0 && (
            <View style={styles.modifiersContainer}>
              {item.selectedModifiers.map((mod, idx) => (
                <Badge key={idx} variant="info" size="sm">
                  {mod.name} {mod.price_adjustment > 0 ? `+${formatPrice(mod.price_adjustment)}` : ''}
                </Badge>
              ))}
            </View>
          )}
          {item.notes && (
            <View style={styles.notesRow}>
              <Icon name="edit" size={12} color={colors.textMuted} />
              <Text style={styles.itemNotes}>{item.notes}</Text>
            </View>
          )}
          <Text style={styles.itemPrice}>{formatPrice(item.price)} / unite</Text>
        </View>
        <TouchableOpacity onPress={() => removeItem(index)}>
          <Icon name="trash" size={18} color={colors.error} />
        </TouchableOpacity>
      </View>

      <View style={styles.quantityRow}>
        <View style={styles.quantityControls}>
          <TouchableOpacity
            style={styles.quantityButton}
            onPress={() => updateQuantity(index, -1)}
          >
            <Icon name="minus" size={16} color={colors.textWhite} />
          </TouchableOpacity>
          <Text style={styles.quantity}>{item.quantity}</Text>
          <TouchableOpacity
            style={styles.quantityButton}
            onPress={() => updateQuantity(index, 1)}
          >
            <Icon name="plus" size={16} color={colors.textWhite} />
          </TouchableOpacity>
        </View>
        <Text style={styles.itemTotal}>{formatPrice(item.total_price)}</Text>
      </View>
    </Card>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tête */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrowLeft" size={20} color={colors.accent} />
          <Text style={styles.backText}>Menu</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>{isModifying ? 'Modification' : (isAddingToExisting ? 'Ajout' : 'Panier')}</Text>
          <Text style={styles.subtitle}>
            {isTakeaway
              ? (takeawayInfo?.order_type === 'delivery' ? 'Livraison' : 'A emporter')
              : `Table ${tableNumber}`
            }
          </Text>
        </View>
        <LogoutButton onLogout={onLogout} />
      </View>

      {/* Liste des articles */}
      <FlatList
        data={cart}
        renderItem={renderCartItem}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        contentContainerStyle={styles.cartList}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="cart" size={64} color={colors.textMuted} />
            <Text style={styles.emptyText}>Panier vide</Text>
            <Button
              title="Retour au menu"
              variant="outline"
              onPress={() => navigation.goBack()}
              icon="arrowLeft"
            />
          </View>
        }
        ListFooterComponent={
          cart.length > 0 && (
            <View style={styles.footer}>
              <Input
                label="Notes pour la commande"
                placeholder="Remarques generales..."
                value={generalNotes}
                onChangeText={setGeneralNotes}
                multiline
                numberOfLines={2}
              />
              <Card style={styles.totalCard}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalAmount}>{formatPrice(total)}</Text>
              </Card>
            </View>
          )
        }
      />

      {/* Bouton de validation */}
      {cart.length > 0 && (
        <View style={[styles.buttonContainer, { paddingBottom: (isSmallScreen ? spacing.md : spacing.lg) + insets.bottom }]}>
          <Button
            title={submitting ? 'Envoi en cours...' : (isModifying ? 'Modifier la commande' : (isAddingToExisting ? 'Ajouter à la commande' : 'Valider la commande'))}
            onPress={validateOrder}
            loading={submitting}
            disabled={submitting}
            icon={isModifying ? 'edit' : (isAddingToExisting ? 'plus' : 'check')}
            size="lg"
            fullWidth
            style={styles.validateButton}
          />
        </View>
      )}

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
  cartList: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
  },
  cartItem: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  itemInfo: {
    flex: 1,
    marginRight: spacing.md,
  },
  itemName: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  modifiersContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  notesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  itemNotes: {
    ...typography.caption,
    color: colors.textSecondary,
    fontStyle: 'italic',
    flex: 1,
  },
  itemPrice: {
    ...typography.caption,
    color: colors.textMuted,
  },
  quantityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  quantityButton: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantity: {
    ...typography.h5,
    color: colors.textPrimary,
    minWidth: 30,
    textAlign: 'center',
  },
  itemTotal: {
    ...typography.h5,
    color: colors.accent,
    fontWeight: '700',
  },
  footer: {
    marginTop: spacing.md,
  },
  totalCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
  },
  totalLabel: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  totalAmount: {
    ...typography.h2,
    color: colors.accent,
    fontWeight: '700',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.lg,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textSecondary,
  },
  buttonContainer: {
    padding: isSmallScreen ? spacing.md : spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  validateButton: {
    backgroundColor: colors.success,
  },
});

export default CartScreen;
