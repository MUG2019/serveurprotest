import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import {
  getStats, getSyncStatus, getCashMovements, getDashboard, getOrders, getPayments, getAlerts,
  menuAPI, usersAPI, zonesAPI, tablesAPI, stockAPI, expensesAPI, getStockStats, devicesAPI,
  getPaymentStats, getOrderTypeStats, getFilteredStats
} from '../api/restaurant';
import {
  ShoppingCart, DollarSign, Users, UtensilsCrossed, RefreshCw, Wifi, WifiOff,
  TrendingUp, TrendingDown, Package, AlertTriangle, Briefcase, CheckCircle,
  Clock, Settings, Bell, FileText, CreditCard, Smartphone, Database, BarChart2,
  PieChart, Banknote, MapPin, Award, XCircle, Coffee, ShoppingBag, Truck, CalendarDays,
  Download, Upload, Trash2, ArrowRightLeft, Monitor
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';
import { isInDateRange, parseTimestamp } from '../utils/dateUtils';

// ═══════════════════════════════════════════════════════════════
// Stat Card Component
// ═══════════════════════════════════════════════════════════════
function StatCard({ icon: Icon, label, value, color = 'indigo', subtext, trend }) {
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
        <div className="flex-1">
          <p className="text-sm text-gray-500">{label}</p>
          <p className="text-xl font-bold text-gray-900">{value}</p>
          {subtext && <p className="text-xs text-gray-400">{subtext}</p>}
        </div>
        {trend !== undefined && trend !== null && (
          <div className={`text-xs font-medium ${trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend >= 0 ? '+' : ''}{trend}%
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Quick Link Card Component
// ═══════════════════════════════════════════════════════════════
function QuickLinkCard({ to, icon: Icon, label, color = 'indigo', badge }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100',
    green: 'bg-green-50 text-green-600 hover:bg-green-100',
    blue: 'bg-blue-50 text-blue-600 hover:bg-blue-100',
    orange: 'bg-orange-50 text-orange-600 hover:bg-orange-100',
    red: 'bg-red-50 text-red-600 hover:bg-red-100',
    yellow: 'bg-yellow-50 text-yellow-600 hover:bg-yellow-100',
    purple: 'bg-purple-50 text-purple-600 hover:bg-purple-100',
  };
  return (
    <Link
      to={to}
      className={`relative flex flex-col items-center p-4 rounded-lg border border-gray-200 transition-colors ${colors[color]}`}
    >
      {badge > 0 && (
        <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
      <div className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 bg-white/60`}>
        <Icon className="w-5 h-5" />
      </div>
      <span className="text-xs font-medium text-center">{label}</span>
    </Link>
  );
}

// ═══════════════════════════════════════════════════════════════
// Order Type Stats Component
// ═══════════════════════════════════════════════════════════════
function OrderTypeStatsCard({ data, formatCurrency }) {
  const typeConfig = {
    'dine_in': { icon: UtensilsCrossed, label: 'Sur place', color: 'indigo' },
    'takeaway': { icon: ShoppingBag, label: 'À emporter', color: 'orange' },
    'delivery': { icon: Truck, label: 'Livraison', color: 'green' },
    'Sur place': { icon: UtensilsCrossed, label: 'Sur place', color: 'indigo' },
    'À emporter': { icon: ShoppingBag, label: 'À emporter', color: 'orange' },
    'Livraison': { icon: Truck, label: 'Livraison', color: 'green' },
  };

  const borderColors = {
    indigo: 'border-l-indigo-500',
    orange: 'border-l-orange-500',
    green: 'border-l-green-500',
    purple: 'border-l-purple-500',
  };

  const iconColors = {
    indigo: 'text-indigo-600',
    orange: 'text-orange-600',
    green: 'text-green-600',
    purple: 'text-purple-600',
  };

  if (!data || data.length === 0) return null;

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-gray-900">Ventes par Type</h3>
      </div>
      <div className="space-y-3">
        {data.map((stat, idx) => {
          const key = stat.order_type || stat.type || 'other';
          const config = typeConfig[key] || { icon: Package, label: key, color: 'purple' };
          const IconComp = config.icon;

          return (
            <div key={idx} className={`flex items-center justify-between bg-gray-50 p-3 rounded-lg border-l-4 ${borderColors[config.color]}`}>
              <div className="flex items-center gap-3">
                <IconComp className={`w-5 h-5 ${iconColors[config.color]}`} />
                <span className="font-medium text-gray-700">{config.label}</span>
              </div>
              <div className="text-right">
                <p className="font-bold text-indigo-600">{formatCurrency(stat.total)}</p>
                <p className="text-xs text-gray-500">{stat.count} commande(s)</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Payment Stats Component
// ═══════════════════════════════════════════════════════════════
function PaymentStatsCard({ data, formatCurrency }) {
  const getIcon = (method) => {
    const m = (method || '').toLowerCase();
    if (m.includes('espece') || m.includes('cash')) return DollarSign;
    if (m.includes('carte') || m.includes('card')) return CreditCard;
    if (m.includes('mobile') || m.includes('orange') || m.includes('mtn')) return Smartphone;
    return Banknote;
  };

  if (!data || data.length === 0) return null;

  const total = data.reduce((sum, s) => sum + (s.total || 0), 0);

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5">
      <div className="flex items-center gap-2 mb-4">
        <CreditCard className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-gray-900">Paiements par Mode</h3>
      </div>
      <div className="space-y-3">
        {data.map((stat, idx) => {
          const IconComp = getIcon(stat.payment_method);
          return (
            <div key={idx} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
              <div className="flex items-center gap-3">
                <IconComp className="w-5 h-5 text-indigo-600" />
                <span className="font-medium text-gray-700">{stat.payment_method}</span>
              </div>
              <div className="text-right">
                <p className="font-bold text-green-600">{formatCurrency(stat.total)}</p>
                <p className="text-xs text-gray-500">{stat.count} transaction(s)</p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-200">
        <span className="font-semibold text-gray-700">Total encaissé</span>
        <span className="text-xl font-bold text-indigo-600">{formatCurrency(total)}</span>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Stock Movements Component
// ═══════════════════════════════════════════════════════════════
function StockMovementsCard({ movements }) {
  if (!movements || movements.length === 0) return null;

  const getIcon = (type) => {
    switch (type) {
      case 'purchase': return Download;
      case 'usage': return Upload;
      case 'waste': return Trash2;
      default: return ArrowRightLeft;
    }
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5">
      <div className="flex items-center gap-2 mb-4">
        <Package className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-gray-900">Derniers mouvements stock</h3>
      </div>
      <div className="space-y-2">
        {movements.slice(0, 5).map((m, idx) => {
          const IconComp = getIcon(m.type);
          const isPositive = m.quantity > 0;
          return (
            <div key={idx} className="flex items-center gap-3 py-2 border-b border-gray-100 last:border-b-0">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isPositive ? 'bg-green-100' : 'bg-red-100'}`}>
                <IconComp className={`w-4 h-4 ${isPositive ? 'text-green-600' : 'text-red-600'}`} />
              </div>
              <span className="flex-1 text-sm text-gray-700 truncate">{m.ingredient_name}</span>
              <span className={`text-sm font-medium ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                {isPositive ? '+' : ''}{m.quantity} {m.unit}
              </span>
            </div>
          );
        })}
      </div>
      <Link to="/stock-audit" className="block text-center text-sm text-indigo-600 hover:text-indigo-700 mt-3">
        Voir tout l'historique →
      </Link>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Main Dashboard Component
// ═══════════════════════════════════════════════════════════════
export default function Dashboard() {
  const { selectedRestaurant, user } = useAuth();
  const [dateFilter, setDateFilter] = useState({ filter: 'today' });
  const [lastRefresh, setLastRefresh] = useState(Date.now());

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setLastRefresh(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  // Queries
  const { data: stats, isLoading } = useQuery({
    queryKey: ['stats', selectedRestaurant, lastRefresh],
    queryFn: () => getStats(selectedRestaurant),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000, // Rafraîchir toutes les 30 secondes
  });

  const { data: dashboardData } = useQuery({
    queryKey: ['dashboard', selectedRestaurant, lastRefresh],
    queryFn: () => getDashboard(selectedRestaurant),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000, // Rafraîchir toutes les 30 secondes
  });

  const { data: syncData } = useQuery({
    queryKey: ['sync-status', selectedRestaurant, lastRefresh],
    queryFn: () => getSyncStatus(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['menu', selectedRestaurant],
    queryFn: () => menuAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users', selectedRestaurant],
    queryFn: () => usersAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: zones = [] } = useQuery({
    queryKey: ['zones', selectedRestaurant],
    queryFn: () => zonesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: tables = [] } = useQuery({
    queryKey: ['tables', selectedRestaurant],
    queryFn: () => tablesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: stock = [] } = useQuery({
    queryKey: ['stock', selectedRestaurant],
    queryFn: () => stockAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: stockStats } = useQuery({
    queryKey: ['stock-stats', selectedRestaurant, lastRefresh],
    queryFn: () => getStockStats(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['expenses', selectedRestaurant],
    queryFn: () => expensesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: cashMovements = [] } = useQuery({
    queryKey: ['cash-movements', selectedRestaurant],
    queryFn: () => getCashMovements(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: ordersData } = useQuery({
    queryKey: ['orders-filtered', selectedRestaurant, dateRange.start, dateRange.end, lastRefresh],
    queryFn: () => getOrders(selectedRestaurant, { start: dateRange.start, end: dateRange.end, limit: 1000 }),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000, // Rafraîchir toutes les 30 secondes
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments', selectedRestaurant, dateRange.start, dateRange.end, lastRefresh],
    queryFn: () => getPayments(selectedRestaurant, { start: dateRange.start, end: dateRange.end }),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000, // Rafraîchir toutes les 30 secondes
  });

  const { data: alerts = [] } = useQuery({
    queryKey: ['alerts', selectedRestaurant, lastRefresh],
    queryFn: () => getAlerts(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: devices = [] } = useQuery({
    queryKey: ['devices', selectedRestaurant, lastRefresh],
    queryFn: () => devicesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: paymentStatsData = [] } = useQuery({
    queryKey: ['payment-stats', selectedRestaurant, dateRange.start, dateRange.end, lastRefresh],
    queryFn: () => getPaymentStats(selectedRestaurant, dateRange.start, dateRange.end),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000, // Rafraîchir toutes les 30 secondes
  });

  const { data: orderTypeStatsData = [] } = useQuery({
    queryKey: ['order-type-stats', selectedRestaurant, dateRange.start, dateRange.end, lastRefresh],
    queryFn: () => getOrderTypeStats(selectedRestaurant, dateRange.start, dateRange.end),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000, // Rafraîchir toutes les 30 secondes
  });

  // Stats filtrées calculées côté serveur (comme le mobile)
  const { data: filteredStats } = useQuery({
    queryKey: ['filtered-stats', selectedRestaurant, dateRange.start, dateRange.end, lastRefresh],
    queryFn: () => getFilteredStats(selectedRestaurant, dateRange.start, dateRange.end),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Selectionnez un restaurant</p>;
  }

  const currency = 'GNF';
  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' ' + currency;

  // Filter data by date range
  const filteredOrders = useMemo(() => {
    if (!ordersData) return [];
    if (Array.isArray(ordersData)) return ordersData;
    if (Array.isArray(ordersData.data)) return ordersData.data;
    if (Array.isArray(ordersData.orders)) return ordersData.orders;
    return [];
  }, [ordersData]);

  const filteredExpenses = useMemo(() =>
    expenses.filter(e => isInDateRange(e.created_at || e.date, dateRange.start, dateRange.end)),
    [expenses, dateRange.start, dateRange.end]
  );

  const filteredCashMovements = useMemo(() =>
    cashMovements.filter(m => isInDateRange(m.created_at, dateRange.start, dateRange.end)),
    [cashMovements, dateRange.start, dateRange.end]
  );

  // Utiliser les stats serveur si disponibles (comme le mobile), sinon calcul local
  const serverSales = filteredStats?.sales || {};

  // Stats serveur prioritaires
  const totalRevenue = serverSales.served_revenue ?? serverSales.total_sales ?? 0;
  const servedOrdersCount = serverSales.served_orders ?? 0;
  const pendingOrdersCount = serverSales.active_orders ?? 0;
  const cancelledOrdersCount = serverSales.cancelled_orders ?? 0;
  const totalOrdersCount = serverSales.total_orders ?? filteredOrders.length;
  const averageTicket = serverSales.average_order ?? (servedOrdersCount > 0 ? totalRevenue / servedOrdersCount : 0);

  // Fallback pour les commandes locales si nécessaire
  const servedOrders = filteredOrders.filter(o =>
    o.status === 'served' || o.status === 'completed' ||
    o.payment_status === 'paid' || o.payment_status === 'partial'
  );
  const pendingOrders = filteredOrders.filter(o =>
    o.status === 'new' || o.status === 'preparing' || o.status === 'ready' ||
    o.status === 'pending' || o.status === 'in_progress' || o.status === 'confirmed'
  );
  const cancelledOrders = filteredOrders.filter(o => o.status === 'cancelled');

  const totalExpenses = filteredStats?.expenses?.total ?? filteredExpenses.reduce((s, e) => s + (e.amount || 0), 0);

  // Cash flow
  const CASH_IN_TYPES = ['in', 'open', 'deposit', 'opening', 'sale', 'income', 'revenue'];
  const CASH_OUT_TYPES = ['out', 'close', 'withdrawal', 'closing', 'expense', 'payment'];

  const cashIn = filteredCashMovements.filter(m => CASH_IN_TYPES.includes(m.type)).reduce((s, m) => s + (m.amount || 0), 0);
  const cashOut = filteredCashMovements.filter(m => CASH_OUT_TYPES.includes(m.type)).reduce((s, m) => s + (m.amount || 0), 0);
  const cashBalance = cashIn - cashOut;

  // Stock stats
  const lowStockCount = stockStats?.lowStockCount ?? stock.filter(s => {
    const qty = s.current_stock ?? s.quantity ?? 0;
    const min = s.min_stock_level ?? s.min_quantity ?? 5;
    return qty > 0 && qty <= min;
  }).length;

  const outOfStockCount = stockStats?.outOfStockCount ?? stock.filter(s => {
    const qty = s.current_stock ?? s.quantity ?? 0;
    return qty <= 0;
  }).length;

  const stockValue = stockStats?.totalValue ?? stock.reduce((s, item) => {
    const qty = item.current_stock ?? item.quantity ?? 0;
    const cost = item.cost_per_unit ?? 0;
    return s + (qty * cost);
  }, 0);

  const recentStockMovements = stockStats?.recentMovements || [];

  // Alerts stats
  const unreadAlerts = alerts.filter(a => !a.is_read);
  const criticalAlerts = unreadAlerts.filter(a => a.severity === 'critical' || a.severity === 'high');

  // Tables stats
  const occupiedTables = tables.filter(t => t.status === 'occupied' || t.status === 'busy').length;

  // Devices stats
  const onlineDevices = devices.filter(d => d.status === 'online' || d.is_online).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Tableau de bord</h2>
          <p className="text-sm text-gray-500">Bonjour, {user?.fullName || user?.username || 'Admin'}</p>
        </div>
        <div className="flex items-center gap-3">
          {syncData && (
            <div className="flex items-center gap-2 text-sm">
              {syncData.licenseStatus === 'active' ? (
                <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-50 text-green-600">
                  <Wifi className="w-4 h-4" /> En ligne
                </span>
              ) : (
                <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-50 text-red-600">
                  <WifiOff className="w-4 h-4" /> {syncData.licenseStatus || 'Hors ligne'}
                </span>
              )}
            </div>
          )}
          <button
            onClick={() => setLastRefresh(Date.now())}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
            title="Actualiser"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Unread alerts banner */}
      {unreadAlerts.length > 0 && (
        <Link to="/alerts" className="block">
          <div className={`rounded-lg p-4 flex items-center gap-3 ${criticalAlerts.length > 0 ? 'bg-red-50 border border-red-200' : 'bg-yellow-50 border border-yellow-200'}`}>
            <Bell className={`w-6 h-6 flex-shrink-0 ${criticalAlerts.length > 0 ? 'text-red-600' : 'text-yellow-600'}`} />
            <div className="flex-1">
              <p className={`font-medium ${criticalAlerts.length > 0 ? 'text-red-800' : 'text-yellow-800'}`}>
                {unreadAlerts.length} alerte(s) non lue(s)
              </p>
              <p className={`text-sm ${criticalAlerts.length > 0 ? 'text-red-700' : 'text-yellow-700'}`}>
                {criticalAlerts.length > 0 ? `${criticalAlerts.length} critique(s)` : 'Cliquez pour voir les détails'}
              </p>
            </div>
            <span className={`${criticalAlerts.length > 0 ? 'text-red-700' : 'text-yellow-700'}`}>
              Voir →
            </span>
          </div>
        </Link>
      )}

      {/* Date filter - mêmes options que le mobile */}
      <DateRangePicker
        value={dateFilter}
        onChange={setDateFilter}
        showCustom={true}
        options={[
          { key: 'today', label: "Aujourd'hui" },
          { key: 'week', label: '7 jours' },
          { key: 'month', label: '30 jours' },
          { key: 'year', label: '1 an' },
          { key: 'custom', label: 'Personnalisé' },
        ]}
      />

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <>
          {/* Main stats grid - identique au mobile */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={DollarSign}
              label="CA Confirmé"
              value={formatCurrency(totalRevenue)}
              color="green"
              subtext={`${servedOrdersCount || servedOrders.length} servie(s)`}
            />
            <StatCard
              icon={CheckCircle}
              label="Servies"
              value={servedOrdersCount || servedOrders.length}
              color="green"
              subtext="commandes servies"
            />
            <StatCard
              icon={Clock}
              label="En cours"
              value={pendingOrdersCount || pendingOrders.length}
              color="orange"
              subtext="commandes actives"
            />
            <StatCard
              icon={Briefcase}
              label="Solde caisse"
              value={formatCurrency(dashboardData?.cash?.balance ?? cashBalance)}
              color="blue"
            />
          </div>

          {/* Détails ventes - comme le mobile */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart2 className="w-5 h-5 text-indigo-600" />
              <h3 className="font-semibold text-gray-900">Détails Ventes</h3>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">Total commandes</p>
                <p className="text-lg font-bold text-gray-900">{totalOrdersCount || filteredOrders.length}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">Panier moyen</p>
                <p className="text-lg font-bold text-gray-900">{formatCurrency(averageTicket)}</p>
              </div>
              <div className={`rounded-lg p-3 text-center ${(cancelledOrdersCount || cancelledOrders.length) > 0 ? 'bg-red-50' : 'bg-gray-50'}`}>
                <p className="text-xs text-gray-500">Annulées</p>
                <p className={`text-lg font-bold ${(cancelledOrdersCount || cancelledOrders.length) > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                  {cancelledOrdersCount || cancelledOrders.length}
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">Tables</p>
                <p className="text-lg font-bold text-gray-900">
                  {dashboardData?.tables?.occupied ?? occupiedTables}/{dashboardData?.tables?.total ?? tables.length}
                </p>
              </div>
            </div>
          </div>

          {/* Stock alerts */}
          {(lowStockCount > 0 || outOfStockCount > 0) && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-yellow-600 flex-shrink-0" />
              <div className="flex-1">
                <p className="font-medium text-yellow-800">Alerte stock</p>
                <p className="text-sm text-yellow-700">
                  {outOfStockCount > 0 && `${outOfStockCount} en rupture`}
                  {outOfStockCount > 0 && lowStockCount > 0 && ' • '}
                  {lowStockCount > 0 && `${lowStockCount} en stock bas`}
                </p>
              </div>
              <Link to="/stock" className="text-yellow-700 hover:text-yellow-900">
                Voir →
              </Link>
            </div>
          )}

          {/* Aperçu Financier - Week/Month comparison */}
          {dashboardData && (
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-5 h-5 text-indigo-600" />
                <h3 className="font-semibold text-gray-900">Aperçu Financier</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-indigo-50 rounded-lg p-4 text-center">
                  <p className="text-sm text-gray-600 mb-1">Cette semaine</p>
                  <p className="text-2xl font-bold text-indigo-600">
                    {formatCurrency(dashboardData.week?.served_revenue || dashboardData.week?.revenue || 0)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {dashboardData.week?.served_orders || 0} servies / {dashboardData.week?.orders || 0} total
                  </p>
                </div>
                <div className="bg-green-50 rounded-lg p-4 text-center">
                  <p className="text-sm text-gray-600 mb-1">Ce mois</p>
                  <p className="text-2xl font-bold text-green-600">
                    {formatCurrency(dashboardData.month?.served_revenue || dashboardData.month?.revenue || 0)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {dashboardData.month?.served_orders || 0} servies / {dashboardData.month?.orders || 0} total
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Order Type & Payment Stats */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <OrderTypeStatsCard data={orderTypeStatsData} formatCurrency={formatCurrency} />
            <PaymentStatsCard data={paymentStatsData} formatCurrency={formatCurrency} />
          </div>

          {/* Details section */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Stock stats */}
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <Package className="w-5 h-5 text-indigo-600" />
                <h3 className="font-semibold text-gray-900">Gestion des stocks</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-indigo-50 rounded-lg p-3 text-center">
                  <p className="text-xs text-gray-500">Ingrédients</p>
                  <p className="text-lg font-bold text-indigo-600">{stock.length}</p>
                </div>
                <div className={`rounded-lg p-3 text-center ${lowStockCount > 0 ? 'bg-yellow-50' : 'bg-gray-50'}`}>
                  <p className="text-xs text-gray-500">Stock bas</p>
                  <p className={`text-lg font-bold ${lowStockCount > 0 ? 'text-yellow-600' : 'text-gray-900'}`}>{lowStockCount}</p>
                </div>
                <div className={`rounded-lg p-3 text-center ${outOfStockCount > 0 ? 'bg-red-50' : 'bg-gray-50'}`}>
                  <p className="text-xs text-gray-500">Rupture</p>
                  <p className={`text-lg font-bold ${outOfStockCount > 0 ? 'text-red-600' : 'text-gray-900'}`}>{outOfStockCount}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 text-center">
                  <p className="text-xs text-gray-500">Valeur stock</p>
                  <p className="text-lg font-bold text-gray-900">{new Intl.NumberFormat('fr-FR').format(stockValue)}</p>
                </div>
              </div>
            </div>

            {/* Stock movements */}
            <StockMovementsCard movements={recentStockMovements} />

            {/* Connected devices */}
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <Smartphone className="w-5 h-5 text-indigo-600" />
                <h3 className="font-semibold text-gray-900">Appareils Connectés</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-green-50 rounded-lg p-4 text-center">
                  <Wifi className="w-6 h-6 text-green-600 mx-auto mb-1" />
                  <p className="text-2xl font-bold text-green-600">{dashboardData?.devices?.online || onlineDevices}</p>
                  <p className="text-xs text-gray-500">En ligne</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4 text-center">
                  <Monitor className="w-6 h-6 text-gray-600 mx-auto mb-1" />
                  <p className="text-2xl font-bold text-gray-900">{dashboardData?.devices?.total || devices.length}</p>
                  <p className="text-xs text-gray-500">Total</p>
                </div>
              </div>
              <Link to="/connected-devices" className="block text-center text-sm text-indigo-600 hover:text-indigo-700 mt-3">
                Gérer les appareils →
              </Link>
            </div>
          </div>

          {/* Sales details */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart2 className="w-5 h-5 text-indigo-600" />
              <h3 className="font-semibold text-gray-900">Configuration</h3>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">Articles menu</p>
                <p className="text-lg font-bold text-gray-900">{menuItems.length || stats?.total_menu_items || 0}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">Utilisateurs</p>
                <p className="text-lg font-bold text-gray-900">{users.length || stats?.total_users || 0}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">Zones</p>
                <p className="text-lg font-bold text-gray-900">{zones.length}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">Tables</p>
                <p className="text-lg font-bold text-gray-900">{tables.length || stats?.total_tables || 0}</p>
              </div>
            </div>
          </div>

          {/* Quick links - Admin menu */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <div className="flex items-center gap-2 mb-4">
              <Settings className="w-5 h-5 text-indigo-600" />
              <h3 className="font-semibold text-gray-900">Gestion</h3>
            </div>
            <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-9 gap-3">
              <QuickLinkCard to="/menu" icon={UtensilsCrossed} label="Menu" color="orange" />
              <QuickLinkCard to="/categories" icon={PieChart} label="Catégories" color="purple" />
              <QuickLinkCard to="/users" icon={Users} label="Utilisateurs" color="blue" />
              <QuickLinkCard to="/zones" icon={MapPin} label="Zones" color="green" />
              <QuickLinkCard to="/reservations" icon={CalendarDays} label="Réservations" color="blue" />
              <QuickLinkCard to="/takeaway" icon={ShoppingBag} label="À emporter" color="orange" />
              <QuickLinkCard to="/stock" icon={Package} label="Stock" color="yellow" />
              <QuickLinkCard to="/expenses" icon={TrendingDown} label="Dépenses" color="red" />
              <QuickLinkCard to="/cash-management" icon={Banknote} label="Caisse" color="green" />
              <QuickLinkCard to="/payment-methods" icon={CreditCard} label="Paiements" color="indigo" />
              <QuickLinkCard to="/finance" icon={BarChart2} label="Finance" color="green" />
              <QuickLinkCard to="/sales-history" icon={ShoppingCart} label="Ventes" color="indigo" />
              <QuickLinkCard to="/staff-performance" icon={Award} label="Performance" color="purple" />
              <QuickLinkCard to="/alerts" icon={Bell} label="Alertes" color="red" badge={unreadAlerts.length} />
              <QuickLinkCard to="/connected-devices" icon={Smartphone} label="Appareils" color="blue" />
              <QuickLinkCard to="/backups" icon={Database} label="Sauvegardes" color="purple" />
              <QuickLinkCard to="/audit-logs" icon={FileText} label="Audit" color="indigo" />
              <QuickLinkCard to="/settings" icon={Settings} label="Paramètres" color="indigo" />
            </div>
          </div>

          {/* Sync info */}
          <div className="flex items-center justify-between text-xs text-gray-400 px-1">
            <span>
              Dernière actualisation: {new Date(lastRefresh).toLocaleTimeString('fr-FR')}
              {syncData?.lastLicenseSync && ` • Sync: ${new Date(syncData.lastLicenseSync).toLocaleString('fr-FR')}`}
            </span>
            {syncData?.pendingCloudChanges > 0 && (
              <span className="flex items-center gap-1 text-orange-500">
                <RefreshCw className="w-3 h-3" /> {syncData.pendingCloudChanges} modification(s) en attente
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
