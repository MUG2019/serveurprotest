/**
 * FinanceReportTab - Onglet Finance COMPLET
 * KPIs, TOUS les paiements, TOUTES les dépenses, flux de trésorerie, pourboires
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors } from '../../../../theme/colors';
import { typography } from '../../../../theme/typography';
import { spacing, borderRadius, shadows } from '../../../../theme/spacing';
import { ReportKPICard, ReportDataTable } from '../../../../components/reports';
import Icon from '../../../../components/ui/Icon';

// Formatter les dates
const formatDate = (timestamp) => {
  if (!timestamp) return '-';
  const date = new Date(timestamp);
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

const FinanceReportTab = ({ data, loading, currency = 'GNF' }) => {
  const formatCurrency = (amount) => {
    return Number(amount || 0).toLocaleString('fr-FR') + ' ' + currency;
  };
  if (!data) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Chargement des données...</Text>
      </View>
    );
  }

  const {
    summary,
    paymentsByMethod = [],
    paymentsList = [],
    expensesByCategory = [],
    expensesList = [],
    cashFlow,
    cashMovementsList = [],
    tips = [],
    comparison,
  } = data;

  // Préparer les paiements pour affichage
  const paymentsForTable = paymentsList.map((p) => ({
    ...p,
    date_formatted: formatDate(p.created_at),
    amount_formatted: formatCurrency(p.amount),
    tip_formatted: p.tip_amount > 0 ? formatCurrency(p.tip_amount) : '-',
    payment_method_display: p.payment_method || 'Espèces',
  }));

  // Préparer les dépenses pour affichage
  const expensesForTable = expensesList.map((e) => ({
    ...e,
    date_formatted: formatDate(e.created_at),
    amount_formatted: formatCurrency(e.amount),
  }));

  // Préparer les mouvements de caisse pour affichage
  const cashMovementsForTable = cashMovementsList.map((m) => ({
    ...m,
    date_formatted: formatDate(m.created_at),
    type_label: m.type === 'opening' ? 'Ouverture' : m.type === 'closing' ? 'Fermeture' : m.type === 'deposit' ? 'Dépôt' : m.type === 'withdrawal' ? 'Retrait' : m.type === 'sale' ? 'Vente' : m.type === 'expense' ? 'Dépense' : m.type,
    amount_formatted: formatCurrency(m.amount),
    balance_formatted: formatCurrency(m.balance),
  }));

  // Préparer les pourboires par serveur
  const tipsForTable = tips.map((t) => ({
    ...t,
    amount_formatted: formatCurrency(t.amount),
  }));

  // Préparer les paiements par méthode
  const paymentsByMethodFormatted = paymentsByMethod.map((p) => ({
    ...p,
    payment_method: p.method || p.payment_method || 'Espèces',
    total: p.amount || p.total || 0,
  }));

  // Préparer les dépenses par catégorie
  const expensesByCategoryFormatted = expensesByCategory.map((e) => ({
    ...e,
    category_name: e.category || e.category_name || 'Sans catégorie',
    total: e.amount || e.total || 0,
  }));

  // Calcul des totaux
  const totalPayments = paymentsByMethod.reduce((sum, item) => sum + (item.amount || item.total || 0), 0);
  const totalExpenses = expensesByCategory.reduce((sum, item) => sum + (item.amount || item.total || 0), 0);
  const totalTipsCalc = tips.reduce((sum, t) => sum + (t.amount || 0), 0);

  // Calcul de la tendance
  const getTrend = (current, previous) => {
    if (!previous || previous === 0) return null;
    const diff = ((current - previous) / previous) * 100;
    if (diff > 0) return { direction: 'up', value: `+${diff.toFixed(1)}%` };
    if (diff < 0) return { direction: 'down', value: `${diff.toFixed(1)}%` };
    return { direction: 'neutral', value: '0%' };
  };

  const revenueTrend = comparison ? getTrend(summary.totalRevenue, comparison.previousRevenue) : null;
  const expensesTrend = comparison ? getTrend(summary.totalExpenses, comparison.previousExpenses) : null;

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* KPIs Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Indicateurs Financiers</Text>
        <View style={styles.kpiGrid}>
          <ReportKPICard
            title="Revenus"
            value={summary.totalRevenue}
            icon="trending-up"
            iconColor={colors.success}
            format="currency"
            currency={currency}
            trend={revenueTrend?.direction}
            trendValue={revenueTrend?.value}
          />
          <ReportKPICard
            title="Dépenses"
            value={summary.totalExpenses}
            icon="trending-down"
            iconColor={colors.error}
            format="currency"
            currency={currency}
            trend={expensesTrend?.direction}
            trendValue={expensesTrend?.value}
          />
          <ReportKPICard
            title="Bénéfice Net"
            value={summary.netProfit}
            icon="dollar-sign"
            iconColor={summary.netProfit >= 0 ? colors.success : colors.error}
            format="currency"
            currency={currency}
          />
          <ReportKPICard
            title="Solde Caisse"
            value={summary.cashBalance}
            icon="wallet"
            iconColor={colors.info}
            format="currency"
            currency={currency}
          />
        </View>
      </View>

      {/* Additional KPIs */}
      <View style={styles.section}>
        <View style={styles.kpiGrid}>
          <ReportKPICard
            title="Paiements Reçus"
            value={summary.totalPaymentsReceived}
            icon="credit-card"
            iconColor="#8B5CF6"
            format="currency"
            currency={currency}
            compact={true}
          />
          <ReportKPICard
            title="Pourboires"
            value={summary.totalTips}
            icon="heart"
            iconColor="#EC4899"
            format="currency"
            currency={currency}
            compact={true}
          />
        </View>
      </View>

      {/* Cash Flow Summary */}
      {cashFlow && (
        <View style={styles.section}>
          <View style={styles.cashFlowCard}>
            <View style={styles.cashFlowHeader}>
              <Icon name="activity" size={20} color={colors.primary} />
              <Text style={styles.cashFlowTitle}>Flux de Trésorerie</Text>
            </View>
            <View style={styles.cashFlowGrid}>
              <View style={styles.cashFlowItem}>
                <Icon name="arrow-down-circle" size={24} color={colors.success} />
                <Text style={styles.cashFlowLabel}>Dépôts</Text>
                <Text style={[styles.cashFlowValue, { color: colors.success }]}>
                  {formatCurrency(cashFlow.deposits)}
                </Text>
              </View>
              <View style={styles.cashFlowItem}>
                <Icon name="arrow-up-circle" size={24} color={colors.error} />
                <Text style={styles.cashFlowLabel}>Retraits</Text>
                <Text style={[styles.cashFlowValue, { color: colors.error }]}>
                  {formatCurrency(cashFlow.withdrawals)}
                </Text>
              </View>
              <View style={styles.cashFlowItem}>
                <Icon name="shopping-bag" size={24} color={colors.primary} />
                <Text style={styles.cashFlowLabel}>Ventes</Text>
                <Text style={[styles.cashFlowValue, { color: colors.primary }]}>
                  {formatCurrency(cashFlow.sales)}
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Payments by Method */}
      <View style={styles.section}>
        <ReportDataTable
          title="Paiements par Méthode"
          icon="credit-card"
          columns={[
            { key: 'payment_method', header: 'Méthode', width: 130, align: 'left' },
            { key: 'count', header: 'Nombre', width: 70, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={paymentsByMethodFormatted}
          totalRow={{
            payment_method: 'TOTAL',
            count: paymentsByMethod.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalPayments,
          }}
          emptyMessage="Aucun paiement pour cette période"
          currency={currency}
        />
      </View>

      {/* Liste COMPLÈTE des Paiements */}
      <View style={styles.section}>
        <ReportDataTable
          title={`Tous les Paiements (${paymentsForTable.length})`}
          icon="list"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 85, align: 'left' },
            { key: 'table_name', header: 'Table', width: 50, align: 'center' },
            { key: 'payment_method_display', header: 'Méthode', width: 70, align: 'center' },
            { key: 'amount_formatted', header: 'Montant', width: 75, align: 'right', bold: true },
            { key: 'tip_formatted', header: 'Pourb.', width: 60, align: 'right' },
          ]}
          data={paymentsForTable}
          totalRow={{
            date_formatted: '',
            table_name: '',
            payment_method_display: 'TOTAL',
            amount_formatted: formatCurrency(paymentsList.reduce((sum, p) => sum + (p.amount || 0), 0)),
            tip_formatted: formatCurrency(paymentsList.reduce((sum, p) => sum + (p.tip_amount || 0), 0)),
          }}
          emptyMessage="Aucun paiement"
          compact={true}
        />
      </View>

      {/* Expenses by Category */}
      <View style={styles.section}>
        <ReportDataTable
          title="Dépenses par Catégorie"
          icon="pie-chart"
          columns={[
            { key: 'category_name', header: 'Catégorie', width: 140, align: 'left' },
            { key: 'count', header: 'Nb', width: 50, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={expensesByCategoryFormatted}
          totalRow={{
            category_name: 'TOTAL',
            count: expensesByCategory.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalExpenses,
          }}
          emptyMessage="Aucune dépense pour cette période"
          currency={currency}
        />
      </View>

      {/* Liste COMPLÈTE des Dépenses */}
      <View style={styles.section}>
        <ReportDataTable
          title={`Toutes les Dépenses (${expensesForTable.length})`}
          icon="file-minus"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 85, align: 'left' },
            { key: 'category', header: 'Catégorie', width: 80, align: 'left' },
            { key: 'description', header: 'Description', width: 100, align: 'left' },
            { key: 'amount_formatted', header: 'Montant', width: 80, align: 'right', bold: true },
          ]}
          data={expensesForTable}
          totalRow={{
            date_formatted: '',
            category: '',
            description: 'TOTAL',
            amount_formatted: formatCurrency(expensesList.reduce((sum, e) => sum + (e.amount || 0), 0)),
          }}
          emptyMessage="Aucune dépense"
          compact={true}
        />
      </View>

      {/* Mouvements de Caisse COMPLETS */}
      {cashMovementsForTable.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title={`Mouvements de Caisse (${cashMovementsForTable.length})`}
            icon="activity"
            columns={[
              { key: 'date_formatted', header: 'Date', width: 85, align: 'left' },
              { key: 'type_label', header: 'Type', width: 70, align: 'center' },
              { key: 'notes', header: 'Notes', width: 80, align: 'left' },
              { key: 'amount_formatted', header: 'Montant', width: 75, align: 'right', bold: true },
              { key: 'balance_formatted', header: 'Solde', width: 75, align: 'right' },
            ]}
            data={cashMovementsForTable}
            emptyMessage="Aucun mouvement"
            compact={true}
          />
        </View>
      )}

      {/* Pourboires par Serveur */}
      {tipsForTable.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title={`Pourboires par Serveur (${tipsForTable.length})`}
            icon="heart"
            columns={[
              { key: 'server', header: 'Serveur', width: 150, align: 'left' },
              { key: 'count', header: 'Nombre', width: 70, align: 'center', format: 'number' },
              { key: 'amount_formatted', header: 'Montant', width: 100, align: 'right', bold: true },
            ]}
            data={tipsForTable}
            totalRow={{
              server: 'TOTAL',
              count: tips.reduce((sum, t) => sum + (t.count || 0), 0),
              amount_formatted: formatCurrency(totalTipsCalc),
            }}
            emptyMessage="Aucun pourboire"
          />
        </View>
      )}

      {/* Period Comparison */}
      {comparison && (
        <View style={styles.section}>
          <View style={styles.comparisonCard}>
            <View style={styles.comparisonHeader}>
              <Icon name="bar-chart-2" size={20} color={colors.primary} />
              <Text style={styles.comparisonTitle}>Comparaison Période Précédente</Text>
            </View>
            <View style={styles.comparisonGrid}>
              <View style={styles.comparisonItem}>
                <Text style={styles.comparisonLabel}>Revenus</Text>
                <View style={styles.comparisonRow}>
                  <Text style={styles.comparisonOld}>
                    {formatCurrency(comparison.previousRevenue)}
                  </Text>
                  <Icon name="arrow-right" size={14} color={colors.textTertiary} />
                  <Text style={styles.comparisonNew}>
                    {formatCurrency(summary.totalRevenue)}
                  </Text>
                </View>
              </View>
              <View style={styles.comparisonItem}>
                <Text style={styles.comparisonLabel}>Commandes</Text>
                <View style={styles.comparisonRow}>
                  <Text style={styles.comparisonOld}>{comparison.previousOrders || 0}</Text>
                  <Icon name="arrow-right" size={14} color={colors.textTertiary} />
                  <Text style={styles.comparisonNew}>{comparison.currentOrders || 0}</Text>
                </View>
              </View>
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
  cashFlowCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  cashFlowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  cashFlowTitle: {
    ...typography.h6,
    color: colors.text,
  },
  cashFlowGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  cashFlowItem: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  cashFlowLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  cashFlowValue: {
    ...typography.h5,
    fontWeight: '700',
  },
  comparisonCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  comparisonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  comparisonTitle: {
    ...typography.h6,
    color: colors.text,
  },
  comparisonGrid: {
    gap: spacing.md,
  },
  comparisonItem: {
    gap: spacing.xs,
  },
  comparisonLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  comparisonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  comparisonOld: {
    ...typography.body2,
    color: colors.textTertiary,
  },
  comparisonNew: {
    ...typography.body1Medium,
    color: colors.text,
    fontWeight: '600',
  },
  bottomSpacing: {
    height: spacing.massive,
  },
});

export default FinanceReportTab;
