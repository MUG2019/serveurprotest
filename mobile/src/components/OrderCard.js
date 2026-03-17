/**
 * Composant de carte de commande pour la cuisine
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import colors from '../theme/colors';
import { formatRelativeTime, isOrderPriority } from '../utils/helpers';
import { ORDER_STATUS } from '../utils/constants';
import { isSmallScreen } from '../utils/responsive';
import SoundService from '../services/SoundService';

const OrderCard = ({ order, onStatusChange }) => {
  const isPriority = isOrderPriority(order.created_at);

  const getActionButton = () => {
    switch (order.status) {
      case ORDER_STATUS.NEW:
        return {
          label: 'Commencer',
          color: colors.statusPreparing,
          nextStatus: ORDER_STATUS.PREPARING,
        };
      case ORDER_STATUS.PREPARING:
        return {
          label: 'Marquer prêt',
          color: colors.statusReady,
          nextStatus: ORDER_STATUS.READY,
        };
      case ORDER_STATUS.READY:
        return {
          label: 'Servi',
          color: colors.statusServed,
          nextStatus: ORDER_STATUS.SERVED,
        };
      default:
        return null;
    }
  };

  const actionButton = getActionButton();

  return (
    <View style={styles.container}>
      {/* En-tête */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.tableNumber}>{order.table_name || order.table_number || 'Table'}</Text>
          {isPriority && (
            <Text style={styles.priorityBadge}>🔥 Prioritaire</Text>
          )}
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.time}>
            {formatRelativeTime(order.created_at)}
          </Text>
          <Text style={styles.orderTime}>
            {new Date(order.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>

      {/* Liste des articles */}
      <View style={styles.itemsList}>
        {order.items && order.items.map((item, index) => (
          <View key={index} style={styles.item}>
            <Text style={styles.itemQuantity}>{item.quantity}×</Text>
            <View style={styles.itemDetails}>
              <Text style={styles.itemName}>{item.name}</Text>
              {item.notes && (
                <Text style={styles.itemNotes}>⚠️ {item.notes}</Text>
              )}
            </View>
          </View>
        ))}
      </View>

      {/* Notes générales */}
      {order.general_notes && (
        <View style={styles.generalNotes}>
          <Text style={styles.generalNotesLabel}>Notes:</Text>
          <Text style={styles.generalNotesText}>{order.general_notes}</Text>
        </View>
      )}

      {/* Bouton d'action */}
      {actionButton && (
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: actionButton.color }]}
          onPress={async () => {
            console.log('🔘 Bouton cliqué - arrêt son');
            // Arrêter le son immédiatement et attendre
            await SoundService.stopAllSounds();
            console.log('🔘 Son arrêté - changement statut');
            // Puis changer le statut
            onStatusChange(order.id, actionButton.nextStatus);
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.actionButtonText}>{actionButton.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: isSmallScreen ? 8 : 12,
    padding: isSmallScreen ? 10 : 16,
    marginBottom: isSmallScreen ? 10 : 16,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: isSmallScreen ? 8 : 12,
    paddingBottom: isSmallScreen ? 8 : 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    alignItems: 'flex-end',
  },
  tableNumber: {
    fontSize: isSmallScreen ? 20 : 28,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: isSmallScreen ? 2 : 4,
  },
  priorityBadge: {
    fontSize: isSmallScreen ? 10 : 12,
    color: colors.error,
    fontWeight: '600',
  },
  time: {
    fontSize: isSmallScreen ? 11 : 14,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  orderTime: {
    fontSize: isSmallScreen ? 10 : 12,
    color: colors.textLight,
  },
  itemsList: {
    marginBottom: isSmallScreen ? 8 : 12,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: isSmallScreen ? 6 : 8,
  },
  itemQuantity: {
    fontSize: isSmallScreen ? 13 : 16,
    fontWeight: 'bold',
    color: colors.primary,
    marginRight: isSmallScreen ? 6 : 8,
    minWidth: isSmallScreen ? 24 : 30,
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: isSmallScreen ? 12 : 15,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  itemNotes: {
    fontSize: isSmallScreen ? 10 : 13,
    color: colors.warning,
    fontStyle: 'italic',
    backgroundColor: colors.warning + '10',
    padding: isSmallScreen ? 3 : 4,
    borderRadius: 4,
    marginTop: 2,
  },
  generalNotes: {
    backgroundColor: colors.backgroundDark,
    padding: isSmallScreen ? 8 : 10,
    borderRadius: isSmallScreen ? 6 : 8,
    marginBottom: isSmallScreen ? 8 : 12,
  },
  generalNotesLabel: {
    fontSize: isSmallScreen ? 10 : 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: isSmallScreen ? 2 : 4,
  },
  generalNotesText: {
    fontSize: isSmallScreen ? 11 : 14,
    color: colors.textPrimary,
  },
  actionButton: {
    padding: isSmallScreen ? 10 : 14,
    borderRadius: isSmallScreen ? 6 : 8,
    alignItems: 'center',
  },
  actionButtonText: {
    fontSize: isSmallScreen ? 13 : 16,
    fontWeight: '600',
    color: colors.textWhite,
  },
});

export default OrderCard;
