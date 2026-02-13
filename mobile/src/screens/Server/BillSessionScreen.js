/**
 * Ecran d'affichage de l'addition (session de facturation)
 * Design moderne et épuré
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
  StatusBar,
  Modal,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import DatabaseService from '../../services/DatabaseService';
import PrintService from '../../services/PrintService';
import LogoutButton from '../../components/LogoutButton';
import { Icon, Button, Card, Badge } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { formatPrice } from '../../utils/helpers';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const BillSessionScreen = ({ route, navigation, onLogout, currentUser }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const { tableId, tableName, sessionId, session: initialSession } = route.params;
  const [session, setSession] = useState(initialSession);
  const [refreshing, setRefreshing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [existingPayments, setExistingPayments] = useState([]);
  const [remainingAmount, setRemainingAmount] = useState(0);

  useEffect(() => {
    setupListeners();
    loadSession();
    loadPaymentMethods();
    loadExistingPayments();

    return () => {
      SocketService.off('bill_session_updated', handleSessionUpdated);
      SocketService.off('bill_session_paid', handleSessionPaid);
      SocketService.off('order_created', handleOrderCreated);
      SocketService.off('order_updated', handleOrderUpdated);
    };
  }, []);

  const setupListeners = () => {
    SocketService.on('bill_session_updated', handleSessionUpdated);
    SocketService.on('bill_session_paid', handleSessionPaid);
    SocketService.on('order_created', handleOrderCreated);
    SocketService.on('order_updated', handleOrderUpdated);
  };

  const handleSessionUpdated = (updatedSession) => {
    if (updatedSession.id === sessionId) {
      setSession(updatedSession);
    }
  };

  const handleSessionPaid = (paidSession) => {
    if (paidSession.id === sessionId) {
      Toast.show({
        type: 'success',
        text1: 'Addition payee',
        text2: `Table ${tableName} liberee`,
      });
      navigation.navigate('TableSelection');
    }
  };

  const handleOrderCreated = (order) => {
    if (order.bill_session_id === sessionId) {
      loadSession();
    }
  };

  const handleOrderUpdated = (order) => {
    if (order.bill_session_id === sessionId) {
      loadSession();
    }
  };

  const loadSession = async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetchFromServer(`/api/bill-sessions/${sessionId}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const data = await response.json();

      if (data.success && data.data) {
        setSession(data.data);
      }
    } catch (error) {
      console.log('Mode hors ligne - chargement depuis la base locale');
      try {
        const localSession = await DatabaseService.getBillSessionById(sessionId);
        if (localSession) {
          setSession(localSession);
        }
      } catch (localError) {
        console.error('Erreur chargement local:', localError);
      }
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSession();
    setRefreshing(false);
  };

  const loadPaymentMethods = async () => {
    setLoadingPaymentMethods(true);
    try {
            const response = await fetchFromServer(`/api/payment-methods`);
      const data = await response.json();

      if (data.success) {
        const activeMethods = data.data.filter(m => m.is_active === 1 || m.is_active === true);
        setPaymentMethods(activeMethods);
        if (activeMethods.length > 0) {
          setSelectedPaymentMethod(activeMethods[0]);
        }
      }
    } catch (error) {
      console.error('Erreur chargement modes de paiement:', error);
    } finally {
      setLoadingPaymentMethods(false);
    }
  };

  const getPaymentIcon = (type) => {
    switch (type) {
      case 'cash': return 'dollarSign';
      case 'card': return 'creditCard';
      case 'mobile': return 'smartphone';
      default: return 'dollarSign';
    }
  };

  const loadExistingPayments = async () => {
    try {
            const response = await fetchFromServer(`/api/bill-sessions/${sessionId}/payments`);
      const data = await response.json();

      if (data.success) {
        setExistingPayments(data.data || []);
        const totalPaid = (data.data || []).reduce((sum, p) => sum + p.amount, 0);
        const remaining = (session?.total_amount || 0) - totalPaid;
        setRemainingAmount(remaining > 0 ? remaining : 0);
        setPaymentAmount(remaining > 0 ? remaining.toString() : '0');
      }
    } catch (error) {
      console.error('Erreur chargement paiements:', error);
    }
  };

  // Mettre à jour le montant restant quand la session change
  useEffect(() => {
    if (session) {
      const totalPaid = existingPayments.reduce((sum, p) => sum + p.amount, 0);
      const remaining = (session.total_amount || 0) - totalPaid;
      setRemainingAmount(remaining > 0 ? remaining : 0);
      if (!paymentAmount || parseFloat(paymentAmount) > remaining) {
        setPaymentAmount(remaining > 0 ? remaining.toString() : '0');
      }
    }
  }, [session, existingPayments]);

  const handlePrintBill = async () => {
    if (!session || printing) return;

    setPrinting(true);
    try {
      const result = await PrintService.printBill(session);
      if (result.success) {
        Toast.show({
          type: 'success',
          text1: 'Impression lancee',
          text2: 'Le ticket est en cours d\'impression',
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Erreur d\'impression',
          text2: result.error || 'Impossible d\'imprimer',
        });
      }
    } catch (error) {
      console.error('Erreur impression:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Une erreur est survenue',
      });
    } finally {
      setPrinting(false);
    }
  };

  const handleShareBill = async () => {
    if (!session || printing) return;

    setPrinting(true);
    try {
      const result = await PrintService.shareBillAsPDF(session);
      if (!result.success) {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: result.error || 'Impossible de partager',
        });
      }
    } catch (error) {
      console.error('Erreur partage:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Une erreur est survenue',
      });
    } finally {
      setPrinting(false);
    }
  };

  const handleAddItems = () => {
    // Vérifier s'il y a une commande en status "new" pour y ajouter les articles
    const pendingOrder = session.orders?.find(o => o.status === 'new');

    navigation.navigate('Menu', {
      tableId,
      tableName,
      tableNumber: tableName,
      billSessionId: sessionId,
      // Si une commande "new" existe, on ajoutera les articles à celle-ci
      existingOrderId: pendingOrder?.id || null,
    });
  };

  const handlePayBill = () => {
    loadExistingPayments();
    setShowPaymentModal(true);
  };

  const processPayment = async () => {
    if (!selectedPaymentMethod) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Veuillez sélectionner un mode de paiement',
      });
      return;
    }

    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Veuillez entrer un montant valide',
      });
      return;
    }

    if (amount > remainingAmount) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: `Le montant ne peut pas dépasser ${formatPrice(remainingAmount)}`,
      });
      return;
    }

    setPaying(true);

    try {
      // Toujours utiliser POST /payments pour enregistrer chaque paiement individuellement
      const response = await fetchFromServer(`/api/bill-sessions/${sessionId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amount,
          paymentMethodId: selectedPaymentMethod.id,
          createdBy: currentUser?.id || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        // Recharger les paiements
        await loadExistingPayments();

        // Si la session est maintenant payée (total atteint)
        if (data.data?.session?.status === 'paid') {
          setShowPaymentModal(false);
          Toast.show({
            type: 'success',
            text1: 'Paiement complet',
            text2: `Table ${tableName} libérée`,
          });
          navigation.navigate('TableSelection');
        } else {
          Toast.show({
            type: 'success',
            text1: amount >= remainingAmount ? 'Paiement complet' : 'Paiement partiel enregistré',
            text2: `${formatPrice(amount)} en ${selectedPaymentMethod.name}`,
          });
          // Mettre à jour le montant pour le prochain paiement
          const newRemaining = remainingAmount - amount;
          setPaymentAmount(newRemaining > 0 ? newRemaining.toString() : '0');
        }
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur paiement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de traiter le paiement',
      });
    } finally {
      setPaying(false);
    }
  };

  const getOrderStatusConfig = (status) => {
    const configs = {
      new: { label: 'Nouvelle', variant: 'info' },
      preparing: { label: 'En preparation', variant: 'warning' },
      ready: { label: 'Prete', variant: 'success' },
      served: { label: 'Servie', variant: 'default' },
    };
    return configs[status] || configs.new;
  };

  const renderOrderItem = ({ item: order, index }) => {
    const statusConfig = getOrderStatusConfig(order.status);

    return (
      <Card style={styles.orderCard}>
        <View style={styles.orderHeader}>
          <View>
            <Text style={styles.orderNumber}>Commande #{index + 1}</Text>
            <Text style={styles.orderTime}>
              {new Date(order.created_at).toLocaleTimeString('fr-FR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>
          <Badge variant={statusConfig.variant} size="sm">
            {statusConfig.label}
          </Badge>
        </View>

        <View style={styles.orderItems}>
          {order.items && order.items.map((item, idx) => (
            <View key={`${order.id}-${item.id || idx}-${idx}`} style={styles.orderItemRow}>
              <View style={styles.itemQuantity}>
                <Text style={styles.quantityText}>{item.quantity}x</Text>
              </View>
              <Text style={styles.orderItemName}>{item.name}</Text>
              <Text style={styles.orderItemPrice}>{formatPrice(item.total_price)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.orderFooter}>
          <Text style={styles.orderTotalLabel}>Sous-total</Text>
          <Text style={styles.orderTotalAmount}>{formatPrice(order.total_amount)}</Text>
        </View>
      </Card>
    );
  };

  if (!session) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <Icon name="loader" size={32} color={colors.accent} />
          <Text style={styles.loadingText}>Chargement...</Text>
        </View>
      </SafeAreaView>
    );
  }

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
          <Text style={styles.backText}>Tables</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>Table {tableName}</Text>
          <Text style={styles.subtitle}>Addition en cours</Text>
        </View>
        <LogoutButton onLogout={onLogout} />
      </View>

      {/* Résumé de l'addition */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Commandes</Text>
          <Text style={styles.summaryValue}>{session.orders?.length || 0}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total</Text>
          <Text style={styles.summaryTotal}>{formatPrice(session.total_amount || 0)}</Text>
        </View>
      </View>

      {/* Liste des commandes */}
      <FlatList
        data={session.orders || []}
        renderItem={renderOrderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.ordersList}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="file" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune commande</Text>
            <Text style={styles.emptySubText}>Ajoutez des articles pour commencer</Text>
          </View>
        }
      />

      {/* Boutons d'action */}
      <View style={[styles.actionsContainer, { paddingBottom: (isSmallScreen ? spacing.md : spacing.lg) + insets.bottom }]}>
        <Button
          title="Ajouter des articles"
          onPress={handleAddItems}
          icon="plus"
          variant="outline"
          fullWidth
        />

        {session.total_amount > 0 && (
          <>
            <View style={styles.printButtonsRow}>
              <Button
                title={printing ? '...' : 'Imprimer'}
                onPress={handlePrintBill}
                disabled={printing}
                variant="secondary"
                icon="printer"
                style={styles.printButton}
              />
              <Button
                title="Partager PDF"
                onPress={handleShareBill}
                disabled={printing}
                variant="secondary"
                icon="share"
                style={styles.shareButton}
              />
            </View>

            <Button
              title={paying ? 'Paiement en cours...' : `Payer ${formatPrice(session.total_amount)}`}
              onPress={handlePayBill}
              loading={paying}
              disabled={paying}
              icon="creditCard"
              size="lg"
              fullWidth
              style={styles.payButton}
            />
          </>
        )}
      </View>

      {/* Modal de paiement */}
      <Modal
        visible={showPaymentModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowPaymentModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Payer l'addition</Text>
              <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
                <Icon name="x" size={24} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Résumé des montants */}
            <View style={styles.paymentSummary}>
              <View style={styles.paymentSummaryRow}>
                <Text style={styles.paymentSummaryLabel}>Total</Text>
                <Text style={styles.paymentSummaryValue}>{formatPrice(session.total_amount)}</Text>
              </View>
              {existingPayments.length > 0 && (
                <View style={styles.paymentSummaryRow}>
                  <Text style={styles.paymentSummaryLabel}>Déjà payé</Text>
                  <Text style={[styles.paymentSummaryValue, { color: colors.success }]}>
                    -{formatPrice(session.total_amount - remainingAmount)}
                  </Text>
                </View>
              )}
              <View style={[styles.paymentSummaryRow, styles.paymentSummaryRowTotal]}>
                <Text style={styles.paymentSummaryLabelBold}>Reste à payer</Text>
                <Text style={styles.paymentSummaryTotal}>{formatPrice(remainingAmount)}</Text>
              </View>
            </View>

            {/* Paiements déjà effectués */}
            {existingPayments.length > 0 && (
              <View style={styles.existingPaymentsSection}>
                <Text style={styles.paymentSectionTitle}>Paiements effectués</Text>
                {existingPayments.map((payment, index) => (
                  <View key={index} style={styles.existingPaymentItem}>
                    <View style={styles.existingPaymentInfo}>
                      <Icon name={getPaymentIcon(payment.type)} size={16} color={colors.success} />
                      <Text style={styles.existingPaymentMethod}>{payment.payment_method_name || 'Paiement'}</Text>
                    </View>
                    <Text style={styles.existingPaymentAmount}>{formatPrice(payment.amount)}</Text>
                  </View>
                ))}
              </View>
            )}

            {remainingAmount > 0 && (
              <>
                {/* Mode de paiement */}
                <Text style={styles.paymentSectionTitle}>Mode de paiement</Text>
                {loadingPaymentMethods ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <View style={styles.paymentMethodsGrid}>
                    {paymentMethods.map((method) => (
                      <TouchableOpacity
                        key={method.id}
                        style={[
                          styles.paymentMethodCard,
                          selectedPaymentMethod?.id === method.id && styles.paymentMethodCardActive
                        ]}
                        onPress={() => setSelectedPaymentMethod(method)}
                      >
                        <Icon
                          name={getPaymentIcon(method.type)}
                          size={24}
                          color={selectedPaymentMethod?.id === method.id ? colors.accent : colors.textMuted}
                        />
                        <Text style={[
                          styles.paymentMethodText,
                          selectedPaymentMethod?.id === method.id && styles.paymentMethodTextActive
                        ]}>
                          {method.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Montant du paiement */}
                <Text style={styles.paymentSectionTitle}>Montant</Text>
                <View style={styles.amountInputContainer}>
                  <TextInput
                    style={styles.amountInput}
                    value={paymentAmount}
                    onChangeText={setPaymentAmount}
                    keyboardType="numeric"
                    placeholder="0"
                  />
                  <Text style={styles.amountCurrency}>{currency}</Text>
                </View>

                {/* Boutons montants rapides */}
                <View style={styles.quickAmountsRow}>
                  <TouchableOpacity
                    style={styles.quickAmountButton}
                    onPress={() => setPaymentAmount(remainingAmount.toString())}
                  >
                    <Text style={styles.quickAmountText}>Tout ({formatPrice(remainingAmount)})</Text>
                  </TouchableOpacity>
                  {remainingAmount > 10000 && (
                    <TouchableOpacity
                      style={styles.quickAmountButton}
                      onPress={() => setPaymentAmount(Math.floor(remainingAmount / 2).toString())}
                    >
                      <Text style={styles.quickAmountText}>Moitié ({formatPrice(Math.floor(remainingAmount / 2))})</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Boutons */}
                <View style={styles.modalButtons}>
                  <Button
                    title="Fermer"
                    variant="outline"
                    onPress={() => setShowPaymentModal(false)}
                    style={styles.modalButtonCancel}
                  />
                  <Button
                    title={paying ? 'Paiement...' : 'Ajouter ce paiement'}
                    onPress={processPayment}
                    loading={paying}
                    disabled={paying}
                    icon="plus"
                    style={styles.modalButtonConfirm}
                  />
                </View>
              </>
            )}

            {remainingAmount <= 0 && (
              <View style={styles.paidCompleteSection}>
                <Icon name="checkCircle" size={48} color={colors.success} />
                <Text style={styles.paidCompleteText}>Addition entièrement payée</Text>
                <Button
                  title="Fermer la table"
                  onPress={() => {
                    setShowPaymentModal(false);
                    navigation.navigate('TableSelection');
                  }}
                  icon="check"
                  style={{ marginTop: spacing.md, backgroundColor: colors.success }}
                />
              </View>
            )}
          </ScrollView>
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
  summaryCard: {
    backgroundColor: colors.primary,
    marginHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    marginTop: isSmallScreen ? spacing.sm : spacing.lg,
    borderRadius: borderRadius.lg,
    padding: isSmallScreen ? spacing.md : spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    ...shadows.md,
  },
  summaryRow: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: spacing.xs,
  },
  summaryValue: {
    ...typography.h4,
    color: colors.textWhite,
    fontWeight: '700',
  },
  summaryTotal: {
    ...typography.h3,
    color: colors.textWhite,
    fontWeight: '800',
  },
  summaryDivider: {
    width: 1,
    height: 50,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginHorizontal: spacing.lg,
  },
  ordersList: {
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.sm : spacing.lg,
  },
  orderCard: {
    marginBottom: isSmallScreen ? spacing.sm : spacing.md,
    padding: isSmallScreen ? spacing.md : spacing.lg,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  orderNumber: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  orderTime: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  orderItems: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    marginBottom: spacing.md,
  },
  orderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  itemQuantity: {
    width: 28,
    height: 22,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.accentBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  quantityText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '700',
  },
  orderItemName: {
    ...typography.body2,
    color: colors.textPrimary,
    flex: 1,
  },
  orderItemPrice: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  orderTotalLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  orderTotalAmount: {
    ...typography.h6,
    color: colors.accent,
    fontWeight: '700',
  },
  emptyContainer: {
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
  },
  actionsContainer: {
    padding: isSmallScreen ? spacing.md : spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  printButtonsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  printButton: {
    flex: 1,
  },
  shareButton: {
    flex: 1,
  },
  payButton: {
    backgroundColor: colors.success,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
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
  paymentSummary: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  paymentSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  paymentSummaryRowTotal: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.3)',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
  },
  paymentSummaryLabel: {
    ...typography.body1,
    color: 'rgba(255,255,255,0.8)',
  },
  paymentSummaryLabelBold: {
    ...typography.body1,
    color: colors.textWhite,
    fontWeight: '700',
  },
  paymentSummaryValue: {
    ...typography.body1,
    color: colors.textWhite,
    fontWeight: '600',
  },
  paymentSummaryTotal: {
    ...typography.h3,
    color: colors.textWhite,
    fontWeight: '800',
  },
  existingPaymentsSection: {
    marginBottom: spacing.lg,
  },
  existingPaymentItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.successBg || 'rgba(16, 185, 129, 0.1)',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
  },
  existingPaymentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  existingPaymentMethod: {
    ...typography.body2,
    color: colors.success,
    fontWeight: '600',
  },
  existingPaymentAmount: {
    ...typography.body1,
    color: colors.success,
    fontWeight: '700',
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  amountInput: {
    flex: 1,
    ...typography.h3,
    color: colors.textPrimary,
    paddingVertical: spacing.md,
    textAlign: 'center',
  },
  amountCurrency: {
    ...typography.body1,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  quickAmountsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  quickAmountButton: {
    flex: 1,
    backgroundColor: colors.accentBg,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  quickAmountText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '600',
  },
  paidCompleteSection: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  paidCompleteText: {
    ...typography.h5,
    color: colors.success,
    fontWeight: '700',
  },
  paymentSectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  paymentMethodsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  paymentMethodCard: {
    flex: 1,
    minWidth: '45%',
    padding: spacing.lg,
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  paymentMethodCardActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentBg,
  },
  paymentMethodText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  paymentMethodTextActive: {
    color: colors.accent,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  modalButtonCancel: {
    flex: 1,
  },
  modalButtonConfirm: {
    flex: 2,
    backgroundColor: colors.success,
  },
});

export default BillSessionScreen;
