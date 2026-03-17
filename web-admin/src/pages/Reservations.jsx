import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { reservationsAPI, tablesAPI } from '../api/restaurant';
import {
  CalendarDays, Plus, Edit2, Trash2, X, Users, Clock, Phone, Mail,
  CheckCircle, XCircle, AlertCircle, Filter
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';
import toast from 'react-hot-toast';

export default function Reservations() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [dateFilter, setDateFilter] = useState({ filter: 'week' });
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  const { data: reservations = [], isLoading } = useQuery({
    queryKey: ['reservations', selectedRestaurant],
    queryFn: () => reservationsAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: tables = [] } = useQuery({
    queryKey: ['tables', selectedRestaurant],
    queryFn: () => tablesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const createReservation = useMutation({
    mutationFn: (d) => reservationsAPI.create(selectedRestaurant, d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      toast.success('Reservation creee');
      closeModal();
    },
    onError: () => toast.error('Erreur lors de la creation'),
  });

  const updateReservation = useMutation({
    mutationFn: ({ id, ...d }) => reservationsAPI.update(selectedRestaurant, id, d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      toast.success('Reservation modifiee');
      closeModal();
    },
    onError: () => toast.error('Erreur lors de la modification'),
  });

  const deleteReservation = useMutation({
    mutationFn: (id) => reservationsAPI.remove(selectedRestaurant, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      toast.success('Reservation annulee');
    },
    onError: () => toast.error('Erreur lors de l\'annulation'),
  });

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Selectionnez un restaurant</p>;
  }

  const closeModal = () => {
    setModalOpen(false);
    setEditItem(null);
  };

  // Filter reservations by date and status
  const filtered = reservations.filter(r => {
    const reservationDate = r.reservation_date || r.date;
    if (!reservationDate) return true;

    // Date filter
    const ts = new Date(reservationDate).getTime();
    const inDateRange = ts >= dateRange.start && ts <= dateRange.end;

    // Status filter
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;

    return inDateRange && matchesStatus;
  });

  // Stats
  const confirmedCount = filtered.filter(r => r.status === 'confirmed').length;
  const pendingCount = filtered.filter(r => r.status === 'pending').length;
  const cancelledCount = filtered.filter(r => r.status === 'cancelled').length;
  const totalGuests = filtered.reduce((sum, r) => sum + (r.party_size || r.guests || 0), 0);

  const getStatusStyle = (status) => {
    switch (status) {
      case 'confirmed': return 'bg-green-100 text-green-700';
      case 'pending': return 'bg-yellow-100 text-yellow-700';
      case 'cancelled': return 'bg-red-100 text-red-700';
      case 'completed': return 'bg-blue-100 text-blue-700';
      case 'no_show': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'confirmed': return 'Confirmee';
      case 'pending': return 'En attente';
      case 'cancelled': return 'Annulee';
      case 'completed': return 'Terminee';
      case 'no_show': return 'Non presente';
      default: return status || '-';
    }
  };

  const formatDate = (date) => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  };

  const formatTime = (time) => {
    if (!time) return '-';
    return time.substring(0, 5);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());

    if (data.party_size) data.party_size = Number(data.party_size);
    if (data.table_id === '') data.table_id = null;

    if (editItem) {
      updateReservation.mutate({ id: editItem.id, ...data });
    } else {
      data.status = 'pending';
      createReservation.mutate(data);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Reservations</h1>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total</p>
              <p className="text-xl font-bold text-gray-900">{filtered.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-green-50 text-green-600">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Confirmees</p>
              <p className="text-xl font-bold text-green-600">{confirmedCount}</p>
            </div>
          </div>
        </div>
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
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-blue-50 text-blue-600">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Couverts</p>
              <p className="text-xl font-bold text-blue-600">{totalGuests}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <DateRangePicker value={dateFilter} onChange={setDateFilter} showCustom={true} />

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          {['all', 'pending', 'confirmed', 'cancelled'].map(status => (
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

        <button
          onClick={() => { setEditItem(null); setModalOpen(true); }}
          className="ml-auto flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" /> Nouvelle reservation
        </button>
      </div>

      {/* Reservations list */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <CalendarDays className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucune reservation pour cette periode.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['Date', 'Heure', 'Client', 'Contact', 'Couverts', 'Table', 'Statut', ''].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filtered.map((r, i) => {
                  const table = tables.find(t => t.id === r.table_id);
                  return (
                    <tr key={r.id || i} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                        {formatDate(r.reservation_date || r.date)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatTime(r.reservation_time || r.time)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {r.customer_name || r.name || '-'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        <div className="space-y-0.5">
                          {r.customer_phone && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {r.customer_phone}
                            </span>
                          )}
                          {r.customer_email && (
                            <span className="flex items-center gap-1">
                              <Mail className="w-3 h-3" /> {r.customer_email}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-gray-400" />
                          {r.party_size || r.guests || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {table?.table_name || table?.name || r.table_name || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusStyle(r.status)}`}>
                          {getStatusLabel(r.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => { setEditItem(r); setModalOpen(true); }}
                            className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm('Annuler cette reservation ?')) {
                                deleteReservation.mutate(r.id);
                              }
                            }}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-white">
              <h3 className="text-lg font-semibold">
                {editItem ? 'Modifier la reservation' : 'Nouvelle reservation'}
              </h3>
              <button onClick={closeModal} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                  <input
                    name="reservation_date"
                    type="date"
                    defaultValue={editItem?.reservation_date || editItem?.date || ''}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Heure</label>
                  <input
                    name="reservation_time"
                    type="time"
                    defaultValue={editItem?.reservation_time || editItem?.time || ''}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom du client</label>
                <input
                  name="customer_name"
                  defaultValue={editItem?.customer_name || editItem?.name || ''}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Telephone</label>
                  <input
                    name="customer_phone"
                    type="tel"
                    defaultValue={editItem?.customer_phone || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input
                    name="customer_email"
                    type="email"
                    defaultValue={editItem?.customer_email || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de couverts</label>
                  <input
                    name="party_size"
                    type="number"
                    min="1"
                    defaultValue={editItem?.party_size || editItem?.guests || 2}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Table</label>
                  <select
                    name="table_id"
                    defaultValue={editItem?.table_id || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- Choisir --</option>
                    {tables.map(t => (
                      <option key={t.id} value={t.id}>{t.table_name || t.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {editItem && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Statut</label>
                  <select
                    name="status"
                    defaultValue={editItem?.status || 'pending'}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="pending">En attente</option>
                    <option value="confirmed">Confirmee</option>
                    <option value="cancelled">Annulee</option>
                    <option value="completed">Terminee</option>
                    <option value="no_show">Non presente</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  name="notes"
                  rows={2}
                  defaultValue={editItem?.notes || ''}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  placeholder="Allergies, demandes speciales..."
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  {editItem ? 'Modifier' : 'Creer'}
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
