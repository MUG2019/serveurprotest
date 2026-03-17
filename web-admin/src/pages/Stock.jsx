import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import {
  stockAPI, expensesAPI, getCashMovements,
  getStockPurchases, getStockPurchaseById,
  getStockOutputs, getStockOutputById,
  getStockMovements,
  suppliersAPI
} from '../api/restaurant';
import {
  Package, TrendingUp, TrendingDown, Banknote, AlertTriangle, Search,
  Plus, Edit2, Trash2, ChevronDown, ChevronUp, Activity,
  ArrowUpCircle, ArrowDownCircle, ShoppingCart, Truck, Eye,
  FileText, User, Calendar, CheckCircle, XCircle, Users, Phone, MapPin, Mail
} from 'lucide-react';
import toast from 'react-hot-toast';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';

// Composants reutilisables
import Modal from '../components/Modal';
import StatCard from '../components/StatCard';
import { SupplierForm, IngredientForm } from '../components/forms';

// Tabs pour la navigation
const TABS = [
  { key: 'overview', label: 'Apercu', icon: TrendingUp },
  { key: 'purchases', label: 'Achats', icon: ShoppingCart },
  { key: 'outputs', label: 'Sorties', icon: Truck },
  { key: 'movements', label: 'Mouvements', icon: Activity },
  { key: 'inventory', label: 'Inventaire', icon: Package },
  { key: 'suppliers', label: 'Fournisseurs', icon: Users },
  { key: 'cash', label: 'Caisse', icon: Banknote },
  { key: 'expenses', label: 'Depenses', icon: TrendingDown },
];

function Pagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  const pages = [];
  const showEllipsisStart = currentPage > 3;
  const showEllipsisEnd = currentPage < totalPages - 2;

  if (showEllipsisStart) {
    pages.push(1);
    if (currentPage > 4) pages.push('...');
  }

  for (let i = Math.max(1, currentPage - 1); i <= Math.min(totalPages, currentPage + 1); i++) {
    if (!pages.includes(i)) pages.push(i);
  }

  if (showEllipsisEnd) {
    if (currentPage < totalPages - 3) pages.push('...');
    if (!pages.includes(totalPages)) pages.push(totalPages);
  }

  return (
    <div className="flex items-center justify-center gap-1 mt-4">
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="px-3 py-1 rounded border border-gray-300 text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
      >
        Prec.
      </button>
      {pages.map((page, idx) => (
        page === '...' ? (
          <span key={`ellipsis-${idx}`} className="px-2 text-gray-400">...</span>
        ) : (
          <button
            key={page}
            onClick={() => onPageChange(page)}
            className={`px-3 py-1 rounded text-sm ${
              currentPage === page
                ? 'bg-indigo-600 text-white'
                : 'border border-gray-300 hover:bg-gray-50'
            }`}
          >
            {page}
          </button>
        )
      ))}
      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="px-3 py-1 rounded border border-gray-300 text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
      >
        Suiv.
      </button>
    </div>
  );
}

