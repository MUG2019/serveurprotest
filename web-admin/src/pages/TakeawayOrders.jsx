import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { takeawayAPI } from '../api/restaurant';
import {
  ShoppingBag, Plus, Eye, X, Phone, Clock, User, MapPin,
  CheckCircle, XCircle, AlertCircle, Truck, Package, Filter, RefreshCw
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';
import toast from 'react-hot-toast';

export default function TakeawayOrders() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [dateFilter, setDateFilter] = useState({ filter: 'today' });
  const [statusFilter, setStatusFilter] = useState('all');
  const [detailModal, setDetailModal] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(Date.now());

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setLastRefresh(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['takeaway-orders', selectedRestaurant, lastRefresh],
    queryFn: () => takeawayAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }) => takeawayAPI.updateStatus(selectedRestaurant, id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['takeaway-orders'] });
      toast.success('Statut mis a jour');
    },
    onError: () => toast.error('Erreur lors de la mise a jour'),
  });

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Selectionnez un restaurant</p>;
  }

  // Filter orders
  const filtered = orders.filter(o => {
    const ts = o.created_at || o.order_date;
    if (!ts) return true;

    // Date filter
    const orderTs = typeof ts === 'number' ? ts : new Date(ts).getTime();
    const inDateRange = orderTs >= dateRange.start && orderTs <= dateRange.end;

    // Status filter
    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;

    return inDateRange && matchesStatus;
  });

  // Stats
  const pendingCount = filtered.filter(o => o.status === 'pending' || o.status === 'confirmed').length;
  const preparingCount = filtered.filter(o => o.status === 'preparing' || o.status === 'in_progress').length;
  const readyCount = filtered.filter(o => o.status === 'ready').length;
  const completedCount = filtered.filter(o => o.status === 'completed' || o.status === 'delivered').length;
  const totalRevenue = filtered.reduce((sum, o) => sum + (o.total_amount || o.total || 0), 0);

  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const getStatusStyle = (status) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-700';
      case 'confirmed': return 'bg-blue-100 text-blue-700';
      case 'preparing':
      case 'in_progress': return 'bg-orange-100 text-orange-700';
      case 'ready': return 'bg-green-100 text-green-700';
      case 'completed':
      case 'delivered': return 'bg-gray-100 text-gray-700';
      case 'cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'pending': return 'En attente';
      case 'confirmed': return 'Confirmee';
      case 'preparing':
      case 'in_progress': return 'En preparation';
      case 'ready': return 'Prete';
      case 'completed':
      case 'delivered': return 'Livree';
      case 'cancelled': return 'Annulee';
      default: return status || '-';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending': return AlertCircle;
      case 'confirmed': return CheckCircle;
      case 'preparing':
      case 'in_progress': return Package;
      case 'ready': return ShoppingBag;
      case 'completed':
      case 'delivered': return Truck;
      case 'cancelled': return XCircle;
      default: return Package;
    }
  };

  const formatTime = (ts) => {
    if (!ts) return '-';
    const date = typeof ts === 'number' ? new Date(ts) : new Date(ts);
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDateTime = (ts) => {
    if (!ts) return '-';
    const date = typeof ts === 'number' ? new Date(ts) : new Date(ts);
    return date.toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const nextStatuses = {
    'pending': ['confirmed', 'cancelled'],
    'confirmed': ['preparing', 'cancelled'],
    'preparing': ['ready', 'cancelled'],
    'in_progress': ['ready', 'cancelled'],
    'ready': ['completed', 'cancelled'],
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Commandes a emporter</h1>
        <button
          onClick={() => setLastRefresh(Date.now())}
          className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
          title="Actualiser"
        >
          <RefreshCw className="w-5 h-5" />
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-yellow-50 text-yellow-600">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">En attente</p>
              <p className="text-xl font-bold text-yellow-600">{pendingCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-orange-50 text-orange-600">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">En preparation</p>
              <p className="text-xl font-bold text-orange-600">{preparingCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-green-50 text-green-600">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Pretes</p>
              <p className="text-xl font-bold text-green-600">{readyCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-gray-50 text-gray-600">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Terminees</p>
              <p className="text-xl font-bold text-gray-600">{completedCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">CA</p>
              <p className="text-lg font-bold text-indigo-600">{formatCurrency(totalRevenue)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <DateRangePicker value={dateFilter} onChange={setDateFilter} showCustom={true} />

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          {['all', 'pending', 'preparing', 'ready', 'completed'].map(status => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                statusFilter === status
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {status === 'all' ? 'Toutes' : getStatusLabel(status)}
            </button>
          ))}
        </div>
      </div>

      {/* Orders grid */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucune commande a emporter pour cette periode.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((order, i) => {
            const StatusIcon = getStatusIcon(order.status);
            const availableNextStatuses = nextStatuses[order.status] || [];

            return (
              <div key={order.id || i} className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      #{order.order_number || order.id}
                    </h3>
                    <p className="text-sm text-gray-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTime(order.created_at || order.order_date)}
                    </p>
                  </div>
                  <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${getStatusStyle(order.status)}`}>
                    <StatusIcon className="w-3.5 h-3.5" />
                    {getStatusLabel(order.status)}
                  </span>
                </div>

                {/* Customer info */}
                <div className="space-y-1 mb-3 text-sm">
                  {(order.customer_name || order.client_name) && (
                    <p className="flex items-center gap-2 text-gray-700">
                      <User className="w-3.5 h-3.5 text-gray-400" />
                      {order.customer_name || order.client_name}
                    </p>
                  )}
                  {(order.customer_phone || order.phone) && (
                    <p className="flex items-center gap-2 text-gray-600">
                      <Phone className="w-3.5 h-3.5 text-gray-400" />
                      {order.customer_phone || order.phone}
                    </p>
                  )}
                  {order.pickup_time && (
                    <p className="flex items-center gap-2 text-gray-600">
                      <Clock className="w-3.5 h-3.5 text-gray-400" />
                      Retrait: {order.pickup_time}
                    </p>
                  )}
                </div>

                {/* Items preview */}
                {order.items && order.items.length > 0 && (
                  <div className="bg-gray-50 rounded-lg p-2 mb-3">
                    <p className="text-xs text-gray-500 mb-1">{order.items.length} article(s)</p>
                    <div className="text-sm text-gray-700 line-clamp-2">
                      {order.items.slice(0, 3).map((item, idx) => (
                        <span key={idx}>
                          {item.quantity}x {item.name || item.menu_item_name}
                          {idx < Math.min(order.items.length, 3) - 1 ? ', ' : ''}
                        </span>
                      ))}
                      {order.items.length > 3 && <span className="text-gray-400"> +{order.items.length - 3}</span>}
                    </div>
                  </div>
                )}

                {/* Total */}
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm text-gray-500">Total</span>
                  <span className="font-bold text-gray-900">
                    {formatCurrency(order.total_amount || order.total)}
                  </span>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setDetailModal(order)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
                  >
                    <Eye className="w-4 h-4" /> Details
                  </button>

                  {availableNextStatuses.length > 0 && (
                    <div className="flex gap-1">
                      {availableNextStatuses.map(nextStatus => (
                        <button
                          key={nextStatus}
                          onClick={() => updateStatus.mutate({ id: order.id, status: nextStatus })}
                          className={`px-3 py-2 text-sm rounded-lg ${
                            nextStatus === 'cancelled'
                              ? 'text-red-600 hover:bg-red-50'
                              : 'bg-indigo-600 text-white hover:bg-indigo-700'
                          }`}
                        >
                          {nextStatus === 'cancelled' ? (
                            <XCircle className="w-4 h-4" />
                          ) : (
                            getStatusLabel(nextStatus)
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {detailModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-white">
              <h3 className="text-lg font-semibold">
                Commande #{detailModal.order_number || detailModal.id}
              </h3>
              <button onClick={() => setDetailModal(null)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Status */}
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Statut</span>
                <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusStyle(detailModal.status)}`}>
                  {getStatusLabel(detailModal.status)}
                </span>
              </div>

              {/* Date/Time */}
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Date/Heure</span>
                <span className="text-sm font-medium">
                  {formatDateTime(detailModal.created_at || detailModal.order_date)}
                </span>
              </div>

              {/* Customer */}
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <h4 className="font-medium text-gray-900">Client</h4>
                {(detailModal.customer_name || detailModal.client_name) && (
                  <p className="flex items-center gap-2 text-sm text-gray-700">
                    <User className="w-4 h-4 text-gray-400" />
                    {detailModal.customer_name || detailModal.client_name}
                  </p>
                )}
                {(detailModal.customer_phone || detailModal.phone) && (
                  <p className="flex items-center gap-2 text-sm text-gray-600">
                    <Phone className="w-4 h-4 text-gray-400" />
                    {detailModal.customer_phone || detailModal.phone}
                  </p>
                )}
                {detailModal.address && (
                  <p className="flex items-center gap-2 text-sm text-gray-600">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    {detailModal.address}
                  </p>
                )}
              </div>

              {/* Items */}
              {detailModal.items && detailModal.items.length > 0 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Articles</h4>
                  <div className="border border-gray-200 rounded-lg divide-y">
                    {detailModal.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3">
                        <div>
                          <p className="font-medium text-gray-900">
                            {item.quantity}x {item.name || item.menu_item_name}
                          </p>
                          {item.notes && (
                            <p className="text-xs text-gray-500">{item.notes}</p>
                          )}
                        </div>
                        <span className="font-medium">
                          {formatCurrency((item.price || item.unit_price) * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Total */}
              <div className="flex items-center justify-between pt-2 border-t">
                <span className="font-semibold text-gray-900">Total</span>
                <span className="text-xl font-bold text-indigo-600">
                  {formatCurrency(detailModal.total_amount || detailModal.total)}
                </span>
              </div>

              {/* Notes */}
              {detailModal.notes && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <p className="text-sm text-yellow-800">{detailModal.notes}</p>
                </div>
              )}
            </div>

            <div className="p-4 border-t">
              <button
                onClick={() => setDetailModal(null)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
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
