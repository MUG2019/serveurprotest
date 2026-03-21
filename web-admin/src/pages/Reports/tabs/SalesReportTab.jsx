/**
 * SalesReportTab - Onglet Ventes & CA pour web
 * KPIs, ventes par type/catégorie, top produits, analytiques
 */
import React from 'react';
import { TrendingUp, ShoppingCart, ShoppingBag, Users, Clock, Calendar, Layers, Grid, Award, List } from 'lucide-react';
import { ReportKPICard, ReportDataTable } from '../../../components/reports';

const SalesReportTab = ({ data, loading }) => {
  if (!data) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-500">
        Chargement des données...
      </div>
    );
  }

  const { summary, salesByType, salesByCategory, topProducts, salesByHour, salesByDay, ordersList, peakHour, bestDay } = data;

  // Calcul des totaux pour les tables
  const totalByType = salesByType.reduce((acc, item) => acc + (item.total || 0), 0);
  const totalByCategory = salesByCategory.reduce((acc, item) => acc + (item.total || 0), 0);
  const totalByProduct = topProducts.slice(0, 10).reduce((acc, item) => acc + (item.total_revenue || 0), 0);

  return (
    <div className="space-y-6">
      {/* KPIs Section */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Indicateurs Clés</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <ReportKPICard
            title="Chiffre d'Affaires"
            value={summary.totalRevenue}
            icon={TrendingUp}
            iconColor="text-emerald-600"
            iconBgColor="bg-emerald-50"
            format="currency"
          />
          <ReportKPICard
            title="Commandes"
            value={summary.totalOrders}
            icon={ShoppingCart}
            iconColor="text-blue-600"
            iconBgColor="bg-blue-50"
            format="number"
          />
          <ReportKPICard
            title="Panier Moyen"
            value={summary.averageOrder}
            icon={ShoppingBag}
            iconColor="text-purple-600"
            iconBgColor="bg-purple-50"
            format="currency"
          />
          <ReportKPICard
            title="Tables Servies"
            value={summary.tablesServed}
            icon={Users}
            iconColor="text-amber-600"
            iconBgColor="bg-amber-50"
            format="number"
          />
        </div>
      </div>

      {/* Peak Hour & Best Day */}
      {(peakHour || bestDay) && (
        <div className="flex gap-4">
          {peakHour && (
            <div className="flex-1 bg-white rounded-lg p-4 shadow-sm border border-gray-100 flex items-center gap-3">
              <Clock className="w-5 h-5 text-amber-500" />
              <span className="text-sm text-gray-600">
                Heure de pointe: <strong className="text-gray-900">{peakHour.hour_label}</strong>
              </span>
            </div>
          )}
          {bestDay && (
            <div className="flex-1 bg-white rounded-lg p-4 shadow-sm border border-gray-100 flex items-center gap-3">
              <Calendar className="w-5 h-5 text-emerald-500" />
              <span className="text-sm text-gray-600">
                Meilleur jour: <strong className="text-gray-900">{bestDay.day_name}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Sales by Type */}
      <ReportDataTable
        title="Ventes par Type"
        icon={Layers}
        columns={[
          { key: 'type_label', header: 'Type', width: 150, align: 'left' },
          { key: 'count', header: 'Commandes', width: 100, align: 'center', format: 'number' },
          { key: 'total', header: 'Montant', width: 120, align: 'right', format: 'currency', bold: true },
        ]}
        data={salesByType}
        totalRow={{
          type_label: 'TOTAL',
          count: salesByType.reduce((sum, item) => sum + (item.count || 0), 0),
          total: totalByType,
        }}
        emptyMessage="Aucune vente pour cette période"
      />

      {/* Sales by Category */}
      <ReportDataTable
        title="Ventes par Catégorie"
        icon={Grid}
        columns={[
          { key: 'category', header: 'Catégorie', width: 150, align: 'left' },
          { key: 'orders_count', header: 'Cmd', width: 80, align: 'center', format: 'number' },
          { key: 'items_sold', header: 'Articles', width: 80, align: 'center', format: 'number' },
          { key: 'total', header: 'Montant', width: 120, align: 'right', format: 'currency', bold: true },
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

      {/* Two columns for Top Products and Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top 10 Products */}
        <ReportDataTable
          title="Top 10 Produits"
          icon={Award}
          columns={[
            { key: 'name', header: 'Produit', width: 160, align: 'left' },
            { key: 'quantity_sold', header: 'Qté', width: 60, align: 'center', format: 'number' },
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

        {/* Sales by Hour */}
        {salesByHour && salesByHour.length > 0 && (
          <ReportDataTable
            title="Ventes par Heure"
            icon={Clock}
            columns={[
              { key: 'hour_label', header: 'Heure', width: 100, align: 'left' },
              { key: 'orders_count', header: 'Commandes', width: 100, align: 'center', format: 'number' },
              { key: 'total', header: 'Montant', width: 120, align: 'right', format: 'currency', bold: true },
            ]}
            data={salesByHour}
            emptyMessage="Aucune donnée horaire"
            compact={true}
          />
        )}
      </div>

      {/* Sales by Day of Week */}
      {salesByDay && salesByDay.length > 0 && (
        <ReportDataTable
          title="Ventes par Jour"
          icon={Calendar}
          columns={[
            { key: 'day_name', header: 'Jour', width: 120, align: 'left' },
            { key: 'orders_count', header: 'Commandes', width: 100, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 120, align: 'right', format: 'currency', bold: true },
          ]}
          data={salesByDay}
          emptyMessage="Aucune donnée journalière"
        />
      )}

      {/* Recent Orders */}
      <ReportDataTable
        title="Dernières Commandes"
        icon={List}
        columns={[
          { key: 'date_formatted', header: 'Date', width: 100, align: 'left' },
          { key: 'table_name', header: 'Table', width: 80, align: 'center' },
          { key: 'server_name', header: 'Serveur', width: 120, align: 'left' },
          { key: 'type_label', header: 'Type', width: 100, align: 'center' },
          { key: 'total_amount', header: 'Total', width: 100, align: 'right', format: 'currency', bold: true },
        ]}
        data={ordersList}
        maxRows={20}
        emptyMessage="Aucune commande"
        compact={true}
      />
    </div>
  );
};

export default SalesReportTab;
