/**
 * StockReportTab - Onglet Stock & Inventaire COMPLET
 * Affiche: Inventaire, Achats, Sorties, Pertes, Mouvements, Caisse Stock
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { colors } from '../../../../theme/colors';
import { typography } from '../../../../theme/typography';
import { spacing, borderRadius, shadows } from '../../../../theme/spacing';
import { ReportKPICard, ReportDataTable } from '../../../../components/reports';
import Icon from '../../../../components/ui/Icon';

// Formatter les dates
const formatDate = (timestamp) => {
  if (!timestamp) return '-';
  const date = new Date(timestamp);
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
};

const StockReportTab = ({ data, loading, currency = 'GNF' }) => {
  // Formatter les montants avec la devise du restaurant
  const formatCurrency = (amount) => {
    return Number(amount || 0).toLocaleString('fr-FR') + ' ' + currency;
  };
  const [expandedSection, setExpandedSection] = useState(null);

  if (!data) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Chargement des données...</Text>
      </View>
    );
  }

  const {
    summary,
    stockCash,
    inventory = [],
    purchases = [],
    purchaseItems = [],
    outputs = [],
    outputItems = [],
    waste = [],
    movements = [],
    lowStockItems = [],
  } = data;

  const toggleSection = (section) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  // Préparer les données pour les tables
  const inventoryForTable = inventory.map((item) => ({
    ...item,
    current_stock_display: `${item.current_stock} ${item.unit}`,
    min_stock_display: `${item.min_stock_level} ${item.unit}`,
    total_value: formatCurrency(item.current_stock * item.cost_per_unit),
    status: item.current_stock <= 0 ? 'Rupture' : item.current_stock <= item.min_stock_level ? 'Bas' : 'OK',
  }));

  const purchasesForTable = purchases.map((p) => ({
    ...p,
    date_formatted: formatDate(p.created_at),
    total_formatted: formatCurrency(p.total_amount),
    paid_formatted: formatCurrency(p.paid_amount),
    status_label: p.status === 'paid' ? 'Payé' : p.status === 'partial' ? 'Partiel' : p.status === 'pending' ? 'En attente' : p.status,
  }));

  const purchaseItemsForTable = purchaseItems.map((pi) => ({
    ...pi,
    date_formatted: formatDate(pi.created_at),
    quantity_display: `${pi.quantity} ${pi.unit}`,
    unit_price_formatted: formatCurrency(pi.unit_price),
    total_formatted: formatCurrency(pi.total_price),
  }));

  const outputsForTable = outputs.map((o) => ({
    ...o,
    date_formatted: formatDate(o.created_at),
    status_label: o.status === 'validated' ? 'Validée' : o.status === 'pending' ? 'En attente' : o.status,
  }));

  const outputItemsForTable = outputItems.map((oi) => ({
    ...oi,
    date_formatted: formatDate(oi.created_at),
    quantity_display: `${oi.quantity} ${oi.unit}`,
    total_formatted: formatCurrency(oi.total_cost),
  }));

  const wasteForTable = waste.map((w) => ({
    ...w,
    date_formatted: formatDate(w.waste_date || w.created_at),
    quantity_display: `${w.quantity} ${w.unit}`,
    total_formatted: formatCurrency(w.total_cost),
    reason_label: w.reason === 'expired' ? 'Périmé' : w.reason === 'damaged' ? 'Endommagé' : w.reason === 'spillage' ? 'Renversé' : w.reason === 'theft' ? 'Vol' : w.reason || 'Autre',
  }));

  const movementsForTable = movements.map((m) => ({
    ...m,
    date_formatted: formatDate(m.created_at),
    type_label: m.type === 'in' ? 'Entrée' : m.type === 'out' ? 'Sortie' : m.type === 'adjustment' ? 'Ajustement' : m.type === 'waste' ? 'Perte' : m.type,
    quantity_display: `${m.type === 'out' || m.type === 'waste' ? '-' : '+'}${m.quantity} ${m.unit || ''}`,
    total_formatted: formatCurrency(m.total_cost),
  }));

  const stockCashMovementsForTable = (stockCash?.movements || []).map((m) => ({
    ...m,
    date_formatted: formatDate(m.created_at),
    type_label: m.type === 'in' ? 'Dépôt' : m.type === 'out' ? 'Retrait' : m.type === 'transfer_in' ? 'Transfert +' : m.type === 'transfer_out' ? 'Transfert -' : m.type,
    amount_formatted: formatCurrency(m.amount),
    balance_formatted: formatCurrency(m.balance_after),
  }));

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* KPIs Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Indicateurs Stock</Text>
        <View style={styles.kpiGrid}>
          <ReportKPICard
            title="Ingrédients"
            value={summary?.totalIngredients || 0}
            icon="package"
            iconColor="#8B5CF6"
            format="number"
          />
          <ReportKPICard
            title="Stock Bas"
            value={summary?.lowStockCount || 0}
            icon="alert-triangle"
            iconColor={colors.warning}
            format="number"
          />
          <ReportKPICard
            title="Rupture"
            value={summary?.outOfStockCount || 0}
            icon="x-circle"
            iconColor={colors.error}
            format="number"
          />
          <ReportKPICard
            title="Valeur Stock"
            value={summary?.totalValue || 0}
            icon="dollar-sign"
            iconColor={colors.success}
            format="currency"
            currency={currency}
          />
        </View>
        <View style={[styles.kpiGrid, { marginTop: spacing.md }]}>
          <ReportKPICard
            title="Total Achats"
            value={summary?.totalPurchases || 0}
            icon="shopping-cart"
            iconColor="#3B82F6"
            format="currency"
            currency={currency}
          />
          <ReportKPICard
            title="Total Sorties"
            value={summary?.totalOutputs || 0}
            icon="arrow-up-circle"
            iconColor="#F59E0B"
            format="currency"
            currency={currency}
          />
          <ReportKPICard
            title="Total Pertes"
            value={summary?.totalWaste || 0}
            icon="trash-2"
            iconColor={colors.error}
            format="currency"
            currency={currency}
          />
        </View>
      </View>

      {/* Stock Cash Summary */}
      {stockCash && (
        <View style={styles.section}>
          <View style={styles.stockCashCard}>
            <View style={styles.stockCashHeader}>
              <Icon name="wallet" size={20} color={colors.primary} />
              <Text style={styles.stockCashTitle}>Caisse Stock</Text>
            </View>
            <View style={styles.stockCashGrid}>
              <View style={styles.stockCashItem}>
                <Icon name="arrow-down-circle" size={24} color={colors.success} />
                <Text style={styles.stockCashLabel}>Dépôts</Text>
                <Text style={[styles.stockCashValue, { color: colors.success }]}>
                  {formatCurrency(stockCash.totalDeposits)}
                </Text>
              </View>
              <View style={styles.stockCashItem}>
                <Icon name="arrow-up-circle" size={24} color={colors.error} />
                <Text style={styles.stockCashLabel}>Dépenses</Text>
                <Text style={[styles.stockCashValue, { color: colors.error }]}>
                  {formatCurrency(stockCash.totalExpenses)}
                </Text>
              </View>
              <View style={styles.stockCashItem}>
                <Icon name="wallet" size={24} color={colors.info} />
                <Text style={styles.stockCashLabel}>Solde</Text>
                <Text style={[styles.stockCashValue, { color: colors.info }]}>
                  {formatCurrency(stockCash.balance)}
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Inventaire Complet */}
      <View style={styles.section}>
        <ReportDataTable
          title="Inventaire Complet"
          icon="list"
          columns={[
            { key: 'name', header: 'Ingrédient', width: 100, align: 'left' },
            { key: 'current_stock_display', header: 'Stock', width: 70, align: 'right' },
            { key: 'min_stock_display', header: 'Min', width: 60, align: 'right' },
            { key: 'total_value', header: 'Valeur', width: 80, align: 'right', bold: true },
            { key: 'status', header: 'État', width: 60, align: 'center' },
          ]}
          data={inventoryForTable}
          emptyMessage="Aucun ingrédient"
          compact={true}
        />
      </View>

      {/* Achats */}
      <View style={styles.section}>
        <ReportDataTable
          title={`Achats (${purchases.length})`}
          icon="shopping-cart"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 70, align: 'left' },
            { key: 'reference', header: 'Réf', width: 60, align: 'left' },
            { key: 'supplier', header: 'Fournisseur', width: 90, align: 'left' },
            { key: 'total_formatted', header: 'Total', width: 80, align: 'right', bold: true },
            { key: 'status_label', header: 'Statut', width: 60, align: 'center' },
          ]}
          data={purchasesForTable}
          emptyMessage="Aucun achat"
          compact={true}
        />
      </View>

      {/* Détails Achats */}
      {purchaseItemsForTable.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title={`Détails Achats (${purchaseItemsForTable.length} lignes)`}
            icon="file-text"
            columns={[
              { key: 'date_formatted', header: 'Date', width: 65, align: 'left' },
              { key: 'ingredient_name', header: 'Ingrédient', width: 90, align: 'left' },
              { key: 'quantity_display', header: 'Qté', width: 55, align: 'right' },
              { key: 'unit_price_formatted', header: 'P.U.', width: 60, align: 'right' },
              { key: 'total_formatted', header: 'Total', width: 70, align: 'right', bold: true },
            ]}
            data={purchaseItemsForTable}
            emptyMessage="Aucun détail"
            compact={true}
          />
        </View>
      )}

      {/* Sorties */}
      <View style={styles.section}>
        <ReportDataTable
          title={`Sorties Stock (${outputs.length})`}
          icon="arrow-up-circle"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 70, align: 'left' },
            { key: 'reference', header: 'Réf', width: 60, align: 'left' },
            { key: 'destination', header: 'Dest.', width: 70, align: 'left' },
            { key: 'recipient_name', header: 'Reçu par', width: 80, align: 'left' },
            { key: 'status_label', header: 'Statut', width: 60, align: 'center' },
          ]}
          data={outputsForTable}
          emptyMessage="Aucune sortie"
          compact={true}
        />
      </View>

      {/* Détails Sorties */}
      {outputItemsForTable.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title={`Détails Sorties (${outputItemsForTable.length} lignes)`}
            icon="file-minus"
            columns={[
              { key: 'date_formatted', header: 'Date', width: 65, align: 'left' },
              { key: 'ingredient_name', header: 'Ingrédient', width: 100, align: 'left' },
              { key: 'quantity_display', header: 'Qté', width: 60, align: 'right' },
              { key: 'total_formatted', header: 'Coût', width: 70, align: 'right', bold: true },
            ]}
            data={outputItemsForTable}
            emptyMessage="Aucun détail"
            compact={true}
          />
        </View>
      )}

      {/* Pertes / Gaspillage */}
      <View style={styles.section}>
        <ReportDataTable
          title={`Pertes & Gaspillage (${waste.length})`}
          icon="trash-2"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 65, align: 'left' },
            { key: 'ingredient_name', header: 'Ingrédient', width: 90, align: 'left' },
            { key: 'quantity_display', header: 'Qté', width: 55, align: 'right' },
            { key: 'reason_label', header: 'Raison', width: 65, align: 'center' },
            { key: 'total_formatted', header: 'Coût', width: 70, align: 'right', bold: true },
          ]}
          data={wasteForTable}
          emptyMessage="Aucune perte"
          compact={true}
        />
      </View>

      {/* Mouvements Stock */}
      <View style={styles.section}>
        <ReportDataTable
          title={`Mouvements Stock (${movements.length})`}
          icon="refresh-cw"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 65, align: 'left' },
            { key: 'ingredient_name', header: 'Ingrédient', width: 90, align: 'left' },
            { key: 'type_label', header: 'Type', width: 60, align: 'center' },
            { key: 'quantity_display', header: 'Qté', width: 55, align: 'right' },
            { key: 'total_formatted', header: 'Coût', width: 70, align: 'right', bold: true },
          ]}
          data={movementsForTable}
          emptyMessage="Aucun mouvement"
          compact={true}
        />
      </View>

      {/* Mouvements Caisse Stock */}
      {stockCashMovementsForTable.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title={`Mouvements Caisse Stock (${stockCashMovementsForTable.length})`}
            icon="credit-card"
            columns={[
              { key: 'date_formatted', header: 'Date', width: 70, align: 'left' },
              { key: 'type_label', header: 'Type', width: 70, align: 'center' },
              { key: 'reason', header: 'Motif', width: 80, align: 'left' },
              { key: 'amount_formatted', header: 'Montant', width: 75, align: 'right', bold: true },
              { key: 'balance_formatted', header: 'Solde', width: 75, align: 'right' },
            ]}
            data={stockCashMovementsForTable}
            emptyMessage="Aucun mouvement"
            compact={true}
          />
        </View>
      )}

      {/* Alertes Stock Bas */}
      {lowStockItems && lowStockItems.length > 0 && (
        <View style={styles.section}>
          <View style={styles.alertsCard}>
            <View style={styles.alertsHeader}>
              <Icon name="alert-triangle" size={20} color={colors.warning} />
              <Text style={styles.alertsTitle}>Alertes Stock</Text>
              <View style={styles.alertBadge}>
                <Text style={styles.alertBadgeText}>{lowStockItems.length}</Text>
              </View>
            </View>
            <View style={styles.alertsList}>
              {lowStockItems.slice(0, 15).map((item, index) => {
                const qty = item.current_stock ?? item.quantity ?? 0;
                const minQty = item.min_stock_level ?? item.min_stock ?? item.min_quantity ?? 0;
                const isOutOfStock = qty <= 0;
                const statusColor = isOutOfStock ? colors.error : colors.warning;
                return (
                  <View key={item.id || index} style={styles.alertItem}>
                    <View style={styles.alertItemInfo}>
                      <Text style={styles.alertItemName} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.alertItemUnit}>{item.unit}</Text>
                    </View>
                    <View style={styles.alertItemQuantity}>
                      <Text style={[styles.quantityText, { color: statusColor }]}>
                        {qty}
                      </Text>
                      <Text style={styles.minQuantityText}>/ {minQty}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
                      <Text style={[styles.statusText, { color: statusColor }]}>
                        {isOutOfStock ? 'Rupture' : 'Bas'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {/* Bottom spacing */}
      <View style={styles.bottomSpacing} />
    </ScrollView>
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
    padding: spacing.xxl,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  section: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.text,
    marginBottom: spacing.md,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  stockCashCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  stockCashHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  stockCashTitle: {
    ...typography.h6,
    color: colors.text,
  },
  stockCashGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  stockCashItem: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  stockCashLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  stockCashValue: {
    ...typography.h5,
    fontWeight: '700',
  },
  alertsCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  alertsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  alertsTitle: {
    ...typography.h6,
    color: colors.text,
    flex: 1,
  },
  alertBadge: {
    backgroundColor: colors.warning + '20',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.round,
  },
  alertBadgeText: {
    ...typography.captionMedium,
    color: colors.warning,
    fontWeight: '600',
  },
  alertsList: {
    gap: spacing.sm,
  },
  alertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  alertItemInfo: {
    flex: 1,
  },
  alertItemName: {
    ...typography.body2Medium,
    color: colors.text,
  },
  alertItemUnit: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  alertItemQuantity: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginRight: spacing.md,
  },
  quantityText: {
    ...typography.body1Medium,
    fontWeight: '700',
  },
  minQuantityText: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  statusText: {
    ...typography.caption,
    fontWeight: '600',
  },
  bottomSpacing: {
    height: spacing.massive,
  },
});

export default StockReportTab;
