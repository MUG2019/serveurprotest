/**
 * Ecran de gestion de caisse pour le gestionnaire de stock
 * Permet de suivre le budget alloué et les dépenses effectuées
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  RefreshControl,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import { isSmallScreen } from '../../utils/responsive';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const StockCashScreen = ({ navigation, onLogout, currentUser }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cashData, setCashData] = useState(null);
  const [movements, setMovements] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('expense'); // 'expense' only - admin handles deposits
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadCashData();

    // Écouter les événements socket pour mise à jour en temps réel
    const handleUpdate = () => loadCashData();
    SocketService.on('stock_updated', handleUpdate);
    SocketService.on('cash_movement', handleUpdate);

    return () => {
      SocketService.off('stock_updated', handleUpdate);
      SocketService.off('cash_movement', handleUpdate);
    };
  }, []);

  const loadCashData = async () => {
    try {
      const [cashResponse, movementsResponse] = await Promise.all([
        fetchFromServer(`/api/stock/cash`),
        fetchFromServer(`/api/stock/cash/movements`),
      ]);

      const cashResult = await cashResponse.json();
      const movementsResult = await movementsResponse.json();

      if (cashResult.success) {
        setCashData(cashResult.data);
      }

      if (movementsResult.success) {
        setMovements(movementsResult.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement caisse:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les données de caisse',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadCashData();
  }, []);

  const openModal = (type) => {
    setModalType(type);
    setAmount('');
    setDescription('');
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Veuillez entrer un montant valide',
      });
      return;
    }

    if (modalType === 'expense' && !description.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Veuillez entrer une description pour la dépense',
      });
      return;
    }

    setSubmitting(true);
    try {
            const response = await fetchFromServer(`/api/stock/cash/movement`, {
        method: 'POST',
        body: JSON.stringify({
          type: modalType,
          amount: parseFloat(amount),
          description: description.trim() || getDefaultDescription(modalType),
          created_by: currentUser?.id,
        }),
      });

      const result = await response.json();

      if (result.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: getSuccessMessage(modalType),
        });
        setShowModal(false);
        loadCashData();
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible d\'enregistrer le mouvement',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getDefaultDescription = (type) => {
    return 'Dépense stock';
  };

  const getSuccessMessage = (type) => {
    return 'Dépense enregistrée';
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getMovementIcon = (type) => {
    switch (type) {
      case 'deposit': return '💵';
      case 'expense': return '🛒';
      case 'withdrawal': return '📤';
      default: return '💰';
    }
  };

  const getMovementColor = (type) => {
    switch (type) {
      case 'deposit':
        return colors.success;
      case 'expense':
      case 'withdrawal':
        return colors.error;
      default:
        return colors.textSecondary;
    }
  };

  const getModalTitle = () => {
    return 'Enregistrer une Dépense';
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color="#9C27B0" />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="wallet" size={isSmallScreen ? 18 : 22} color="#9C27B0" />
          <Text style={styles.headerTitle}>Caisse Stock</Text>
        </View>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={{ paddingBottom: spacing.lg + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Solde actuel */}
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Solde disponible</Text>
          <Text style={[
            styles.balanceAmount,
            (cashData?.balance || 0) < 0 && styles.balanceNegative
          ]}>
            {formatCurrency(cashData?.balance)}
          </Text>
          <View style={styles.balanceDetails}>
            <View style={styles.balanceDetailItem}>
              <Text style={styles.balanceDetailLabel}>Total entrees</Text>
              <Text style={[styles.balanceDetailValue, { color: colors.success }]}>
                +{formatCurrency(cashData?.totalDeposits)}
              </Text>
            </View>
            <View style={styles.balanceDetailItem}>
              <Text style={styles.balanceDetailLabel}>Total depenses</Text>
              <Text style={[styles.balanceDetailValue, { color: colors.error }]}>
                -{formatCurrency(cashData?.totalExpenses)}
              </Text>
            </View>
          </View>
        </View>

        {/* Actions rapides */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={[styles.actionButton, styles.expenseButton]}
            onPress={() => openModal('expense')}
          >
            <Text style={styles.actionIcon}>🛒</Text>
            <Text style={styles.actionText}>Enregistrer une dépense</Text>
          </TouchableOpacity>
        </View>

        {/* Info message */}
        <View style={styles.infoBox}>
          <Text style={styles.infoIcon}>ℹ️</Text>
          <Text style={styles.infoText}>
            Votre compte est crédité par l'administrateur. Contactez-le pour un approvisionnement.
          </Text>
        </View>

        {/* Historique des mouvements */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Historique des mouvements</Text>
          {movements.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📝</Text>
              <Text style={styles.emptyText}>Aucun mouvement enregistré</Text>
            </View>
          ) : (
            movements.map((movement) => (
              <View key={movement.id} style={styles.movementItem}>
                <Text style={styles.movementIcon}>{getMovementIcon(movement.type)}</Text>
                <View style={styles.movementInfo}>
                  <Text style={styles.movementDescription}>{movement.description}</Text>
                  <Text style={styles.movementDate}>{formatDate(movement.created_at)}</Text>
                  {/* Afficher la liaison avec la caisse principale */}
                  {movement.main_cash_movement_id && (
                    <View style={styles.linkBadge}>
                      <Text style={styles.linkBadgeText}>💰 Lié à caisse principale</Text>
                    </View>
                  )}
                  {/* Afficher la liaison avec les dépenses */}
                  {movement.expense_id && (
                    <View style={[styles.linkBadge, styles.expenseLinkBadge]}>
                      <Text style={styles.linkBadgeText}>📋 Enregistré dans dépenses</Text>
                    </View>
                  )}
                </View>
                <Text style={[
                  styles.movementAmount,
                  { color: getMovementColor(movement.type) }
                ]}>
                  {movement.type === 'expense' || movement.type === 'withdrawal' ? '-' : '+'}
                  {formatCurrency(Math.abs(movement.amount))}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowModal(false)}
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
            <View style={styles.modalContainer}>
              <View style={styles.modalTitleRow}>
                <Icon name="shoppingCart" size={20} color="#9C27B0" />
                <Text style={styles.modalTitle}>{getModalTitle()}</Text>
              </View>

              <Input
                label={`Montant (${currency})`}
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
                placeholder="0"
              />

              <Input
                label="Description"
                value={description}
                onChangeText={setDescription}
                placeholder="Ex: Achat légumes marché"
                multiline
                numberOfLines={3}
              />

              <View style={styles.modalButtons}>
                <Button
                  title="Annuler"
                  variant="outline"
                  onPress={() => setShowModal(false)}
                  disabled={submitting}
                  style={styles.modalButton}
                />
                <Button
                  title={submitting ? 'Enregistrement...' : 'Confirmer'}
                  onPress={handleSubmit}
                  disabled={submitting}
                  icon={submitting ? 'loader' : 'check'}
                  style={styles.modalButton}
                />
              </View>
            </View>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: '#9C27B0',
  },
  backButton: {
    padding: spacing.sm,
  },
  backText: {
    ...typography.body,
    color: '#fff',
  },
  headerTitle: {
    ...typography.h3,
    color: '#fff',
  },
  content: {
    flex: 1,
    padding: spacing.md,
  },
  balanceCard: {
    backgroundColor: '#9C27B0',
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  balanceLabel: {
    ...typography.body,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: spacing.sm,
  },
  balanceAmount: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: spacing.md,
  },
  balanceNegative: {
    color: '#ffcdd2',
  },
  balanceDetails: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    paddingTop: spacing.md,
  },
  balanceDetailItem: {
    alignItems: 'center',
  },
  balanceDetailLabel: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 4,
  },
  balanceDetailValue: {
    ...typography.body,
    fontWeight: 'bold',
    color: '#fff',
  },
  actionsContainer: {
    marginBottom: spacing.md,
  },
  actionButton: {
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: borderRadius.md,
  },
  expenseButton: {
    backgroundColor: '#FFF3E0',
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
  },
  infoIcon: {
    fontSize: 20,
    marginRight: spacing.sm,
  },
  infoText: {
    flex: 1,
    ...typography.caption,
    color: colors.textSecondary,
  },
  actionIcon: {
    fontSize: 28,
    marginBottom: spacing.xs,
  },
  actionText: {
    ...typography.caption,
    color: colors.text,
    textAlign: 'center',
    fontWeight: '600',
  },
  section: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.h4,
    color: colors.text,
    marginBottom: spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    padding: spacing.xl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  movementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  movementIcon: {
    fontSize: 24,
    marginRight: spacing.md,
  },
  movementInfo: {
    flex: 1,
  },
  movementDescription: {
    ...typography.body,
    color: colors.text,
    marginBottom: 2,
  },
  movementDate: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  linkBadge: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  expenseLinkBadge: {
    backgroundColor: '#FFF3E0',
  },
  linkBadgeText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 10,
  },
  movementAmount: {
    ...typography.body,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    width: '90%',
    maxWidth: 400,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  inputLabel: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    ...typography.body,
    color: colors.text,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelButton: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
  cancelButtonText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  submitButton: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: '#9C27B0',
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    ...typography.body,
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default StockCashScreen;
