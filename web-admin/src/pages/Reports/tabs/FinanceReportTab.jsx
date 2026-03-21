/**
 * FinanceReportTab - Onglet Finance Complète pour web
 * KPIs, paiements, dépenses, flux de trésorerie, comparaison
 */
import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Wallet,
  CreditCard,
  Heart,
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  PieChart,
  BarChart2,
  ArrowRight,
} from 'lucide-react';
import { ReportKPICard, ReportDataTable } from '../../../components/reports';

const FinanceReportTab = ({ data, loading }) => {
  if (!data) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-500">
        Chargement des données...
      </div>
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
    <div className="space-y-6">
      {/* KPIs Section */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Indicateurs Financiers</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <ReportKPICard
            title="Revenus"
            value={summary.totalRevenue}
            icon={TrendingUp}
            iconColor="text-emerald-600"
            iconBgColor="bg-emerald-50"
            format="currency"
            trend={revenueTrend?.direction}
            trendValue={revenueTrend?.value}
          />
          <ReportKPICard
            title="Dépenses"
            value={summary.totalExpenses}
            icon={TrendingDown}
            iconColor="text-red-600"
            iconBgColor="bg-red-50"
            format="currency"
            trend={expensesTrend?.direction}
            trendValue={expensesTrend?.value}
          />
          <ReportKPICard
            title="Bénéfice Net"
            value={summary.netProfit}
            icon={DollarSign}
            iconColor={summary.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}
            iconBgColor={summary.netProfit >= 0 ? 'bg-emerald-50' : 'bg-red-50'}
            format="currency"
          />
          <ReportKPICard
            title="Solde Caisse"
            value={summary.cashBalance}
            icon={Wallet}
            iconColor="text-blue-600"
            iconBgColor="bg-blue-50"
            format="currency"
          />
        </div>
      </div>

      {/* Additional KPIs */}
      <div className="grid grid-cols-2 gap-4">
        <ReportKPICard
          title="Paiements Reçus"
          value={summary.totalPaymentsReceived}
          icon={CreditCard}
          iconColor="text-purple-600"
          iconBgColor="bg-purple-50"
          format="currency"
          compact={true}
        />
        <ReportKPICard
          title="Pourboires"
          value={summary.totalTips}
          icon={Heart}
          iconColor="text-pink-600"
          iconBgColor="bg-pink-50"
          format="currency"
          compact={true}
        />
      </div>

      {/* Cash Flow Summary */}
      {cashFlow && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-5 h-5 text-slate-700" />
            <h3 className="text-base font-semibold text-gray-900">Flux de Trésorerie</h3>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <ArrowDownCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Entrées</p>
              <p className="text-lg font-bold text-emerald-600">
                {Number(cashFlow.totalInflows || 0).toLocaleString('fr-FR')} F
              </p>
            </div>
            <div className="text-center">
              <ArrowUpCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Sorties</p>
              <p className="text-lg font-bold text-red-600">
                {Number(cashFlow.totalOutflows || 0).toLocaleString('fr-FR')} F
              </p>
            </div>
            <div className="text-center">
              <Wallet className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Solde</p>
              <p className="text-lg font-bold text-blue-600">
                {Number(cashFlow.currentBalance || 0).toLocaleString('fr-FR')} F
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Two columns for Payments and Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Payments by Method */}
        <ReportDataTable
          title="Paiements par Méthode"
          icon={CreditCard}
          columns={[
            { key: 'payment_method', header: 'Méthode', width: 150, align: 'left' },
            { key: 'count', header: 'Nombre', width: 80, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 120, align: 'right', format: 'currency', bold: true },
          ]}
          data={paymentsByMethod}
          totalRow={{
            payment_method: 'TOTAL',
            count: paymentsByMethod.reduce((sum, item) => sum + (item.count || 0), 0),
            total: totalPayments,
          }}
          emptyMessage="Aucun paiement pour cette période"
        />

        {/* Expenses by Category */}
        <ReportDataTable
          title="Dépenses par Catégorie"
          icon={PieChart}
          columns={[
            { key: 'category_icon', header: '', width: 40, align: 'center' },
            { key: 'category_name', header: 'Catégorie', width: 140, align: 'left' },
            { key: 'count', header: 'Nb', width: 60, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 120, align: 'right', format: 'currency', bold: true },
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
      </div>

      {/* Cash Flow Details */}
      {cashFlow && cashFlow.summary && cashFlow.summary.length > 0 && (
        <ReportDataTable
          title="Détail Flux de Trésorerie"
          icon={Activity}
          columns={[
            { key: 'type_label', header: 'Type', width: 180, align: 'left' },
            { key: 'count', header: 'Nombre', width: 80, align: 'center', format: 'number' },
            { key: 'total', header: 'Montant', width: 120, align: 'right', format: 'currency', bold: true },
          ]}
          data={cashFlow.summary}
          emptyMessage="Aucun mouvement"
        />
      )}

      {/* Period Comparison */}
      {comparison && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-2 mb-4">
            <BarChart2 className="w-5 h-5 text-slate-700" />
            <h3 className="text-base font-semibold text-gray-900">Comparaison Période Précédente</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <p className="text-xs text-gray-500 uppercase tracking-wide">Revenus</p>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-400">
                  {Number(comparison.previousRevenue || 0).toLocaleString('fr-FR')} F
                </span>
                <ArrowRight className="w-4 h-4 text-gray-300" />
                <span className="text-base font-semibold text-gray-900">
                  {Number(summary.totalRevenue || 0).toLocaleString('fr-FR')} F
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-gray-500 uppercase tracking-wide">Commandes</p>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-400">{comparison.previousOrders || 0}</span>
                <ArrowRight className="w-4 h-4 text-gray-300" />
                <span className="text-base font-semibold text-gray-900">{comparison.currentOrders || 0}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FinanceReportTab;
