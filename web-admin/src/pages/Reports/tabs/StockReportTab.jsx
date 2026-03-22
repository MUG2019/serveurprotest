/**
 * StockReportTab - Onglet Stock & Inventaire pour web
 * KPIs, caisse stock, mouvements récents, alertes stock bas
 */
import React from 'react';
import {
  Package,
  AlertTriangle,
  XCircle,
  DollarSign,
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { ReportKPICard, ReportDataTable } from '../../../components/reports';

const StockReportTab = ({ data, loading }) => {
  if (!data) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-500">
        Chargement des données...
      </div>
    );
  }

  const { summary, stockCash, movements, lowStockItems } = data;

  // Formatage des alertes stock
  const getStockStatusColor = (item) => {
    const qty = item.current_stock ?? item.quantity ?? 0;
    const minQty = item.min_stock ?? item.min_quantity ?? 0;
    if (qty <= 0) return { bg: 'bg-red-100', text: 'text-red-600' };
    if (qty <= minQty) return { bg: 'bg-amber-100', text: 'text-amber-600' };
    return { bg: 'bg-emerald-100', text: 'text-emerald-600' };
  };

  const getStockStatusLabel = (item) => {
    const qty = item.current_stock ?? item.quantity ?? 0;
    const minQty = item.min_stock ?? item.min_quantity ?? 0;
    if (qty <= 0) return 'Rupture';
    if (qty <= minQty) return 'Bas';
    return 'OK';
  };

  return (
    <div className="space-y-6">
      {/* KPIs Section */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Indicateurs Stock</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <ReportKPICard
            title="Ingrédients"
            value={summary.totalIngredients}
            icon={Package}
            iconColor="text-purple-600"
            iconBgColor="bg-purple-50"
            format="number"
          />
          <ReportKPICard
            title="Stock Bas"
            value={summary.lowStockCount}
            icon={AlertTriangle}
            iconColor="text-amber-600"
            iconBgColor="bg-amber-50"
            format="number"
          />
          <ReportKPICard
            title="Rupture"
            value={summary.outOfStockCount}
            icon={XCircle}
            iconColor="text-red-600"
            iconBgColor="bg-red-50"
            format="number"
          />
          <ReportKPICard
            title="Valeur Totale"
            value={summary.totalValue}
            icon={DollarSign}
            iconColor="text-emerald-600"
            iconBgColor="bg-emerald-50"
            format="currency"
          />
        </div>
      </div>

      {/* Stock Cash Summary */}
      {stockCash && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-2 mb-4">
            <Wallet className="w-5 h-5 text-slate-700" />
            <h3 className="text-base font-semibold text-gray-900">Caisse Stock</h3>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <ArrowDownCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Dépôts</p>
              <p className="text-lg font-bold text-emerald-600">
                {Number(stockCash.totalDeposits || 0).toLocaleString('fr-FR')} F
              </p>
            </div>
            <div className="text-center">
              <ArrowUpCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Dépenses</p>
              <p className="text-lg font-bold text-red-600">
                {Number(stockCash.totalExpenses || 0).toLocaleString('fr-FR')} F
              </p>
            </div>
            <div className="text-center">
              <Wallet className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Solde</p>
              <p className="text-lg font-bold text-blue-600">
                {Number(stockCash.balance || 0).toLocaleString('fr-FR')} F
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Low Stock Alerts */}
      {lowStockItems && lowStockItems.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <h3 className="text-base font-semibold text-gray-900 flex-1">Alertes Stock</h3>
            <span className="bg-amber-100 text-amber-600 text-xs font-semibold px-2 py-1 rounded-full">
              {lowStockItems.length}
            </span>
          </div>
          <div className="space-y-2">
            {lowStockItems.slice(0, 10).map((item, index) => {
              const statusColors = getStockStatusColor(item);
              return (
                <div
                  key={item.id || index}
                  className="flex items-center py-2 border-b border-gray-100 last:border-0"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{item.name}</p>
                    <p className="text-xs text-gray-400">{item.unit}</p>
                  </div>
                  <div className="flex items-baseline gap-1 mr-3">
                    <span className={`text-base font-bold ${statusColors.text}`}>
                      {item.current_stock ?? item.quantity ?? 0}
                    </span>
                    <span className="text-xs text-gray-400">/ {item.min_stock ?? item.min_quantity ?? 0}</span>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded ${statusColors.bg} ${statusColors.text}`}>
                    {getStockStatusLabel(item)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Two columns for movements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Stock Cash Movements */}
        {stockCash && stockCash.movements && stockCash.movements.length > 0 && (
          <ReportDataTable
            title="Mouvements Caisse Stock"
            icon={Activity}
            columns={[
              { key: 'date_formatted', header: 'Date', width: 90, align: 'left' },
              { key: 'type_label', header: 'Type', width: 90, align: 'center' },
              { key: 'description', header: 'Description', width: 120, align: 'left' },
              { key: 'amount', header: 'Montant', width: 100, align: 'right', format: 'currency', bold: true },
            ]}
            data={stockCash.movements}
            maxRows={15}
            emptyMessage="Aucun mouvement"
            compact={true}
          />
        )}

        {/* Recent Stock Movements */}
        {movements && movements.length > 0 && (
          <ReportDataTable
            title="Mouvements Stock Récents"
            icon={RefreshCw}
            columns={[
              { key: 'date_formatted', header: 'Date', width: 90, align: 'left' },
              { key: 'ingredient_name', header: 'Ingrédient', width: 120, align: 'left' },
              { key: 'type_label', header: 'Type', width: 80, align: 'center' },
              { key: 'quantity', header: 'Qté', width: 70, align: 'right', format: 'number' },
            ]}
            data={movements}
            maxRows={15}
            emptyMessage="Aucun mouvement"
            compact={true}
          />
        )}
      </div>

      {/* Empty State if no data */}
      {(!lowStockItems || lowStockItems.length === 0) &&
        (!movements || movements.length === 0) &&
        (!stockCash || !stockCash.movements || stockCash.movements.length === 0) && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 py-12 flex flex-col items-center justify-center text-gray-400">
            <Package className="w-12 h-12 mb-3" />
            <p className="text-base font-medium text-gray-500">Aucune donnée stock disponible</p>
            <p className="text-sm text-gray-400">Les mouvements et alertes apparaîtront ici</p>
          </div>
        )}
    </div>
  );
};

export default StockReportTab;
