/**
 * Écran de création des commandes à emporter et livraisons
 * Design moderne et épuré
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Input } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { isSmallScreen } from '../../utils/responsive';

const TakeawayOrderScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [newOrder, setNewOrder] = useState({
    customer_name: '',
    customer_phone: '',
    order_type: 'pickup',
    delivery_address: '',
    notes: '',
  });

  const resetForm = () => {
    setNewOrder({
      customer_name: '',
      customer_phone: '',
      order_type: 'pickup',
      delivery_address: '',
      notes: '',
    });
  };

  const handleCreateOrder = () => {
    // Pour les livraisons : numéro et adresse obligatoires
    if (newOrder.order_type === 'delivery') {
      if (!newOrder.customer_phone.trim()) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Veuillez entrer le numéro de téléphone',
        });
        return;
      }
      if (!newOrder.delivery_address.trim()) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: 'Veuillez entrer l\'adresse de livraison',
        });
        return;
      }
    }

    setShowCreateModal(false);

    // Naviguer vers le menu avec les infos takeaway
    navigation.navigate('Menu', {
      isTakeaway: true,
      takeawayInfo: {
        customer_name: newOrder.customer_name || 'Client',
        customer_phone: newOrder.customer_phone,
        order_type: newOrder.order_type,
        delivery_address: newOrder.delivery_address,
        notes: newOrder.notes,
      },
    });

    resetForm();
  };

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
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Emporter / Livraison</Text>
        <View style={{ width: 80 }} />
      </View>

      {/* Contenu principal - Boutons de création */}
      <View style={[styles.mainContent, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.createSection}>
          <Icon name="shoppingBag" size={80} color={colors.accent} />
          <Text style={styles.createTitle}>Nouvelle commande</Text>
          <Text style={styles.createSubtitle}>Sélectionnez le type de commande</Text>

          <View style={styles.createButtonsContainer}>
            <TouchableOpacity
              style={styles.createTypeButton}
              onPress={() => {
                setNewOrder(prev => ({ ...prev, order_type: 'pickup' }));
                setShowCreateModal(true);
              }}
            >
              <View style={[styles.createTypeIcon, { backgroundColor: colors.accentBg }]}>
                <Icon name="shoppingBag" size={32} color={colors.accent} />
              </View>
              <Text style={styles.createTypeText}>À emporter</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.createTypeButton}
              onPress={() => {
                setNewOrder(prev => ({ ...prev, order_type: 'delivery' }));
                setShowCreateModal(true);
              }}
            >
              <View style={[styles.createTypeIcon, { backgroundColor: colors.infoBg }]}>
                <Icon name="truck" size={32} color={colors.info} />
              </View>
              <Text style={styles.createTypeText}>Livraison</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Modal de création */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowCreateModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <ScrollView
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Card style={[styles.modalContent, { paddingBottom: spacing.xl + insets.bottom }]}>
              <View style={styles.modalHeader}>
                <Icon
                  name={newOrder.order_type === 'pickup' ? 'shoppingBag' : 'truck'}
                  size={24}
                  color={newOrder.order_type === 'pickup' ? colors.accent : colors.info}
                />
                <Text style={styles.modalTitle}>
                  {newOrder.order_type === 'pickup' ? 'Commande à emporter' : 'Commande livraison'}
                </Text>
              </View>

              {/* Informations client */}
              <Input
                label="Nom du client (optionnel)"
                placeholder="Entrez le nom du client"
                value={newOrder.customer_name}
                onChangeText={(text) => setNewOrder(prev => ({ ...prev, customer_name: text }))}
                leftIcon="user"
              />

              <Input
                label={newOrder.order_type === 'delivery' ? "Téléphone *" : "Téléphone (optionnel)"}
                placeholder="Numéro de téléphone"
                value={newOrder.customer_phone}
                onChangeText={(text) => setNewOrder(prev => ({ ...prev, customer_phone: text }))}
                keyboardType="phone-pad"
                leftIcon="phone"
              />

              {newOrder.order_type === 'delivery' && (
                <Input
                  label="Adresse de livraison *"
                  placeholder="Entrez l'adresse complète"
                  value={newOrder.delivery_address}
                  onChangeText={(text) => setNewOrder(prev => ({ ...prev, delivery_address: text }))}
                  multiline
                  numberOfLines={2}
                  leftIcon="mapPin"
                />
              )}

              <Input
                label="Notes (optionnel)"
                placeholder="Instructions spéciales..."
                multiline
                numberOfLines={2}
                value={newOrder.notes}
                onChangeText={(text) => setNewOrder(prev => ({ ...prev, notes: text }))}
                leftIcon="messageSquare"
              />

              <View style={styles.modalActions}>
                <Button
                  title="Annuler"
                  variant="outline"
                  onPress={() => {
                    setShowCreateModal(false);
                    resetForm();
                  }}
                  style={styles.modalCancelButton}
                />
                <Button
                  title="Ajouter articles"
                  icon="arrowRight"
                  onPress={handleCreateOrder}
                  style={styles.modalConfirmButton}
                />
              </View>
            </Card>
          </ScrollView>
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
  title: {
    ...typography.h5,
    fontSize: isSmallScreen ? 16 : typography.h5.fontSize,
    color: colors.textPrimary,
  },
  mainContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  createSection: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  createTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  createSubtitle: {
    ...typography.body1,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  createButtonsContainer: {
    flexDirection: 'row',
    gap: spacing.xl,
    marginTop: spacing.xl,
  },
  createTypeButton: {
    alignItems: 'center',
    gap: spacing.md,
  },
  createTypeIcon: {
    width: 100,
    height: 100,
    borderRadius: borderRadius.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  createTypeText: {
    ...typography.h6,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    padding: spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  modalCancelButton: {
    flex: 1,
  },
  modalConfirmButton: {
    flex: 1,
  },
});

export default TakeawayOrderScreen;
