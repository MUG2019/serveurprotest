import { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getOrders, getOrderById, getPayments, getPaymentStats, getOrderTypeStats, getOrderPayments, getBillSessionPayments } from '../api/restaurant';
import {
  ShoppingCart, DollarSign, Clock, CheckCircle, XCircle, Eye, X,
  User, MapPin, CreditCard, Receipt, Package, PieChart, TrendingUp
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';
import { formatDate } from '../utils/dateUtils';

export default function SalesHistory() {
  const { selectedRestaurant } = useAuth();
  const [dateFilter, setDateFilter] = useState({ filter: 'today' });
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderPayments, setOrderPayments] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  // Charger les paiements quand une commande est sélectionnée
  useEffect(() => {
    if (selectedOrder && selectedRestaurant) {
      setLoadingPayments(true);
      // Essayer d'abord par bill_session_id, sinon par order_id
      const fetchPayments = async () => {
        try {
          let payments = [];
          if (selectedOrder.bill_session_id) {
            payments = await getBillSessionPayments(selectedRestaurant, selectedOrder.bill_session_id);
          }
          if (!payments || payments.length === 0) {
            payments = await getOrderPayments(selectedRestaurant, selectedOrder.id);
          }
          setOrderPayments(payments || []);
        } catch (error) {
          console.error('Erreur chargement paiements:', error);
          setOrderPayments([]);
        } finally {
          setLoadingPayments(false);
        }
      };
      fetchPayments();
    } else {
      setOrderPayments([]);
    }
  }, [selectedOrder, selectedRestaurant]);

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  const { data: ordersData, isLoading } = useQuery({
    queryKey: ['orders', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getOrders(selectedRestaurant, { start: dateRange.start, end: dateRange.end, limit: 500 }),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000, // Rafraîchir toutes les 30 secondes
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['payments', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getPayments(selectedRestaurant, { start: dateRange.start, end: dateRange.end }),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  // Stats de paiement par méthode (comme le mobile)
  const { data: paymentStats = [] } = useQuery({
    queryKey: ['payment-stats', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getPaymentStats(selectedRestaurant, dateRange.start, dateRange.end),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  // Stats par type de commande (comme le mobile)
  const { data: orderTypeStats = [] } = useQuery({
    queryKey: ['order-type-stats', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getOrderTypeStats(selectedRestaurant, dateRange.start, dateRange.end),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Sélectionnez un restaurant</p>;

  const orders = useMemo(() => ordersData?.data || [], [ordersData]);

  // Filter by status
  const filteredOrders = statusFilter === 'all'
    ? orders
    : orders.filter(o => {
        if (statusFilter === 'paid') return o.status === 'paid' || o.status === 'completed' || o.status === 'served';
        if (statusFilter === 'pending') return o.status === 'pending' || o.status === 'in_progress';
        if (statusFilter === 'cancelled') return o.status === 'cancelled';
        return true;
      });

  // Calculate stats
  const paidOrders = orders.filter(o => o.status === 'paid' || o.status === 'completed' || o.status === 'served');
  const pendingOrders = orders.filter(o => o.status === 'pending' || o.status === 'in_progress');
  const cancelledOrders = orders.filter(o => o.status === 'cancelled');
  const totalRevenue = paidOrders.reduce((s, o) => s + (o.total_amount || o.total || 0), 0);
  const avgTicket = paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const getStatusStyle = (status) => {
    if (status === 'completed' || status === 'paid' || status === 'served') {
      return 'bg-green-100 text-green-700';
    }
    if (status === 'cancelled') {
      return 'bg-red-100 text-red-700';
    }
    return 'bg-yellow-100 text-yellow-700';
  };

  const getStatusLabel = (status) => {
    if (status === 'completed' || status === 'paid' || status === 'served') return 'Payé';
    if (status === 'cancelled') return 'Annulé';
    if (status === 'pending') return 'En attente';
    if (status === 'in_progress') return 'En cours';
    return status || '-';
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Historique des ventes</h1>

      {/* Date filter */}
      <DateRangePicker
        value={dateFilter}
        onChange={setDateFilter}
        showCustom={true}
        className="mb-6"
      />

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Total</p>
              <p className="text-xl font-bold text-gray-900">{orders.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-green-50 text-green-600">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Payées</p>
              <p className="text-xl font-bold text-green-600">{paidOrders.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-yellow-50 text-yellow-600">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-gray-500">En attente</p>
              <p className="text-xl font-bold text-yellow-600">{pendingOrders.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-green-50 text-green-600">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-gray-500">CA</p>
              <p className="text-lg font-bold text-green-600">{formatCurrency(totalRevenue)}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-blue-50 text-blue-600">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Ticket moyen</p>
              <p className="text-lg font-bold text-gray-900">{formatCurrency(avgTicket)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Stats breakdown - Payment and Order Type */}
      {(paymentStats.length > 0 || orderTypeStats.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {/* Payment Stats */}
          {paymentStats.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-indigo-600" />
                Par mode de paiement
              </h3>
              <div className="space-y-2">
                {paymentStats.map((stat, idx) => {
                  const total = paymentStats.reduce((s, p) => s + (p.total || p.amount || 0), 0);
                  const pct = total > 0 ? Math.round(((stat.total || stat.amount || 0) / total) * 100) : 0;
                  return (
                    <div key={idx} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-3 h-3 rounded-full ${['bg-indigo-500', 'bg-green-500', 'bg-orange-500', 'bg-blue-500'][idx % 4]}`} />
                        <span className="text-sm text-gray-700">{stat.payment_method || stat.method || 'Autre'}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold">{formatCurrency(stat.total || stat.amount || 0)}</span>
                        <span className="text-xs text-gray-400 ml-2">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Order Type Stats */}
          {orderTypeStats.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <PieChart className="w-4 h-4 text-blue-600" />
                Par type de commande
              </h3>
              <div className="space-y-2">
                {orderTypeStats.map((stat, idx) => {
                  const total = orderTypeStats.reduce((s, t) => s + (t.count || 0), 0);
                  const pct = total > 0 ? Math.round(((stat.count || 0) / total) * 100) : 0;
                  const typeLabel = stat.order_type === 'dine_in' ? 'Sur place' :
                                    stat.order_type === 'takeaway' ? 'À emporter' :
                                    stat.order_type === 'delivery' ? 'Livraison' :
                                    stat.order_type || 'Autre';
                  return (
                    <div key={idx} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-3 h-3 rounded-full ${['bg-blue-500', 'bg-yellow-500', 'bg-purple-500', 'bg-green-500'][idx % 4]}`} />
                        <span className="text-sm text-gray-700">{typeLabel}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold">{stat.count || 0}</span>
                        <span className="text-xs text-gray-400 ml-2">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Status filter */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {[
          { value: 'all', label: 'Toutes' },
          { value: 'paid', label: `Payées (${paidOrders.length})` },
          { value: 'pending', label: `En attente (${pendingOrders.length})` },
          { value: 'cancelled', label: `Annulées (${cancelledOrders.length})` },
        ].map((f) => (
          <button
            key={f.value}
            onClick={() => setStatusFilter(f.value)}
            className={`px-4 py-2 text-sm rounded-lg transition-colors ${
              statusFilter === f.value ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Orders table */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <ShoppingCart className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucune commande pour cette période.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto max-h-[60vh]">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  {['Date', 'N°', 'Table', 'Serveur', 'Type', 'Total', 'Statut', 'Paiement', ''].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredOrders.map((o, i) => (
                  <tr key={o.id || i} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm whitespace-nowrap">
                      {formatDate(o.created_at, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-indigo-600">
                      #{o.order_number || o.id?.slice(0, 8) || i + 1}
                    </td>
                    <td className="px-4 py-3 text-sm">{o.table_name || o.table_number || '-'}</td>
                    <td className="px-4 py-3 text-sm">{o.server_name || o.waiter_name || o.created_by || '-'}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-600">
                        {o.order_type === 'dine_in' ? 'Sur place' :
                         o.order_type === 'takeaway' ? 'Emporter' :
                         o.order_type === 'delivery' ? 'Livraison' :
                         o.order_type || 'Sur place'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm font-bold">{formatCurrency(o.total_amount || o.total)}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusStyle(o.status)}`}>
                        {getStatusLabel(o.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{o.payment_method || '-'}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setSelectedOrder(o)}
                        className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                        title="Voir détails"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Order detail modal */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">
                Commande #{selectedOrder.order_number || selectedOrder.id?.slice(0, 8)}
              </h3>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto max-h-[calc(90vh-120px)]">
              {/* Order info */}
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="w-4 h-4 text-gray-400" />
                  <span>{formatDate(selectedOrder.created_at)}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <MapPin className="w-4 h-4 text-gray-400" />
                  <span>Table: {selectedOrder.table_name || selectedOrder.table_number || '-'}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <User className="w-4 h-4 text-gray-400" />
                  <span>{selectedOrder.server_name || selectedOrder.waiter_name || selectedOrder.created_by || '-'}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusStyle(selectedOrder.status)}`}>
                    {getStatusLabel(selectedOrder.status)}
                  </span>
                </div>
              </div>

              {/* Order items */}
              {selectedOrder.items && selectedOrder.items.length > 0 && (
                <div className="mb-4">
                  <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Articles ({selectedOrder.items.length})
                  </h4>
                  <div className="bg-gray-50 rounded-lg divide-y divide-gray-200">
                    {selectedOrder.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3">
                        <div>
                          <p className="font-medium text-gray-900">{item.name || item.menu_item_name}</p>
                          <p className="text-xs text-gray-500">Qté: {item.quantity}</p>
                        </div>
                        <p className="font-medium">{formatCurrency((item.price || item.unit_price) * item.quantity)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Payment info */}
              <div className="mb-4">
                <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2">
                  <CreditCard className="w-4 h-4" />
                  Paiement
                </h4>
                <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Sous-total</span>
                    <span>{formatCurrency(selectedOrder.subtotal || selectedOrder.total_amount || selectedOrder.total)}</span>
                  </div>
                  {selectedOrder.discount > 0 && (
                    <div className="flex justify-between text-sm text-green-600">
                      <span>Remise</span>
                      <span>-{formatCurrency(selectedOrder.discount)}</span>
                    </div>
                  )}
                  {selectedOrder.tax > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">TVA</span>
                      <span>{formatCurrency(selectedOrder.tax)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-gray-200">
                    <span className="font-bold">Total</span>
                    <span className="font-bold text-lg">{formatCurrency(selectedOrder.total_amount || selectedOrder.total)}</span>
                  </div>
                </div>

                {/* Détail des paiements */}
                {loadingPayments ? (
                  <div className="mt-3 flex justify-center py-2">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-600"></div>
                  </div>
                ) : orderPayments.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase">Paiements effectués ({orderPayments.length})</p>
                    <div className="space-y-2">
                      {orderPayments.map((payment, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-green-50 rounded-lg p-2">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                              <CreditCard className="w-3 h-3 text-green-600" />
                            </div>
                            <div>
                              <p className="text-sm font-medium text-green-700">{payment.payment_method_name || payment.method || 'Paiement'}</p>
                              <p className="text-xs text-gray-500">
                                {formatDate(payment.created_at, { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </div>
                          <span className="font-bold text-green-600">{formatCurrency(payment.amount)}</span>
                        </div>
                      ))}
                      <div className="flex justify-between pt-2 border-t border-gray-200">
                        <span className="text-sm text-gray-500">Total payé</span>
                        <span className="font-bold text-green-600">
                          {formatCurrency(orderPayments.reduce((s, p) => s + (p.amount || 0), 0))}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : selectedOrder.payment_method ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-gray-500 mb-2 uppercase">Mode de paiement</p>
                    <div className="flex items-center justify-between bg-green-50 rounded-lg p-2">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-green-600" />
                        <span className="font-medium text-green-700">{selectedOrder.payment_method}</span>
                      </div>
                      <span className="font-bold text-green-600">{formatCurrency(selectedOrder.total_amount || selectedOrder.total)}</span>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Notes */}
              {selectedOrder.notes && (
                <div className="bg-yellow-50 rounded-lg p-3">
                  <p className="text-sm text-yellow-800">
                    <strong>Notes:</strong> {selectedOrder.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 border-t bg-gray-50">
              <button
                onClick={() => setSelectedOrder(null)}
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
