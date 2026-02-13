import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import {
  stockAPI, expensesAPI, getCashMovements,
  getStockPurchases, getStockPurchaseById,
  getStockOutputs, getStockOutputById
} from '../api/restaurant';
import {
  Package, TrendingUp, TrendingDown, Banknote, AlertTriangle, Search,
  Plus, Edit2, Trash2, X, ChevronDown, ChevronUp,
  ArrowUpCircle, ArrowDownCircle, ShoppingCart, Truck, Eye,
  FileText, User, Calendar, CheckCircle, XCircle
} from 'lucide-react';

// Tabs pour la navigation
const TABS = [
  { key: 'overview', label: 'Apercu', icon: TrendingUp },
  { key: 'purchases', label: 'Achats', icon: ShoppingCart },
  { key: 'outputs', label: 'Sorties', icon: Truck },
  { key: 'inventory', label: 'Inventaire', icon: Package },
  { key: 'cash', label: 'Caisse', icon: Banknote },
  { key: 'expenses', label: 'Depenses', icon: TrendingDown },
];

// Filtres de periode
const PERIOD_FILTERS = [
  { key: 'today', label: "Aujourd'hui" },
  { key: 'week', label: '7 jours' },
  { key: 'month', label: '30 jours' },
  { key: 'year', label: '1 an' },
  { key: 'all', label: 'Tout' },
];

function StatCard({ icon: Icon, label, value, subtext, color = 'indigo' }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600',
    green: 'bg-green-50 text-green-600',
    blue: 'bg-blue-50 text-blue-600',
    orange: 'bg-orange-50 text-orange-600',
    red: 'bg-red-50 text-red-600',
    yellow: 'bg-yellow-50 text-yellow-600',
    purple: 'bg-purple-50 text-purple-600',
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
      </div>
    </div>
  );
}

function Modal({ isOpen, onClose, title, children, size = 'md' }) {
  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl'
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className={`relative bg-white rounded-lg shadow-xl w-full ${sizeClasses[size]} mx-4 max-h-[90vh] overflow-hidden`}>
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto max-h-[calc(90vh-120px)]">
          {children}
        </div>
      </div>
    </div>
  );
}