function SortButton({ active, direction, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 text-xs font-medium uppercase ${active ? 'text-indigo-600' : 'text-gray-500'} hover:text-indigo-600`}
    >
      {children}
      {active && (direction === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
    </button>
  );
}

export default function Stock() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview');
  const [dateFilter, setDateFilter] = useState({ filter: 'month' });
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [expandedItem, setExpandedItem] = useState(null);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [selectedOutput, setSelectedOutput] = useState(null);
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [selectedCashMovement, setSelectedCashMovement] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: 'created_at', direction: 'desc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [errorMessage, setErrorMessage] = useState(null);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editSupplier, setEditSupplier] = useState(null);
  const ITEMS_PER_PAGE = 20;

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

  const { data: suppliers = [], isLoading: loadingSuppliers } = useQuery({
    queryKey: ['suppliers', selectedRestaurant],
    queryFn: () => suppliersAPI.getAll(selectedRestaurant).catch(() => []),
    enabled: !!selectedRestaurant,
  });

  const { data: stockMovements = [] } = useQuery({
    queryKey: ['stock-movements', selectedRestaurant],
    queryFn: () => getStockMovements(selectedRestaurant).catch(() => []),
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

  // Mutations with error handling
  const createMutation = useMutation({
    mutationFn: (data) => stockAPI.create(selectedRestaurant, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['stock', selectedRestaurant]);
      setShowModal(false);
      setEditItem(null);
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error?.response?.data?.message || error?.message || 'Erreur lors de la creation');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => stockAPI.update(selectedRestaurant, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['stock', selectedRestaurant]);
      setShowModal(false);
      setEditItem(null);
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error?.response?.data?.message || error?.message || 'Erreur lors de la modification');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => stockAPI.remove(selectedRestaurant, id),
    onSuccess: () => {
      queryClient.invalidateQueries(['stock', selectedRestaurant]);
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error?.response?.data?.message || error?.message || 'Erreur lors de la suppression');
    },
  });

  // Supplier mutations
  const createSupplierMutation = useMutation({
    mutationFn: (data) => suppliersAPI.create(selectedRestaurant, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['suppliers', selectedRestaurant]);
      setShowSupplierModal(false);
      setEditSupplier(null);
      toast.success('Fournisseur ajoute');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la creation');
    },
  });

  const updateSupplierMutation = useMutation({
    mutationFn: ({ id, data }) => suppliersAPI.update(selectedRestaurant, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['suppliers', selectedRestaurant]);
      setShowSupplierModal(false);
      setEditSupplier(null);
      toast.success('Fournisseur modifie');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la modification');
    },
  });

  const deleteSupplierMutation = useMutation({
    mutationFn: (id) => suppliersAPI.remove(selectedRestaurant, id),
    onSuccess: () => {
      queryClient.invalidateQueries(['suppliers', selectedRestaurant]);
      toast.success('Fournisseur supprime');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la suppression');
    },
  });

  // Helper to parse timestamp (handles both string and number)
  const parseTimestamp = (value) => {
    if (!value) return 0;
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      // Try parsing as ISO string or timestamp string
      const parsed = Date.parse(value);
      return isNaN(parsed) ? parseInt(value, 10) || 0 : parsed;
    }
    return 0;
  };

  // Filter by period with proper timestamp handling
  // Get date range from filter
  const dateRange = useMemo(() =>
    getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd),
    [dateFilter]
  );

  // Filter by date range
  const filterByPeriod = (items, dateField = 'created_at') => {
    if (!Array.isArray(items)) return [];
    return items.filter(item => {
      const ts = parseTimestamp(item[dateField]);
      return ts >= dateRange.start && ts <= dateRange.end;
    });
  };

  // Memoized filtered data to avoid redundant calculations
  const filteredPurchases = useMemo(() => filterByPeriod(purchases), [purchases, dateRange]);
  const filteredOutputs = useMemo(() => filterByPeriod(outputs), [outputs, dateRange]);
  const filteredCashMovements = useMemo(() => filterByPeriod(cashMovements), [cashMovements, dateRange]);
  const filteredExpenses = useMemo(() => filterByPeriod(expenses), [expenses, dateRange]);

  // Cash movement type constants for consistency
  const CASH_IN_TYPES = ['in', 'open', 'deposit', 'opening', 'income', 'revenue'];
  const CASH_OUT_TYPES = ['out', 'close', 'withdrawal', 'expense', 'payment'];

  // Safe number parser to avoid NaN
  const safeNumber = (value) => {
    const num = parseFloat(value);
    return isNaN(num) ? 0 : num;
  };

  // Computed stats using memoized filtered data
  const stats = useMemo(() => {
    const cashIn = filteredCashMovements
      .filter(m => CASH_IN_TYPES.includes(m.type))
      .reduce((s, m) => s + safeNumber(m.amount), 0);

    const cashOut = filteredCashMovements
      .filter(m => CASH_OUT_TYPES.includes(m.type))
      .reduce((s, m) => s + safeNumber(m.amount), 0);

    const totalExpenses = filteredExpenses.reduce((s, e) => s + safeNumber(e.amount), 0);
    const totalPurchases = filteredPurchases.reduce((s, p) => s + safeNumber(p.total_amount), 0);
    const totalOutputsCost = filteredOutputs.reduce((s, o) => s + safeNumber(o.total_cost), 0);

    const lowStock = ingredients.filter(i => {
      const qty = safeNumber(i.current_stock);
      const min = safeNumber(i.min_stock_level) || 5;
      return qty > 0 && qty <= min;
    });

    const outOfStock = ingredients.filter(i => safeNumber(i.current_stock) <= 0);

    const stockValue = ingredients.reduce((s, i) => {
      return s + (safeNumber(i.current_stock) * safeNumber(i.cost_per_unit));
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
  }, [ingredients, filteredCashMovements, filteredExpenses, filteredPurchases, filteredOutputs]);

  // Filtered data for search - works across all tabs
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

  // Memoized search-filtered data
  const filteredIngredients = useMemo(() =>
    searchFilter(ingredients, ['name', 'supplier', 'unit']),
    [ingredients, searchQuery]
  );

  const searchedPurchases = useMemo(() =>
    searchFilter(filteredPurchases, ['reference', 'supplier', 'supplier_name', 'notes']),
    [filteredPurchases, searchQuery]
  );

  const searchedOutputs = useMemo(() =>
    searchFilter(filteredOutputs, ['reference', 'destination', 'recipient_name', 'reason', 'notes']),
    [filteredOutputs, searchQuery]
  );

  const searchedCashMovements = useMemo(() =>
    searchFilter(filteredCashMovements, ['type', 'description', 'notes']),
    [filteredCashMovements, searchQuery]
  );

  const searchedExpenses = useMemo(() =>
    searchFilter(filteredExpenses, ['description', 'category', 'notes']),
    [filteredExpenses, searchQuery]
  );

  const filteredSuppliers = useMemo(() =>
    searchFilter(suppliers, ['name', 'contact_name', 'phone', 'email', 'address']),
    [suppliers, searchQuery]
  );

  // Sorting function
  const sortItems = (items, key, direction) => {
    return [...items].sort((a, b) => {
      let aVal = a[key];
      let bVal = b[key];

      // Handle timestamps
      if (key === 'created_at' || key === 'updated_at') {
        aVal = parseTimestamp(aVal);
        bVal = parseTimestamp(bVal);
      }
      // Handle numbers
      else if (typeof aVal === 'number' || typeof bVal === 'number') {
        aVal = safeNumber(aVal);
        bVal = safeNumber(bVal);
      }
      // Handle strings
      else {
        aVal = String(aVal || '').toLowerCase();
        bVal = String(bVal || '').toLowerCase();
      }

      if (aVal < bVal) return direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return direction === 'asc' ? 1 : -1;
      return 0;
    });
  };

  // Sorted and paginated purchases
  const sortedPurchases = useMemo(() =>
    sortItems(searchedPurchases, sortConfig.key, sortConfig.direction),
    [searchedPurchases, sortConfig]
  );
  const paginatedPurchases = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return sortedPurchases.slice(start, start + ITEMS_PER_PAGE);
  }, [sortedPurchases, currentPage]);
  const totalPurchasePages = Math.ceil(sortedPurchases.length / ITEMS_PER_PAGE);

  // Sorted and paginated outputs
  const sortedOutputs = useMemo(() =>
    sortItems(searchedOutputs, sortConfig.key, sortConfig.direction),
    [searchedOutputs, sortConfig]
  );
  const paginatedOutputs = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return sortedOutputs.slice(start, start + ITEMS_PER_PAGE);
  }, [sortedOutputs, currentPage]);
  const totalOutputPages = Math.ceil(sortedOutputs.length / ITEMS_PER_PAGE);

  // Toggle sort
  const toggleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc'
    }));
    setCurrentPage(1);
  };

  // Reset page when search or date filter changes
  useMemo(() => {
    setCurrentPage(1);
  }, [searchQuery, dateFilter]);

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

  const handleSupplierSubmit = (data) => {
    if (editSupplier) {
      updateSupplierMutation.mutate({ id: editSupplier.id, data });
    } else {
      createSupplierMutation.mutate(data);
    }
  };

  const handleDeleteSupplier = (id) => {
    if (confirm('Supprimer ce fournisseur ?')) {
      deleteSupplierMutation.mutate(id);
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

  const isLoading = loadingIngredients || loadingCash || loadingExpenses || loadingPurchases || loadingOutputs || loadingSuppliers;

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
            onClick={() => { setEditItem(null); setShowModal(true); setErrorMessage(null); }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            <Plus className="w-5 h-5" />
            <span>Ajouter</span>
          </button>
        )}
        {activeTab === 'suppliers' && (
          <button
            onClick={() => { setEditSupplier(null); setShowSupplierModal(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            <Plus className="w-5 h-5" />
            <span>Fournisseur</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {TABS.map(tab => (
          <button
            key={tab.key}
            onClick={() => { setActiveTab(tab.key); setSearchQuery(''); setCurrentPage(1); }}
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
      <DateRangePicker
        value={dateFilter}
        onChange={setDateFilter}
        showCustom={true}
      />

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
                <StatCard icon={CheckCircle} label="Payes" value={filteredPurchases.filter(p => p.status === 'paid').length} color="green" />
              </div>

              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher un achat (reference, fournisseur...)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <h3 className="font-semibold text-gray-900">Bons d'achat</h3>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span>Trier par:</span>
                      <SortButton active={sortConfig.key === 'created_at'} direction={sortConfig.direction} onClick={() => toggleSort('created_at')}>Date</SortButton>
                      <SortButton active={sortConfig.key === 'total_amount'} direction={sortConfig.direction} onClick={() => toggleSort('total_amount')}>Montant</SortButton>
                    </div>
                  </div>
                  <span className="text-sm text-gray-500">{searchedPurchases.length} achat(s)</span>
                </div>
                <div className="divide-y">
                  {paginatedPurchases.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">{searchQuery ? 'Aucun achat trouve' : 'Aucun achat pour cette periode'}</div>
                  ) : (
                    paginatedPurchases.map(purchase => (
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
                <Pagination currentPage={currentPage} totalPages={totalPurchasePages} onPageChange={setCurrentPage} />
              </div>
            </div>
          )}

          {/* Outputs Tab */}
          {activeTab === 'outputs' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <StatCard icon={Truck} label="Cout sorties" value={formatCurrency(stats.totalOutputsCost)} color="orange" />
                <StatCard icon={FileText} label="Nombre sorties" value={stats.outputCount} color="indigo" />
                <StatCard icon={CheckCircle} label="Validees" value={filteredOutputs.filter(o => o.status === 'validated').length} color="green" />
              </div>

              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher une sortie (reference, destination...)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <h3 className="font-semibold text-gray-900">Bons de sortie</h3>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span>Trier par:</span>
                      <SortButton active={sortConfig.key === 'created_at'} direction={sortConfig.direction} onClick={() => toggleSort('created_at')}>Date</SortButton>
                      <SortButton active={sortConfig.key === 'total_cost'} direction={sortConfig.direction} onClick={() => toggleSort('total_cost')}>Cout</SortButton>
                    </div>
                  </div>
                  <span className="text-sm text-gray-500">{searchedOutputs.length} sortie(s)</span>
                </div>
                <div className="divide-y">
                  {paginatedOutputs.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">{searchQuery ? 'Aucune sortie trouvee' : 'Aucune sortie pour cette periode'}</div>
                  ) : (
                    paginatedOutputs.map(output => (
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
                <Pagination currentPage={currentPage} totalPages={totalOutputPages} onPageChange={setCurrentPage} />
              </div>
            </div>
          )}

          {/* Movements Tab - Stock Movements */}
          {activeTab === 'movements' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={Activity} label="Total mouvements" value={stockMovements.length} color="indigo" />
                <StatCard icon={ArrowUpCircle} label="Entrees" value={stockMovements.filter(m => m.type === 'purchase' || m.type === 'adjustment_in').length} color="green" />
                <StatCard icon={ArrowDownCircle} label="Sorties" value={stockMovements.filter(m => m.type === 'output' || m.type === 'adjustment_out').length} color="orange" />
                <StatCard icon={Trash2} label="Pertes" value={stockMovements.filter(m => m.type === 'waste').length} color="red" />
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher un mouvement (ingredient, reference...)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Historique des mouvements</h3>
                  <span className="text-sm text-gray-500">{stockMovements.length} mouvement(s)</span>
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
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Avant</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Apres</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Par</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {stockMovements
                        .filter(m => {
                          if (!searchQuery) return true;
                          const q = searchQuery.toLowerCase();
                          return (m.ingredient_name || '').toLowerCase().includes(q) ||
                                 (m.reference || '').toLowerCase().includes(q) ||
                                 (m.created_by_name || '').toLowerCase().includes(q);
                        })
                        .slice(0, 100)
                        .map((m, idx) => {
                          const isPositive = m.type === 'purchase' || m.type === 'adjustment_in';
                          const typeLabels = {
                            purchase: 'Achat',
                            output: 'Sortie',
                            waste: 'Perte',
                            adjustment_in: 'Ajust. +',
                            adjustment_out: 'Ajust. -',
                            inventory: 'Inventaire',
                          };
                          const typeColors = {
                            purchase: 'bg-green-100 text-green-700',
                            output: 'bg-orange-100 text-orange-700',
                            waste: 'bg-red-100 text-red-700',
                            adjustment_in: 'bg-blue-100 text-blue-700',
                            adjustment_out: 'bg-purple-100 text-purple-700',
                            inventory: 'bg-indigo-100 text-indigo-700',
                          };
                          return (
                            <tr key={m.id || idx} className="hover:bg-gray-50">
                              <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">{formatDate(m.created_at)}</td>
                              <td className="px-4 py-3">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${typeColors[m.type] || 'bg-gray-100 text-gray-700'}`}>
                                  {isPositive ? <ArrowUpCircle className="w-3 h-3" /> : <ArrowDownCircle className="w-3 h-3" />}
                                  {typeLabels[m.type] || m.type}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">{m.ingredient_name || '-'}</td>
                              <td className={`px-4 py-3 text-sm text-right font-bold ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                                {isPositive ? '+' : '-'}{m.quantity}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-500">{m.unit || '-'}</td>
                              <td className="px-4 py-3 text-sm text-right text-gray-500">{m.stock_before ?? '-'}</td>
                              <td className="px-4 py-3 text-sm text-right text-gray-700 font-medium">{m.stock_after ?? '-'}</td>
                              <td className="px-4 py-3 text-sm text-gray-500">{m.created_by_name || '-'}</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                  {stockMovements.length === 0 && (
                    <div className="text-center py-8 text-gray-500">Aucun mouvement enregistre</div>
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
                    const stock = safeNumber(item.current_stock);
                    const minLevel = safeNumber(item.min_stock_level) || 5;
                    const isLow = stock > 0 && stock <= minLevel;
                    const isOut = stock <= 0;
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
                            <p className="text-sm text-gray-500">{stock} {item.unit}</p>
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
                              <div><p className="text-xs text-gray-500">Valeur</p><p className="text-sm font-medium">{formatCurrency(stock * safeNumber(item.cost_per_unit))}</p></div>
                            </div>
                            <div className="flex gap-2 flex-wrap">
                              <button onClick={(e) => { e.stopPropagation(); setSelectedIngredient(item); }} className="flex items-center gap-1 px-3 py-1.5 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100">
                                <Eye className="w-4 h-4" /> Historique
                              </button>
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

          {/* Suppliers Tab */}
          {activeTab === 'suppliers' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <StatCard icon={Users} label="Total fournisseurs" value={suppliers.length} color="indigo" />
                <StatCard
                  icon={CheckCircle}
                  label="Actifs"
                  value={suppliers.filter(s => s.is_active !== false).length}
                  color="green"
                />
                <StatCard
                  icon={ShoppingCart}
                  label="Avec achats"
                  value={suppliers.filter(s => s.total_purchases > 0).length}
                  color="blue"
                />
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher un fournisseur..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Liste des fournisseurs</h3>
                  <span className="text-sm text-gray-500">{filteredSuppliers.length} fournisseur(s)</span>
                </div>
                <div className="divide-y">
                  {filteredSuppliers.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">
                      {searchQuery ? 'Aucun fournisseur trouve' : 'Aucun fournisseur enregistre'}
                    </div>
                  ) : (
                    filteredSuppliers.map(supplier => (
                      <div key={supplier.id} className="p-4 hover:bg-gray-50">
                        <div className="flex items-start gap-4">
                          <div className="w-12 h-12 rounded-full flex items-center justify-center bg-indigo-50 text-indigo-600">
                            <Users className="w-6 h-6" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-gray-900">{supplier.name}</p>
                              {supplier.is_active !== false ? (
                                <span className="px-2 py-0.5 text-xs rounded-full bg-green-100 text-green-700">Actif</span>
                              ) : (
                                <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-500">Inactif</span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-4 mt-2 text-sm text-gray-500">
                              {supplier.contact_name && (
                                <span className="flex items-center gap-1">
                                  <User className="w-3.5 h-3.5" /> {supplier.contact_name}
                                </span>
                              )}
                              {supplier.phone && (
                                <span className="flex items-center gap-1">
                                  <Phone className="w-3.5 h-3.5" /> {supplier.phone}
                                </span>
                              )}
                              {supplier.email && (
                                <span className="flex items-center gap-1">
                                  <Mail className="w-3.5 h-3.5" /> {supplier.email}
                                </span>
                              )}
                            </div>
                            {supplier.address && (
                              <p className="flex items-center gap-1 mt-1 text-sm text-gray-400">
                                <MapPin className="w-3.5 h-3.5" /> {supplier.address}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => { setEditSupplier(supplier); setShowSupplierModal(true); }}
                              className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteSupplier(supplier.id)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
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

              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher un mouvement..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Mouvements de caisse</h3>
                  <span className="text-sm text-gray-500">{searchedCashMovements.length} mouvement(s)</span>
                </div>
                <div className="divide-y max-h-96 overflow-y-auto">
                  {searchedCashMovements.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">{searchQuery ? 'Aucun mouvement trouve' : 'Aucun mouvement'}</div>
                  ) : (
                    searchedCashMovements.slice(0, 50).map(m => {
                      const isIn = CASH_IN_TYPES.includes(m.type);
                      const typeLabels = {
                        'open': 'Ouverture',
                        'opening': 'Ouverture',
                        'close': 'Fermeture',
                        'closing': 'Fermeture',
                        'in': 'Entree',
                        'out': 'Sortie',
                        'deposit': 'Depot',
                        'withdrawal': 'Retrait',
                        'expense': 'Depense',
                        'income': 'Revenu',
                        'revenue': 'Revenu',
                        'payment': 'Paiement',
                      };
                      return (
                        <div key={m.id} className="p-4 flex items-center gap-3 hover:bg-gray-50 cursor-pointer" onClick={() => setSelectedCashMovement(m)}>
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isIn ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                            {isIn ? <ArrowUpCircle className="w-5 h-5" /> : <ArrowDownCircle className="w-5 h-5" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900">{typeLabels[m.type] || m.type}</p>
                            {m.description && <p className="text-sm text-gray-500 truncate">{m.description}</p>}
                            <p className="text-xs text-gray-400">{formatDate(m.created_at)}</p>
                          </div>
                          <p className={`font-bold ${isIn ? 'text-green-600' : 'text-red-600'}`}>{isIn ? '+' : '-'}{formatCurrency(m.amount)}</p>
                          <Eye className="w-4 h-4 text-gray-400" />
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

              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher une depense..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-4 border-b"><h3 className="font-semibold text-gray-900">Liste des depenses</h3></div>
                <div className="divide-y max-h-96 overflow-y-auto">
                  {searchedExpenses.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">{searchQuery ? 'Aucune depense trouvee' : 'Aucune depense'}</div>
                  ) : (
                    searchedExpenses.map(e => (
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
      <Modal isOpen={showModal} onClose={() => { setShowModal(false); setEditItem(null); setErrorMessage(null); }} title={editItem ? 'Modifier ingredient' : 'Nouvel ingredient'}>
        {errorMessage && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
            <button onClick={() => setErrorMessage(null)} className="ml-auto p-1 hover:bg-red-100 rounded">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <IngredientForm
          item={editItem}
          onSubmit={handleSubmit}
          onCancel={() => { setShowModal(false); setEditItem(null); setErrorMessage(null); }}
          isLoading={createMutation.isPending || updateMutation.isPending}
        />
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

      {/* Supplier Form Modal */}
      <Modal
        isOpen={showSupplierModal}
        onClose={() => { setShowSupplierModal(false); setEditSupplier(null); }}
        title={editSupplier ? 'Modifier fournisseur' : 'Nouveau fournisseur'}
      >
        <SupplierForm
          item={editSupplier}
          onSubmit={handleSupplierSubmit}
          onCancel={() => { setShowSupplierModal(false); setEditSupplier(null); }}
          isLoading={createSupplierMutation.isPending || updateSupplierMutation.isPending}
        />
      </Modal>

      {/* Ingredient Detail Modal with Movement History */}
      <Modal
        isOpen={!!selectedIngredient}
        onClose={() => setSelectedIngredient(null)}
        title="Detail de l'ingredient"
        size="lg"
      >
        {selectedIngredient && (
          <IngredientDetailContent
            ingredient={selectedIngredient}
            movements={stockMovements}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
            safeNumber={safeNumber}
          />
        )}
      </Modal>

      {/* Cash Movement Detail Modal */}
      <Modal
        isOpen={!!selectedCashMovement}
        onClose={() => setSelectedCashMovement(null)}
        title="Detail du mouvement"
      >
        {selectedCashMovement && (
          <CashMovementDetailContent
            movement={selectedCashMovement}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
          />
        )}
      </Modal>
    </div>
  );
}

// Composant pour le detail d'un ingredient avec son historique
function IngredientDetailContent({ ingredient, movements, formatCurrency, formatDate, safeNumber }) {
  const stock = safeNumber(ingredient.current_stock);
  const minLevel = safeNumber(ingredient.min_stock_level) || 5;
  const costPerUnit = safeNumber(ingredient.cost_per_unit);
  const totalValue = stock * costPerUnit;
  const isLow = stock > 0 && stock <= minLevel;
  const isOut = stock <= 0;

  // Filtrer les mouvements pour cet ingredient
  const ingredientMovements = useMemo(() => {
    return movements
      .filter(m => m.ingredient_id === ingredient.id || m.ingredient_name === ingredient.name)
      .sort((a, b) => {
        const tsA = typeof a.created_at === 'number' ? a.created_at : Date.parse(a.created_at) || 0;
        const tsB = typeof b.created_at === 'number' ? b.created_at : Date.parse(b.created_at) || 0;
        return tsB - tsA;
      })
      .slice(0, 50);
  }, [movements, ingredient]);

  const getMovementIcon = (type) => {
    switch (type) {
      case 'purchase': return <ArrowUpCircle className="w-4 h-4 text-green-600" />;
      case 'output': return <ArrowDownCircle className="w-4 h-4 text-orange-600" />;
      case 'waste': return <Trash2 className="w-4 h-4 text-red-600" />;
      case 'adjustment_in': return <ArrowUpCircle className="w-4 h-4 text-blue-600" />;
      case 'adjustment_out': return <ArrowDownCircle className="w-4 h-4 text-purple-600" />;
      default: return <Package className="w-4 h-4 text-gray-600" />;
    }
  };

  const getMovementLabel = (type) => {
    const labels = {
      purchase: 'Achat',
      output: 'Sortie',
      waste: 'Perte',
      adjustment_in: 'Ajust. +',
      adjustment_out: 'Ajust. -',
      inventory: 'Inventaire',
    };
    return labels[type] || type;
  };

  return (
    <div className="space-y-6">
      {/* Info de base */}
      <div className="flex items-start gap-4">
        <div className={`w-16 h-16 rounded-xl flex items-center justify-center ${
          isOut ? 'bg-red-100' : isLow ? 'bg-yellow-100' : 'bg-green-100'
        }`}>
          <Package className={`w-8 h-8 ${isOut ? 'text-red-600' : isLow ? 'text-yellow-600' : 'text-green-600'}`} />
        </div>
        <div className="flex-1">
          <h3 className="text-xl font-bold text-gray-900">{ingredient.name}</h3>
          <p className="text-sm text-gray-500">Unite: {ingredient.unit}</p>
          {isOut && <span className="inline-block mt-1 px-2 py-0.5 text-xs bg-red-100 text-red-700 rounded-full">Rupture de stock</span>}
          {isLow && !isOut && <span className="inline-block mt-1 px-2 py-0.5 text-xs bg-yellow-100 text-yellow-700 rounded-full">Stock bas</span>}
        </div>
      </div>

      {/* Statistiques */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase">Stock actuel</p>
          <p className={`text-2xl font-bold ${isOut ? 'text-red-600' : isLow ? 'text-yellow-600' : 'text-gray-900'}`}>
            {stock} <span className="text-sm font-normal text-gray-500">{ingredient.unit}</span>
          </p>
        </div>
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase">Seuil minimum</p>
          <p className="text-2xl font-bold text-gray-900">
            {minLevel} <span className="text-sm font-normal text-gray-500">{ingredient.unit}</span>
          </p>
        </div>
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase">Cout unitaire</p>
          <p className="text-xl font-bold text-gray-900">{formatCurrency(costPerUnit)}</p>
        </div>
        <div className="bg-green-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase">Valeur totale</p>
          <p className="text-xl font-bold text-green-600">{formatCurrency(totalValue)}</p>
        </div>
      </div>

      {/* Fournisseur */}
      {ingredient.supplier && (
        <div className="bg-indigo-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase mb-1">Fournisseur</p>
          <p className="font-medium text-indigo-700">{ingredient.supplier}</p>
        </div>
      )}

      {/* Historique des mouvements */}
      <div>
        <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <Calendar className="w-4 h-4" />
          Historique des mouvements ({ingredientMovements.length})
        </h4>
        {ingredientMovements.length === 0 ? (
          <div className="text-center py-6 text-gray-500 bg-gray-50 rounded-lg">
            Aucun mouvement enregistre
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {ingredientMovements.map((m, idx) => {
              const isPositive = m.type === 'purchase' || m.type === 'adjustment_in';
              return (
                <div key={m.id || idx} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <div className="flex-shrink-0">
                    {getMovementIcon(m.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900">{getMovementLabel(m.type)}</span>
                      {m.reference && <span className="text-xs text-gray-400">#{m.reference.slice(0, 8)}</span>}
                    </div>
                    <p className="text-xs text-gray-500">{formatDate(m.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                      {isPositive ? '+' : '-'}{m.quantity} {m.unit || ingredient.unit}
                    </p>
                    {m.stock_before !== undefined && m.stock_after !== undefined && (
                      <p className="text-xs text-gray-400">
                        {m.stock_before} → {m.stock_after}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// Composant pour le detail d'un mouvement de caisse
function CashMovementDetailContent({ movement, formatCurrency, formatDate }) {
  const CASH_IN_TYPES = ['in', 'open', 'deposit', 'opening', 'income', 'revenue'];
  const isIn = CASH_IN_TYPES.includes(movement.type);

  const typeLabels = {
    'open': 'Ouverture de caisse',
    'opening': 'Ouverture de caisse',
    'close': 'Fermeture de caisse',
    'closing': 'Fermeture de caisse',
    'in': 'Entree de caisse',
    'out': 'Sortie de caisse',
    'deposit': 'Depot',
    'withdrawal': 'Retrait',
    'expense': 'Depense',
    'income': 'Revenu',
    'revenue': 'Revenu',
    'payment': 'Paiement',
  };

  return (
    <div className="space-y-6">
      {/* Type et montant */}
      <div className="flex items-start gap-4">
        <div className={`w-16 h-16 rounded-xl flex items-center justify-center ${isIn ? 'bg-green-100' : 'bg-red-100'}`}>
          {isIn ? (
            <ArrowUpCircle className="w-8 h-8 text-green-600" />
          ) : (
            <ArrowDownCircle className="w-8 h-8 text-red-600" />
          )}
        </div>
        <div className="flex-1">
          <h3 className="text-xl font-bold text-gray-900">{typeLabels[movement.type] || movement.type}</h3>
          <p className={`text-2xl font-bold mt-1 ${isIn ? 'text-green-600' : 'text-red-600'}`}>
            {isIn ? '+' : '-'}{formatCurrency(movement.amount)}
          </p>
        </div>
      </div>

      {/* Details */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase mb-1">Date</p>
          <p className="font-medium text-gray-900">{formatDate(movement.created_at)}</p>
        </div>
        {movement.balance !== undefined && (
          <div className="bg-blue-50 rounded-lg p-4">
            <p className="text-xs text-gray-500 uppercase mb-1">Solde apres</p>
            <p className="font-medium text-blue-600">{formatCurrency(movement.balance)}</p>
          </div>
        )}
      </div>

      {/* Description */}
      {movement.description && (
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase mb-1">Description</p>
          <p className="text-gray-900">{movement.description}</p>
        </div>
      )}

      {/* Notes */}
      {movement.notes && (
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase mb-1">Notes</p>
          <p className="text-gray-700">{movement.notes}</p>
        </div>
      )}

      {/* Cree par */}
      {movement.created_by_name && (
        <div className="bg-indigo-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase mb-1">Enregistre par</p>
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-600" />
            <p className="font-medium text-indigo-700">{movement.created_by_name}</p>
          </div>
        </div>
      )}
    </div>
  );
}
