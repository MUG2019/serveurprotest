import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getAlerts, markAlertAsRead, markAllAlertsAsRead, stockAPI } from '../api/restaurant';
import {
  AlertTriangle, Package, TrendingDown, Bell, CheckCircle, Check, CheckCheck,
  Clock, ShoppingCart, CreditCard, Users, XCircle, Info
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function Alerts() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState('all'); // 'all' or 'unread'

  const { data: alerts = [], isLoading } = useQuery({
    queryKey: ['alerts', selectedRestaurant],
    queryFn: () => getAlerts(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: stock = [] } = useQuery({
    queryKey: ['stock', selectedRestaurant],
    queryFn: () => stockAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const markReadMutation = useMutation({
    mutationFn: (alertId) => markAlertAsRead(selectedRestaurant, alertId),
    onSuccess: () => {
      queryClient.invalidateQueries(['alerts', selectedRestaurant]);
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllAlertsAsRead(selectedRestaurant),
    onSuccess: () => {
      queryClient.invalidateQueries(['alerts', selectedRestaurant]);
      toast.success('Toutes les alertes marquées comme lues');
    },
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Sélectionnez un restaurant</p>;

  // Combine server alerts with generated stock alerts
  const allAlerts = [...alerts];

  // Generate additional stock alerts if not already present
  stock.forEach((item) => {
    const qty = item.current_stock ?? item.quantity ?? item.stock_quantity ?? 0;
    const minQty = item.min_stock_level ?? item.min_quantity ?? item.min_stock ?? 5;
    const existingAlert = alerts.find(a =>
      a.type === 'stock_low' && a.entity_id === item.id
    );

    if (qty <= minQty && !existingAlert) {
      allAlerts.push({
        id: `generated-stock-${item.id}`,
        type: 'stock',
        severity: qty <= 0 ? 'critical' : 'warning',
        title: qty <= 0 ? 'Rupture de stock' : 'Stock faible',
        message: `${item.name}: ${qty} ${item.unit || 'unités'} restant(es)${qty <= 0 ? ' - RUPTURE' : ` (min: ${minQty})`}`,
        is_read: false,
        created_at: Date.now(),
        category: 'Stock',
      });
    }
  });

  // Filter alerts
  const filteredAlerts = filter === 'unread'
    ? allAlerts.filter(a => !a.is_read)
    : allAlerts;

  // Sort by date (newest first) and unread first
  filteredAlerts.sort((a, b) => {
    if (a.is_read !== b.is_read) return a.is_read ? 1 : -1;
    return (b.created_at || 0) - (a.created_at || 0);
  });

  // Stats
  const unreadCount = allAlerts.filter(a => !a.is_read).length;
  const criticalCount = allAlerts.filter(a => a.severity === 'critical' || a.severity === 'high').length;
  const warningCount = allAlerts.filter(a => a.severity === 'warning' || a.severity === 'medium').length;

  const getAlertIcon = (alert) => {
    const type = alert.type || '';
    if (type.includes('stock')) return Package;
    if (type.includes('order')) return ShoppingCart;
    if (type.includes('payment')) return CreditCard;
    if (type.includes('user')) return Users;
    if (alert.severity === 'critical' || alert.severity === 'high') return AlertTriangle;
    if (alert.severity === 'warning' || alert.severity === 'medium') return Bell;
    return Info;
  };

  const getSeverityStyles = (severity) => {
    switch (severity) {
      case 'critical':
      case 'high':
        return {
          container: 'border-l-4 border-red-500 bg-red-50',
          icon: 'text-red-600',
          badge: 'bg-red-100 text-red-700'
        };
      case 'warning':
      case 'medium':
        return {
          container: 'border-l-4 border-yellow-500 bg-yellow-50',
          icon: 'text-yellow-600',
          badge: 'bg-yellow-100 text-yellow-700'
        };
      default:
        return {
          container: 'border-l-4 border-blue-500 bg-blue-50',
          icon: 'text-blue-600',
          badge: 'bg-blue-100 text-blue-700'
        };
    }
  };

  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return '';
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'À l\'instant';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `Il y a ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Il y a ${hours}h`;
    const days = Math.floor(hours / 24);
    return `Il y a ${days}j`;
  };

  const handleMarkAsRead = (alert) => {
    if (alert.id.toString().startsWith('generated-')) return; // Can't mark generated alerts
    if (alert.is_read) return;
    markReadMutation.mutate(alert.id);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Alertes</h1>
        {unreadCount > 0 && (
          <button
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isLoading}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            <CheckCheck className="w-4 h-4" />
            Tout marquer comme lu
          </button>
        )}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-red-50 text-red-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Critiques</p>
              <p className="text-xl font-bold text-red-600">{criticalCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-yellow-50 text-yellow-600">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Avertissements</p>
              <p className="text-xl font-bold text-yellow-600">{warningCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600">
              <XCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Non lues</p>
              <p className="text-xl font-bold text-indigo-600">{unreadCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-green-50 text-green-600">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total</p>
              <p className="text-xl font-bold text-gray-900">{allAlerts.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 text-sm rounded-full transition-colors ${
            filter === 'all'
              ? 'bg-indigo-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          Toutes ({allAlerts.length})
        </button>
        <button
          onClick={() => setFilter('unread')}
          className={`px-4 py-2 text-sm rounded-full transition-colors ${
            filter === 'unread'
              ? 'bg-indigo-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          Non lues ({unreadCount})
        </button>
      </div>

      {/* Alerts list */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <CheckCircle className="w-12 h-12 text-green-400 mx-auto mb-3" />
          <p className="text-gray-700 font-medium">
            {filter === 'unread' ? 'Aucune alerte non lue' : 'Tout est en ordre !'}
          </p>
          <p className="text-sm text-gray-400 mt-1">
            {filter === 'unread' ? 'Toutes les alertes ont été lues.' : 'Aucune alerte active pour le moment.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAlerts.map((alert) => {
            const Icon = getAlertIcon(alert);
            const styles = getSeverityStyles(alert.severity);
            const isGenerated = alert.id.toString().startsWith('generated-');

            return (
              <div
                key={alert.id}
                className={`rounded-lg p-4 ${styles.container} ${!alert.is_read ? 'ring-2 ring-indigo-200' : 'opacity-75'} cursor-pointer transition-all hover:shadow-md`}
                onClick={() => handleMarkAsRead(alert)}
              >
                <div className="flex items-start gap-3">
                  <Icon className={`w-5 h-5 mt-0.5 ${styles.icon}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={`font-medium text-gray-900 ${!alert.is_read ? '' : 'text-gray-600'}`}>
                        {alert.title}
                      </p>
                      {!alert.is_read && (
                        <span className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0"></span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full text-xs ${styles.badge}`}>
                        {alert.category || alert.type || 'Système'}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mt-0.5">{alert.message}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTimeAgo(alert.created_at)}
                      </span>
                      {alert.is_read && (
                        <span className="flex items-center gap-1 text-green-600">
                          <Check className="w-3 h-3" />
                          Lu
                        </span>
                      )}
                      {!alert.is_read && !isGenerated && (
                        <span className="text-indigo-600">Cliquez pour marquer comme lu</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
