/**
 * Ecran de gestion de caisse
 * Design moderne avec composants UI reusables
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  RefreshControl,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import DateRangePickerModal from '../../components/DateRangePickerModal';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';
import { useCurrency } from '../../context/AppContext';

const CashManagementScreen = ({ currentUser }) => {
  const currency = useCurrency();
  const [balance, setBalance] = useState(0);
  const [movements, setMovements] = useState([]);
  const [filteredMovements, setFilteredMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [movementType, setMovementType] = useState('deposit');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState('today');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [appliedDateRange, setAppliedDateRange] = useState(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [transferring, setTransferring] = useState(false);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    applyFilter();
  }, [filter, movements, appliedDateRange]);

  const loadData = async () => {
    try {
      const [balanceRes, movementsRes] = await Promise.all([
        fetchFromServer(`/api/cash/balance`),
        fetchFromServer(`/api/cash/movements?limit=500`),
      ]);

      const balanceData = await balanceRes.json();
      const movementsData = await movementsRes.json();

      if (balanceData.success) {
        setBalance(balanceData.data.balance || 0);
      }
      if (movementsData.success) {
        setMovements(movementsData.data || []);
      } else {
        console.error('Erreur mouvements:', movementsData.error);
        Toast.show({
          type: 'error',
          text1: 'Erreur',
          text2: movementsData.error || 'Impossible de charger les mouvements',
        });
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
      setRefreshing(false);
    }
  };

  const applyFilter = () => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    // Filtrer uniquement les mouvements de caisse (exclure ventes et dépenses)
    const allowedTypes = ['deposit', 'withdrawal', 'opening', 'transfer_out', 'transfer_stock'];
    let filtered = movements.filter(m => allowedTypes.includes(m.type));

    switch (filter) {
      case 'today':
        const startOfDay = new Date().setHours(0, 0, 0, 0);
        filtered = filtered.filter(m => new Date(m.created_at).getTime() >= startOfDay);
        break;
      case 'week':
        filtered = filtered.filter(m => new Date(m.created_at).getTime() >= now - 7 * dayMs);
        break;
      case 'month':
        filtered = filtered.filter(m => new Date(m.created_at).getTime() >= now - 30 * dayMs);
        break;
      case 'year':
        filtered = filtered.filter(m => new Date(m.created_at).getTime() >= now - 365 * dayMs);
        break;
      case 'custom':
        if (appliedDateRange) {
          const startDate = new Date(appliedDateRange.start);
          startDate.setHours(0, 0, 0, 0);
          const endDate = new Date(appliedDateRange.end);
          endDate.setHours(23, 59, 59, 999);
          filtered = filtered.filter(m => {
            const mTime = new Date(m.created_at).getTime();
            return mTime >= startDate.getTime() && mTime <= endDate.getTime();
          });
        }
        break;
    }

    setFilteredMovements(filtered);
  };

  const formatDateDisplay = (date) => {
    if (!date) return '';
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const handleDateRangeApply = (startDate, endDate) => {
    setAppliedDateRange({
      start: startDate,
      end: endDate,
      startDisplay: formatDateDisplay(startDate),
      endDisplay: formatDateDisplay(endDate),
    });
    setFilter('custom');
    setShowDatePicker(false);
  };

  const getFilterLabel = () => {
    if (filter === 'custom' && appliedDateRange) {
      return `${appliedDateRange.startDisplay} - ${appliedDateRange.endDisplay}`;
    }
    return null;
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const handleOpenModal = (type) => {
    setMovementType(type);
    setAmount('');
    setNotes('');
    setShowModal(true);
  };

  const handleSaveMovement = async () => {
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
            const response = await fetchFromServer(`/api/cash/movements`, {
        method: 'POST',
        body: JSON.stringify({
          type: movementType,
          amount: amountNum,
          notes: notes.trim(),
          created_by: currentUser?.id || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Mouvement enregistre',
        });
        setShowModal(false);
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible d\'enregistrer',
      });
    } finally {
      setSaving(false);
    }
  };

  // Transfert vers caisse stock
  const handleTransferToStock = async () => {
    const amountNum = parseFloat(transferAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Montant invalide',
      });
      return;
    }

    if (amountNum > balance) {
      Toast.show({
        type: 'error',
        text1: 'Solde insuffisant',
        text2: `Solde actuel: ${formatCurrency(balance)}`,
      });
      return;
    }

    setTransferring(true);
    try {
            const response = await fetchFromServer(`/api/cash/transfer-to-stock`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amountNum,
          notes: transferNotes.trim() || null,
          created_by: currentUser?.id || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Transfert effectue',
          text2: `${formatCurrency(amountNum)} transfere vers caisse stock`,
        });
        setShowTransferModal(false);
        setTransferAmount('');
        setTransferNotes('');
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur transfert:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible d\'effectuer le transfert',
      });
    } finally {
      setTransferring(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getMovementVariant = (type) => {
    switch (type) {
      case 'deposit':
      case 'opening':
        return 'success';
      case 'withdrawal':
      case 'transfer_out':
      case 'transfer_stock':
        return 'error';
      default:
        return 'default';
    }
  };

  const getMovementColor = (type) => {
    switch (type) {
      case 'deposit':
      case 'opening':
        return colors.success;
      case 'withdrawal':
        return colors.error;
      case 'transfer_out':
      case 'transfer_stock':
        return colors.warning;
      default:
        return colors.textSecondary;
    }
  };

  const getMovementLabel = (type) => {
    switch (type) {
      case 'deposit':
        return 'Depot';
      case 'withdrawal':
        return 'Retrait';
      case 'opening':
        return 'Ouverture';
      case 'transfer_out':
      case 'transfer_stock':
        return 'Transfert Stock';
      default:
        return type;
    }
  };

  const getMovementIcon = (type) => {
    switch (type) {
      case 'deposit':
        return 'arrowDownLeft';
      case 'withdrawal':
        return 'arrowUpRight';
      case 'opening':
        return 'unlock';
      case 'transfer_out':
      case 'transfer_stock':
        return 'send';
      default:
        return 'activity';
    }
  };

  const renderMovement = ({ item }) => (
    <Card variant="flat" padding="md" style={styles.movementCard}>
      <View style={styles.movementLeft}>
        <Badge
          variant={getMovementVariant(item.type)}
          icon={getMovementIcon(item.type)}
          label={getMovementLabel(item.type)}
          size="sm"
        />
        {item.notes && <Text style={styles.movementNotes}>{item.notes}</Text>}
        <View style={styles.movementDateRow}>
          <Icon name="clock" size={12} color={colors.textTertiary} />
          <Text style={styles.movementDate}>{formatDate(item.created_at)}</Text>
        </View>
      </View>
      <Text style={[styles.movementAmount, { color: getMovementColor(item.type) }]}>
        {(item.type === 'withdrawal' || item.type === 'transfer_out' || item.type === 'transfer_stock') ? '-' : '+'}
        {formatCurrency(Math.abs(item.amount))}
      </Text>
    </Card>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="refresh" size={40} color={colors.primary} style={styles.loaderIcon} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Icon name="cash" size={28} color={colors.primary} />
          <Text style={styles.title}>Gestion de Caisse</Text>
        </View>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
          <Icon name="refresh" size={24} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Solde actuel */}
      <Card variant="elevated" padding="lg" style={styles.balanceCard}>
        <View style={styles.balanceHeader}>
          <Icon name="cash" size={24} color={colors.textWhite} />
          <Text style={styles.balanceLabel}>Solde actuel</Text>
        </View>
        <Text style={styles.balanceValue}>{formatCurrency(balance)}</Text>
      </Card>

      {/* Actions rapides */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.actionButton, styles.depositButton]}
          onPress={() => handleOpenModal('deposit')}
        >
          <Icon name="add" size={24} color={colors.success} />
          <Text style={[styles.actionText, { color: colors.success }]}>Depot</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.withdrawButton]}
          onPress={() => handleOpenModal('withdrawal')}
        >
          <Icon name="remove" size={24} color={colors.error} />
          <Text style={[styles.actionText, { color: colors.error }]}>Retrait</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.openingButton]}
          onPress={() => handleOpenModal('opening')}
        >
          <Icon name="unlock" size={24} color={colors.info} />
          <Text style={[styles.actionText, { color: colors.info }]}>Ouverture</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.transferButton]}
          onPress={() => setShowTransferModal(true)}
        >
          <Icon name="package" size={24} color={colors.warning} />
          <Text style={[styles.actionText, { color: colors.warning }]}>
            {isSmallScreen ? 'Stock' : 'Vers Stock'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Filtres */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {[
            { key: 'today', label: 'Aujourd\'hui' },
            { key: 'week', label: '7 jours' },
            { key: 'month', label: '30 jours' },
            { key: 'year', label: '1 an' },
            { key: 'all', label: 'Tout' },
          ].map(f => (
            <TouchableOpacity
              key={f.key}
              style={[
                styles.filterChip,
                filter === f.key && styles.filterChipActive
              ]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[
                styles.filterChipText,
                filter === f.key && styles.filterChipTextActive
              ]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[
              styles.filterChip,
              styles.filterChipCustom,
              filter === 'custom' && styles.filterChipActive
            ]}
            onPress={() => setShowDatePicker(true)}
          >
            <Icon
              name="calendar"
              size={14}
              color={filter === 'custom' ? colors.textWhite : colors.textPrimary}
              style={styles.filterChipIcon}
            />
            <Text style={[
              styles.filterChipText,
              filter === 'custom' && styles.filterChipTextActive
            ]}>
              {filter === 'custom' && appliedDateRange ? getFilterLabel() : 'Personnalise'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Historique */}
      <View style={styles.historySection}>
        <View style={styles.sectionHeader}>
          <Icon name="list" size={20} color={colors.textPrimary} />
          <Text style={styles.sectionTitle}>Historique des mouvements ({filteredMovements.length})</Text>
        </View>
        <FlatList
          data={filteredMovements}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderMovement}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Icon name="inbox" size={48} color={colors.textTertiary} />
              <Text style={styles.emptyText}>Aucun mouvement</Text>
            </View>
          }
          contentContainerStyle={filteredMovements.length === 0 && styles.emptyListContainer}
        />
      </View>

      {/* Modal Mouvement */}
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
            <Card variant="elevated" padding="lg" style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <TouchableOpacity
                  onPress={() => setShowModal(false)}
                  style={styles.modalCloseButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Icon name="close" size={24} color={colors.textSecondary} />
                </TouchableOpacity>
                <View style={styles.modalTitleRow}>
                  <Icon
                    name={movementType === 'deposit' ? 'arrowDownLeft' : movementType === 'withdrawal' ? 'arrowUpRight' : 'unlock'}
                    size={24}
                    color={colors.primary}
                  />
                  <Text style={styles.modalTitle}>
                    {movementType === 'deposit' && 'Nouveau depot'}
                    {movementType === 'withdrawal' && 'Nouveau retrait'}
                    {movementType === 'opening' && 'Ouverture de caisse'}
                  </Text>
                </View>
              </View>

              <Input
                label={`Montant (${currency}) *`}
                value={amount}
                onChangeText={setAmount}
                placeholder="0"
                keyboardType="numeric"
                leftIcon="cash"
              />

              <Input
                label="Notes"
                value={notes}
                onChangeText={setNotes}
                placeholder="Notes optionnelles..."
                multiline
                numberOfLines={3}
                leftIcon="edit"
              />

              <View style={styles.modalButtons}>
                <Button
                  title="Annuler"
                  variant="outline"
                  onPress={() => setShowModal(false)}
                  style={styles.modalButton}
                />
                <Button
                  title={saving ? 'Enregistrement...' : 'Enregistrer'}
                  variant="primary"
                  onPress={handleSaveMovement}
                  loading={saving}
                  disabled={saving}
                  icon="save"
                  style={styles.modalButton}
                />
              </View>
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal selection de date personnalisee */}
      <DateRangePickerModal
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        onApply={handleDateRangeApply}
        initialStartDate={appliedDateRange?.start || new Date()}
        initialEndDate={appliedDateRange?.end || new Date()}
      />

      {/* Modal transfert vers caisse stock */}
      <Modal
        visible={showTransferModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowTransferModal(false)}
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
            <Card variant="elevated" padding="lg" style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <TouchableOpacity
                  onPress={() => {
                    setShowTransferModal(false);
                    setTransferAmount('');
                    setTransferNotes('');
                  }}
                  style={styles.modalCloseButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Icon name="close" size={24} color={colors.textSecondary} />
                </TouchableOpacity>
                <View style={styles.modalTitleRow}>
                  <Icon name="package" size={24} color={colors.warning} />
                  <Text style={styles.modalTitle}>Transferer vers Caisse Stock</Text>
                </View>
              </View>

              <View style={styles.transferInfo}>
                <Icon name="info" size={18} color={colors.primary} />
                <Text style={styles.transferInfoText}>
                  Solde disponible: {formatCurrency(balance)}
                </Text>
              </View>

              <Input
                label={`Montant a transferer (${currency}) *`}
                value={transferAmount}
                onChangeText={setTransferAmount}
                placeholder="0"
                keyboardType="numeric"
                leftIcon="cash"
              />

              <Input
                label="Notes (optionnel)"
                value={transferNotes}
                onChangeText={setTransferNotes}
                placeholder="Ex: Approvisionnement caisse stock"
                multiline
                numberOfLines={2}
                leftIcon="edit"
              />

              <View style={styles.modalButtons}>
                <Button
                  title="Annuler"
                  variant="outline"
                  onPress={() => {
                    setShowTransferModal(false);
                    setTransferAmount('');
                    setTransferNotes('');
                  }}
                  style={styles.modalButton}
                />
                <Button
                  title={transferring ? 'Transfert...' : 'Transferer'}
                  variant="primary"
                  onPress={handleTransferToStock}
                  loading={transferring}
                  disabled={transferring}
                  icon="send"
                  style={[styles.modalButton, styles.transferConfirmButton]}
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loaderIcon: {
    marginBottom: spacing.md,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  refreshButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.md,
  },
  balanceCard: {
    margin: spacing.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  balanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  balanceLabel: {
    ...typography.body2,
    color: colors.textWhite + 'CC',
  },
  balanceValue: {
    ...typography.h1,
    color: colors.textWhite,
  },
  actionsRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  actionButton: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  depositButton: {
    backgroundColor: colors.successBg,
  },
  withdrawButton: {
    backgroundColor: colors.errorBg,
  },
  openingButton: {
    backgroundColor: colors.infoBg,
  },
  transferButton: {
    backgroundColor: colors.warningBg || colors.warning + '20',
  },
  actionText: {
    ...typography.buttonSmall,
    marginTop: spacing.xs,
  },
  historySection: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  movementCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  movementLeft: {
    flex: 1,
  },
  movementNotes: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  movementDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  movementDate: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  movementAmount: {
    ...typography.h5,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyListContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyText: {
    ...typography.body1,
    color: colors.textTertiary,
    marginTop: spacing.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    paddingTop: spacing.xxxl,
  },
  modalCard: {
    backgroundColor: colors.surface,
  },
  modalHeader: {
    marginBottom: spacing.xl,
  },
  modalCloseButton: {
    alignSelf: 'flex-end',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  modalTitle: {
    ...typography.h4,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  modalButton: {
    flex: 1,
  },
  transferInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primaryBg || colors.primary + '10',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  transferInfoText: {
    ...typography.body1,
    color: colors.primary,
    fontWeight: '600',
  },
  transferConfirmButton: {
    backgroundColor: colors.warning,
  },
  filterBar: {
    paddingVertical: spacing.sm,
  },
  filterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    flexDirection: 'row',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  filterChipCustom: {
    borderStyle: 'dashed',
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipIcon: {
    marginRight: spacing.xs,
  },
  filterChipText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.textWhite,
    fontWeight: '700',
  },
  datePickerOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  datePickerScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  datePickerCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
  },
  datePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  datePickerTitle: {
    ...typography.h4,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  datePickerButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  datePickerButton: {
    flex: 1,
  },
});

export default CashManagementScreen;
