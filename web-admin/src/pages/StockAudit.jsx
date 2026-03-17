/**
 * Page d'audit des stocks pour l'administrateur
 * Vue en lecture seule de toutes les activites du gestionnaire de stock
 */

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import {
  stockAPI,
  getStockPurchases,
  getStockOutputs,
  getStockCashMovements,
  getStockSuppliers,
  getStockWaste,
  getStockMovements,
} from '../api/restaurant';
import {
  Package,
  TrendingUp,
  TrendingDown,
  Banknote,
  AlertTriangle,
  Search,
  Eye,
  FileText,
  User,
  Calendar,
  ShoppingCart,
  Truck,
  RefreshCw,
  Trash2,
  ArrowUpCircle,
  ArrowDownCircle,
  Clock,
  Filter,
  Download,
  BarChart3,
  Users,
  DollarSign,
  Activity,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  XCircle,
  History,
  Scale,
  Warehouse,
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';

// Onglets de navigation
const TABS = [
  { key: 'overview', label: 'Vue Generale', icon: BarChart3 },
  { key: 'movements', label: 'Mouvements', icon: Activity },
  { key: 'purchases', label: 'Achats', icon: ShoppingCart },
  { key: 'outputs', label: 'Sorties', icon: Truck },
  { key: 'waste', label: 'Pertes', icon: Trash2 },
  { key: 'suppliers', label: 'Fournisseurs', icon: Users },
  { key: 'inventory', label: 'Inventaire', icon: Package },
  { key: 'cash', label: 'Caisse Stock', icon: Banknote },
];

function StatCard({ icon: Icon, label, value, subtext, color = 'indigo', trend }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600',
    green: 'bg-green-50 text-green-600',
    blue: 'bg-blue-50 text-blue-600',
    orange: 'bg-orange-50 text-orange-600',
    red: 'bg-red-50 text-red-600',
    yellow: 'bg-yellow-50 text-yellow-600',
    purple: 'bg-purple-50 text-purple-600',
    gray: 'bg-gray-50 text-gray-600',
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="flex items-center gap-3">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colors[color]}`}>
          <Icon className="w-6 h-6" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-gray-500 truncate">{label}</p>
          <p className="text-xl font-bold text-gray-900">{value}</p>
          {subtext && <p className="text-xs text-gray-400 truncate">{subtext}</p>}
        </div>
        {trend !== undefined && (
          <div className={`flex items-center gap-1 text-sm ${trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            <span>{Math.abs(trend).toFixed(1)}%</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ReadOnlyBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full">
      <Eye className="w-3 h-3" />
      Lecture seule
    </span>
  );
}

function DetailModal({ isOpen, onClose, title, children }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <XCircle className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto max-h-[calc(90vh-120px)]">
          {children}
        </div>
      </div>
    </div>
  );
}

