/**
 * Ecran detail d'un achat de stock
 * Affiche toutes les informations d'un bon d'achat
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  StatusBar,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const StockPurchaseDetailScreen = ({ navigation, route }) => {
  const { purchaseId } = route.params;
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [purchase, setPurchase] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    loadPurchase();
  }, [purchaseId]);

  const loadPurchase = async () => {
    try {
      console.log('[PurchaseDetail] Loading purchase:', purchaseId);
      const response = await fetchFromServer(`/api/stock/purchases/${purchaseId}`);
      console.log('[PurchaseDetail] Response status:', response.status);

      const data = await response.json();
      console.log('[PurchaseDetail] Response data:', JSON.stringify(data).substring(0, 200));

      if (data.success) {
        setPurchase(data.data);
      } else {
        throw new Error(data.message || data.error || 'Erreur inconnue');
      }
    } catch (error) {
      console.error('[PurchaseDetail] Erreur chargement:', error.message || error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de charger les details',
      });
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return (amount || 0).toLocaleString() + ' ' + currency;
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'paid':
        return <Badge variant="success">Paye</Badge>;
      case 'pending':
        return <Badge variant="warning">En attente de paiement</Badge>;
      case 'partial':
        return <Badge variant="info">Paiement partiel</Badge>;
      case 'cancelled':
        return <Badge variant="error">Annule</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const handleMarkAsPaid = () => {
    setShowPaymentModal(true);
  };

  const confirmPayment = async () => {
    if (!paymentMethod.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Veuillez indiquer le mode de paiement',
      });
      return;
    }

    setPaying(true);
    try {
      const response = await fetchFromServer(`/api/stock/purchases/${purchaseId}/pay`, {
        method: 'PATCH',
        body: JSON.stringify({ payment_method: paymentMethod.trim() }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Achat marque comme paye',
        });
        setPurchase(data.data);
        setShowPaymentModal(false);
        setPaymentMethod('');
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur paiement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de marquer comme paye',
      });
    } finally {
      setPaying(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Supprimer l\'achat',
      'Etes-vous sur de vouloir supprimer cet achat ? Cette action est irreversible.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetchFromServer(`/api/stock/purchases/${purchaseId}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succes',
                  text2: 'Achat supprime',
                });
                navigation.goBack();
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message || 'Impossible de supprimer',
              });
            }
          },
        },
      ]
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

  if (!purchase) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="alertCircle" size={48} color={colors.error} />
        <Text style={styles.loadingText}>Achat introuvable</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.title}>Detail Achat</Text>
        </View>
        {purchase.status !== 'paid' && (
          <TouchableOpacity onPress={handleDelete} style={styles.deleteButton}>
            <Icon name="trash" size={20} color={colors.error} />
          </TouchableOpacity>
        )}
        {purchase.status === 'paid' && <View style={styles.placeholder} />}
      </View>

      <ScrollView style={styles.content} contentContainerStyle={[styles.contentContainer, { paddingBottom: spacing.lg + insets.bottom }]}>
        {/* Informations generales */}
        <Card variant="elevated" style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Informations generales</Text>
            {getStatusBadge(purchase.status)}
          </View>

          <View style={styles.infoGrid}>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Reference</Text>
              <Text style={styles.infoValue}>
                {purchase.reference || `#${purchase.id.substring(0, 8)}`}
              </Text>
            </View>

            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Date d'achat</Text>
              <Text style={styles.infoValue}>{formatDate(purchase.created_at)}</Text>
            </View>

            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Fournisseur</Text>
              <Text style={styles.infoValue}>
                {purchase.supplier || 'Non specifie'}
              </Text>
            </View>

            {purchase.supplier_contact && (
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Contact fournisseur</Text>
                <Text style={styles.infoValue}>{purchase.supplier_contact}</Text>
              </View>
            )}

            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Cree par</Text>
              <Text style={styles.infoValue}>
                {purchase.created_by_name || 'Systeme'}
              </Text>
            </View>

            {purchase.payment_method && (
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Mode de paiement</Text>
                <Text style={styles.infoValue}>{purchase.payment_method}</Text>
              </View>
            )}

            {purchase.payment_date && (
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Date de paiement</Text>
                <Text style={styles.infoValue}>{formatDate(purchase.payment_date)}</Text>
              </View>
            )}
          </View>

          {purchase.notes && (
            <View style={styles.notesContainer}>
              <Text style={styles.infoLabel}>Notes</Text>
              <Text style={styles.notesText}>{purchase.notes}</Text>
            </View>
          )}
        </Card>

        {/* Articles achetes */}
        <Card variant="elevated" style={styles.section}>
          <Text style={styles.sectionTitle}>
            Articles achetes ({purchase.items?.length || 0})
          </Text>

          {purchase.items && purchase.items.length > 0 ? (
            <View style={styles.itemsList}>
              {/* En-tete du tableau */}
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderText, { flex: 2 }]}>Article</Text>
                <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'center' }]}>Qte</Text>
                <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>P.U.</Text>
                <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>Total</Text>
              </View>

              {/* Lignes du tableau */}
              {purchase.items.map((item, index) => (
                <View key={item.id || index} style={styles.tableRow}>
                  <View style={{ flex: 2 }}>
                    <Text style={styles.itemName}>{item.ingredient_name}</Text>
                    {item.batch_number && (
                      <Text style={styles.itemBatch}>Lot: {item.batch_number}</Text>
                    )}
                  </View>
                  <Text style={[styles.itemQty, { flex: 1, textAlign: 'center' }]}>
                    {item.quantity} {item.unit}
                  </Text>
                  <Text style={[styles.itemPrice, { flex: 1, textAlign: 'right' }]}>
                    {formatCurrency(item.unit_price)}
                  </Text>
                  <Text style={[styles.itemTotal, { flex: 1, textAlign: 'right' }]}>
                    {formatCurrency(item.total_price)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyItems}>
              <Icon name="package" size={32} color={colors.textMuted} />
              <Text style={styles.emptyText}>Aucun article</Text>
            </View>
          )}
        </Card>

        {/* Resume financier */}
        <Card variant="outlined" style={[styles.section, styles.totalSection]}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total achat</Text>
            <Text style={styles.totalValue}>{formatCurrency(purchase.total_amount)}</Text>
          </View>

          {purchase.status !== 'paid' && (
            <View style={styles.totalRow}>
              <Text style={styles.paidLabel}>Montant paye</Text>
              <Text style={styles.paidValue}>{formatCurrency(purchase.paid_amount)}</Text>
            </View>
          )}

          {purchase.status !== 'paid' && (
            <View style={[styles.totalRow, styles.remainingRow]}>
              <Text style={styles.remainingLabel}>Reste a payer</Text>
              <Text style={styles.remainingValue}>
                {formatCurrency(purchase.total_amount - (purchase.paid_amount || 0))}
              </Text>
            </View>
          )}
        </Card>

        {/* Bouton paiement */}
        {purchase.status === 'pending' && (
          <Button
            title="Marquer comme paye"
            icon="check"
            size="lg"
            fullWidth
            style={styles.payButton}
            onPress={handleMarkAsPaid}
          />
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Modal paiement */}
      <Modal
        visible={showPaymentModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowPaymentModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Confirmer le paiement</Text>
              <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.paymentSummary}>
                <Text style={styles.paymentLabel}>Montant a payer:</Text>
                <Text style={styles.paymentAmount}>
                  {formatCurrency(purchase.total_amount)}
                </Text>
              </View>

              <Input
                label="Mode de paiement"
                value={paymentMethod}
                onChangeText={setPaymentMethod}
                placeholder="Ex: Especes, Virement, Orange Money..."
                leftIcon="creditCard"
              />

              <View style={styles.modalActions}>
                <Button
                  title="Annuler"
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={() => setShowPaymentModal(false)}
                />
                <Button
                  title="Confirmer"
                  icon={paying ? undefined : 'check'}
                  loading={paying}
                  style={{ flex: 1, backgroundColor: colors.success }}
                  onPress={confirmPayment}
                />
              </View>
            </View>
          </View>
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
  backButtonText: {
    ...typography.body1,
    color: colors.primary,
    marginLeft: spacing.xs,
  },
  titleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  deleteButton: {
    padding: spacing.sm,
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  infoItem: {
    width: '50%',
    marginBottom: spacing.md,
  },
  infoLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  infoValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  notesContainer: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  notesText: {
    ...typography.body2,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  itemsList: {
    marginTop: spacing.sm,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: colors.border,
  },
  tableHeaderText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemName: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  itemBatch: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  itemQty: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  itemPrice: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  itemTotal: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  emptyItems: {
    alignItems: 'center',
    padding: spacing.xl,
  },
  emptyText: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  totalSection: {
    backgroundColor: colors.primaryBg,
    borderColor: colors.primary,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  totalLabel: {
    ...typography.h6,
    color: colors.primary,
  },
  totalValue: {
    ...typography.h5,
    color: colors.primary,
    fontWeight: 'bold',
  },
  paidLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  paidValue: {
    ...typography.body1,
    color: colors.success,
    fontWeight: '600',
  },
  remainingRow: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.primary + '30',
    marginBottom: 0,
  },
  remainingLabel: {
    ...typography.body1,
    color: colors.warning,
    fontWeight: '600',
  },
  remainingValue: {
    ...typography.h6,
    color: colors.warning,
    fontWeight: 'bold',
  },
  payButton: {
    marginTop: spacing.md,
    backgroundColor: colors.success,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    ...shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  modalBody: {
    padding: spacing.lg,
  },
  paymentSummary: {
    backgroundColor: colors.successBg,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    alignItems: 'center',
  },
  paymentLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  paymentAmount: {
    ...typography.h4,
    color: colors.success,
    fontWeight: 'bold',
    marginTop: spacing.xs,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
});

export default StockPurchaseDetailScreen;
