/**
 * SalesReportTab - Onglet Ventes & CA COMPLET
 * KPIs, ventes par type/catégorie, TOUS les produits, analytiques, TOUTES commandes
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

const SalesReportTab = ({ data, loading, currency = 'GNF' }) => {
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
    salesByType = [],
    salesByCategory = [],
    topProducts = [],
    salesByHour = [],
    salesByDay = [],
    ordersList = [],
    allProductsSold = [],
    peakHour,
    bestDay,
  } = data;

  // Séparer les commandes servies et annulées
  const servedOrders = ordersList.filter((o) => o.status === 'served');
  const cancelledOrders = ordersList.filter((o) => o.status === 'cancelled');

  // Préparer les données pour affichage
  const ordersForTable = servedOrders.map((o) => ({
    ...o,
    date_formatted: formatDate(o.created_at),
    type_label: o.order_type === 'dine_in' ? 'Sur place' : o.order_type === 'takeaway' ? 'À emporter' : o.order_type === 'delivery' ? 'Livraison' : o.order_type || 'Sur place',
    total_formatted: formatCurrency(o.total_amount),
  }));

  const cancelledOrdersForTable = cancelledOrders.map((o) => ({
    ...o,
    date_formatted: formatDate(o.created_at),
    type_label: o.order_type === 'dine_in' ? 'Sur place' : o.order_type === 'takeaway' ? 'À emporter' : o.order_type === 'delivery' ? 'Livraison' : o.order_type || 'Sur place',
    total_formatted: formatCurrency(o.total_amount),
  }));

  const allProductsForTable = allProductsSold.map((p) => ({
    ...p,
    total_formatted: formatCurrency(p.total),
    unit_price_formatted: formatCurrency(p.unit_price),
  }));

  // Calcul des totaux
  const totalByType = salesByType.reduce((acc, item) => acc + (item.amount || item.total || 0), 0);
  const totalByCategory = salesByCategory.reduce((acc, item) => acc + (item.amount || item.total || 0), 0);
  const totalProducts = allProductsSold.reduce((acc, item) => acc + (item.total || 0), 0);
  const totalCancelled = cancelledOrders.reduce((acc, item) => acc + (item.total_amount || 0), 0);

  // Formater les données de ventes par type
  const salesByTypeFormatted = salesByType.map((item) => ({
    ...item,
    type_label: item.type === 'dine_in' ? 'Sur place' : item.type === 'takeaway' ? 'À emporter' : item.type === 'delivery' ? 'Livraison' : item.type || 'Sur place',
    total: item.amount || item.total || 0,
  }));

  // Formater les données de ventes par catégorie
  const salesByCategoryFormatted = salesByCategory.map((item) => ({
    ...item,
    total: item.amount || item.total || 0,
  }));

  // Top products avec médailles
  const topProductsFormatted = topProducts.map((item, index) => ({
    ...item,
    rank: index + 1,
    quantity_sold: item.quantity || item.quantity_sold || 0,
    total_revenue: item.revenue || item.total_revenue || 0,
  }));

  // Ventes par heure formatées
  const salesByHourFormatted = salesByHour.map((item) => ({
    ...item,
    hour_label: `${String(item.hour).padStart(2, '0')}h`,
    orders_count: item.orders || item.orders_count || 0,
    total: item.revenue || item.total || 0,
  }));

  // Ventes par jour formatées
  const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const salesByDayFormatted = salesByDay.map((item) => ({
    ...item,
    day_name: dayNames[item.dayOfWeek] || item.day_name || '-',
    orders_count: item.orders || item.orders_count || 0,
    total: item.revenue || item.total || 0,
  }));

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
            currency={currency}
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
            currency={currency}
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

      {/* Commandes Annulées Alert */}
      {cancelledOrders.length > 0 && (
        <View style={styles.section}>
          <View style={styles.cancelledAlert}>
            <Icon name="x-circle" size={20} color={colors.error} />
            <Text style={styles.cancelledAlertText}>
              {cancelledOrders.length} commande(s) annulée(s) - Non comptabilisé: {formatCurrency(totalCancelled)}
            </Text>
          </View>
        </View>
      )}

      {/* Peak Hour & Best Day */}
      {(peakHour || bestDay) && (
        <View style={styles.insightsSection}>
          {peakHour && (
            <View style={styles.insightCard}>
              <Icon name="clock" size={16} color={colors.warning} />
              <Text style={styles.insightText}>
                Heure de pointe: <Text style={styles.insightValue}>{peakHour.hour}h</Text>
              </Text>
            </View>
          )}
          {bestDay && (
            <View style={styles.insightCard}>
              <Icon name="calendar" size={16} color={colors.success} />
              <Text style={styles.insightText}>
                Meilleur jour: <Text style={styles.insightValue}>{bestDay.name}</Text>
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
          data={salesByTypeFormatted}
          totalRow={{
            type_label: 'TOTAL',
            count: salesByType.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalByType,
          }}
          emptyMessage="Aucune vente pour cette période"
          currency={currency}
        />
      </View>

      {/* Sales by Category */}
      <View style={styles.section}>
        <ReportDataTable
          title="Ventes par Catégorie"
          icon="grid"
          columns={[
            { key: 'category', header: 'Catégorie', width: 130, align: 'left' },
            { key: 'count', header: 'Articles', width: 70, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
          ]}
          data={salesByCategoryFormatted}
          totalRow={{
            category: 'TOTAL',
            count: salesByCategory.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalByCategory,
          }}
          emptyMessage="Aucune catégorie vendue"
          currency={currency}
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
          data={topProductsFormatted.slice(0, 10)}
          showMedals={true}
          emptyMessage="Aucun produit vendu"
          currency={currency}
        />
      </View>

      {/* TOUS les Produits Vendus */}
      {allProductsForTable.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title={`Tous les Produits Vendus (${allProductsForTable.length})`}
            icon="package"
            columns={[
              { key: 'sale_date', header: 'Date', width: 70, align: 'left' },
              { key: 'name', header: 'Produit', width: 100, align: 'left' },
              { key: 'category', header: 'Catégorie', width: 70, align: 'left' },
              { key: 'quantity', header: 'Qté', width: 40, align: 'center', format: 'number' },
              { key: 'total_formatted', header: 'Total', width: 70, align: 'right', bold: true },
            ]}
            data={allProductsForTable}
            totalRow={{
              sale_date: '',
              name: 'TOTAL',
              category: '',
              quantity: allProductsSold.reduce((sum, p) => sum + (p.quantity || 0), 0),
              total_formatted: formatCurrency(totalProducts),
            }}
            emptyMessage="Aucun produit vendu"
            compact={true}
          />
        </View>
      )}

      {/* Sales by Hour */}
      {salesByHourFormatted.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title="Ventes par Heure"
            icon="clock"
            columns={[
              { key: 'hour_label', header: 'Heure', width: 80, align: 'left' },
              { key: 'orders_count', header: 'Commandes', width: 80, align: 'center', format: 'number' },
              { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
            ]}
            data={salesByHourFormatted}
            emptyMessage="Aucune donnée horaire"
            compact={true}
            currency={currency}
          />
        </View>
      )}

      {/* Sales by Day of Week */}
      {salesByDayFormatted.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title="Ventes par Jour"
            icon="calendar"
            columns={[
              { key: 'day_name', header: 'Jour', width: 100, align: 'left' },
              { key: 'orders_count', header: 'Commandes', width: 80, align: 'center', format: 'number' },
              { key: 'total', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
            ]}
            data={salesByDayFormatted}
            emptyMessage="Aucune donnée journalière"
            currency={currency}
          />
        </View>
      )}

      {/* TOUTES les Commandes Servies */}
      <View style={styles.section}>
        <ReportDataTable
          title={`Commandes Servies (${servedOrders.length})`}
          icon="check-circle"
          columns={[
            { key: 'date_formatted', header: 'Date', width: 85, align: 'left' },
            { key: 'table_name', header: 'Table', width: 50, align: 'center' },
            { key: 'server_name', header: 'Serveur', width: 70, align: 'left' },
            { key: 'type_label', header: 'Type', width: 65, align: 'center' },
            { key: 'total_formatted', header: 'Total', width: 75, align: 'right', bold: true },
          ]}
          data={ordersForTable}
          totalRow={{
            date_formatted: '',
            table_name: '',
            server_name: 'TOTAL',
            type_label: servedOrders.length + ' cmd',
            total_formatted: formatCurrency(servedOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0)),
          }}
          emptyMessage="Aucune commande servie"
          compact={true}
        />
      </View>

      {/* Commandes Annulées */}
      {cancelledOrdersForTable.length > 0 && (
        <View style={styles.section}>
          <ReportDataTable
            title={`Commandes Annulées (${cancelledOrders.length}) - NON COMPTABILISÉES`}
            icon="x-circle"
            columns={[
              { key: 'date_formatted', header: 'Date', width: 85, align: 'left' },
              { key: 'table_name', header: 'Table', width: 50, align: 'center' },
              { key: 'server_name', header: 'Serveur', width: 70, align: 'left' },
              { key: 'type_label', header: 'Type', width: 65, align: 'center' },
              { key: 'total_formatted', header: 'Total', width: 75, align: 'right', bold: true },
            ]}
            data={cancelledOrdersForTable}
            totalRow={{
              date_formatted: '',
              table_name: '',
              server_name: 'TOTAL',
              type_label: cancelledOrders.length + ' cmd',
              total_formatted: formatCurrency(totalCancelled),
            }}
            emptyMessage="Aucune commande annulée"
            compact={true}
            headerColor={colors.error}
          />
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
  cancelledAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.error + '15',
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  cancelledAlertText: {
    ...typography.body2Medium,
    color: colors.error,
    flex: 1,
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
    ...shadows.sm,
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
