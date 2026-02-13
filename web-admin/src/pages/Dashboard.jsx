import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import {
  getStats, getSyncStatus, getCashMovements, getDashboard, getOrders, getPayments, getAlerts,
  menuAPI, usersAPI, zonesAPI, tablesAPI, stockAPI, expensesAPI
} from '../api/restaurant';
import {
  ShoppingCart, DollarSign, Users, UtensilsCrossed, RefreshCw, Wifi, WifiOff,
  TrendingUp, TrendingDown, Package, AlertTriangle, Briefcase, CheckCircle,
  Clock, Settings, Bell, FileText, CreditCard, Smartphone, Database, BarChart2,
  PieChart, Banknote, MapPin, Award, XCircle, Coffee, ShoppingBag, Truck
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';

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
        {trend && (
          <div className={`text-xs font-medium ${trend > 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend > 0 ? '+' : ''}{trend}%
          </div>
        )}
      </div>
    </div>
  );
}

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

function BreakdownChart({ title, icon: Icon, data, colorMap }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-gray-900">{title}</h3>
      </div>
      <div className="space-y-3">
        {data.map((item, idx) => {
          const percentage = total > 0 ? (item.value / total * 100).toFixed(1) : 0;
          const color = colorMap[item.key] || colorMap.default || 'bg-gray-400';
          return (
            <div key={idx}>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-600">{item.label}</span>
                <span className="font-medium text-gray-900">{percentage}%</span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full ${color} rounded-full transition-all duration-500`}
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {new Intl.NumberFormat('fr-FR').format(item.value)} GNF ({item.count || 0})
              </p>
            </div>
          );
        })}
        {data.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-4">Aucune donnée</p>
        )}
      </div>
    </div>
  );
}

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

  const { data: stats, isLoading } = useQuery({
    queryKey: ['stats', selectedRestaurant, lastRefresh],
    queryFn: () => getStats(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: dashboardData } = useQuery({
    queryKey: ['dashboard', selectedRestaurant, lastRefresh],
    queryFn: () => getDashboard(selectedRestaurant),
    enabled: !!selectedRestaurant,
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
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments', selectedRestaurant, dateRange.start, dateRange.end, lastRefresh],
    queryFn: () => getPayments(selectedRestaurant, { start: dateRange.start, end: dateRange.end }),
    enabled: !!selectedRestaurant,
  });

  const { data: alerts = [] } = useQuery({
    queryKey: ['alerts', selectedRestaurant, lastRefresh],
    queryFn: () => getAlerts(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Selectionnez un restaurant</p>;
  }

  const currency = 'GNF';
  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' ' + currency;

  // Filter data by date range
  const filteredOrders = ordersData?.data || [];
  const filteredExpenses = expenses.filter(e => {
    const ts = e.created_at;
    return ts >= dateRange.start && ts <= dateRange.end;
  });
  const filteredCashMovements = cashMovements.filter(m => {
    const ts = m.created_at;
    return ts >= dateRange.start && ts <= dateRange.end;
  });

  // Calculate stats
  const servedOrders = filteredOrders.filter(o => o.status === 'served' || o.status === 'completed' || o.status === 'paid');
  const pendingOrders = filteredOrders.filter(o => o.status === 'pending' || o.status === 'in_progress' || o.status === 'confirmed');
  const cancelledOrders = filteredOrders.filter(o => o.status === 'cancelled');

  const totalRevenue = servedOrders.reduce((s, o) => s + (o.total_amount || 0), 0);
  const totalExpenses = filteredExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const averageTicket = servedOrders.length > 0 ? totalRevenue / servedOrders.length : 0;

  const cashIn = filteredCashMovements.filter(m => m.type === 'in' || m.type === 'open' || m.type === 'deposit').reduce((s, m) => s + (m.amount || 0), 0);
  const cashOut = filteredCashMovements.filter(m => m.type === 'out' || m.type === 'close' || m.type === 'withdrawal').reduce((s, m) => s + (m.amount || 0), 0);
  const cashBalance = cashIn - cashOut;

  // Stock stats
  const lowStockCount = stock.filter(s => {
    const qty = s.current_stock ?? s.quantity ?? 0;
    const min = s.min_stock_level ?? s.min_quantity ?? 5;
    return qty > 0 && qty <= min;
  }).length;

  const outOfStockCount = stock.filter(s => {
    const qty = s.current_stock ?? s.quantity ?? 0;
    return qty <= 0;
  }).length;

  const stockValue = stock.reduce((s, item) => {
    const qty = item.current_stock ?? item.quantity ?? 0;
    const cost = item.cost_per_unit ?? 0;
    return s + (qty * cost);
  }, 0);

  // Alerts stats
  const unreadAlerts = alerts.filter(a => !a.is_read);
  const criticalAlerts = unreadAlerts.filter(a => a.severity === 'critical' || a.severity === 'high');

  // Tables stats
  const occupiedTables = tables.filter(t => t.status === 'occupied' || t.status === 'busy').length;

  // Payment breakdown
  const paymentBreakdown = [];
  const paymentsByMethod = {};
  payments.forEach(p => {
    const method = p.payment_method || p.method || 'Autre';
    if (!paymentsByMethod[method]) {
      paymentsByMethod[method] = { value: 0, count: 0 };
    }
    paymentsByMethod[method].value += p.amount || 0;
    paymentsByMethod[method].count++;
  });
  Object.entries(paymentsByMethod).forEach(([key, data]) => {
    paymentBreakdown.push({ key, label: key, value: data.value, count: data.count });
  });

  const paymentColors = {
    'Espèces': 'bg-green-500',
    'Cash': 'bg-green-500',
    'cash': 'bg-green-500',
    'Carte': 'bg-blue-500',
    'Card': 'bg-blue-500',
    'card': 'bg-blue-500',
    'Mobile': 'bg-orange-500',
    'mobile': 'bg-orange-500',
    'Orange Money': 'bg-orange-500',
    'default': 'bg-gray-400'
  };

  // Order type breakdown
  const orderTypeBreakdown = [];
  const ordersByType = {};
  filteredOrders.forEach(o => {
    const type = o.order_type || o.type || 'Sur place';
    if (!ordersByType[type]) {
      ordersByType[type] = { value: 0, count: 0 };
    }
    ordersByType[type].value += o.total_amount || 0;
    ordersByType[type].count++;
  });
  Object.entries(ordersByType).forEach(([key, data]) => {
    const labels = {
      'dine_in': 'Sur place',
      'takeaway': 'À emporter',
      'delivery': 'Livraison',
      'Sur place': 'Sur place'
    };
    orderTypeBreakdown.push({ key, label: labels[key] || key, value: data.value, count: data.count });
  });

  const orderTypeColors = {
    'dine_in': 'bg-indigo-500',
    'Sur place': 'bg-indigo-500',
    'takeaway': 'bg-yellow-500',
    'À emporter': 'bg-yellow-500',
    'delivery': 'bg-purple-500',
    'Livraison': 'bg-purple-500',
    'default': 'bg-gray-400'
  };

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
              Voir &rarr;
            </span>
          </div>
        </Link>
      )}

      {/* Date filter */}
      <DateRangePicker
        value={dateFilter}
        onChange={setDateFilter}
        showCustom={true}
      />

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <>
          {/* Main stats grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={DollarSign}
              label="CA Confirmé"
              value={formatCurrency(totalRevenue)}
              color="green"
              subtext={`${servedOrders.length} servie(s)`}
            />
            <StatCard
              icon={Clock}
              label="En cours"
              value={pendingOrders.length}
              color="orange"
              subtext="commandes actives"
            />
            <StatCard
              icon={Briefcase}
              label="Solde caisse"
              value={formatCurrency(cashBalance)}
              color="blue"
            />
            <StatCard
              icon={ShoppingCart}
              label="Panier moyen"
              value={formatCurrency(averageTicket)}
              color="purple"
            />
          </div>

          {/* Secondary stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={CheckCircle}
              label="Total commandes"
              value={filteredOrders.length}
              color="indigo"
            />
            <StatCard
              icon={XCircle}
              label="Annulées"
              value={cancelledOrders.length}
              color="red"
            />
            <StatCard
              icon={MapPin}
              label="Tables"
              value={`${occupiedTables}/${tables.length}`}
              color="blue"
              subtext="occupées"
            />
            <StatCard
              icon={TrendingDown}
              label="Dépenses"
              value={formatCurrency(totalExpenses)}
              color="red"
              subtext={`${filteredExpenses.length} dépense(s)`}
            />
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
                Voir &rarr;
              </Link>
            </div>
          )}

          {/* Breakdown charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <BreakdownChart
              title="Par mode de paiement"
              icon={CreditCard}
              data={paymentBreakdown}
              colorMap={paymentColors}
            />
            <BreakdownChart
              title="Par type de commande"
              icon={ShoppingBag}
              data={orderTypeBreakdown}
              colorMap={orderTypeColors}
            />
          </div>

          {/* Details section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Sales details */}
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <BarChart2 className="w-5 h-5 text-indigo-600" />
                <h3 className="font-semibold text-gray-900">Détails</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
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
          </div>

          {/* Quick links - Admin menu */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <div className="flex items-center gap-2 mb-4">
              <Settings className="w-5 h-5 text-indigo-600" />
              <h3 className="font-semibold text-gray-900">Gestion</h3>
            </div>
            <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
              <QuickLinkCard to="/menu" icon={UtensilsCrossed} label="Menu" color="orange" />
              <QuickLinkCard to="/categories" icon={PieChart} label="Catégories" color="purple" />
              <QuickLinkCard to="/users" icon={Users} label="Utilisateurs" color="blue" />
              <QuickLinkCard to="/zones" icon={MapPin} label="Zones" color="green" />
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
