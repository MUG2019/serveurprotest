/**
 * Ecran de paiement d'une commande (pour serveurs)
 * Design moderne et épuré
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import PrintService from '../../services/PrintService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const OrderPaymentScreen = ({ route, navigation, currentUser }) => {
  const insets = useSafeAreaInsets();
  const currency = useCurrency();
  const scrollViewRef = useRef(null);
  const { orderId, orderTotal, orderData } = route.params || {};

  const [loading, setLoading] = useState(true);

  // Fonction pour faire défiler vers le champ montant
  const scrollToAmountInput = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 300);
  };
  const [saving, setSaving] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [amount, setAmount] = useState(orderTotal?.toString() || '0');
  const [existingPayments, setExistingPayments] = useState([]);
  const [remainingAmount, setRemainingAmount] = useState(orderTotal || 0);
  const [order, setOrder] = useState(orderData || null);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [methodsRes, paymentsRes, orderRes] = await Promise.all([
        fetchFromServer(`/api/payment-methods`),
        fetchFromServer(`/api/orders/${orderId}/payments`),
        !order ? fetchFromServer(`/api/orders/${orderId}`) : Promise.resolve(null),
      ]);

      if (!methodsRes.ok || !paymentsRes.ok) {
        throw new Error('Erreur lors du chargement des donnees');
      }

      const methodsData = await methodsRes.json();
      const paymentsData = await paymentsRes.json();

      if (methodsData.success) {
        const enabledMethods = methodsData.data.filter((m) => m.is_active === 1 || m.is_active === true);
        setPaymentMethods(enabledMethods);
        if (enabledMethods.length > 0) {
          setSelectedMethod(enabledMethods[0]);
        }
      }

      if (paymentsData.success) {
        setExistingPayments(paymentsData.data);
        const paidAmount = paymentsData.data.reduce((sum, p) => sum + p.amount, 0);
        const remaining = (orderTotal || 0) - paidAmount;
        setRemainingAmount(remaining > 0 ? remaining : 0);
        setAmount(remaining > 0 ? remaining.toString() : '0');
      }

      // Charger les détails de la commande si pas déjà fournis
      if (orderRes) {
        const orderDataResponse = await orderRes.json();
        if (orderDataResponse.success) {
          setOrder(orderDataResponse.data);
        }
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les donnees',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePayment = async () => {
    if (!selectedMethod) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Selectionnez une methode de paiement',
      });
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Montant invalide',
      });
      return;
    }

    setSaving(true);
    try {
            const response = await fetchFromServer(`/api/order-payments`, {
        method: 'POST',
        body: JSON.stringify({
          order_id: orderId,
          amount: amountNum,
          payment_method_id: selectedMethod.id,
          payment_method_name: selectedMethod.name,
          created_by: currentUser?.id || null,
        }),
      });

      if (!response.ok) {
        throw new Error(`Erreur HTTP: ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        const newRemaining = remainingAmount - amountNum;

        if (newRemaining <= 0) {
          await fetchFromServer(`/api/orders/${orderId}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'served' }),
          });

          // Proposer l'impression du ticket
          promptPrintAfterPayment();
        } else {
          Toast.show({
            type: 'success',
            text1: 'Paiement partiel enregistre',
            text2: `Reste a payer: ${formatCurrency(newRemaining)}`,
          });
          loadData();
        }
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur paiement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible d\'enregistrer le paiement',
      });
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const getPaymentIcon = (type) => {
    switch (type) {
      case 'cash': return 'dollarSign';
      case 'card': return 'creditCard';
      case 'mobile': return 'smartphone';
      default: return 'dollarSign';
    }
  };

  // Fonctions d'impression
  const handlePrintReceipt = async () => {
    if (!order || printing) return;
    setPrinting(true);
    try {
      // Créer une structure compatible avec le ticket takeaway
      const takeawayData = {
        customer_name: order.customer_name || order.table_name || `Commande #${orderId?.slice(-4)}`,
        customer_phone: order.customer_phone || null,
        order_type: order.order_type === 'delivery' ? 'delivery' : 'pickup',
        delivery_address: order.delivery_address || null,
        delivery_fee: order.delivery_fee || 0,
        notes: order.general_notes || null,
        order: {
          total_amount: order.total_amount || orderTotal,
          items: order.items || [],
        },
      };

      const result = await PrintService.printTakeawayBill(takeawayData);
      if (result.success) {
        Toast.show({
          type: 'success',
          text1: 'Impression lancée',
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Erreur',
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

  const handleShareReceipt = async () => {
    if (!order || printing) return;
    setPrinting(true);
    try {
      const takeawayData = {
        customer_name: order.customer_name || order.table_name || `Commande #${orderId?.slice(-4)}`,
        customer_phone: order.customer_phone || null,
        order_type: order.order_type === 'delivery' ? 'delivery' : 'pickup',
        delivery_address: order.delivery_address || null,
        delivery_fee: order.delivery_fee || 0,
        notes: order.general_notes || null,
        order: {
          total_amount: order.total_amount || orderTotal,
          items: order.items || [],
        },
      };

      const result = await PrintService.shareTakeawayBillAsPDF(takeawayData);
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

  const promptPrintAfterPayment = () => {
    Alert.alert(
      'Paiement enregistré',
      'Voulez-vous imprimer le ticket ?',
      [
        { text: 'Non', style: 'cancel', onPress: () => navigation.goBack() },
        { text: 'Imprimer', onPress: async () => { await handlePrintReceipt(); navigation.goBack(); } },
        { text: 'Partager PDF', onPress: async () => { await handleShareReceipt(); navigation.goBack(); } },
      ]
    );
  };

  if (loading) {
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
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>Paiement</Text>
          <Text style={styles.subtitle}>Commande #{orderId?.slice(-4)}</Text>
        </View>
        <View style={{ width: 70 }} />
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardAvoidingView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={[styles.content, { paddingBottom: 150 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
        {/* Résumé */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <Icon name="fileText" size={20} color={colors.accent} />
            <Text style={styles.summaryTitle}>Résumé</Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total commande</Text>
            <Text style={styles.summaryValue}>{formatCurrency(orderTotal)}</Text>
          </View>

          {existingPayments.length > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Déjà payé</Text>
              <Text style={[styles.summaryValue, { color: colors.success }]}>
                -{formatCurrency(orderTotal - remainingAmount)}
              </Text>
            </View>
          )}

          <View style={[styles.summaryRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Reste à payer</Text>
            <Text style={styles.totalValue}>{formatCurrency(remainingAmount)}</Text>
          </View>
        </Card>

        {/* Paiements existants */}
        {existingPayments.length > 0 && (
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <Icon name="checkCircle" size={18} color={colors.success} />
              <Text style={styles.sectionTitle}>Paiements effectués</Text>
            </View>
            {existingPayments.map((payment, index) => (
              <View key={index} style={styles.paymentItem}>
                <View style={styles.paymentMethodInfo}>
                  <Icon
                    name={getPaymentIcon(payment.type)}
                    size={16}
                    color={colors.textSecondary}
                  />
                  <Text style={styles.paymentMethod}>{payment.payment_method_name || payment.method || 'Paiement'}</Text>
                </View>
                <Text style={styles.paymentAmount}>{formatCurrency(payment.amount)}</Text>
              </View>
            ))}
          </Card>
        )}

        {remainingAmount > 0 && (
          <>
            {/* Sélection méthode */}
            <Card style={styles.section}>
              <View style={styles.sectionHeader}>
                <Icon name="creditCard" size={18} color={colors.accent} />
                <Text style={styles.sectionTitle}>Méthode de paiement</Text>
              </View>
              <View style={styles.methodsGrid}>
                {paymentMethods.map((method) => (
                  <TouchableOpacity
                    key={method.id}
                    style={[
                      styles.methodCard,
                      selectedMethod?.id === method.id && styles.methodCardSelected,
                    ]}
                    onPress={() => setSelectedMethod(method)}
                  >
                    <View style={[
                      styles.methodIconContainer,
                      selectedMethod?.id === method.id && styles.methodIconContainerSelected,
                    ]}>
                      <Icon
                        name={getPaymentIcon(method.type)}
                        size={24}
                        color={selectedMethod?.id === method.id ? colors.accent : colors.textSecondary}
                      />
                    </View>
                    <Text
                      style={[
                        styles.methodName,
                        selectedMethod?.id === method.id && styles.methodNameSelected,
                      ]}
                    >
                      {method.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Card>

            {/* Montant */}
            <Card style={styles.section}>
              <View style={styles.sectionHeader}>
                <Icon name="dollarSign" size={18} color={colors.accent} />
                <Text style={styles.sectionTitle}>Montant</Text>
              </View>
              <View style={styles.amountInputContainer}>
                <Input
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  placeholder="0"
                  style={styles.amountInput}
                  onFocus={scrollToAmountInput}
                />
                <Text style={styles.currencyLabel}>{currency}</Text>
              </View>
              <TouchableOpacity
                style={styles.quickAmountButton}
                onPress={() => setAmount(remainingAmount.toString())}
              >
                <Icon name="zap" size={14} color={colors.accent} />
                <Text style={styles.quickAmountText}>Tout payer ({formatCurrency(remainingAmount)})</Text>
              </TouchableOpacity>
            </Card>

            {/* Boutons d'impression */}
            <Card style={styles.section}>
              <View style={styles.sectionHeader}>
                <Icon name="print" size={18} color={colors.accent} />
                <Text style={styles.sectionTitle}>Ticket</Text>
              </View>
              <View style={styles.printButtonsRow}>
                <Button
                  title={printing ? '...' : 'Imprimer ticket'}
                  variant="outline"
                  icon="print"
                  disabled={printing || !order}
                  onPress={handlePrintReceipt}
                  style={styles.printButton}
                />
                <Button
                  title="Partager PDF"
                  variant="outline"
                  icon="share"
                  disabled={printing || !order}
                  onPress={handleShareReceipt}
                  style={styles.printButton}
                />
              </View>
            </Card>

            {/* Bouton paiement */}
            <Button
              title={saving ? 'Enregistrement...' : 'Enregistrer le paiement'}
              onPress={handlePayment}
              loading={saving}
              disabled={saving}
              icon="check"
              fullWidth
              size="lg"
              style={styles.payButton}
            />
          </>
        )}

        {remainingAmount <= 0 && (
          <Card style={styles.paidBanner}>
            <Icon name="checkCircle" size={40} color={colors.success} />
            <Text style={styles.paidText}>Commande entièrement payée</Text>
            <Button
              title="Retour aux commandes"
              onPress={() => navigation.goBack()}
              variant="outline"
              icon="arrowLeft"
              style={{ marginTop: spacing.md }}
            />
          </Card>
        )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardAvoidingView: {
    flex: 1,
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
    color: colors.textMuted,
  },
  content: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
  },
  summaryCard: {
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  summaryTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  summaryLabel: {
    ...typography.body1,
    color: colors.textSecondary,
  },
  summaryValue: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  totalRow: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginBottom: 0,
  },
  totalLabel: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  totalValue: {
    ...typography.h4,
    color: colors.accent,
    fontWeight: '700',
  },
  section: {
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  paymentItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  paymentMethodInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  paymentMethod: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  paymentAmount: {
    ...typography.body2,
    color: colors.success,
    fontWeight: '600',
  },
  methodsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  methodCard: {
    flex: 1,
    minWidth: '45%',
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  methodCardSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentBg,
  },
  methodIconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.md,
    backgroundColor: colors.backgroundAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  methodIconContainerSelected: {
    backgroundColor: colors.accentBg,
  },
  methodName: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    textAlign: 'center',
  },
  methodNameSelected: {
    color: colors.accent,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  amountInput: {
    flex: 1,
  },
  currencyLabel: {
    ...typography.body1,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  quickAmountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.accentBg,
    borderRadius: borderRadius.round,
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  quickAmountText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '600',
  },
  printButtonsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  printButton: {
    flex: 1,
  },
  payButton: {
    marginTop: spacing.md,
    backgroundColor: colors.success,
  },
  paidBanner: {
    alignItems: 'center',
    padding: spacing.xxl,
    gap: spacing.md,
  },
  paidText: {
    ...typography.h5,
    color: colors.success,
    textAlign: 'center',
  },
});

export default OrderPaymentScreen;
