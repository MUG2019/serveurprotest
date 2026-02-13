/**
 * Écran de gestion des réservations
 * Design moderne et épuré
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Alert,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import DateTimePicker from '@react-native-community/datetimepicker';

import SocketService from '../../services/SocketService';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { isSmallScreen } from '../../utils/responsive';

const ReservationsScreen = ({ navigation }) => {
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const [newReservation, setNewReservation] = useState({
    customer_name: '',
    customer_phone: '',
    party_size: '2',
    reservation_date: new Date(),
    reservation_time: '19:00',
    notes: '',
  });

  const loadReservations = useCallback(async () => {
    try {
      const dateTimestamp = selectedDate.setHours(0, 0, 0, 0);
      const response = await fetchFromServer(`/api/reservations?date=${dateTimestamp}`);
      const data = await response.json();

      if (data.success) {
        setReservations(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement réservations:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les réservations',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadReservations();

    const handleReservationCreated = (reservation) => {
      setReservations(prev => [reservation, ...prev]);
    };

    const handleReservationUpdated = (reservation) => {
      setReservations(prev =>
        prev.map(r => r.id === reservation.id ? reservation : r)
      );
    };

    const handleReservationCancelled = (reservation) => {
      setReservations(prev =>
        prev.map(r => r.id === reservation.id ? reservation : r)
      );
    };

    SocketService.on('reservation_created', handleReservationCreated);
    SocketService.on('reservation_updated', handleReservationUpdated);
    SocketService.on('reservation_cancelled', handleReservationCancelled);

    return () => {
      SocketService.off('reservation_created', handleReservationCreated);
      SocketService.off('reservation_updated', handleReservationUpdated);
      SocketService.off('reservation_cancelled', handleReservationCancelled);
    };
  }, [loadReservations]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadReservations();
  };

  const handleCreateReservation = async () => {
    if (!newReservation.customer_name.trim()) {
      Toast.show({
        type: 'info',
        text1: 'Nom requis',
        text2: 'Veuillez entrer le nom du client',
      });
      return;
    }

    try {
            const response = await fetchFromServer(`/api/reservations`, {
        method: 'POST',
        body: JSON.stringify({
          customer_name: newReservation.customer_name.trim(),
          customer_phone: newReservation.customer_phone.trim() || null,
          party_size: parseInt(newReservation.party_size) || 2,
          reservation_date: newReservation.reservation_date.getTime(),
          reservation_time: newReservation.reservation_time,
          notes: newReservation.notes.trim() || null,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Réservation créée',
          text2: `Pour ${newReservation.customer_name}`,
        });
        setShowCreateModal(false);
        // Naviguer vers la date de la réservation pour la voir dans la liste
        setSelectedDate(new Date(newReservation.reservation_date));
        resetForm();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur création réservation:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de créer la réservation',
      });
    }
  };

  const handleUpdateStatus = async (reservationId, status) => {
    try {
      const endpoint = status === 'confirmed'
        ? `/api/reservations/${reservationId}/confirm`
        : status === 'cancelled'
        ? `/api/reservations/${reservationId}/cancel`
        : `/api/reservations/${reservationId}`;

      const response = await fetchFromServer(endpoint, {
        method: 'PATCH',
        body: status !== 'confirmed' && status !== 'cancelled'
          ? JSON.stringify({ status })
          : undefined,
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Statut mis à jour',
        });
        loadReservations();
      }
    } catch (error) {
      console.error('Erreur mise à jour réservation:', error);
    }
  };

  const handleCancelReservation = (reservationId) => {
    Alert.alert(
      'Annuler la réservation',
      'Êtes-vous sûr de vouloir annuler cette réservation ?',
      [
        { text: 'Non', style: 'cancel' },
        {
          text: 'Oui, annuler',
          style: 'destructive',
          onPress: () => handleUpdateStatus(reservationId, 'cancelled'),
        },
      ]
    );
  };

  const resetForm = () => {
    setNewReservation({
      customer_name: '',
      customer_phone: '',
      party_size: '2',
      reservation_date: new Date(),
      reservation_time: '19:00',
      notes: '',
    });
  };

  const getStatusConfig = (status) => {
    const configs = {
      pending: { label: 'En attente', variant: 'warning', icon: 'clock' },
      confirmed: { label: 'Confirmée', variant: 'success', icon: 'check' },
      seated: { label: 'Installé', variant: 'info', icon: 'users' },
      completed: { label: 'Terminée', variant: 'default', icon: 'checkCircle' },
      cancelled: { label: 'Annulée', variant: 'error', icon: 'x' },
      no_show: { label: 'Absent', variant: 'error', icon: 'userX' },
    };
    return configs[status] || configs.pending;
  };

  const changeDate = (days) => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + days);
    setSelectedDate(newDate);
  };

  const renderReservation = ({ item }) => {
    const statusConfig = getStatusConfig(item.status);

    return (
      <Card style={styles.reservationCard}>
        <View style={styles.reservationHeader}>
          <View style={styles.timeContainer}>
            <Text style={styles.reservationTime}>{item.reservation_time}</Text>
            <Badge variant={statusConfig.variant} size="sm" icon={statusConfig.icon}>
              {statusConfig.label}
            </Badge>
          </View>
          <View style={styles.partySizeContainer}>
            <Icon name="users" size={14} color={colors.textSecondary} />
            <Text style={styles.partySize}>{item.party_size} pers.</Text>
          </View>
        </View>

        <View style={styles.customerInfo}>
          <Text style={styles.customerName}>{item.customer_name}</Text>
          {item.customer_phone && (
            <View style={styles.phoneRow}>
              <Icon name="phone" size={12} color={colors.textMuted} />
              <Text style={styles.customerPhone}>{item.customer_phone}</Text>
            </View>
          )}
        </View>

        {item.table_name && (
          <View style={styles.tableInfo}>
            <Icon name="grid" size={12} color={colors.accent} />
            <Text style={styles.tableName}>Table: {item.table_name}</Text>
          </View>
        )}

        {item.notes && (
          <View style={styles.notesContainer}>
            <Icon name="messageSquare" size={12} color={colors.textMuted} />
            <Text style={styles.notes}>{item.notes}</Text>
          </View>
        )}

        {item.status !== 'cancelled' && item.status !== 'completed' && (
          <View style={styles.actions}>
            {item.status === 'pending' && (
              <Button
                title="Confirmer"
                size="sm"
                icon="check"
                onPress={() => handleUpdateStatus(item.id, 'confirmed')}
                style={styles.confirmButton}
              />
            )}
            {item.status === 'confirmed' && (
              <Button
                title="Installer"
                size="sm"
                icon="users"
                onPress={() => handleUpdateStatus(item.id, 'seated')}
              />
            )}
            <Button
              title="Annuler"
              size="sm"
              variant="ghost"
              icon="x"
              onPress={() => handleCancelReservation(item.id)}
              style={styles.cancelButton}
            />
          </View>
        )}
      </Card>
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
        <Text style={styles.title}>Réservations</Text>
        <Button
          title="Nouvelle"
          size="sm"
          icon="plus"
          onPress={() => setShowCreateModal(true)}
        />
      </View>

      {/* Sélecteur de date */}
      <View style={styles.dateSelector}>
        <TouchableOpacity
          style={styles.dateArrow}
          onPress={() => changeDate(-1)}
        >
          <Icon name="chevronLeft" size={24} color={colors.accent} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.dateDisplay}
          onPress={() => setShowDatePicker(true)}
        >
          <Icon name="calendar" size={16} color={colors.accent} />
          <Text style={styles.dateText}>
            {selectedDate.toLocaleDateString('fr-FR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.dateArrow}
          onPress={() => changeDate(1)}
        >
          <Icon name="chevronRight" size={24} color={colors.accent} />
        </TouchableOpacity>
      </View>

      {showDatePicker && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display="default"
          onChange={(event, date) => {
            setShowDatePicker(false);
            if (date) setSelectedDate(date);
          }}
        />
      )}

      {/* Stats rapides */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: colors.warningBg }]}>
          <Text style={[styles.statValue, { color: colors.warning }]}>
            {reservations.filter(r => r.status === 'pending').length}
          </Text>
          <Text style={styles.statLabel}>En attente</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.successBg }]}>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {reservations.filter(r => r.status === 'confirmed').length}
          </Text>
          <Text style={styles.statLabel}>Confirmées</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.infoBg }]}>
          <Text style={[styles.statValue, { color: colors.info }]}>
            {reservations.filter(r => r.status === 'seated').length}
          </Text>
          <Text style={styles.statLabel}>Installées</Text>
        </View>
      </View>

      {/* Liste des réservations */}
      <FlatList
        data={reservations}
        renderItem={renderReservation}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="calendar" size={64} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune réservation</Text>
            <Text style={styles.emptySubText}>Pour cette date</Text>
          </View>
        }
      />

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
            <Card style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Icon name="calendar" size={24} color={colors.accent} />
                <Text style={styles.modalTitle}>Nouvelle réservation</Text>
              </View>

              <Input
                label="Nom du client"
                placeholder="Nom du client *"
                value={newReservation.customer_name}
                onChangeText={(text) => setNewReservation(prev => ({ ...prev, customer_name: text }))}
                leftIcon="user"
              />

              <Input
                label="Téléphone"
                placeholder="Numéro de téléphone"
                keyboardType="phone-pad"
                value={newReservation.customer_phone}
                onChangeText={(text) => setNewReservation(prev => ({ ...prev, customer_phone: text }))}
                leftIcon="phone"
              />

              <View style={styles.row}>
                <View style={styles.halfInput}>
                  <Input
                    label="Personnes"
                    keyboardType="number-pad"
                    value={newReservation.party_size}
                    onChangeText={(text) => setNewReservation(prev => ({ ...prev, party_size: text }))}
                    leftIcon="users"
                  />
                </View>
                <View style={styles.halfInput}>
                  <Input
                    label="Heure"
                    placeholder="19:00"
                    value={newReservation.reservation_time}
                    onChangeText={(text) => setNewReservation(prev => ({ ...prev, reservation_time: text }))}
                    leftIcon="clock"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={styles.dateButton}
                onPress={() => setShowTimePicker(true)}
              >
                <Icon name="calendar" size={18} color={colors.accent} />
                <Text style={styles.dateButtonText}>
                  Date: {newReservation.reservation_date.toLocaleDateString('fr-FR')}
                </Text>
                <Icon name="chevronRight" size={18} color={colors.textMuted} />
              </TouchableOpacity>

              {showTimePicker && (
                <DateTimePicker
                  value={newReservation.reservation_date}
                  mode="date"
                  display="default"
                  onChange={(event, date) => {
                    setShowTimePicker(false);
                    if (date) setNewReservation(prev => ({ ...prev, reservation_date: date }));
                  }}
                />
              )}

              <Input
                label="Notes"
                placeholder="Notes (optionnel)"
                multiline
                numberOfLines={3}
                value={newReservation.notes}
                onChangeText={(text) => setNewReservation(prev => ({ ...prev, notes: text }))}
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
                  title="Créer"
                  icon="check"
                  onPress={handleCreateReservation}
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
  title: {
    ...typography.h5,
    fontSize: isSmallScreen ? 16 : typography.h5.fontSize,
    color: colors.textPrimary,
  },
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dateArrow: {
    padding: spacing.sm,
  },
  dateDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  dateText: {
    ...typography.h6,
    color: colors.textPrimary,
    textTransform: 'capitalize',
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h4,
    fontWeight: '700',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  listContent: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
  },
  reservationCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  reservationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  reservationTime: {
    ...typography.h4,
    color: colors.accent,
    fontWeight: '700',
  },
  partySizeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  partySize: {
    ...typography.body2,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  customerInfo: {
    marginBottom: spacing.sm,
  },
  customerName: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  customerPhone: {
    ...typography.caption,
    color: colors.textMuted,
  },
  tableInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  tableName: {
    ...typography.body2,
    color: colors.accent,
    fontWeight: '600',
  },
  notesContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.backgroundAlt,
    borderRadius: borderRadius.sm,
    marginBottom: spacing.sm,
  },
  notes: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  confirmButton: {
    backgroundColor: colors.success,
  },
  cancelButton: {
    // ghost variant handles styling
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    padding: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  halfInput: {
    flex: 1,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  dateButtonText: {
    flex: 1,
    ...typography.body1,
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

export default ReservationsScreen;
