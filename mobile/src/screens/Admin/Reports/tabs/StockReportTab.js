/**
 * StockReportTab - Onglet Stock & Inventaire
 * KPIs, caisse stock, mouvements récents, alertes stock bas
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors } from '../../../../theme/colors';
import { typography } from '../../../../theme/typography';
import { spacing, borderRadius, shadows } from '../../../../theme/spacing';
import { ReportKPICard, ReportDataTable } from '../../../../components/reports';
import Icon from '../../../../components/ui/Icon';

const StockReportTab = ({ data, loading }) => {
  if (!data) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Chargement des données...</Text>
      </View>
    );
  }

  const { summary, stockCash, movements, lowStockItems } = data;

  // Formatage des alertes stock
  const getStockStatusColor = (item) => {
    const qty = item.current_stock ?? item.quantity ?? 0;
    const minQty = item.min_stock ?? item.min_quantity ?? 0;
    if (qty <= 0) return colors.error;
    if (qty <= minQty) return colors.warning;
    return colors.success;
  };

  const getStockStatusLabel = (item) => {
    const qty = item.current_stock ?? item.quantity ?? 0;
    const minQty = item.min_stock ?? item.min_quantity ?? 0;
    if (qty <= 0) return 'Rupture';
    if (qty <= minQty) return 'Bas';
    return 'OK';
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* KPIs Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Indicateurs Stock</Text>
        <View style={styles.kpiGrid}>
          <ReportKPICard
            title="Ingrédients"
            value={summary.totalIngredients}
            icon="package"
            iconColor="#8B5CF6"
            format="number"
          />
          <ReportKPICard
            title="Stock Bas"
            value={summary.lowStockCount}
            icon="alert-triangle"
            iconColor={colors.warning}
            format="number"
          />
          <ReportKPICard
            title="Rupture"
            value={summary.outOfStockCount}
            icon="x-circle"
            iconColor={colors.error}
            format="number"
          />
          <ReportKPICard
            title="Valeur Totale"
            value={summary.totalValue}
            icon="dollar-sign"
            iconColor={colors.success}
            format="currency"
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
                  {Number(stockCash.totalDeposits || 0).toLocaleString('fr-FR')} F
                </Text>
              </View>
              <View style={styles.stockCashItem}>
                <Icon name="arrow-up-circle" size={24} color={colors.error} />
                <Text style={styles.stockCashLabel}>Dépenses</Text>
                <Text style={[styles.stockCashValue, { color: colors.error }]}>
                  {Number(stockCash.totalExpenses || 0).toLocaleString('fr-FR')} F
                </Text>
              </View>
              <View style={styles.stockCashItem}>
                <Icon name="wallet" size={24} color={colors.info} />
                <Text style={styles.stockCashLabel}>Solde</Text>
                <Text style={[styles.stockCashValue, { color: colors.info }]}>
                  {Number(stockCash.balance || 0).toLocaleString('fr-FR')} F
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Low Stock Alerts */}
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
              {lowStockItems.slice(0, 10).map((item, index) => (
                <View key={item.id || index} style={styles.alertItem}>
                  <View style={styles.alertItemInfo}>
                    <Text style={styles.alertItemName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.alertItemUnit}>{item.unit}</Text>
                  </View>
                  <View style={styles.alertItemQuantity}>
                    <Text style={[styles.quantityText, { color: getStockStatusColor(item) }]}>
                      {item.current_stock ?? item.quantity ?? 0}
                    </Text>
                    <Text style={styles.minQuantityText}>/ {item.min_stock ?? item.min_quantity ?? 0}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: getStockStatusColor(item) + '20' }]}>
                    <Text style={[styles.statusText, { color: getStockStatusColor(item) }]}>
                      {getStockStatusLabel(item)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* Stock Cash Movements */}
      {stockCash && stockCash.movements && stockCash.movements.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title="Mouvements Caisse Stock"
            icon="activity"
            columns={[
              { key: 'date_formatted', header: 'Date', width: 80, align: 'left' },
              { key: 'type_label', header: 'Type', width: 80, align: 'center' },
              { key: 'description', header: 'Description', width: 100, align: 'left' },
              { key: 'amount', header: 'Montant', width: 90, align: 'right', format: 'currency', bold: true },
            ]}
            data={stockCash.movements}
            maxRows={15}
            emptyMessage="Aucun mouvement"
            compact={true}
          />
        </View>
      )}

      {/* Recent Stock Movements */}
      {movements && movements.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title="Mouvements Stock Récents"
            icon="refresh-cw"
            columns={[
              { key: 'date_formatted', header: 'Date', width: 80, align: 'left' },
              { key: 'ingredient_name', header: 'Ingrédient', width: 100, align: 'left' },
              { key: 'type_label', header: 'Type', width: 70, align: 'center' },
              { key: 'quantity', header: 'Qté', width: 60, align: 'right', format: 'number' },
            ]}
            data={movements}
            maxRows={15}
            emptyMessage="Aucun mouvement"
            compact={true}
          />
        </View>
      )}

      {/* Empty State if no data */}
      {(!lowStockItems || lowStockItems.length === 0) &&
        (!movements || movements.length === 0) &&
        (!stockCash || !stockCash.movements || stockCash.movements.length === 0) && (
          <View style={styles.section}>
            <View style={styles.emptyContainer}>
              <Icon name="package" size={48} color={colors.textTertiary} />
              <Text style={styles.emptyText}>Aucune donnée stock disponible</Text>
              <Text style={styles.emptySubtext}>
                Les mouvements et alertes apparaîtront ici
              </Text>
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
  emptyContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    ...typography.body1Medium,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptySubtext: {
    ...typography.caption,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  bottomSpacing: {
    height: spacing.massive,
  },
});

export default StockReportTab;