export default function StockAudit() {
  const { selectedRestaurant } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [dateFilter, setDateFilter] = useState({ filter: 'month' });
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedItem, setExpandedItem] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);

  // Queries - toutes en lecture seule
  const { data: ingredients = [], isLoading: loadingIngredients, refetch: refetchIngredients } = useQuery({
    queryKey: ['stock-audit-ingredients', selectedRestaurant],
    queryFn: () => stockAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: purchases = [], isLoading: loadingPurchases } = useQuery({
    queryKey: ['stock-audit-purchases', selectedRestaurant],
    queryFn: () => getStockPurchases(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: outputs = [], isLoading: loadingOutputs } = useQuery({
    queryKey: ['stock-audit-outputs', selectedRestaurant],
    queryFn: () => getStockOutputs(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: stockCashMovements = [] } = useQuery({
    queryKey: ['stock-audit-cash', selectedRestaurant],
    queryFn: () => getStockCashMovements(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['stock-audit-suppliers', selectedRestaurant],
    queryFn: () => getStockSuppliers(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: waste = [] } = useQuery({
    queryKey: ['stock-audit-waste', selectedRestaurant],
    queryFn: () => getStockWaste(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: movements = [] } = useQuery({
    queryKey: ['stock-audit-movements', selectedRestaurant],
    queryFn: () => getStockMovements(selectedRestaurant, 500),
    enabled: !!selectedRestaurant,
  });

  // Filtrage par date avec gestion des timestamps string/number
  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  const parseTimestamp = (value) => {
    if (!value) return 0;
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return isNaN(parsed) ? parseInt(value, 10) || 0 : parsed;
    }
    return 0;
  };

  const safeNumber = (value) => {
    const num = parseFloat(value);
    return isNaN(num) ? 0 : num;
  };

  const filterByDate = (items, dateField = 'created_at') => {
    if (!Array.isArray(items)) return [];
    return items.filter(item => {
      const ts = parseTimestamp(item[dateField]);
      return ts >= dateRange.start && ts <= dateRange.end;
    });
  };

  // Types de mouvements de caisse standardises
  const CASH_IN_TYPES = ['deposit', 'opening', 'in', 'open', 'income', 'revenue'];
  const CASH_OUT_TYPES = ['expense', 'withdrawal', 'out', 'close', 'payment'];

  // Stats calculees avec memoization
  const filteredPurchases = useMemo(() => filterByDate(purchases), [purchases, dateRange]);
  const filteredOutputs = useMemo(() => filterByDate(outputs), [outputs, dateRange]);
  const filteredWaste = useMemo(() => filterByDate(waste), [waste, dateRange]);
  const filteredMovements = useMemo(() => filterByDate(movements), [movements, dateRange]);
  const filteredCash = useMemo(() => filterByDate(stockCashMovements), [stockCashMovements, dateRange]);

  const stats = useMemo(() => {
    const totalPurchases = filteredPurchases.reduce((s, p) => s + safeNumber(p.total_amount), 0);
    const totalOutputsCost = filteredOutputs.reduce((s, o) => s + safeNumber(o.total_cost), 0);
    const totalWasteCost = filteredWaste.reduce((s, w) => s + (safeNumber(w.quantity) * safeNumber(w.unit_cost)), 0);

    const cashIn = filteredCash
      .filter(m => CASH_IN_TYPES.includes(m.type))
      .reduce((s, m) => s + safeNumber(m.amount), 0);
    const cashOut = filteredCash
      .filter(m => CASH_OUT_TYPES.includes(m.type))
      .reduce((s, m) => s + safeNumber(m.amount), 0);

    const lowStock = ingredients.filter(i => {
      const qty = safeNumber(i.current_stock);
      const min = safeNumber(i.min_stock_level) || 5;
      return qty > 0 && qty <= min;
    });
    const outOfStock = ingredients.filter(i => safeNumber(i.current_stock) <= 0);

    const stockValue = ingredients.reduce((s, i) => {
      return s + (safeNumber(i.current_stock) * safeNumber(i.cost_per_unit));
    }, 0);

    const entriesCount = filteredMovements.filter(m => m.type === 'purchase' || m.type === 'adjustment_in').length;
    const exitsCount = filteredMovements.filter(m => m.type === 'output' || m.type === 'adjustment_out' || m.type === 'waste').length;

    return {
      totalPurchases,
      purchaseCount: filteredPurchases.length,
      totalOutputsCost,
      outputCount: filteredOutputs.length,
      totalWasteCost,
      wasteCount: filteredWaste.length,
      cashBalance: cashIn - cashOut,
      cashIn,
      cashOut,
      ingredientCount: ingredients.length,
      lowStockCount: lowStock.length,
      outOfStockCount: outOfStock.length,
      stockValue,
      supplierCount: suppliers.length,
      movementCount: filteredMovements.length,
      entriesCount,
      exitsCount,
      lowStockItems: lowStock,
      outOfStockItems: outOfStock,
    };
  }, [ingredients, filteredPurchases, filteredOutputs, filteredWaste, filteredMovements, filteredCash, suppliers]);

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-700',
      paid: 'bg-green-100 text-green-700',
      partial: 'bg-orange-100 text-orange-700',
      cancelled: 'bg-red-100 text-red-700',
      validated: 'bg-green-100 text-green-700',
      completed: 'bg-green-100 text-green-700',
    };
    const labels = {
      pending: 'En attente',
      paid: 'Paye',
      partial: 'Partiel',
      cancelled: 'Annule',
      validated: 'Valide',
      completed: 'Complete',
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-700'}`}>
        {labels[status] || status}
      </span>
    );
  };

  const getMovementTypeBadge = (type) => {
    const config = {
      purchase: { label: 'Achat', color: 'bg-green-100 text-green-700', icon: ArrowUpCircle },
      output: { label: 'Sortie', color: 'bg-orange-100 text-orange-700', icon: ArrowDownCircle },
      waste: { label: 'Perte', color: 'bg-red-100 text-red-700', icon: Trash2 },
      adjustment_in: { label: 'Ajust. +', color: 'bg-blue-100 text-blue-700', icon: ArrowUpCircle },
      adjustment_out: { label: 'Ajust. -', color: 'bg-purple-100 text-purple-700', icon: ArrowDownCircle },
      inventory: { label: 'Inventaire', color: 'bg-indigo-100 text-indigo-700', icon: Scale },
    };
    const c = config[type] || { label: type, color: 'bg-gray-100 text-gray-700', icon: Activity };
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${c.color}`}>
        <c.icon className="w-3 h-3" />
        {c.label}
      </span>
    );
  };

  const refetchAll = () => {
    refetchIngredients();
  };

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Selectionnez un restaurant</p>;
  }

  const isLoading = loadingIngredients || loadingPurchases || loadingOutputs;

  // Filtrage par recherche avec les donnees deja filtrees par date
  const searchFilter = (items, fields) => {
    if (!searchQuery) return items;
    const query = searchQuery.toLowerCase();
    return items.filter(item =>
      fields.some(field => {
        const value = item[field];
        return value && String(value).toLowerCase().includes(query);
      })
    );
  };

  const searchedIngredients = useMemo(() =>
    searchFilter(ingredients, ['name', 'supplier', 'unit']),
    [ingredients, searchQuery]
  );

  const searchedPurchases = useMemo(() =>
    searchFilter(filteredPurchases, ['supplier_name', 'reference', 'notes']),
    [filteredPurchases, searchQuery]
  );

  const searchedOutputs = useMemo(() =>
    searchFilter(filteredOutputs, ['destination', 'reference', 'recipient_name', 'notes']),
    [filteredOutputs, searchQuery]
  );

  const searchedWaste = useMemo(() =>
    searchFilter(filteredWaste, ['ingredient_name', 'reason']),
    [filteredWaste, searchQuery]
  );

  const searchedMovements = useMemo(() =>
    searchFilter(filteredMovements, ['ingredient_name', 'reference', 'created_by_name']),
    [filteredMovements, searchQuery]
  );

  const searchedSuppliers = useMemo(() =>
    searchFilter(suppliers, ['name', 'contact_name', 'phone', 'email']),
    [suppliers, searchQuery]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900">Audit des Stocks</h1>
            <ReadOnlyBadge />
          </div>
          <p className="text-sm text-gray-500">Vue complete des activites du gestionnaire de stock</p>
        </div>
        <button
          onClick={refetchAll}
          className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
        >
          <RefreshCw className="w-4 h-4" />
          Actualiser
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {TABS.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg whitespace-nowrap transition-colors ${
              activeTab === tab.key
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Date filter & Search */}
      <div className="flex flex-col md:flex-row gap-4">
        <DateRangePicker
          value={dateFilter}
          onChange={setDateFilter}
          showCustom={true}
          className="flex-1"
        />
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Rechercher..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        </div>
      ) : (
        <>
          {/* ==================== VUE GENERALE ==================== */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* KPIs principaux */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={ShoppingCart} label="Total Achats" value={formatCurrency(stats.totalPurchases)} subtext={`${stats.purchaseCount} achat(s)`} color="blue" />
                <StatCard icon={Truck} label="Total Sorties" value={formatCurrency(stats.totalOutputsCost)} subtext={`${stats.outputCount} sortie(s)`} color="orange" />
                <StatCard icon={Trash2} label="Pertes" value={formatCurrency(stats.totalWasteCost)} subtext={`${stats.wasteCount} perte(s)`} color="red" />
                <StatCard icon={Banknote} label="Solde Caisse Stock" value={formatCurrency(stats.cashBalance)} color={stats.cashBalance >= 0 ? 'green' : 'red'} />
              </div>

              {/* Etat du stock */}
              <div className="bg-white rounded-lg border border-gray-200 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Package className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-semibold text-gray-900">Etat du Stock</h3>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="bg-indigo-50 rounded-lg p-4 text-center">
                    <p className="text-sm text-gray-500">Total ingredients</p>
                    <p className="text-2xl font-bold text-indigo-600">{stats.ingredientCount}</p>
                  </div>
                  <div className={`rounded-lg p-4 text-center ${stats.lowStockCount > 0 ? 'bg-yellow-50' : 'bg-gray-50'}`}>
                    <p className="text-sm text-gray-500">Stock bas</p>
                    <p className={`text-2xl font-bold ${stats.lowStockCount > 0 ? 'text-yellow-600' : 'text-gray-900'}`}>{stats.lowStockCount}</p>
                  </div>
                  <div className={`rounded-lg p-4 text-center ${stats.outOfStockCount > 0 ? 'bg-red-50' : 'bg-gray-50'}`}>
                    <p className="text-sm text-gray-500">Rupture</p>
                    <p className={`text-2xl font-bold ${stats.outOfStockCount > 0 ? 'text-red-600' : 'text-gray-900'}`}>{stats.outOfStockCount}</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-4 text-center">
                    <p className="text-sm text-gray-500">Valeur stock</p>
                    <p className="text-lg font-bold text-green-600">{formatCurrency(stats.stockValue)}</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-4 text-center">
                    <p className="text-sm text-gray-500">Fournisseurs</p>
                    <p className="text-2xl font-bold text-purple-600">{stats.supplierCount}</p>
                  </div>
                </div>
              </div>

              {/* Alertes */}
              {(stats.lowStockCount > 0 || stats.outOfStockCount > 0) && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <AlertTriangle className="w-6 h-6 text-yellow-600" />
                    <h3 className="font-semibold text-yellow-800">Alertes de stock</h3>
                  </div>
                  {stats.outOfStockItems.length > 0 && (
                    <div className="mb-3">
                      <p className="text-sm font-medium text-red-700 mb-2">Rupture ({stats.outOfStockCount})</p>
                      <div className="flex flex-wrap gap-2">
                        {stats.outOfStockItems.slice(0, 10).map(item => (
                          <span key={item.id} className="px-2 py-1 bg-red-100 text-red-700 text-xs rounded-full">{item.name}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {stats.lowStockItems.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-yellow-700 mb-2">Stock bas ({stats.lowStockCount})</p>
                      <div className="flex flex-wrap gap-2">
                        {stats.lowStockItems.slice(0, 10).map(item => (
                          <span key={item.id} className="px-2 py-1 bg-yellow-100 text-yellow-700 text-xs rounded-full">
                            {item.name} ({item.current_stock} / {item.min_stock_level})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Activite recente */}
              <div className="bg-white rounded-lg border border-gray-200 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Activity className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-semibold text-gray-900">Activite Periode</h3>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-500">Mouvements</p>
                    <p className="text-xl font-bold text-gray-900">{stats.movementCount}</p>
                  </div>
                  <div className="text-center p-3 bg-green-50 rounded-lg">
                    <p className="text-sm text-gray-500">Entrees</p>
                    <p className="text-xl font-bold text-green-600">{stats.entriesCount}</p>
                  </div>
                  <div className="text-center p-3 bg-orange-50 rounded-lg">
                    <p className="text-sm text-gray-500">Sorties</p>
                    <p className="text-xl font-bold text-orange-600">{stats.exitsCount}</p>
                  </div>
                  <div className="text-center p-3 bg-blue-50 rounded-lg">
                    <p className="text-sm text-gray-500">Flux Caisse</p>
                    <p className="text-xl font-bold text-blue-600">{formatCurrency(stats.cashIn - stats.cashOut)}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== MOUVEMENTS ==================== */}
          {activeTab === 'movements' && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="p-4 border-b bg-gray-50">
                <h3 className="font-semibold text-gray-900">Historique des Mouvements ({searchedMovements.length})</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ingredient</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Quantite</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Unite</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reference</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Utilisateur</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {searchedMovements.slice(0, 100).map((m, idx) => (
                      <tr key={m.id || idx} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900">{formatDate(m.created_at)}</td>
                        <td className="px-4 py-3">{getMovementTypeBadge(m.type)}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{m.ingredient_name || '-'}</td>
                        <td className={`px-4 py-3 text-sm text-right font-medium ${
                          m.type === 'purchase' || m.type === 'adjustment_in' ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {m.type === 'purchase' || m.type === 'adjustment_in' ? '+' : '-'}{m.quantity}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500">{m.unit || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{m.reference || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{m.created_by_name || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredMovements.length === 0 && (
                  <div className="text-center py-8 text-gray-500">Aucun mouvement pour cette periode</div>
                )}
              </div>
            </div>
          )}

          {/* ==================== ACHATS ==================== */}
          {activeTab === 'purchases' && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="p-4 border-b bg-gray-50">
                <h3 className="font-semibold text-gray-900">Bons d'Achat ({searchedPurchases.length})</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reference</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Fournisseur</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Montant</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Articles</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Statut</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cree par</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {searchedPurchases.map(p => (
                      <tr key={p.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900">{formatDate(p.created_at)}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{p.reference || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{p.supplier_name || '-'}</td>
                        <td className="px-4 py-3 text-sm text-right font-medium text-gray-900">{formatCurrency(p.total_amount)}</td>
                        <td className="px-4 py-3 text-sm text-center text-gray-500">{p.items_count || 0}</td>
                        <td className="px-4 py-3 text-center">{getStatusBadge(p.status)}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{p.created_by_name || '-'}</td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => setExpandedItem(expandedItem === p.id ? null : p.id)}
                            className="p-1 hover:bg-gray-100 rounded"
                          >
                            {expandedItem === p.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredPurchases.length === 0 && (
                  <div className="text-center py-8 text-gray-500">Aucun achat pour cette periode</div>
                )}
              </div>
            </div>
          )}

          {/* ==================== SORTIES ==================== */}
          {activeTab === 'outputs' && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="p-4 border-b bg-gray-50">
                <h3 className="font-semibold text-gray-900">Bons de Sortie ({searchedOutputs.length})</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reference</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Destination</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cout</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Articles</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Statut</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cree par</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {searchedOutputs.map(o => (
                      <tr key={o.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900">{formatDate(o.created_at)}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{o.reference || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{o.destination || '-'}</td>
                        <td className="px-4 py-3 text-sm text-right font-medium text-orange-600">{formatCurrency(o.total_cost)}</td>
                        <td className="px-4 py-3 text-sm text-center text-gray-500">{o.items_count || 0}</td>
                        <td className="px-4 py-3 text-center">{getStatusBadge(o.status)}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{o.created_by_name || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredOutputs.length === 0 && (
                  <div className="text-center py-8 text-gray-500">Aucune sortie pour cette periode</div>
                )}
              </div>
            </div>
          )}

          {/* ==================== PERTES ==================== */}
          {activeTab === 'waste' && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
                <h3 className="font-semibold text-gray-900">Pertes et Dechets ({searchedWaste.length})</h3>
                <div className="text-sm text-red-600 font-medium">
                  Total: {formatCurrency(stats.totalWasteCost)}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ingredient</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Quantite</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Unite</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cout</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Raison</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Enregistre par</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {searchedWaste.map(w => (
                      <tr key={w.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900">{formatDate(w.created_at)}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{w.ingredient_name || '-'}</td>
                        <td className="px-4 py-3 text-sm text-right text-red-600 font-medium">-{w.quantity}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{w.unit || '-'}</td>
                        <td className="px-4 py-3 text-sm text-right text-red-600">{formatCurrency((w.quantity || 0) * (w.unit_cost || 0))}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{w.reason || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{w.created_by_name || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredWaste.length === 0 && (
                  <div className="text-center py-8 text-gray-500">Aucune perte enregistree pour cette periode</div>
                )}
              </div>
            </div>
          )}

          {/* ==================== FOURNISSEURS ==================== */}
          {activeTab === 'suppliers' && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="p-4 border-b bg-gray-50">
                <h3 className="font-semibold text-gray-900">Fournisseurs ({searchedSuppliers.length})</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Nom</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Contact</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Telephone</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Adresse</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {searchedSuppliers.map(s => (
                      <tr key={s.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{s.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{s.contact_name || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{s.phone || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{s.email || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{s.address || '-'}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            s.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                          }`}>
                            {s.is_active ? 'Actif' : 'Inactif'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredSuppliers.length === 0 && (
                  <div className="text-center py-8 text-gray-500">Aucun fournisseur</div>
                )}
              </div>
            </div>
          )}

          {/* ==================== INVENTAIRE ==================== */}
          {activeTab === 'inventory' && (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
                <h3 className="font-semibold text-gray-900">Inventaire ({searchedIngredients.length} ingredients)</h3>
                <div className="text-sm text-green-600 font-medium">
                  Valeur totale: {formatCurrency(stats.stockValue)}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ingredient</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Stock actuel</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Seuil min</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Unite</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cout unitaire</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Valeur</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Fournisseur</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {searchedIngredients.map(i => {
                      const qty = i.current_stock ?? 0;
                      const min = i.min_stock_level ?? 5;
                      const cost = i.cost_per_unit ?? 0;
                      const value = qty * cost;
                      const isLow = qty > 0 && qty <= min;
                      const isOut = qty <= 0;

                      return (
                        <tr key={i.id} className={`hover:bg-gray-50 ${isOut ? 'bg-red-50' : isLow ? 'bg-yellow-50' : ''}`}>
                          <td className="px-4 py-3 text-sm font-medium text-gray-900">{i.name}</td>
                          <td className={`px-4 py-3 text-sm text-right font-medium ${isOut ? 'text-red-600' : isLow ? 'text-yellow-600' : 'text-gray-900'}`}>
                            {qty}
                          </td>
                          <td className="px-4 py-3 text-sm text-right text-gray-500">{min}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">{i.unit}</td>
                          <td className="px-4 py-3 text-sm text-right text-gray-700">{formatCurrency(cost)}</td>
                          <td className="px-4 py-3 text-sm text-right font-medium text-gray-900">{formatCurrency(value)}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">{i.supplier || '-'}</td>
                          <td className="px-4 py-3 text-center">
                            {isOut ? (
                              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">Rupture</span>
                            ) : isLow ? (
                              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700">Stock bas</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">OK</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredIngredients.length === 0 && (
                  <div className="text-center py-8 text-gray-500">Aucun ingredient</div>
                )}
              </div>
            </div>
          )}

          {/* ==================== CAISSE STOCK ==================== */}
          {activeTab === 'cash' && (
            <div className="space-y-6">
              {/* Stats caisse */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard icon={ArrowUpCircle} label="Entrees" value={formatCurrency(stats.cashIn)} color="green" />
                <StatCard icon={ArrowDownCircle} label="Sorties" value={formatCurrency(stats.cashOut)} color="red" />
                <StatCard icon={Banknote} label="Solde" value={formatCurrency(stats.cashBalance)} color={stats.cashBalance >= 0 ? 'blue' : 'orange'} />
              </div>

              {/* Historique */}
              <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-4 border-b bg-gray-50">
                  <h3 className="font-semibold text-gray-900">Mouvements Caisse Stock</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Montant</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Solde</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Par</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Liaison</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {filteredCash.map(m => {
                        const isIn = CASH_IN_TYPES.includes(m.type);
                        return (
                          <tr key={m.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 text-sm text-gray-900">{formatDate(m.created_at)}</td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                                isIn ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                              }`}>
                                {isIn ? <ArrowUpCircle className="w-3 h-3" /> : <ArrowDownCircle className="w-3 h-3" />}
                                {m.type === 'deposit' ? 'Depot' : m.type === 'expense' ? 'Depense' : m.type === 'withdrawal' ? 'Retrait' : m.type}
                              </span>
                            </td>
                            <td className={`px-4 py-3 text-sm text-right font-medium ${isIn ? 'text-green-600' : 'text-red-600'}`}>
                              {isIn ? '+' : '-'}{formatCurrency(m.amount)}
                            </td>
                            <td className="px-4 py-3 text-sm text-right text-gray-700">{formatCurrency(m.balance)}</td>
                            <td className="px-4 py-3 text-sm text-gray-500">{m.description || '-'}</td>
                            <td className="px-4 py-3 text-sm text-gray-500">{m.created_by_name || '-'}</td>
                            <td className="px-4 py-3 text-sm text-gray-400">
                              {m.main_cash_movement_id ? (
                                <span className="text-blue-600">Caisse Admin</span>
                              ) : m.expense_id ? (
                                <span className="text-orange-600">Depense</span>
                              ) : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {filteredCash.length === 0 && (
                    <div className="text-center py-8 text-gray-500">Aucun mouvement pour cette periode</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
