import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getStaffPerformance, getOrders, usersAPI } from '../api/restaurant';
import { Users, Award, Activity, TrendingUp, DollarSign, ShoppingCart, Eye, X } from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';

const MEDALS = ['🥇', '🥈', '🥉'];

export default function StaffPerformance() {
  const { selectedRestaurant } = useAuth();
  const [dateFilter, setDateFilter] = useState({ filter: 'month' });
  const [selectedStaff, setSelectedStaff] = useState(null);

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  const { data: users = [], isLoading: loadingUsers } = useQuery({
    queryKey: ['users', selectedRestaurant],
    queryFn: () => usersAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: staffPerf } = useQuery({
    queryKey: ['staff-performance', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getStaffPerformance(selectedRestaurant, { start: dateRange.start, end: dateRange.end }),
    enabled: !!selectedRestaurant,
  });

  const { data: ordersData } = useQuery({
    queryKey: ['orders-staff', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getOrders(selectedRestaurant, { start: dateRange.start, end: dateRange.end, limit: 1000 }),
    enabled: !!selectedRestaurant,
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Sélectionnez un restaurant</p>;

  const isLoading = loadingUsers;
  const orders = ordersData?.data || [];

  // Build staff performance from orders
  const staffMap = {};
  orders.forEach(o => {
    const name = o.server_name || o.waiter_name || o.created_by || 'Inconnu';
    if (!staffMap[name]) {
      staffMap[name] = { orders: 0, revenue: 0, items: [] };
    }
    staffMap[name].orders++;
    staffMap[name].revenue += o.total_amount || o.total || 0;
    staffMap[name].items.push(o);
  });

  // Merge with backend perf data if available
  if (staffPerf && Array.isArray(staffPerf)) {
    staffPerf.forEach(sp => {
      const name = sp.username || sp.name;
      if (!staffMap[name]) {
        staffMap[name] = { orders: 0, revenue: 0, items: [] };
      }
      staffMap[name].orders = Math.max(staffMap[name].orders, sp.total_orders || 0);
      staffMap[name].revenue = Math.max(staffMap[name].revenue, sp.total_revenue || 0);
    });
  }

  // Build staff list with performance
  const staffWithPerf = users.map(u => {
    const name = u.username || u.name;
    const perf = staffMap[name] || { orders: 0, revenue: 0, items: [] };
    return {
      ...u,
      totalOrders: perf.orders,
      totalRevenue: perf.revenue,
      avgOrder: perf.orders > 0 ? Math.round(perf.revenue / perf.orders) : 0,
      orderItems: perf.items,
    };
  }).sort((a, b) => b.totalRevenue - a.totalRevenue);

  // Also add unknown staff from orders
  Object.entries(staffMap).forEach(([name, perf]) => {
    if (!staffWithPerf.find(s => (s.username || s.name) === name)) {
      staffWithPerf.push({
        id: name,
        username: name,
        name: name,
        role: 'server',
        totalOrders: perf.orders,
        totalRevenue: perf.revenue,
        avgOrder: perf.orders > 0 ? Math.round(perf.revenue / perf.orders) : 0,
        orderItems: perf.items,
      });
    }
  });

  // Re-sort after adding unknown staff
  staffWithPerf.sort((a, b) => b.totalRevenue - a.totalRevenue);

  const totalOrders = orders.length;
  const totalRevenue = orders.reduce((s, o) => s + (o.total_amount || o.total || 0), 0);
  const activeStaff = staffWithPerf.filter(s => s.totalOrders > 0).length;
  const maxRevenue = Math.max(...staffWithPerf.map(s => s.totalRevenue), 1);

  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const getRoleLabel = (role) => {
    const labels = {
      admin: 'Admin', server: 'Serveur', serveur: 'Serveur',
      kitchen: 'Cuisine', cuisine: 'Cuisine',
      stock_manager: 'Stock', gestionnaire_stock: 'Stock'
    };
    return labels[role] || role || '-';
  };

  const getRoleColor = (role) => {
    if (role === 'admin') return 'bg-purple-100 text-purple-700';
    if (role === 'server' || role === 'serveur') return 'bg-blue-100 text-blue-700';
    if (role === 'kitchen' || role === 'cuisine') return 'bg-orange-100 text-orange-700';
    if (role === 'stock_manager') return 'bg-green-100 text-green-700';
    return 'bg-gray-100 text-gray-700';
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Performance du personnel</h1>

      {/* Date filter */}
      <DateRangePicker
        value={dateFilter}
        onChange={setDateFilter}
        showCustom={true}
        className="mb-6"
      />

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Personnel</p>
                  <p className="text-xl font-bold text-gray-900">{users.length}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-green-50 text-green-600">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Actifs</p>
                  <p className="text-xl font-bold text-green-600">{activeStaff}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-blue-50 text-blue-600">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Commandes</p>
                  <p className="text-xl font-bold text-gray-900">{totalOrders}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-green-50 text-green-600">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">CA Total</p>
                  <p className="text-lg font-bold text-green-600">{formatCurrency(totalRevenue)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Staff ranking */}
          {staffWithPerf.length === 0 ? (
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
              <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Aucun personnel enregistré.</p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      {['Rang', 'Nom', 'Rôle', 'Commandes', 'CA', 'Panier moyen', 'Performance', ''].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {staffWithPerf.map((s, i) => (
                      <tr key={s.id || i} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-center">
                          {i < 3 && s.totalOrders > 0 ? (
                            <span className="text-2xl">{MEDALS[i]}</span>
                          ) : (
                            <span className="text-gray-400 font-medium">{i + 1}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900">{s.name || s.full_name || s.username}</p>
                          <p className="text-xs text-gray-400">@{s.username}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getRoleColor(s.role)}`}>
                            {getRoleLabel(s.role)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm font-bold text-gray-900">{s.totalOrders}</td>
                        <td className="px-4 py-3 text-sm font-bold text-green-600">{formatCurrency(s.totalRevenue)}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{formatCurrency(s.avgOrder)}</td>
                        <td className="px-4 py-3 w-40">
                          <div className="w-full bg-gray-100 rounded-full h-2.5">
                            <div
                              className={`h-2.5 rounded-full transition-all duration-500 ${
                                i === 0 ? 'bg-yellow-500' : i === 1 ? 'bg-gray-400' : i === 2 ? 'bg-orange-400' : 'bg-indigo-500'
                              }`}
                              style={{ width: `${Math.min(100, (s.totalRevenue / maxRevenue) * 100)}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {s.totalOrders > 0 && (
                            <button
                              onClick={() => setSelectedStaff(s)}
                              className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                              title="Voir détails"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Staff detail modal */}
      {selectedStaff && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">
                {selectedStaff.name || selectedStaff.username}
              </h3>
              <button onClick={() => setSelectedStaff(null)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto max-h-[calc(90vh-120px)]">
              <div className="flex items-center gap-3 mb-4">
                <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getRoleColor(selectedStaff.role)}`}>
                  {getRoleLabel(selectedStaff.role)}
                </span>
                {selectedStaff.email && <span className="text-sm text-gray-500">{selectedStaff.email}</span>}
              </div>

              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="bg-indigo-50 rounded-lg p-3 text-center">
                  <p className="text-xs text-gray-500">Commandes</p>
                  <p className="text-xl font-bold text-indigo-600">{selectedStaff.totalOrders}</p>
                </div>
                <div className="bg-green-50 rounded-lg p-3 text-center">
                  <p className="text-xs text-gray-500">CA</p>
                  <p className="text-lg font-bold text-green-600">{formatCurrency(selectedStaff.totalRevenue)}</p>
                </div>
                <div className="bg-blue-50 rounded-lg p-3 text-center">
                  <p className="text-xs text-gray-500">Moy.</p>
                  <p className="text-lg font-bold text-blue-600">{formatCurrency(selectedStaff.avgOrder)}</p>
                </div>
              </div>

              {/* Recent orders by this staff */}
              {selectedStaff.orderItems && selectedStaff.orderItems.length > 0 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Dernières commandes</h4>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {selectedStaff.orderItems.slice(0, 20).map((o, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg text-sm">
                        <div>
                          <p className="font-medium">#{o.order_number || o.id?.slice(0, 8)}</p>
                          <p className="text-xs text-gray-400">
                            {o.created_at ? new Date(o.created_at).toLocaleString('fr-FR', {
                              day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
                            }) : ''}
                          </p>
                        </div>
                        <p className="font-bold">{formatCurrency(o.total_amount || o.total)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 border-t bg-gray-50">
              <button
                onClick={() => setSelectedStaff(null)}
                className="w-full px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
