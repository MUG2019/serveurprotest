/**
 * StockReportTab - Onglet Stock & Inventaire COMPLET pour web
 * Affiche: Inventaire, Achats, Sorties, Pertes, Mouvements, Caisse Stock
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
  ShoppingCart,
  FileText,
  FileMinus,
  Trash2,
  RefreshCw,
  CreditCard,
  List,
} from 'lucide-react';
import { ReportKPICard, ReportDataTable } from '../../../components/reports';

// Formatter les dates
const formatDate = (timestamp) => {
  if (!timestamp) return '-';
  const date = new Date(timestamp);
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
};

// Formatter les montants
const formatCurrency = (amount) => {
  return Number(amount || 0).toLocaleString('fr-FR') + ' F';
};

const StockReportTab = ({ data, loading }) => {
  if (!data) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-500">
        Chargement des données...
      </div>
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
    <div className="space-y-6">
      {/* KPIs Section */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Indicateurs Stock</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <ReportKPICard
            title="Ingrédients"
            value={summary?.totalIngredients || 0}
            icon={Package}
            iconColor="text-purple-600"
            iconBgColor="bg-purple-50"
            format="number"
          />
          <ReportKPICard
            title="Stock Bas"
            value={summary?.lowStockCount || 0}
            icon={AlertTriangle}
            iconColor="text-amber-600"
            iconBgColor="bg-amber-50"
            format="number"
          />
          <ReportKPICard
            title="Rupture"
            value={summary?.outOfStockCount || 0}
            icon={XCircle}
            iconColor="text-red-600"
            iconBgColor="bg-red-50"
            format="number"
          />
          <ReportKPICard
            title="Valeur Stock"
            value={summary?.totalValue || 0}
            icon={DollarSign}
            iconColor="text-emerald-600"
            iconBgColor="bg-emerald-50"
            format="currency"
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-4">
          <ReportKPICard
            title="Total Achats"
            value={summary?.totalPurchases || 0}
            icon={ShoppingCart}
            iconColor="text-blue-600"
            iconBgColor="bg-blue-50"
            format="currency"
          />
          <ReportKPICard
            title="Total Sorties"
            value={summary?.totalOutputs || 0}
            icon={ArrowUpCircle}
            iconColor="text-orange-600"
            iconBgColor="bg-orange-50"
            format="currency"
          />
          <ReportKPICard
            title="Total Pertes"
            value={summary?.totalWaste || 0}
            icon={Trash2}
            iconColor="text-red-600"
            iconBgColor="bg-red-50"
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
                {formatCurrency(stockCash.totalDeposits)}
              </p>
            </div>
            <div className="text-center">
              <ArrowUpCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Dépenses</p>
              <p className="text-lg font-bold text-red-600">
                {formatCurrency(stockCash.totalExpenses)}
              </p>
            </div>
            <div className="text-center">
              <Wallet className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-xs text-gray-500 mb-1">Solde</p>
              <p className="text-lg font-bold text-blue-600">
                {formatCurrency(stockCash.balance)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Inventaire Complet */}
      <ReportDataTable
        title="Inventaire Complet"
        icon={List}
        columns={[
          { key: 'name', header: 'Ingrédient', width: 150, align: 'left' },
          { key: 'current_stock_display', header: 'Stock', width: 100, align: 'right' },
          { key: 'min_stock_display', header: 'Min', width: 80, align: 'right' },
          { key: 'total_value', header: 'Valeur', width: 100, align: 'right', bold: true },
          { key: 'status', header: 'État', width: 80, align: 'center' },
        ]}
        data={inventoryForTable}
        emptyMessage="Aucun ingrédient"
        compact={true}
      />

      {/* Achats */}
      <ReportDataTable
        title={`Achats (${purchases.length})`}
        icon={ShoppingCart}
        columns={[
          { key: 'date_formatted', header: 'Date', width: 90, align: 'left' },
          { key: 'reference', header: 'Réf', width: 80, align: 'left' },
          { key: 'supplier', header: 'Fournisseur', width: 120, align: 'left' },
          { key: 'total_formatted', header: 'Total', width: 100, align: 'right', bold: true },
          { key: 'status_label', header: 'Statut', width: 80, align: 'center' },
        ]}
        data={purchasesForTable}
        emptyMessage="Aucun achat"
        compact={true}
      />

      {/* Détails Achats */}
      {purchaseItemsForTable.length > 0 && (
        <ReportDataTable
          title={`Détails Achats (${purchaseItemsForTable.length} lignes)`}
          icon={FileText}
          columns={[
            { key: 'date_formatted', header: 'Date', width: 80, align: 'left' },
            { key: 'ingredient_name', header: 'Ingrédient', width: 120, align: 'left' },
            { key: 'quantity_display', header: 'Qté', width: 70, align: 'right' },
            { key: 'unit_price_formatted', header: 'P.U.', width: 80, align: 'right' },
            { key: 'total_formatted', header: 'Total', width: 90, align: 'right', bold: true },
          ]}
          data={purchaseItemsForTable}
          emptyMessage="Aucun détail"
          compact={true}
        />
      )}

      {/* Sorties Stock */}
      <ReportDataTable
        title={`Sorties Stock (${outputs.length})`}
        icon={ArrowUpCircle}
        columns={[
          { key: 'date_formatted', header: 'Date', width: 90, align: 'left' },
          { key: 'reference', header: 'Réf', width: 80, align: 'left' },
          { key: 'destination', header: 'Dest.', width: 90, align: 'left' },
          { key: 'recipient_name', header: 'Reçu par', width: 100, align: 'left' },
          { key: 'status_label', header: 'Statut', width: 80, align: 'center' },
        ]}
        data={outputsForTable}
        emptyMessage="Aucune sortie"
        compact={true}
      />

      {/* Détails Sorties */}
      {outputItemsForTable.length > 0 && (
        <ReportDataTable
          title={`Détails Sorties (${outputItemsForTable.length} lignes)`}
          icon={FileMinus}
          columns={[
            { key: 'date_formatted', header: 'Date', width: 80, align: 'left' },
            { key: 'ingredient_name', header: 'Ingrédient', width: 130, align: 'left' },
            { key: 'quantity_display', header: 'Qté', width: 80, align: 'right' },
            { key: 'total_formatted', header: 'Coût', width: 90, align: 'right', bold: true },
          ]}
          data={outputItemsForTable}
          emptyMessage="Aucun détail"
          compact={true}
        />
      )}

      {/* Pertes & Gaspillage */}
      <ReportDataTable
        title={`Pertes & Gaspillage (${waste.length})`}
        icon={Trash2}
        columns={[
          { key: 'date_formatted', header: 'Date', width: 80, align: 'left' },
          { key: 'ingredient_name', header: 'Ingrédient', width: 120, align: 'left' },
          { key: 'quantity_display', header: 'Qté', width: 70, align: 'right' },
          { key: 'reason_label', header: 'Raison', width: 80, align: 'center' },
          { key: 'total_formatted', header: 'Coût', width: 90, align: 'right', bold: true },
        ]}
        data={wasteForTable}
        emptyMessage="Aucune perte"
        compact={true}
      />

      {/* Mouvements Stock */}
      <ReportDataTable
        title={`Mouvements Stock (${movements.length})`}
        icon={RefreshCw}
        columns={[
          { key: 'date_formatted', header: 'Date', width: 80, align: 'left' },
          { key: 'ingredient_name', header: 'Ingrédient', width: 120, align: 'left' },
          { key: 'type_label', header: 'Type', width: 80, align: 'center' },
          { key: 'quantity_display', header: 'Qté', width: 70, align: 'right' },
          { key: 'total_formatted', header: 'Coût', width: 90, align: 'right', bold: true },
        ]}
        data={movementsForTable}
        emptyMessage="Aucun mouvement"
        compact={true}
      />

      {/* Mouvements Caisse Stock */}
      {stockCashMovementsForTable.length > 0 && (
        <ReportDataTable
          title={`Mouvements Caisse Stock (${stockCashMovementsForTable.length})`}
          icon={CreditCard}
          columns={[
            { key: 'date_formatted', header: 'Date', width: 90, align: 'left' },
            { key: 'type_label', header: 'Type', width: 90, align: 'center' },
            { key: 'reason', header: 'Motif', width: 100, align: 'left' },
            { key: 'amount_formatted', header: 'Montant', width: 100, align: 'right', bold: true },
            { key: 'balance_formatted', header: 'Solde', width: 100, align: 'right' },
          ]}
          data={stockCashMovementsForTable}
          emptyMessage="Aucun mouvement"
          compact={true}
        />
      )}

      {/* Alertes Stock Bas */}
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
            {lowStockItems.slice(0, 15).map((item, index) => {
              const qty = item.current_stock ?? item.quantity ?? 0;
              const minQty = item.min_stock_level ?? item.min_stock ?? item.min_quantity ?? 0;
              const isOutOfStock = qty <= 0;
              const statusColor = isOutOfStock ? 'red' : 'amber';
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
                    <span className={`text-base font-bold text-${statusColor}-600`}>
                      {qty}
                    </span>
                    <span className="text-xs text-gray-400">/ {minQty}</span>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded bg-${statusColor}-100 text-${statusColor}-600`}>
                    {isOutOfStock ? 'Rupture' : 'Bas'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty State if no data */}
      {(!lowStockItems || lowStockItems.length === 0) &&
        (!movements || movements.length === 0) &&
        (!inventory || inventory.length === 0) && (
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