function IngredientForm({ item, onSubmit, onCancel }) {
  const [formData, setFormData] = useState({
    name: item?.name || '',
    unit: item?.unit || '',
    current_stock: item?.current_stock || 0,
    min_stock_level: item?.min_stock_level || 0,
    cost_per_unit: item?.cost_per_unit || 0,
    supplier: item?.supplier || '',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Unite</label>
        <input
          type="text"
          value={formData.unit}
          onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
          required
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500"
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Stock actuel</label>
          <input
            type="number"
            step="0.01"
            value={formData.current_stock}
            onChange={(e) => setFormData({ ...formData, current_stock: parseFloat(e.target.value) || 0 })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Seuil minimum</label>
          <input
            type="number"
            step="0.01"
            value={formData.min_stock_level}
            onChange={(e) => setFormData({ ...formData, min_stock_level: parseFloat(e.target.value) || 0 })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Cout par unite (GNF)</label>
        <input
          type="number"
          step="0.01"
          value={formData.cost_per_unit}
          onChange={(e) => setFormData({ ...formData, cost_per_unit: parseFloat(e.target.value) || 0 })}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Fournisseur</label>
        <input
          type="text"
          value={formData.supplier}
          onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500"
        />
      </div>
      <div className="flex gap-3 pt-4">
        <button type="button" onClick={onCancel} className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50">
          Annuler
        </button>
        <button type="submit" className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700">
          {item ? 'Modifier' : 'Ajouter'}
        </button>
      </div>
    </form>
  );
}

export default function Stock() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview');
  const [period, setPeriod] = useState('month');
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [expandedItem, setExpandedItem] = useState(null);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [selectedOutput, setSelectedOutput] = useState(null);

  // Queries
  const { data: ingredients = [], isLoading: loadingIngredients } = useQuery({
    queryKey: ['stock', selectedRestaurant],
    queryFn: () => stockAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: cashMovements = [], isLoading: loadingCash } = useQuery({
    queryKey: ['cash-movements', selectedRestaurant],
    queryFn: () => getCashMovements(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: expenses = [], isLoading: loadingExpenses } = useQuery({
    queryKey: ['expenses', selectedRestaurant],
    queryFn: () => expensesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: purchases = [], isLoading: loadingPurchases } = useQuery({
    queryKey: ['stock-purchases', selectedRestaurant],
    queryFn: () => getStockPurchases(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: outputs = [], isLoading: loadingOutputs } = useQuery({
    queryKey: ['stock-outputs', selectedRestaurant],
    queryFn: () => getStockOutputs(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  // Detail queries
  const { data: purchaseDetail } = useQuery({
    queryKey: ['stock-purchase-detail', selectedRestaurant, selectedPurchase],
    queryFn: () => getStockPurchaseById(selectedRestaurant, selectedPurchase),
    enabled: !!selectedRestaurant && !!selectedPurchase,
  });

  const { data: outputDetail } = useQuery({
    queryKey: ['stock-output-detail', selectedRestaurant, selectedOutput],
    queryFn: () => getStockOutputById(selectedRestaurant, selectedOutput),
    enabled: !!selectedRestaurant && !!selectedOutput,
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data) => stockAPI.create(selectedRestaurant, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['stock', selectedRestaurant]);
      setShowModal(false);
      setEditItem(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => stockAPI.update(selectedRestaurant, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['stock', selectedRestaurant]);
      setShowModal(false);
      setEditItem(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => stockAPI.remove(selectedRestaurant, id),
    onSuccess: () => queryClient.invalidateQueries(['stock', selectedRestaurant]),
  });

  // Filter by period
  const filterByPeriod = (items, dateField = 'created_at') => {
    if (period === 'all') return items;
    const now = Date.now();
    const periods = {
      today: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
      month: 30 * 24 * 60 * 60 * 1000,
      year: 365 * 24 * 60 * 60 * 1000,
    };
    const cutoff = now - periods[period];
    return items.filter(item => (item[dateField] || 0) >= cutoff);
  };

  // Computed stats
  const stats = useMemo(() => {
    const filteredCash = filterByPeriod(cashMovements);
    const filteredExpenses = filterByPeriod(expenses);
    const filteredPurchases = filterByPeriod(purchases);
    const filteredOutputs = filterByPeriod(outputs);

    const cashIn = filteredCash
      .filter(m => m.type === 'in' || m.type === 'open' || m.type === 'deposit')
      .reduce((s, m) => s + (m.amount || 0), 0);

    const cashOut = filteredCash
      .filter(m => m.type === 'out' || m.type === 'close' || m.type === 'withdrawal')
      .reduce((s, m) => s + (m.amount || 0), 0);

    const totalExpenses = filteredExpenses.reduce((s, e) => s + (e.amount || 0), 0);
    const totalPurchases = filteredPurchases.reduce((s, p) => s + (p.total_amount || 0), 0);
    const totalOutputsCost = filteredOutputs.reduce((s, o) => s + (o.total_cost || 0), 0);

    const lowStock = ingredients.filter(i => {
      const qty = i.current_stock ?? 0;
      const min = i.min_stock_level ?? 5;
      return qty > 0 && qty <= min;
    });

    const outOfStock = ingredients.filter(i => (i.current_stock ?? 0) <= 0);

    const stockValue = ingredients.reduce((s, i) => {
      return s + ((i.current_stock ?? 0) * (i.cost_per_unit ?? 0));
    }, 0);

    return {
      cashIn,
      cashOut,
      cashBalance: cashIn - cashOut,
      totalExpenses,
      expenseCount: filteredExpenses.length,
      totalPurchases,
      purchaseCount: filteredPurchases.length,
      totalOutputsCost,
      outputCount: filteredOutputs.length,
      ingredientCount: ingredients.length,
      lowStockCount: lowStock.length,
      outOfStockCount: outOfStock.length,
      stockValue,
      lowStockItems: lowStock,
      outOfStockItems: outOfStock,
    };
  }, [ingredients, cashMovements, expenses, purchases, outputs, period]);

  // Filtered ingredients for search
  const filteredIngredients = useMemo(() => {
    if (!searchQuery) return ingredients;
    const query = searchQuery.toLowerCase();
    return ingredients.filter(i =>
      i.name?.toLowerCase().includes(query) ||
      i.supplier?.toLowerCase().includes(query)
    );
  }, [ingredients, searchQuery]);

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleSubmit = (data) => {
    if (editItem) {
      updateMutation.mutate({ id: editItem.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleDelete = (id) => {
    if (confirm('Supprimer cet ingredient ?')) {
      deleteMutation.mutate(id);
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-700',
      paid: 'bg-green-100 text-green-700',
      partial: 'bg-orange-100 text-orange-700',
      cancelled: 'bg-red-100 text-red-700',
      validated: 'bg-green-100 text-green-700',
    };
    const labels = {
      pending: 'En attente',
      paid: 'Paye',
      partial: 'Partiel',
      cancelled: 'Annule',
      validated: 'Valide',
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-700'}`}>
        {labels[status] || status}
      </span>
    );
  };

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Selectionnez un restaurant</p>;
  }

  const isLoading = loadingIngredients || loadingCash || loadingExpenses || loadingPurchases || loadingOutputs;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Gestion des Stocks</h1>
          <p className="text-sm text-gray-500">Achats, sorties, inventaire et finances</p>
        </div>
        {activeTab === 'inventory' && (
          <button
            onClick={() => { setEditItem(null); setShowModal(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            <Plus className="w-5 h-5" />
            <span>Ajouter</span>
          </button>
        )}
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

      {/* Period Filter */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {PERIOD_FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setPeriod(f.key)}
            className={`px-3 py-1.5 text-sm rounded-full whitespace-nowrap transition-colors ${
              period === f.key
                ? 'bg-indigo-100 text-indigo-700 font-medium'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        </div>
      ) : (
        <>
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={ShoppingCart} label="Achats" value={formatCurrency(stats.totalPurchases)} subtext={`${stats.purchaseCount} achat(s)`} color="blue" />
                <StatCard icon={Truck} label="Sorties" value={formatCurrency(stats.totalOutputsCost)} subtext={`${stats.outputCount} sortie(s)`} color="orange" />
                <StatCard icon={Banknote} label="Solde caisse" value={formatCurrency(stats.cashBalance)} color={stats.cashBalance >= 0 ? 'green' : 'red'} />
                <StatCard icon={TrendingDown} label="Depenses" value={formatCurrency(stats.totalExpenses)} subtext={`${stats.expenseCount} depense(s)`} color="red" />
              </div>

              <div className="bg-white rounded-lg border border-gray-200 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Package className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-semibold text-gray-900">Etat du stock</h3>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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
                </div>
              </div>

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
                        {stats.outOfStockItems.slice(0, 5).map(item => (
                          <span key={item.id} className="px-2 py-1 bg-red-100 text-red-700 text-xs rounded-full">{item.name}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {stats.lowStockItems.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-yellow-700 mb-2">Stock bas ({stats.lowStockCount})</p>
                      <div className="flex flex-wrap gap-2">
                        {stats.lowStockItems.slice(0, 5).map(item => (
                          <span key={item.id} className="px-2 py-1 bg-yellow-100 text-yellow-700 text-xs rounded-full">{item.name}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Purchases Tab */}
          {activeTab === 'purchases' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <StatCard icon={ShoppingCart} label="Total achats" value={formatCurrency(stats.totalPurchases)} color="blue" />
                <StatCard icon={FileText} label="Nombre achats" value={stats.purchaseCount} color="indigo" />
                <StatCard icon={CheckCircle} label="Payes" value={filterByPeriod(purchases).filter(p => p.status === 'paid').length} color="green" />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Bons d'achat</h3>
                  <span className="text-sm text-gray-500">{filterByPeriod(purchases).length} achat(s)</span>
                </div>
                <div className="divide-y">
                  {filterByPeriod(purchases).length === 0 ? (
                    <div className="p-8 text-center text-gray-500">Aucun achat pour cette periode</div>
                  ) : (
                    filterByPeriod(purchases).map(purchase => (
                      <div key={purchase.id} className="p-4 flex items-center gap-3 hover:bg-gray-50 cursor-pointer" onClick={() => setSelectedPurchase(purchase.id)}>
                        <div className="w-10 h-10 rounded-full flex items-center justify-center bg-blue-50 text-blue-600">
                          <ShoppingCart className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-gray-900">{purchase.reference || `#${purchase.id.slice(0,8)}`}</p>
                            {getStatusBadge(purchase.status)}
                          </div>
                          <p className="text-sm text-gray-500">{purchase.supplier || 'Fournisseur inconnu'}</p>
                          <p className="text-xs text-gray-400">{formatDate(purchase.created_at)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-gray-900">{formatCurrency(purchase.total_amount)}</p>
                          <p className="text-xs text-gray-500">{purchase.items_count || '?'} article(s)</p>
                        </div>
                        <Eye className="w-5 h-5 text-gray-400" />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Outputs Tab */}
          {activeTab === 'outputs' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <StatCard icon={Truck} label="Cout sorties" value={formatCurrency(stats.totalOutputsCost)} color="orange" />
                <StatCard icon={FileText} label="Nombre sorties" value={stats.outputCount} color="indigo" />
                <StatCard icon={CheckCircle} label="Validees" value={filterByPeriod(outputs).filter(o => o.status === 'validated').length} color="green" />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Bons de sortie</h3>
                  <span className="text-sm text-gray-500">{filterByPeriod(outputs).length} sortie(s)</span>
                </div>
                <div className="divide-y">
                  {filterByPeriod(outputs).length === 0 ? (
                    <div className="p-8 text-center text-gray-500">Aucune sortie pour cette periode</div>
                  ) : (
                    filterByPeriod(outputs).map(output => (
                      <div key={output.id} className="p-4 flex items-center gap-3 hover:bg-gray-50 cursor-pointer" onClick={() => setSelectedOutput(output.id)}>
                        <div className="w-10 h-10 rounded-full flex items-center justify-center bg-orange-50 text-orange-600">
                          <Truck className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-gray-900">{output.reference || `#${output.id.slice(0,8)}`}</p>
                            {getStatusBadge(output.status)}
                          </div>
                          <p className="text-sm text-gray-500">{output.destination || 'Cuisine'} - {output.recipient_name || '-'}</p>
                          <p className="text-xs text-gray-400">{formatDate(output.created_at)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-gray-900">{formatCurrency(output.total_cost)}</p>
                          <p className="text-xs text-gray-500">{output.items_count || '?'} article(s)</p>
                        </div>
                        <Eye className="w-5 h-5 text-gray-400" />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Inventory Tab */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher un ingredient..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200 divide-y">
                {filteredIngredients.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">{searchQuery ? 'Aucun ingredient trouve' : 'Aucun ingredient'}</div>
                ) : (
                  filteredIngredients.map(item => {
                    const isLow = item.current_stock > 0 && item.current_stock <= (item.min_stock_level || 5);
                    const isOut = item.current_stock <= 0;
                    const isExpanded = expandedItem === item.id;

                    return (
                      <div key={item.id} className="p-4">
                        <div className="flex items-center gap-3 cursor-pointer" onClick={() => setExpandedItem(isExpanded ? null : item.id)}>
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isOut ? 'bg-red-50 text-red-600' : isLow ? 'bg-yellow-50 text-yellow-600' : 'bg-green-50 text-green-600'}`}>
                            <Package className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-gray-900 truncate">{item.name}</p>
                              {isOut && <span className="px-1.5 py-0.5 text-xs bg-red-100 text-red-700 rounded">Rupture</span>}
                              {isLow && !isOut && <span className="px-1.5 py-0.5 text-xs bg-yellow-100 text-yellow-700 rounded">Bas</span>}
                            </div>
                            <p className="text-sm text-gray-500">{item.current_stock ?? 0} {item.unit}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-medium text-gray-900">{formatCurrency(item.cost_per_unit)}</p>
                          </div>
                          {isExpanded ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
                        </div>
                        {isExpanded && (
                          <div className="mt-4 pt-4 border-t border-gray-100">
                            <div className="grid grid-cols-2 gap-4 mb-4">
                              <div><p className="text-xs text-gray-500">Fournisseur</p><p className="text-sm font-medium">{item.supplier || '-'}</p></div>
                              <div><p className="text-xs text-gray-500">Valeur</p><p className="text-sm font-medium">{formatCurrency((item.current_stock || 0) * (item.cost_per_unit || 0))}</p></div>
                            </div>
                            <div className="flex gap-2">
                              <button onClick={(e) => { e.stopPropagation(); setEditItem(item); setShowModal(true); }} className="flex items-center gap-1 px-3 py-1.5 text-sm bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100">
                                <Edit2 className="w-4 h-4" /> Modifier
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleDelete(item.id); }} className="flex items-center gap-1 px-3 py-1.5 text-sm bg-red-50 text-red-600 rounded-lg hover:bg-red-100">
                                <Trash2 className="w-4 h-4" /> Supprimer
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Cash Tab */}
          {activeTab === 'cash' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-green-50 rounded-lg p-4 text-center">
                  <ArrowUpCircle className="w-6 h-6 text-green-600 mx-auto mb-1" />
                  <p className="text-sm text-gray-600">Entrees</p>
                  <p className="text-lg font-bold text-green-600">{formatCurrency(stats.cashIn)}</p>
                </div>
                <div className="bg-red-50 rounded-lg p-4 text-center">
                  <ArrowDownCircle className="w-6 h-6 text-red-600 mx-auto mb-1" />
                  <p className="text-sm text-gray-600">Sorties</p>
                  <p className="text-lg font-bold text-red-600">{formatCurrency(stats.cashOut)}</p>
                </div>
                <div className={`rounded-lg p-4 text-center ${stats.cashBalance >= 0 ? 'bg-blue-50' : 'bg-orange-50'}`}>
                  <Banknote className={`w-6 h-6 mx-auto mb-1 ${stats.cashBalance >= 0 ? 'text-blue-600' : 'text-orange-600'}`} />
                  <p className="text-sm text-gray-600">Solde</p>
                  <p className={`text-lg font-bold ${stats.cashBalance >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>{formatCurrency(stats.cashBalance)}</p>
                </div>
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Mouvements de caisse</h3>
                  <span className="text-sm text-gray-500">{filterByPeriod(cashMovements).length} mouvement(s)</span>
                </div>
                <div className="divide-y max-h-96 overflow-y-auto">
                  {filterByPeriod(cashMovements).length === 0 ? (
                    <div className="p-8 text-center text-gray-500">Aucun mouvement</div>
                  ) : (
                    filterByPeriod(cashMovements).slice(0, 50).map(m => {
                      const isIn = m.type === 'in' || m.type === 'open' || m.type === 'deposit';
                      return (
                        <div key={m.id} className="p-4 flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isIn ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                            {isIn ? <ArrowUpCircle className="w-5 h-5" /> : <ArrowDownCircle className="w-5 h-5" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900 capitalize">{m.type === 'open' ? 'Ouverture' : m.type === 'close' ? 'Fermeture' : m.type}</p>
                            <p className="text-xs text-gray-400">{formatDate(m.created_at)}</p>
                          </div>
                          <p className={`font-bold ${isIn ? 'text-green-600' : 'text-red-600'}`}>{isIn ? '+' : '-'}{formatCurrency(m.amount)}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Expenses Tab */}
          {activeTab === 'expenses' && (
            <div className="space-y-4">
              <div className="bg-white rounded-lg border border-gray-200 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-gray-900">Resume</h3>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${stats.totalExpenses > 0 ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
                    {formatCurrency(stats.totalExpenses)}
                  </span>
                </div>
                <p className="text-sm text-gray-500">{stats.expenseCount} depense(s)</p>
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b"><h3 className="font-semibold text-gray-900">Liste des depenses</h3></div>
                <div className="divide-y max-h-96 overflow-y-auto">
                  {filterByPeriod(expenses).length === 0 ? (
                    <div className="p-8 text-center text-gray-500">Aucune depense</div>
                  ) : (
                    filterByPeriod(expenses).map(e => (
                      <div key={e.id} className="p-4 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center bg-orange-50 text-orange-600">
                          <TrendingDown className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-900">{e.description || 'Depense'}</p>
                          <p className="text-xs text-gray-400">{formatDate(e.created_at)}</p>
                        </div>
                        <p className="font-bold text-red-600">{formatCurrency(e.amount)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Ingredient Form Modal */}
      <Modal isOpen={showModal} onClose={() => { setShowModal(false); setEditItem(null); }} title={editItem ? 'Modifier ingredient' : 'Nouvel ingredient'}>
        <IngredientForm item={editItem} onSubmit={handleSubmit} onCancel={() => { setShowModal(false); setEditItem(null); }} />
      </Modal>

      {/* Purchase Detail Modal */}
      <Modal isOpen={!!selectedPurchase} onClose={() => setSelectedPurchase(null)} title="Detail de l'achat" size="lg">
        {purchaseDetail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-xs text-gray-500">Reference</p><p className="font-medium">{purchaseDetail.reference || '-'}</p></div>
              <div><p className="text-xs text-gray-500">Statut</p>{getStatusBadge(purchaseDetail.status)}</div>
              <div><p className="text-xs text-gray-500">Fournisseur</p><p className="font-medium">{purchaseDetail.supplier || '-'}</p></div>
              <div><p className="text-xs text-gray-500">Date</p><p className="font-medium">{formatDate(purchaseDetail.created_at)}</p></div>
              <div><p className="text-xs text-gray-500">Total</p><p className="font-bold text-lg">{formatCurrency(purchaseDetail.total_amount)}</p></div>
              <div><p className="text-xs text-gray-500">Paye</p><p className="font-medium">{formatCurrency(purchaseDetail.paid_amount)}</p></div>
            </div>
            {purchaseDetail.notes && <div><p className="text-xs text-gray-500">Notes</p><p className="text-sm">{purchaseDetail.notes}</p></div>}
            <div className="border-t pt-4">
              <h4 className="font-semibold mb-3">Articles ({purchaseDetail.items?.length || 0})</h4>
              <div className="space-y-2">
                {(purchaseDetail.items || []).map(item => (
                  <div key={item.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="font-medium">{item.ingredient_name}</p>
                      <p className="text-sm text-gray-500">{item.quantity} {item.unit} x {formatCurrency(item.unit_price)}</p>
                    </div>
                    <p className="font-bold">{formatCurrency(item.total_price)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" /></div>
        )}
      </Modal>

      {/* Output Detail Modal */}
      <Modal isOpen={!!selectedOutput} onClose={() => setSelectedOutput(null)} title="Detail de la sortie" size="lg">
        {outputDetail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-xs text-gray-500">Reference</p><p className="font-medium">{outputDetail.reference || '-'}</p></div>
              <div><p className="text-xs text-gray-500">Statut</p>{getStatusBadge(outputDetail.status)}</div>
              <div><p className="text-xs text-gray-500">Destination</p><p className="font-medium">{outputDetail.destination || 'Cuisine'}</p></div>
              <div><p className="text-xs text-gray-500">Destinataire</p><p className="font-medium">{outputDetail.recipient_name || '-'}</p></div>
              <div><p className="text-xs text-gray-500">Date</p><p className="font-medium">{formatDate(outputDetail.created_at)}</p></div>
              <div><p className="text-xs text-gray-500">Cout total</p><p className="font-bold text-lg">{formatCurrency(outputDetail.total_cost)}</p></div>
            </div>
            {outputDetail.reason && <div><p className="text-xs text-gray-500">Raison</p><p className="text-sm">{outputDetail.reason}</p></div>}
            {outputDetail.notes && <div><p className="text-xs text-gray-500">Notes</p><p className="text-sm">{outputDetail.notes}</p></div>}
            <div className="border-t pt-4">
              <h4 className="font-semibold mb-3">Articles ({outputDetail.items?.length || 0})</h4>
              <div className="space-y-2">
                {(outputDetail.items || []).map(item => (
                  <div key={item.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="font-medium">{item.ingredient_name}</p>
                      <p className="text-sm text-gray-500">{item.quantity} {item.unit}</p>
                    </div>
                    <p className="font-bold">{formatCurrency(item.total_cost)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" /></div>
        )}
      </Modal>
    </div>
  );
}
