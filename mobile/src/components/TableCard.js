/**
 * Composant de carte de table pour l'ecran de selection
 * Supporte les noms de tables texte et les zones
 */

import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import colors from '../theme/colors';
import { TABLE_STATUS_LABELS } from '../utils/constants';
import { getTableStatusColor } from '../utils/helpers';
import { isSmallScreen, responsive } from '../utils/responsive';

const TableCard = ({ table, onPress, billAmount = 0, ordersCount = 0, currency = 'GNF' }) => {
  const statusColor = getTableStatusColor(table.status);
  const statusLabel = TABLE_STATUS_LABELS[table.status];
  const hasOpenBill = billAmount > 0;

  return (
    <TouchableOpacity
      style={[styles.container, { borderColor: statusColor }]}
      onPress={() => onPress(table)}
      activeOpacity={0.7}
    >
      {/* Bande de couleur de zone */}
      {table.zone_color && (
        <View style={[styles.zoneStripe, { backgroundColor: table.zone_color }]} />
      )}

      <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
        <Text style={styles.statusText}>{statusLabel}</Text>
      </View>

      <Text style={styles.tableName}>{table.table_name || `Table ${table.table_number}`}</Text>

      {table.zone_name && (
        <Text style={styles.zoneName}>{table.zone_name}</Text>
      )}

      {table.capacity && !hasOpenBill && (
        <Text style={styles.capacityText}>{table.capacity} places</Text>
      )}

      {/* Afficher le montant de l'addition si la table est occupee */}
      {hasOpenBill && (
        <View style={styles.billInfo}>
          <Text style={styles.billAmount}>{billAmount.toLocaleString()} {currency}</Text>
          <Text style={styles.ordersCount}>
            {ordersCount} cmd{ordersCount > 1 ? 's' : ''}
          </Text>
        </View>
      )}

      {table.status === 'occupied' && table.occupied_since && !hasOpenBill && (
        <Text style={styles.occupiedTime}>
          Depuis {new Date(table.occupied_since).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: isSmallScreen ? 10 : 16,
    padding: isSmallScreen ? 8 : 16,
    margin: isSmallScreen ? 3 : 6,
    minHeight: isSmallScreen ? 70 : 100,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: isSmallScreen ? 2 : 3,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
  },
  zoneStripe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: isSmallScreen ? 4 : 6,
  },
  statusBadge: {
    position: 'absolute',
    top: isSmallScreen ? 6 : 10,
    right: isSmallScreen ? 4 : 8,
    paddingHorizontal: isSmallScreen ? 4 : 6,
    paddingVertical: isSmallScreen ? 2 : 3,
    borderRadius: 10,
  },
  statusText: {
    color: colors.textWhite,
    fontSize: isSmallScreen ? 7 : 9,
    fontWeight: '600',
  },
  tableName: {
    fontSize: isSmallScreen ? 16 : 24,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginTop: isSmallScreen ? 2 : 4,
    textAlign: 'center',
  },
  zoneName: {
    fontSize: isSmallScreen ? 9 : 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  capacityText: {
    fontSize: isSmallScreen ? 8 : 10,
    color: colors.textTertiary,
    marginTop: 2,
  },
  occupiedTime: {
    fontSize: isSmallScreen ? 8 : 10,
    color: colors.textSecondary,
    marginTop: isSmallScreen ? 2 : 4,
  },
  billInfo: {
    marginTop: isSmallScreen ? 4 : 6,
    alignItems: 'center',
    backgroundColor: colors.primaryLight || '#EEF2FF',
    paddingHorizontal: isSmallScreen ? 6 : 10,
    paddingVertical: isSmallScreen ? 2 : 4,
    borderRadius: isSmallScreen ? 6 : 8,
  },
  billAmount: {
    fontSize: isSmallScreen ? 10 : 13,
    fontWeight: '700',
    color: colors.primary,
  },
  ordersCount: {
    fontSize: isSmallScreen ? 8 : 10,
    color: colors.textSecondary,
    marginTop: 1,
  },
});

export default TableCard;
