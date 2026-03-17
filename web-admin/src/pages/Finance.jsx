import { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getFinanceReport } from '../api/restaurant';
import {
  DollarSign, TrendingUp, TrendingDown, PieChart, CreditCard,
  ShoppingCart, Banknote, ArrowUpCircle, ArrowDownCircle, Clock,
  Calendar, Users, Package, FileText, FileSpreadsheet, Download,
  AlertTriangle, Star, Table2, ChefHat, Loader2, RefreshCw
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';

// ═══════════════════════════════════════════════════════════════
// DataTable Component - Excel-like table with grid borders
// ═══════════════════════════════════════════════════════════════
const DataTable = ({ title, columns, data, totalRow, emptyMessage = 'Aucune donnee', icon: Icon }) => {
  const formatCurrency = (value) => new Intl.NumberFormat('fr-FR').format(value || 0) + ' GNF';

  const formatValue = (value, format) => {
    if (value === null || value === undefined) return '-';
    if (format === 'currency') return formatCurrency(value);
    if (format === 'percent') return `${value}%`;
    return value;
  };

  if (!data || data.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-5 mb-4">
        {title && (
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            {Icon && <Icon className="w-5 h-5 text-indigo-600" />}
            {title}
          </h3>
        )}
        <p className="text-gray-500 text-sm text-center py-4">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5 mb-4">
      {title && (
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          {Icon && <Icon className="w-5 h-5 text-indigo-600" />}
          {title}
        </h3>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse border border-gray-300">
          <thead>
            <tr className="bg-indigo-600">
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className={`px-3 py-2 border border-gray-300 text-white text-sm font-semibold ${
                    col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                  }`}
                  style={{ minWidth: col.width || 'auto' }}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, rowIdx) => (
              <tr key={rowIdx} className={rowIdx % 2 === 1 ? 'bg-gray-50' : 'bg-white'}>
                {columns.map((col, colIdx) => {
                  const value = row[col.key];
                  const formatted = formatValue(value, col.format);
                  return (
                    <td
                      key={colIdx}
                      className={`px-3 py-2 border border-gray-300 text-sm ${
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                      } ${col.format === 'currency' ? 'font-medium' : ''} ${
                        col.positive ? 'text-green-600' : col.negative ? 'text-red-600' : 'text-gray-900'
                      }`}
                    >
                      {formatted}
                    </td>
                  );
                })}
              </tr>
            ))}
            {totalRow && (
              <tr className="bg-indigo-600">
                {columns.map((col, colIdx) => {
                  const value = totalRow[col.key];
                  const formatted = value !== undefined ? formatValue(value, col.format) : '';
                  return (
                    <td
                      key={colIdx}
                      className={`px-3 py-2 border border-gray-300 text-sm font-bold text-white ${
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                      }`}
                    >
                      {formatted}
                    </td>
                  );
                })}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
// Summary Card Component
// ═══════════════════════════════════════════════════════════════
const SummaryCard = ({ label, value, icon: Icon, variant = 'default', subtext }) => {
  const variants = {
    default: 'border-l-indigo-500 bg-white',
    success: 'border-l-green-500 bg-green-50',
    warning: 'border-l-orange-500 bg-orange-50',
    danger: 'border-l-red-500 bg-red-50',
    info: 'border-l-purple-500 bg-purple-50',
  };

  const iconColors = {
    default: 'text-indigo-600',
    success: 'text-green-600',
    warning: 'text-orange-600',
    danger: 'text-red-600',
    info: 'text-purple-600',
  };

  return (
    <div className={`rounded-lg border border-gray-200 p-4 border-l-4 ${variants[variant]}`}>
      <div className="flex items-center gap-2 mb-2">
        {Icon && <Icon className={`w-5 h-5 ${iconColors[variant]}`} />}
        <span className="text-xs text-gray-500 uppercase">{label}</span>
      </div>
      <p className="text-lg font-bold text-gray-900">{value}</p>
      {subtext && <p className="text-xs text-gray-500 mt-1">{subtext}</p>}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
// Main Finance Component
// ═══════════════════════════════════════════════════════════════
export default function Finance() {
  const { selectedRestaurant } = useAuth();
  const [dateFilter, setDateFilter] = useState({ filter: 'month' });
  const [exporting, setExporting] = useState(false);

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  // Use the comprehensive finance report API
  const { data: reportData, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['finance-report', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getFinanceReport(selectedRestaurant, dateRange.start, dateRange.end),
    enabled: !!selectedRestaurant,
    staleTime: 30000,
  });

  const formatCurrency = useCallback((amount) => {
    return new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';
  }, []);

  const getFilterLabel = useCallback(() => {
    switch (dateFilter.filter) {
      case 'today': return "Aujourd'hui";
      case 'yesterday': return 'Hier';
      case 'week': return '7 derniers jours';
      case 'month': return '30 derniers jours';
      case 'custom':
        if (dateFilter.customStart && dateFilter.customEnd) {
          const formatD = (d) => new Date(d).toLocaleDateString('fr-FR');
          return `${formatD(dateFilter.customStart)} - ${formatD(dateFilter.customEnd)}`;
        }
        return 'Personnalise';
      default: return '';
    }
  }, [dateFilter]);

  // ═══════════════════════════════════════════════════════════════
  // Export PDF
  // ═══════════════════════════════════════════════════════════════
  const exportPDF = async () => {
    if (!reportData) return;
    setExporting(true);
    try {
      const periodLabel = getFilterLabel();
      const summary = reportData.summary || {};
      const revenue = reportData.revenue || {};
      const payments = reportData.payments || {};
      const expenses = reportData.expenses || {};
      const cashFlow = reportData.cashFlow || {};
      const stockCash = reportData.stockCash || {};

      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>Rapport Financier</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; color: #333; font-size: 12px; }
            h1 { color: #2c3e50; border-bottom: 3px solid #3498db; padding-bottom: 10px; }
            h2 { color: #34495e; margin-top: 25px; border-bottom: 2px solid #bdc3c7; padding-bottom: 8px; page-break-after: avoid; }
            .period { background: #3498db; color: white; padding: 12px; border-radius: 5px; text-align: center; margin-bottom: 25px; }
            .summary-grid { display: flex; flex-wrap: wrap; gap: 15px; margin-bottom: 25px; }
            .summary-card { flex: 1; min-width: 150px; background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #3498db; }
            .summary-card.success { border-left-color: #27ae60; background: #e8f5e9; }
            .summary-card.danger { border-left-color: #e74c3c; background: #ffebee; }
            .summary-card h3 { margin: 0 0 5px 0; font-size: 11px; color: #7f8c8d; text-transform: uppercase; }
            .summary-card p { margin: 0; font-size: 18px; font-weight: bold; }
            table { width: 100%; border-collapse: collapse; margin: 15px 0; }
            th, td { padding: 8px 10px; text-align: left; border: 1px solid #ddd; font-size: 11px; }
            th { background: #34495e; color: white; }
            tr:nth-child(even) { background: #f8f9fa; }
            .amount { text-align: right; font-weight: bold; }
            .positive { color: #27ae60; }
            .negative { color: #e74c3c; }
            .total-row { background: #34495e !important; color: white; }
            .footer { margin-top: 40px; text-align: center; color: #7f8c8d; font-size: 10px; }
            @media print { .page-break { page-break-before: always; } }
          </style>
        </head>
        <body>
          <h1 style="text-align: center;">RAPPORT FINANCIER COMPLET</h1>
          <div class="period">PERIODE: ${periodLabel}</div>

          <div class="summary-grid">
            <div class="summary-card success">
              <h3>Chiffre d'Affaires</h3>
              <p>${formatCurrency(summary.totalRevenue)}</p>
            </div>
            <div class="summary-card">
              <h3>Commandes</h3>
              <p>${summary.totalOrders || 0}</p>
            </div>
            <div class="summary-card">
              <h3>Panier Moyen</h3>
              <p>${formatCurrency(summary.averageOrder)}</p>
            </div>
            <div class="summary-card danger">
              <h3>Depenses</h3>
              <p>${formatCurrency(summary.totalExpenses)}</p>
            </div>
            <div class="summary-card ${(summary.netProfit || 0) >= 0 ? 'success' : 'danger'}">
              <h3>Benefice Net</h3>
              <p>${formatCurrency(summary.netProfit)}</p>
            </div>
          </div>

          ${reportData.salesByType?.length > 0 ? `
            <h2>VENTES PAR TYPE</h2>
            <table>
              <thead><tr><th>Type</th><th>Nombre</th><th class="amount">Montant</th></tr></thead>
              <tbody>
                ${reportData.salesByType.map(item => `
                  <tr>
                    <td>${item.type_label || item.order_type}</td>
                    <td>${item.count}</td>
                    <td class="amount">${formatCurrency(item.total)}</td>
                  </tr>
                `).join('')}
                <tr class="total-row">
                  <td><strong>TOTAL</strong></td>
                  <td><strong>${summary.totalOrders || 0}</strong></td>
                  <td class="amount"><strong>${formatCurrency(summary.totalRevenue)}</strong></td>
                </tr>
              </tbody>
            </table>
          ` : ''}

          ${reportData.topProducts?.length > 0 ? `
            <h2>TOP 10 PRODUITS</h2>
            <table>
              <thead><tr><th>#</th><th>Produit</th><th>Categorie</th><th>Qte</th><th class="amount">CA</th></tr></thead>
              <tbody>
                ${reportData.topProducts.map((item, i) => `
                  <tr>
                    <td>${i + 1}</td>
                    <td>${item.name}</td>
                    <td>${item.category || '-'}</td>
                    <td>${item.quantity_sold || item.quantity}</td>
                    <td class="amount">${formatCurrency(item.total_revenue || item.revenue)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}

          ${(reportData.paymentsByMethod || payments.byMethod)?.length > 0 ? `
            <h2>PAIEMENTS PAR MODE</h2>
            <table>
              <thead><tr><th>Mode</th><th>Transactions</th><th class="amount">Montant</th></tr></thead>
              <tbody>
                ${(reportData.paymentsByMethod || payments.byMethod).map(item => `
                  <tr>
                    <td>${item.payment_method}</td>
                    <td>${item.count}</td>
                    <td class="amount positive">${formatCurrency(item.total)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}

          ${(reportData.expensesByCategory || expenses.byCategory)?.length > 0 ? `
            <h2>DEPENSES PAR CATEGORIE</h2>
            <table>
              <thead><tr><th>Categorie</th><th>Nombre</th><th class="amount">Montant</th></tr></thead>
              <tbody>
                ${(reportData.expensesByCategory || expenses.byCategory).map(item => `
                  <tr>
                    <td>${item.category_icon || ''} ${item.category_name}</td>
                    <td>${item.count}</td>
                    <td class="amount negative">${formatCurrency(item.total)}</td>
                  </tr>
                `).join('')}
                <tr class="total-row">
                  <td colspan="2"><strong>TOTAL</strong></td>
                  <td class="amount"><strong>${formatCurrency(summary.totalExpenses)}</strong></td>
                </tr>
              </tbody>
            </table>
          ` : ''}

          <div class="footer">
            <p><strong>Rapport genere le ${new Date().toLocaleString('fr-FR')}</strong></p>
            <p>Restaurant Orders Management System</p>
          </div>
        </body>
        </html>
      `;

      // Create and download PDF via print
      const printWindow = window.open('', '_blank');
      printWindow.document.write(htmlContent);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 250);

    } catch (error) {
      console.error('Erreur export PDF:', error);
      alert('Erreur lors de l\'export PDF');
    } finally {
      setExporting(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════
  // Export Excel
  // ═══════════════════════════════════════════════════════════════
  const exportExcel = async () => {
    if (!reportData) return;
    setExporting(true);
    try {
      // Call the server endpoint for Excel export
      const response = await fetch(
        `/api/r/${selectedRestaurant}/stats/finance/export-excel?start=${dateRange.start}&end=${dateRange.end}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('portal_token')}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error('Erreur serveur');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rapport_financier_${getFilterLabel().replace(/[\/\s]/g, '_')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Erreur export Excel:', error);
      alert('Erreur lors de l\'export Excel. Assurez-vous que l\'endpoint est disponible.');
    } finally {
      setExporting(false);
    }
  };

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Selectionnez un restaurant</p>;
  }

  const summary = reportData?.summary || {};
  const revenue = reportData?.revenue || {};
  const payments = reportData?.payments || {};
  const expenses = reportData?.expenses || {};
  const cashFlow = reportData?.cashFlow || {};
  const stockCash = reportData?.stockCash || {};
  const analytics = reportData?.analytics || {};

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold">Finance</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-2 px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <DateRangePicker value={dateFilter} onChange={setDateFilter} showCustom={true} />

        {/* Export buttons */}
        <div className="flex gap-2">
          <button
            onClick={exportPDF}
            disabled={exporting || !reportData}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Export PDF
          </button>
          <button
            onClick={exportExcel}
            disabled={exporting || !reportData}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            Export Excel
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <>
          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 1. RESUME EXECUTIF - KPI Cards */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
            <SummaryCard
              label="Chiffre d'Affaires"
              value={formatCurrency(summary.totalRevenue)}
              icon={TrendingUp}
              variant="success"
            />
            <SummaryCard
              label="Commandes"
              value={summary.totalOrders || 0}
              icon={ShoppingCart}
            />
            <SummaryCard
              label="Panier Moyen"
              value={formatCurrency(summary.averageOrder)}
              icon={CreditCard}
              variant="info"
            />
            <SummaryCard
              label="Depenses"
              value={formatCurrency(summary.totalExpenses)}
              icon={TrendingDown}
              variant="warning"
            />
            <SummaryCard
              label="Benefice Net"
              value={formatCurrency(summary.netProfit)}
              icon={DollarSign}
              variant={(summary.netProfit || 0) >= 0 ? 'success' : 'danger'}
            />
            <SummaryCard
              label="Tables Servies"
              value={summary.tablesServed || 0}
              icon={Table2}
            />
          </div>

          {/* Cash balances row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-green-50 rounded-lg border border-green-200 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Caisse Principale</p>
                  <p className="text-2xl font-bold text-green-600">{formatCurrency(summary.cashBalance)}</p>
                </div>
                <Banknote className="w-10 h-10 text-green-500" />
              </div>
            </div>
            <div className="bg-blue-50 rounded-lg border border-blue-200 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Caisse Stock</p>
                  <p className="text-2xl font-bold text-blue-600">{formatCurrency(summary.stockCashBalance)}</p>
                </div>
                <Package className="w-10 h-10 text-blue-500" />
              </div>
            </div>
          </div>

          {/* Profit/Loss indicator */}
          <div className={`rounded-lg p-5 mb-6 ${(summary.netProfit || 0) >= 0 ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
            <div className="flex items-center gap-3">
              {(summary.netProfit || 0) >= 0 ? (
                <ArrowUpCircle className="w-8 h-8 text-green-500" />
              ) : (
                <ArrowDownCircle className="w-8 h-8 text-red-500" />
              )}
              <div>
                <p className={`text-lg font-bold ${(summary.netProfit || 0) >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {(summary.netProfit || 0) >= 0 ? 'Benefice' : 'Perte'}: {formatCurrency(Math.abs(summary.netProfit || 0))}
                </p>
                <p className="text-sm text-gray-600">
                  Marge: {summary.totalRevenue > 0 ? Math.round(((summary.netProfit || 0) / summary.totalRevenue) * 100) : 0}%
                </p>
              </div>
            </div>
          </div>

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 2. COMPARAISON PERIODE PRECEDENTE */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {analytics.comparison && (
            <DataTable
              title={`Comparaison Periode Precedente`}
              icon={TrendingUp}
              columns={[
                { key: 'indicator', label: 'Indicateur', width: 150 },
                { key: 'current', label: 'Actuel', width: 120, align: 'right' },
                { key: 'previous', label: 'Precedent', width: 120, align: 'right' },
                { key: 'variation', label: 'Variation', width: 100, align: 'right' },
              ]}
              data={[
                {
                  indicator: "Chiffre d'Affaires",
                  current: formatCurrency(analytics.comparison.revenue?.current),
                  previous: formatCurrency(analytics.comparison.revenue?.previous),
                  variation: `${parseFloat(analytics.comparison.revenue?.variation || 0) >= 0 ? '+' : ''}${analytics.comparison.revenue?.variation || 0}%`,
                },
                {
                  indicator: 'Commandes',
                  current: analytics.comparison.orders?.current?.toString() || '0',
                  previous: analytics.comparison.orders?.previous?.toString() || '0',
                  variation: `${parseFloat(analytics.comparison.orders?.variation || 0) >= 0 ? '+' : ''}${analytics.comparison.orders?.variation || 0}%`,
                },
                {
                  indicator: 'Depenses',
                  current: formatCurrency(analytics.comparison.expenses?.current),
                  previous: formatCurrency(analytics.comparison.expenses?.previous),
                  variation: `${parseFloat(analytics.comparison.expenses?.variation || 0) >= 0 ? '+' : ''}${analytics.comparison.expenses?.variation || 0}%`,
                },
              ]}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 3. COMMANDES ANNULEES */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {analytics.cancelled && analytics.cancelled.count > 0 && (
            <DataTable
              title="Commandes Annulees"
              icon={AlertTriangle}
              columns={[
                { key: 'annulations', label: 'Annulations', width: 120, align: 'center' },
                { key: 'taux', label: 'Taux', width: 100, align: 'center' },
                { key: 'montant', label: 'Montant Perdu', width: 140, align: 'right', negative: true },
              ]}
              data={[{
                annulations: analytics.cancelled.count,
                taux: `${analytics.cancelled.rate}%`,
                montant: formatCurrency(analytics.cancelled.totalLost),
              }]}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 4. VENTES PAR TYPE */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {reportData?.salesByType?.length > 0 && (
            <DataTable
              title="Ventes par Type"
              icon={ShoppingCart}
              columns={[
                { key: 'type', label: 'Type', width: 150 },
                { key: 'nombre', label: 'Nombre', width: 80, align: 'center' },
                { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
              ]}
              data={reportData.salesByType.map(item => ({
                type: item.type_label || item.order_type,
                nombre: item.count,
                montant: item.total,
              }))}
              totalRow={{
                type: 'TOTAL',
                nombre: summary.totalOrders || 0,
                montant: summary.totalRevenue,
              }}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 5. TOP 10 PRODUITS */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {reportData?.topProducts?.length > 0 && (
            <DataTable
              title="Top 10 Produits"
              icon={Star}
              columns={[
                { key: 'rank', label: '#', width: 40, align: 'center' },
                { key: 'name', label: 'Produit', width: 180 },
                { key: 'category', label: 'Categorie', width: 120 },
                { key: 'unit_price', label: 'Prix Unit.', width: 100, align: 'right', format: 'currency' },
                { key: 'qty', label: 'Qte', width: 60, align: 'center' },
                { key: 'ca', label: 'CA', width: 120, align: 'right', format: 'currency', positive: true },
              ]}
              data={reportData.topProducts.map((item, index) => ({
                rank: index + 1,
                name: item.name,
                category: item.category || '-',
                unit_price: item.unit_price,
                qty: item.quantity_sold || item.quantity,
                ca: item.total_revenue || item.revenue,
              }))}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* 6. VENTES PAR HEURE */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {analytics.salesByHour?.length > 0 && (
              <DataTable
                title={`Ventes par Heure${analytics.peakHour ? ` (Pic: ${analytics.peakHour.hour_label})` : ''}`}
                icon={Clock}
                columns={[
                  { key: 'heure', label: 'Heure', width: 100 },
                  { key: 'commandes', label: 'Cmd', width: 60, align: 'center' },
                  { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency' },
                ]}
                data={analytics.salesByHour.map(item => ({
                  heure: item.hour_label,
                  commandes: item.orders_count,
                  montant: item.total,
                }))}
              />
            )}

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* 7. VENTES PAR JOUR */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {analytics.salesByDayOfWeek?.length > 0 && (
              <DataTable
                title={`Ventes par Jour${analytics.bestDay ? ` (Meilleur: ${analytics.bestDay.day_name})` : ''}`}
                icon={Calendar}
                columns={[
                  { key: 'jour', label: 'Jour', width: 120 },
                  { key: 'commandes', label: 'Cmd', width: 60, align: 'center' },
                  { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency' },
                ]}
                data={analytics.salesByDayOfWeek.map(item => ({
                  jour: item.day_name,
                  commandes: item.orders_count,
                  montant: item.total,
                }))}
              />
            )}
          </div>

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 8. VENTES PAR SERVEUR */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {revenue.salesByServer?.length > 0 && (
            <DataTable
              title="Performance par Serveur"
              icon={Users}
              columns={[
                { key: 'server', label: 'Serveur', width: 150 },
                { key: 'orders', label: 'Commandes', width: 100, align: 'center' },
                { key: 'ca', label: 'CA', width: 140, align: 'right', format: 'currency', positive: true },
              ]}
              data={revenue.salesByServer.map(item => ({
                server: item.server_name,
                orders: item.orders_count,
                ca: item.total,
              }))}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 9. VENTES PAR CATEGORIE */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {revenue.salesByCategory?.length > 0 && (
            <DataTable
              title="Ventes par Categorie Menu"
              icon={ChefHat}
              columns={[
                { key: 'category', label: 'Categorie', width: 150 },
                { key: 'orders', label: 'Cmd', width: 80, align: 'center' },
                { key: 'items', label: 'Articles', width: 80, align: 'center' },
                { key: 'montant', label: 'Montant', width: 130, align: 'right', format: 'currency' },
              ]}
              data={revenue.salesByCategory.map(item => ({
                category: item.category || 'Non categorise',
                orders: item.orders_count,
                items: item.items_sold,
                montant: item.total,
              }))}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 10. VENTES PAR TABLE */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {revenue.salesByTable?.length > 0 && (
            <DataTable
              title="Ventes par Table"
              icon={Table2}
              columns={[
                { key: 'table', label: 'Table', width: 120 },
                { key: 'orders', label: 'Commandes', width: 100, align: 'center' },
                { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
              ]}
              data={revenue.salesByTable.map(item => ({
                table: item.table_name,
                orders: item.orders_count,
                montant: item.total,
              }))}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* 11. PAIEMENTS PAR MODE */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {(reportData?.paymentsByMethod || payments.byMethod)?.length > 0 && (
              <DataTable
                title="Paiements par Mode"
                icon={CreditCard}
                columns={[
                  { key: 'mode', label: 'Mode', width: 120 },
                  { key: 'transactions', label: 'Trans.', width: 70, align: 'center' },
                  { key: 'montant', label: 'Montant', width: 130, align: 'right', format: 'currency', positive: true },
                ]}
                data={(reportData.paymentsByMethod || payments.byMethod).map(item => ({
                  mode: item.payment_method,
                  transactions: item.count,
                  montant: item.total,
                }))}
                totalRow={{
                  mode: 'TOTAL',
                  transactions: (reportData.paymentsByMethod || payments.byMethod).reduce((sum, p) => sum + p.count, 0),
                  montant: summary.totalPaymentsReceived,
                }}
              />
            )}

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* 12. DEPENSES PAR CATEGORIE */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {(reportData?.expensesByCategory || expenses.byCategory)?.length > 0 && (
              <DataTable
                title="Depenses par Categorie"
                icon={PieChart}
                columns={[
                  { key: 'category', label: 'Categorie', width: 150 },
                  { key: 'nombre', label: 'Nb', width: 60, align: 'center' },
                  { key: 'montant', label: 'Montant', width: 130, align: 'right', format: 'currency', negative: true },
                ]}
                data={(reportData.expensesByCategory || expenses.byCategory).map(item => ({
                  category: `${item.category_icon || ''} ${item.category_name}`,
                  nombre: item.count,
                  montant: item.total,
                }))}
                totalRow={{
                  category: 'TOTAL',
                  nombre: (reportData.expensesByCategory || expenses.byCategory).reduce((sum, e) => sum + e.count, 0),
                  montant: summary.totalExpenses,
                }}
              />
            )}
          </div>

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 13. POURBOIRES */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {payments.tips?.length > 0 && (
            <DataTable
              title={`Pourboires (${payments.tips.length} - Total: ${formatCurrency(summary.totalTips)})`}
              icon={Star}
              columns={[
                { key: 'date', label: 'Date', width: 100 },
                { key: 'serveur', label: 'Serveur', width: 140 },
                { key: 'mode', label: 'Mode', width: 100 },
                { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency', positive: true },
              ]}
              data={payments.tips.map(item => ({
                date: item.date_formatted,
                serveur: item.server_name || 'Non attribue',
                mode: item.payment_method || '-',
                montant: item.amount,
              }))}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 14. FLUX DE TRESORERIE */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {reportData?.cashMovements?.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Banknote className="w-5 h-5 text-indigo-600" />
                Flux de Tresorerie
              </h3>
              <div className="grid grid-cols-3 gap-4 mb-4">
                <div className="bg-green-50 rounded-lg p-4 text-center">
                  <ArrowUpCircle className="w-6 h-6 text-green-600 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Entrees</p>
                  <p className="text-lg font-bold text-green-600">{formatCurrency(cashFlow.totalInflows)}</p>
                </div>
                <div className="bg-red-50 rounded-lg p-4 text-center">
                  <ArrowDownCircle className="w-6 h-6 text-red-600 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Sorties</p>
                  <p className="text-lg font-bold text-red-600">{formatCurrency(cashFlow.totalOutflows)}</p>
                </div>
                <div className="bg-indigo-50 rounded-lg p-4 text-center">
                  <Banknote className="w-6 h-6 text-indigo-600 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Solde</p>
                  <p className="text-lg font-bold text-indigo-600">{formatCurrency(cashFlow.currentBalance)}</p>
                </div>
              </div>
              <DataTable
                columns={[
                  { key: 'type', label: 'Type', width: 150 },
                  { key: 'nombre', label: 'Nombre', width: 80, align: 'center' },
                  { key: 'montant', label: 'Montant', width: 140, align: 'right', format: 'currency' },
                ]}
                data={reportData.cashMovements.map(item => ({
                  type: item.type_label || item.type,
                  nombre: item.count,
                  montant: item.total,
                }))}
              />
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 15. CAISSE STOCK */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Package className="w-5 h-5 text-indigo-600" />
              Caisse Stock
            </h3>
            <div className="grid grid-cols-3 gap-4 mb-4">
              <div className="bg-green-50 rounded-lg p-4 text-center">
                <p className="text-xs text-gray-500">Approvisionnements</p>
                <p className="text-lg font-bold text-green-600">{formatCurrency(stockCash.totalDeposits)}</p>
              </div>
              <div className="bg-orange-50 rounded-lg p-4 text-center">
                <p className="text-xs text-gray-500">Depenses Stock</p>
                <p className="text-lg font-bold text-orange-600">{formatCurrency(stockCash.totalExpenses)}</p>
              </div>
              <div className="bg-blue-50 rounded-lg p-4 text-center">
                <p className="text-xs text-gray-500">Solde</p>
                <p className="text-lg font-bold text-blue-600">{formatCurrency(stockCash.balance)}</p>
              </div>
            </div>
            {stockCash.movements?.length > 0 && (
              <DataTable
                columns={[
                  { key: 'date', label: 'Date', width: 100 },
                  { key: 'type', label: 'Type', width: 100 },
                  { key: 'description', label: 'Description', width: 150 },
                  { key: 'par', label: 'Par', width: 100 },
                  { key: 'montant', label: 'Montant', width: 110, align: 'right', format: 'currency' },
                  { key: 'solde', label: 'Solde', width: 110, align: 'right', format: 'currency' },
                ]}
                data={stockCash.movements.slice(0, 20).map(item => ({
                  date: item.date_formatted,
                  type: item.type_label,
                  description: item.description || '-',
                  par: item.created_by_name || '-',
                  montant: item.amount,
                  solde: item.balance,
                }))}
              />
            )}
          </div>

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 16. ETAT DU STOCK */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {reportData?.stockStats && (
            <DataTable
              title="Etat du Stock"
              icon={Package}
              columns={[
                { key: 'indicator', label: 'Indicateur', width: 180 },
                { key: 'value', label: 'Valeur', width: 150, align: 'right' },
              ]}
              data={[
                { indicator: 'Total Ingredients', value: (reportData.stockStats.totalIngredients || 0).toString() },
                { indicator: 'Stock Bas', value: (reportData.stockStats.lowStockCount || 0).toString() },
                { indicator: 'Rupture de Stock', value: (reportData.stockStats.outOfStockCount || 0).toString() },
                { indicator: 'Valeur du Stock', value: formatCurrency(reportData.stockStats.totalValue) },
              ]}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 17. LISTE DES PAIEMENTS (derniers 50) */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {payments.list?.length > 0 && (
            <DataTable
              title={`Liste des Paiements (${payments.list.length} transactions)`}
              icon={CreditCard}
              columns={[
                { key: 'date', label: 'Date', width: 100 },
                { key: 'mode', label: 'Mode', width: 100 },
                { key: 'table', label: 'Table', width: 80 },
                { key: 'serveur', label: 'Serveur', width: 100 },
                { key: 'par', label: 'Par', width: 100 },
                { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency', positive: true },
              ]}
              data={payments.list.slice(0, 50).map(item => ({
                date: item.date_formatted,
                mode: item.payment_method,
                table: item.table_name || '-',
                serveur: item.server_name || '-',
                par: item.created_by_name || '-',
                montant: item.amount,
              }))}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 18. LISTE DES DEPENSES (derniers 50) */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {expenses.list?.length > 0 && (
            <DataTable
              title={`Liste des Depenses (${expenses.list.length} depenses)`}
              icon={TrendingDown}
              columns={[
                { key: 'date', label: 'Date', width: 100 },
                { key: 'category', label: 'Categorie', width: 130 },
                { key: 'description', label: 'Description', width: 150 },
                { key: 'par', label: 'Par', width: 100 },
                { key: 'montant', label: 'Montant', width: 120, align: 'right', format: 'currency', negative: true },
              ]}
              data={expenses.list.slice(0, 50).map(item => ({
                date: item.date_formatted,
                category: `${item.category_icon || ''} ${item.category_name}`,
                description: item.description || '-',
                par: item.created_by_name || '-',
                montant: item.amount,
              }))}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 19. LISTE DES COMMANDES (derniers 50) */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {revenue.ordersList?.length > 0 && (
            <DataTable
              title={`Liste des Commandes (${revenue.ordersList.length} commandes)`}
              icon={ShoppingCart}
              columns={[
                { key: 'date', label: 'Date', width: 100 },
                { key: 'table', label: 'Table', width: 80 },
                { key: 'serveur', label: 'Serveur', width: 100 },
                { key: 'type', label: 'Type', width: 80 },
                { key: 'client', label: 'Client', width: 100 },
                { key: 'montant', label: 'Montant', width: 110, align: 'right', format: 'currency', positive: true },
                { key: 'statut', label: 'Statut', width: 80 },
              ]}
              data={revenue.ordersList.slice(0, 50).map(item => ({
                date: item.date_formatted,
                table: item.table_name || '-',
                serveur: item.server_name || '-',
                type: item.type_label,
                client: item.customer_name || '-',
                montant: item.total_amount,
                statut: item.status,
              }))}
            />
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* 20. VENTES PAR PRODUIT (si disponible) */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {revenue.salesByProduct?.length > 0 && (
            <DataTable
              title={`Ventes par Produit (${revenue.salesByProduct.length} produits)`}
              icon={Package}
              columns={[
                { key: 'name', label: 'Produit', width: 150 },
                { key: 'category', label: 'Categorie', width: 100 },
                { key: 'unit_price', label: 'Prix Unit.', width: 100, align: 'right', format: 'currency' },
                { key: 'qty', label: 'Qte', width: 60, align: 'center' },
                { key: 'ca', label: 'CA', width: 120, align: 'right', format: 'currency', positive: true },
              ]}
              data={revenue.salesByProduct.map(item => ({
                name: item.name,
                category: item.category || '-',
                unit_price: item.unit_price,
                qty: item.quantity_sold,
                ca: item.total_revenue,
              }))}
              totalRow={{
                name: 'TOTAL',
                category: '',
                unit_price: null,
                qty: revenue.salesByProduct.reduce((sum, p) => sum + (p.quantity_sold || 0), 0),
                ca: revenue.salesByProduct.reduce((sum, p) => sum + (p.total_revenue || 0), 0),
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
