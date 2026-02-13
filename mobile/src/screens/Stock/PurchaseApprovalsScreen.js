/**
 * Ecran workflow d'approbation des achats
 * Liste approbations, approve/reject pour admins
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const STATUSES = [
  { key: 'all', label: 'Toutes' },
  { key: 'pending', label: 'En attente' },
  { key: 'approved', label: 'Approuvees' },
  { key: 'rejected', label: 'Rejetees' },
];

const PurchaseApprovalsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [approvals, setApprovals] = useState([]);
  const [filter, setFilter] = useState('all');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    loadData();
  }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?status=${filter}` : '';
      const res = await fetchFromServer(`/api/stock/purchase-approvals${params}`);
      const data = await res.json();
      if (data.success) setApprovals(data.data || []);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les approbations' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [filter]);

  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  const getStatusBadge = (status) => {
    const map = {
      pending: { variant: 'warning', label: 'En attente' },
      approved: { variant: 'success', label: 'Approuvee' },
      rejected: { variant: 'error', label: 'Rejetee' },
    };
    const s = map[status] || { variant: 'secondary', label: status };
    return <Badge variant={s.variant} size="sm">{s.label}</Badge>;
  };

  const handleApprove = async (approval) => {
    setProcessing(true);
    try {
      const res = await fetchFromServer(`/api/stock/purchase-approvals/${approval.id}/respond`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved' }),
      });
      const data = await res.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Demande approuvee' });
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec approbation' });
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Saisissez une raison' });
      return;
    }
    setProcessing(true);
    try {
      const res = await fetchFromServer(`/api/stock/purchase-approvals/${selectedApproval.id}/respond`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'rejected', rejection_reason: rejectionReason.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Demande rejetee' });
        setShowRejectModal(false);
        setSelectedApproval(null);
        setRejectionReason('');
        loadData();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec rejet' });
    } finally {
      setProcessing(false);
    }
  };

  const openRejectModal = (approval) => {
    setSelectedApproval(approval);
    setRejectionReason('');
    setShowRejectModal(true);
  };

  const renderFilters = () => (
    <View style={styles.filterContainer}>
      {STATUSES.map((s) => (
        <TouchableOpacity
          key={s.key}
          style={[styles.filterButton, filter === s.key && styles.filterButtonActive]}
          onPress={() => setFilter(s.key)}
        >
          <Text style={[styles.filterText, filter === s.key && styles.filterTextActive]}>{s.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderApprovalItem = ({ item }) => (
    <Card variant="outlined" style={styles.approvalCard}>
      <View style={styles.approvalHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.approvalRef}>{item.po_reference || `CMD-${(item.purchase_order_id || '').substring(0, 8)}`}</Text>
          <Text style={styles.approvalDate}>{formatDate(item.created_at)}</Text>
        </View>
        {getStatusBadge(item.status)}
      </View>

      <View style={styles.approvalDetails}>
        <View style={styles.detailRow}>
          <Icon name="user" size={14} color={colors.textSecondary} />
          <Text style={styles.detailText}>Demandeur: {item.requester_name || 'N/A'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Icon name="package" size={14} color={colors.textSecondary} />
          <Text style={styles.detailText}>Fournisseur: {item.supplier_name || 'N/A'}</Text>
        </View>
        {item.threshold_level && (
          <View style={styles.detailRow}>
            <Icon name="alert" size={14} color={colors.warning} />
            <Text style={styles.detailText}>Seuil: {item.threshold_level}</Text>
          </View>
        )}
      </View>

      <View style={styles.approvalFooter}>
        <View>
          <Text style={styles.amountLabel}>Montant</Text>
          <Text style={styles.amountValue}>{formatCurrency(item.amount)}</Text>
        </View>
      </View>

      {item.status === 'pending' && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionButton, styles.approveBtn]}
            onPress={() => handleApprove(item)}
            disabled={processing}
          >
            <Icon name="check" size={16} color={colors.surface} />
            <Text style={styles.actionBtnText}>Approuver</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.rejectBtn]}
            onPress={() => openRejectModal(item)}
            disabled={processing}
          >
            <Icon name="close" size={16} color={colors.surface} />
            <Text style={styles.actionBtnText}>Rejeter</Text>
          </TouchableOpacity>
        </View>
      )}

      {item.status === 'rejected' && item.rejection_reason ? (
        <View style={styles.rejectionBox}>
          <Text style={styles.rejectionText}>Motif: {item.rejection_reason}</Text>
        </View>
      ) : null}
    </Card>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="refresh" size={32} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="check" size={24} color={colors.primary} />
          <Text style={styles.title}>Approbations</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {renderFilters()}

      <FlatList
        data={approvals}
        keyExtractor={(item) => item.id}
        renderItem={renderApprovalItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="check" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune approbation</Text>
          </View>
        }
      />

      {/* Reject modal */}
      <Modal visible={showRejectModal} transparent animationType="slide">
        <TouchableOpacity style={styles.overlayBg} activeOpacity={1} onPress={() => setShowRejectModal(false)}>
          <View style={styles.rejectSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Rejeter la demande</Text>
            <Text style={styles.fieldLabel}>Raison du rejet *</Text>
            <TextInput
              style={[styles.textInput, { height: 100, textAlignVertical: 'top' }]}
              value={rejectionReason}
              onChangeText={setRejectionReason}
              placeholder="Expliquez la raison du rejet..."
              placeholderTextColor={colors.textMuted}
              multiline
              autoFocus
            />
            <View style={styles.sheetActions}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => { setShowRejectModal(false); setRejectionReason(''); }}
                style={{ flex: 1, marginRight: spacing.sm }}
              />
              <Button
                title={processing ? '...' : 'Confirmer le rejet'}
                onPress={handleReject}
                disabled={processing || !rejectionReason.trim()}
                style={{ flex: 1, backgroundColor: colors.error }}
              />
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  loadingText: { ...typography.body1, color: colors.textSecondary, marginTop: spacing.md },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, ...shadows.sm,
  },
  backButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm },
  backButtonText: { ...typography.body1, color: colors.primary, marginLeft: spacing.xs },
  titleContainer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  filterContainer: {
    flexDirection: 'row', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm,
  },
  filterButton: {
    flex: 1, paddingVertical: spacing.sm, alignItems: 'center',
    borderRadius: borderRadius.md, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
  },
  filterButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { ...typography.body2, color: colors.textSecondary, fontWeight: '600' },
  filterTextActive: { color: colors.surface },
  listContent: { padding: spacing.md, paddingBottom: 40 },
  approvalCard: { marginBottom: spacing.md, padding: spacing.md },
  approvalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  approvalRef: { ...typography.body1, color: colors.textPrimary, fontWeight: '700' },
  approvalDate: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  approvalDetails: { marginBottom: spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  detailText: { ...typography.caption, color: colors.textSecondary },
  approvalFooter: {
    paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border,
  },
  amountLabel: { ...typography.caption, color: colors.textSecondary },
  amountValue: { ...typography.body1, color: colors.primary, fontWeight: 'bold' },
  actionsRow: {
    flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md,
  },
  actionButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.sm, borderRadius: borderRadius.md, gap: spacing.xs,
  },
  approveBtn: { backgroundColor: colors.success },
  rejectBtn: { backgroundColor: colors.error },
  actionBtnText: { ...typography.body2, color: colors.surface, fontWeight: '600' },
  rejectionBox: {
    backgroundColor: colors.error + '10', padding: spacing.sm,
    borderRadius: borderRadius.sm, marginTop: spacing.sm,
  },
  rejectionText: { ...typography.caption, color: colors.error },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textPrimary, marginTop: spacing.md },
  // Reject modal
  overlayBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  rejectSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg, paddingBottom: spacing.xxl,
  },
  sheetHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', marginBottom: spacing.md,
  },
  sheetTitle: { ...typography.h6, color: colors.textPrimary, textAlign: 'center', marginBottom: spacing.md },
  fieldLabel: { ...typography.body2, color: colors.textPrimary, fontWeight: '600', marginBottom: spacing.xs },
  textInput: {
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    ...typography.body1, color: colors.textPrimary,
  },
  sheetActions: { flexDirection: 'row', marginTop: spacing.lg },
});

export default PurchaseApprovalsScreen;
