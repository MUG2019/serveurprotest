/**
 * SalesReportTab - Onglet Ventes & CA
 * KPIs, ventes par type/catégorie, top produits, analytiques
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors } from '../../../../theme/colors';
import { typography } from '../../../../theme/typography';
import { spacing, borderRadius } from '../../../../theme/spacing';
import { ReportKPICard, ReportDataTable } from '../../../../components/reports';
import Icon from '../../../../components/ui/Icon';

const SalesReportTab = ({ data, loading }) => {
  if (!data) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Chargement des données...</Text>
      </View>
    );
  }

  const { summary, salesByType, salesByCategory, topProducts, salesByHour, salesByDay, ordersList, peakHour, bestDay } = data;

  // Calcul des totaux pour les tables
  const totalByType = salesByType.reduce((acc, item) => acc + (item.total || 0), 0);
  const totalByCategory = salesByCategory.reduce((acc, item) => acc + (item.total || 0), 0);
  const totalByProduct = topProducts.slice(0, 10).reduce((acc, item) => acc + (item.total_revenue || 0), 0);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* KPIs Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Indicateurs Clés</Text>
        <View style={styles.kpiGrid}>
          <ReportKPICard
            title="Chiffre d'Affaires"
            value={summary.totalRevenue}
            icon="trending-up"
            iconColor={colors.success}
            format="currency"
          />
          <ReportKPICard
            title="Commandes"
            value={summary.totalOrders}
            icon="shopping-cart"
            iconColor={colors.info}
            format="number"
          />
          <ReportKPICard
            title="Panier Moyen"
            value={summary.averageOrder}
            icon="shopping-bag"
            iconColor={colors.accent}
            format="currency"
          />
          <ReportKPICard
            title="Tables Servies"
            value={summary.tablesServed}
            icon="users"
            iconColor="#8B5CF6"
            format="number"
          />
        </View>
      </View>

      {/* Peak Hour & Best Day */}
      {(peakHour || bestDay) && (
        <View style={styles.insightsSection}>
          {peakHour && (
            <View style={styles.insightCard}>
              <Icon name="clock" size={16} color={colors.warning} />
              <Text style={styles.insightText}>
                Heure de pointe: <Text style={styles.insightValue}>{peakHour.hour_label}</Text>
              </Text>
            </View>
          )}
          {bestDay && (
            <View style={styles.insightCard}>
              <Icon name="calendar" size={16} color={colors.success} />
              <Text style={styles.insightText}>
                Meilleur jour: <Text style={styles.insightValue}>{bestDay.day_name}</Text>
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Sales by Type */}
      <View style={styles.section}>
        <ReportDataTable
          title="Ventes par Type"
          icon="layers"
          columns={[
            { key: 'type_label', header: 'Type', width: 120, align: 'left' },
            { key: 'count', header: 'Commandes', width: 80, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={salesByType}
          totalRow={{
            type_label: 'TOTAL',
            count: salesByType.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalByType,
          }}
          emptyMessage="Aucune vente pour cette période"
        />
      </View>

      {/* Sales by Category */}
      <View style={styles.section}>
        <ReportDataTable
          title="Ventes par Catégorie"
          icon="grid"
          columns={[
            { key: 'category', header: 'Catégorie', width: 120, align: 'left' },
            { key: 'orders_count', header: 'Cmd', width: 60, align: 'center', format: 'number' },
            { key: 'items_sold', header: 'Articles', width: 70, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={salesByCategory}
          totalRow={{
            category: 'TOTAL',
            orders_count: salesByCategory.reduce((sum, item) => sum + (item.orders_count || 0), 0),
            items_sold: salesByCategory.reduce((sum, item) => sum + (item.items_sold || 0), 0),
            total: totalByCategory,
          }}
          emptyMessage="Aucune catégorie vendue"
        />
      </View>

      {/* Top 10 Products */}
      <View style={styles.section}>
        <ReportDataTable
          title="Top 10 Produits"
          icon="award"
          columns={[
            { key: 'name', header: 'Produit', width: 140, align: 'left' },
            { key: 'quantity_sold', header: 'Qté', width: 50, align: 'center', format: 'number' },
            { key: 'total_revenue', header: 'CA', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={topProducts}
          maxRows={10}
          showMedals={true}
          totalRow={{
            name: 'TOTAL Top 10',
            quantity_sold: topProducts.slice(0, 10).reduce((sum, item) => sum + (item.quantity_sold || 0), 0),
            total_revenue: totalByProduct,
          }}
          emptyMessage="Aucun produit vendu"
        />
      </View>

      {/* Sales by Hour */}
      {salesByHour && salesByHour.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title="Ventes par Heure"
            icon="clock"
            columns={[
              { key: 'hour_label', header: 'Heure', width: 80, align: 'left' },
              { key: 'orders_count', header: 'Commandes', width: 80, align: 'center', format: 'number' },
              { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
            ]}
            data={salesByHour}
            emptyMessage="Aucune donnée horaire"
            compact={true}
          />
        </View>
      )}

      {/* Sales by Day of Week */}
      {salesByDay && salesByDay.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title="Ventes par Jour"
            icon="calendar"
            columns={[
              { key: 'day_name', header: 'Jour', width: 100, align: 'left' },
              { key: 'orders_count', header: 'Commandes', width: 80, align: 'center', format: 'number' },
              { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
            ]}
            data={salesByDay}
            emptyMessage="Aucune donnée journalière"
          />
        </View>
      )}

      {/* Recent Orders */}
      <View style={styles.section}>
        <ReportDataTable
          title="Dernières Commandes"
          icon="list"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 80, align: 'left' },
            { key: 'table_name', header: 'Table', width: 60, align: 'center' },
            { key: 'server_name', header: 'Serveur', width: 80, align: 'left' },
            { key: 'type_label', header: 'Type', width: 70, align: 'center' },
            { key: 'total_amount', header: 'Total', width: 90, align: 'right', format: 'currency', bold: true },
          ]}
          data={ordersList}
          maxRows={20}
          emptyMessage="Aucune commande"
          compact={true}
        />
      </View>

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
  insightsSection: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  insightCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    gap: spacing.sm,
  },
  insightText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  insightValue: {
    fontWeight: '700',
    color: colors.text,
  },
  bottomSpacing: {
    height: spacing.massive,
  },
});

export default SalesReportTab;
