import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getOrders, getPayments, getCashMovements, expensesAPI, expenseCategoriesAPI } from '../api/restaurant';
import {
  DollarSign, TrendingUp, TrendingDown, PieChart, CreditCard,
  ShoppingCart, Banknote, ArrowUpCircle, ArrowDownCircle
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';

export default function Finance() {
  const { selectedRestaurant } = useAuth();
  const [dateFilter, setDateFilter] = useState({ filter: 'month' });

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  const { data: ordersData, isLoading: loadingOrders } = useQuery({
    queryKey: ['orders-finance', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getOrders(selectedRestaurant, { start: dateRange.start, end: dateRange.end, limit: 1000 }),
    enabled: !!selectedRestaurant,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments-finance', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getPayments(selectedRestaurant, { start: dateRange.start, end: dateRange.end }),
    enabled: !!selectedRestaurant,
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['expenses', selectedRestaurant],
    queryFn: () => expensesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: expenseCategories = [] } = useQuery({
    queryKey: ['expense-categories', selectedRestaurant],
    queryFn: () => expenseCategoriesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: cashMovements = [] } = useQuery({
    queryKey: ['cash-movements', selectedRestaurant],
    queryFn: () => getCashMovements(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const isLoading = loadingOrders;
  const orders = ordersData?.data || [];

  // Filter expenses by date
  const dateExpenses = expenses.filter(e => {
    const ts = e.created_at || e.date;
    if (!ts) return true;
    return ts >= dateRange.start && ts <= dateRange.end;
  });

  // Filter cash movements by date
  const dateCash = cashMovements.filter(m => {
    const ts = m.created_at;
    if (!ts) return true;
    return ts >= dateRange.start && ts <= dateRange.end;
  });

  // Revenue from paid orders
  const paidOrders = orders.filter(o => o.status === 'paid' || o.status === 'completed' || o.status === 'served');
  const totalRevenue = paidOrders.reduce((s, o) => s + (o.total_amount || o.total || 0), 0);
  const totalOrders = orders.length;
  const avgTicket = paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

  // Expenses
  const totalExpenses = dateExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const profit = totalRevenue - totalExpenses;

  // Cash
  const cashIn = dateCash.filter(m => m.type === 'in' || m.type === 'open' || m.type === 'deposit').reduce((s, m) => s + (m.amount || 0), 0);
  const cashOut = dateCash.filter(m => m.type === 'out' || m.type === 'close' || m.type === 'withdrawal').reduce((s, m) => s + (m.amount || 0), 0);
  const cashBalance = cashIn - cashOut;

  // Payment method breakdown
  const paymentMethods = {};
  paidOrders.forEach(o => {
    const method = o.payment_method || 'Inconnu';
    if (!paymentMethods[method]) paymentMethods[method] = { count: 0, total: 0 };
    paymentMethods[method].count++;
    paymentMethods[method].total += o.total_amount || o.total || 0;
  });
  // Also from payments table
  payments.forEach(p => {
    const method = p.payment_method || p.method || 'Inconnu';
    if (!paymentMethods[method]) paymentMethods[method] = { count: 0, total: 0 };
  });

  const maxPaymentTotal = Math.max(...Object.values(paymentMethods).map(p => p.total), 1);

  // Order type breakdown
  const orderTypes = {};
  orders.forEach(o => {
    const type = o.order_type || 'dine_in';
    const label = type === 'dine_in' ? 'Sur place' : type === 'takeaway' ? 'Emporter' : type === 'delivery' ? 'Livraison' : type;
    if (!orderTypes[label]) orderTypes[label] = { count: 0, total: 0 };
    orderTypes[label].count++;
    orderTypes[label].total += o.total_amount || o.total || 0;
  });

  // Expense by category
  const expensesByCategory = {};
  dateExpenses.forEach(e => {
    const cat = expenseCategories.find(c => c.id === e.category_id);
    const catName = cat?.name || e.category_name || e.category || 'Autre';
    if (!expensesByCategory[catName]) expensesByCategory[catName] = { total: 0, icon: cat?.icon };
    expensesByCategory[catName].total += e.amount || 0;
  });

  const maxExpCat = Math.max(...Object.values(expensesByCategory).map(c => c.total), 1);

  // Daily revenue breakdown
  const dailyRevenue = {};
  paidOrders.forEach(o => {
    const day = o.created_at ? new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : 'N/A';
    if (!dailyRevenue[day]) dailyRevenue[day] = 0;
    dailyRevenue[day] += o.total_amount || o.total || 0;
  });
  const maxDailyRevenue = Math.max(...Object.values(dailyRevenue), 1);

  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const COLORS = ['bg-indigo-500', 'bg-green-500', 'bg-blue-500', 'bg-orange-500', 'bg-purple-500', 'bg-pink-500'];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Finance</h1>

      <DateRangePicker value={dateFilter} onChange={setDateFilter} showCustom={true} className="mb-6" />

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-5 h-5 text-green-600" />
                <span className="text-xs text-gray-500">Revenus</span>
              </div>
              <p className="text-lg font-bold text-green-600">{formatCurrency(totalRevenue)}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingDown className="w-5 h-5 text-red-600" />
                <span className="text-xs text-gray-500">Depenses</span>
              </div>
              <p className="text-lg font-bold text-red-600">{formatCurrency(totalExpenses)}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="w-5 h-5 text-indigo-600" />
                <span className="text-xs text-gray-500">Benefice</span>
              </div>
              <p className={`text-lg font-bold ${profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(profit)}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <ShoppingCart className="w-5 h-5 text-blue-600" />
                <span className="text-xs text-gray-500">Commandes</span>
              </div>
              <p className="text-lg font-bold text-gray-900">{totalOrders}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <CreditCard className="w-5 h-5 text-purple-600" />
                <span className="text-xs text-gray-500">Panier moy.</span>
              </div>
              <p className="text-lg font-bold text-gray-900">{formatCurrency(avgTicket)}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Banknote className="w-5 h-5 text-indigo-600" />
                <span className="text-xs text-gray-500">Solde caisse</span>
              </div>
              <p className={`text-lg font-bold ${cashBalance >= 0 ? 'text-indigo-600' : 'text-orange-600'}`}>{formatCurrency(cashBalance)}</p>
            </div>
          </div>

          {/* Profit/Loss indicator */}
          <div className={`rounded-lg p-5 mb-6 ${profit >= 0 ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
            <div className="flex items-center gap-3">
              {profit >= 0 ? <ArrowUpCircle className="w-8 h-8 text-green-500" /> : <ArrowDownCircle className="w-8 h-8 text-red-500" />}
              <div>
                <p className={`text-lg font-bold ${profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {profit >= 0 ? 'Benefice' : 'Perte'}: {formatCurrency(Math.abs(profit))}
                </p>
                <p className="text-sm text-gray-600">
                  Marge: {totalRevenue > 0 ? Math.round((profit / totalRevenue) * 100) : 0}%
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Payment methods */}
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                Modes de paiement
              </h2>
              {Object.keys(paymentMethods).length === 0 ? (
                <p className="text-gray-500 text-sm">Aucun paiement</p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(paymentMethods)
                    .sort((a, b) => b[1].total - a[1].total)
                    .map(([method, data], idx) => (
                      <div key={method}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-gray-700">{method}</span>
                          <span className="font-bold">{formatCurrency(data.total)} <span className="text-gray-400 font-normal">({data.count})</span></span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2.5">
                          <div className={`${COLORS[idx % COLORS.length]} rounded-full h-2.5`} style={{ width: `${(data.total / maxPaymentTotal) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Order types */}
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-blue-600" />
                Types de commande
              </h2>
              {Object.keys(orderTypes).length === 0 ? (
                <p className="text-gray-500 text-sm">Aucune commande</p>
              ) : (
                <div className="space-y-4">
                  {Object.entries(orderTypes).map(([type, data], idx) => (
                    <div key={type} className="flex items-center gap-4">
                      <div className={`w-3 h-3 rounded-full ${COLORS[idx % COLORS.length]}`} />
                      <div className="flex-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium text-gray-700">{type}</span>
                          <span className="text-gray-900 font-bold">{data.count} cmd</span>
                        </div>
                        <p className="text-xs text-gray-500">{formatCurrency(data.total)}</p>
                      </div>
                      <span className="text-sm text-gray-400">{totalOrders > 0 ? Math.round((data.count / totalOrders) * 100) : 0}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Expenses by category */}
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <PieChart className="w-5 h-5 text-red-600" />
                Depenses par categorie
              </h2>
              {Object.keys(expensesByCategory).length === 0 ? (
                <p className="text-gray-500 text-sm">Aucune depense</p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(expensesByCategory)
                    .sort((a, b) => b[1].total - a[1].total)
                    .map(([cat, data]) => (
                      <div key={cat}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-gray-700">{data.icon ? `${data.icon} ` : ''}{cat}</span>
                          <span className="font-bold text-red-600">{formatCurrency(data.total)}</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2">
                          <div className="bg-red-500 rounded-full h-2" style={{ width: `${(data.total / maxExpCat) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Daily revenue chart */}
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-green-600" />
                Revenus journaliers
              </h2>
              {Object.keys(dailyRevenue).length === 0 ? (
                <p className="text-gray-500 text-sm">Aucun revenu</p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(dailyRevenue).map(([day, amount]) => (
                    <div key={day} className="flex items-center gap-3">
                      <span className="text-xs text-gray-500 w-12">{day}</span>
                      <div className="flex-1 bg-gray-100 rounded-full h-4">
                        <div
                          className="bg-green-500 rounded-full h-4 flex items-center justify-end pr-1"
                          style={{ width: `${Math.max(5, (amount / maxDailyRevenue) * 100)}%` }}
                        >
                          {(amount / maxDailyRevenue) > 0.3 && (
                            <span className="text-[10px] text-white font-medium">{(amount / 1000).toFixed(0)}k</span>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-gray-700 w-28 text-right">{formatCurrency(amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Cash flow summary */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Banknote className="w-5 h-5 text-indigo-600" />
              Flux de caisse
            </h2>
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-green-50 rounded-lg p-4 text-center">
                <ArrowUpCircle className="w-6 h-6 text-green-600 mx-auto mb-1" />
                <p className="text-xs text-gray-500">Entrees</p>
                <p className="text-lg font-bold text-green-600">{formatCurrency(cashIn)}</p>
                <p className="text-xs text-gray-400">{dateCash.filter(m => m.type === 'in' || m.type === 'deposit' || m.type === 'open').length} mouvement(s)</p>
              </div>
              <div className="bg-red-50 rounded-lg p-4 text-center">
                <ArrowDownCircle className="w-6 h-6 text-red-600 mx-auto mb-1" />
                <p className="text-xs text-gray-500">Sorties</p>
                <p className="text-lg font-bold text-red-600">{formatCurrency(cashOut)}</p>
                <p className="text-xs text-gray-400">{dateCash.filter(m => m.type === 'out' || m.type === 'withdrawal' || m.type === 'close').length} mouvement(s)</p>
              </div>
              <div className={`${cashBalance >= 0 ? 'bg-indigo-50' : 'bg-orange-50'} rounded-lg p-4 text-center`}>
                <Banknote className={`w-6 h-6 ${cashBalance >= 0 ? 'text-indigo-600' : 'text-orange-600'} mx-auto mb-1`} />
                <p className="text-xs text-gray-500">Solde</p>
                <p className={`text-lg font-bold ${cashBalance >= 0 ? 'text-indigo-600' : 'text-orange-600'}`}>{formatCurrency(cashBalance)}</p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
