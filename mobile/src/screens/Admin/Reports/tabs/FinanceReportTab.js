/**
 * FinanceReportTab - Onglet Finance Complète
 * KPIs, paiements, dépenses, flux de trésorerie, comparaison
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors } from '../../../../theme/colors';
import { typography } from '../../../../theme/typography';
import { spacing, borderRadius } from '../../../../theme/spacing';
import { ReportKPICard, ReportDataTable } from '../../../../components/reports';
import Icon from '../../../../components/ui/Icon';

const FinanceReportTab = ({ data, loading }) => {
  if (!data) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Chargement des données...</Text>
      </View>
    );
  }

  const { summary, paymentsByMethod, expensesByCategory, cashFlow, comparison, tips } = data;

  // Calcul des totaux
  const totalPayments = paymentsByMethod.reduce((sum, item) => sum + (item.total || 0), 0);
  const totalExpenses = expensesByCategory.reduce((sum, item) => sum + (item.total || 0), 0);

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
            trend={revenueTrend?.direction}
            trendValue={revenueTrend?.value}
          />
          <ReportKPICard
            title="Dépenses"
            value={summary.totalExpenses}
            icon="trending-down"
            iconColor={colors.error}
            format="currency"
            trend={expensesTrend?.direction}
            trendValue={expensesTrend?.value}
          />
          <ReportKPICard
            title="Bénéfice Net"
            value={summary.netProfit}
            icon="dollar-sign"
            iconColor={summary.netProfit >= 0 ? colors.success : colors.error}
            format="currency"
          />
          <ReportKPICard
            title="Solde Caisse"
            value={summary.cashBalance}
            icon="wallet"
            iconColor={colors.info}
            format="currency"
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
            compact={true}
          />
          <ReportKPICard
            title="Pourboires"
            value={summary.totalTips}
            icon="heart"
            iconColor="#EC4899"
            format="currency"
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
                <Text style={styles.cashFlowLabel}>Entrées</Text>
                <Text style={[styles.cashFlowValue, { color: colors.success }]}>
                  {Number(cashFlow.totalInflows || 0).toLocaleString('fr-FR')} F
                </Text>
              </View>
              <View style={styles.cashFlowItem}>
                <Icon name="arrow-up-circle" size={24} color={colors.error} />
                <Text style={styles.cashFlowLabel}>Sorties</Text>
                <Text style={[styles.cashFlowValue, { color: colors.error }]}>
                  {Number(cashFlow.totalOutflows || 0).toLocaleString('fr-FR')} F
                </Text>
              </View>
              <View style={styles.cashFlowItem}>
                <Icon name="wallet" size={24} color={colors.info} />
                <Text style={styles.cashFlowLabel}>Solde</Text>
                <Text style={[styles.cashFlowValue, { color: colors.info }]}>
                  {Number(cashFlow.currentBalance || 0).toLocaleString('fr-FR')} F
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
            { key: 'payment_method', header: 'Méthode', width: 120, align: 'left' },
            { key: 'count', header: 'Nombre', width: 70, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={paymentsByMethod}
          totalRow={{
            payment_method: 'TOTAL',
            count: paymentsByMethod.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalPayments,
          }}
          emptyMessage="Aucun paiement pour cette période"
        />
      </View>

      {/* Expenses by Category */}
      <View style={styles.section}>
        <ReportDataTable
          title="Dépenses par Catégorie"
          icon="pie-chart"
          columns={[
            { key: 'category_icon', header: '', width: 30, align: 'center' },
            { key: 'category_name', header: 'Catégorie', width: 120, align: 'left' },
            { key: 'count', header: 'Nb', width: 50, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={expensesByCategory}
          totalRow={{
            category_icon: '',
            category_name: 'TOTAL',
            count: expensesByCategory.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalExpenses,
          }}
          emptyMessage="Aucune dépense pour cette période"
        />
      </View>

      {/* Cash Flow Details */}
      {cashFlow && cashFlow.summary && cashFlow.summary.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title="Détail Flux de Trésorerie"
            icon="activity"
            columns={[
              { key: 'type_label', header: 'Type', width: 140, align: 'left' },
              { key: 'count', header: 'Nb', width: 50, align: 'center', format: 'number' },
              { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
            ]}
            data={cashFlow.summary}
            emptyMessage="Aucun mouvement"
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
                    {Number(comparison.previousRevenue || 0).toLocaleString('fr-FR')} F
                  </Text>
                  <Icon name="arrow-right" size={14} color={colors.textTertiary} />
                  <Text style={styles.comparisonNew}>
                    {Number(summary.totalRevenue || 0).toLocaleString('fr-FR')} F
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
