import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { zonesAPI, tablesAPI, resetAllTables, updateTableStatus } from '../api/restaurant';
import { MapPin, Plus, Edit2, Trash2, X, Filter, LayoutGrid, RotateCcw, CheckCircle, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Zones() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('tables');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [zoneModal, setZoneModal] = useState(false);
  const [editZone, setEditZone] = useState(null);
  const [tableModal, setTableModal] = useState(false);
  const [editTable, setEditTable] = useState(null);

  const { data: zones = [], isLoading: loadingZones } = useQuery({
    queryKey: ['zones', selectedRestaurant],
    queryFn: () => zonesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: tables = [], isLoading: loadingTables } = useQuery({
    queryKey: ['tables', selectedRestaurant],
    queryFn: () => tablesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  // Zone mutations
  const createZone = useMutation({
    mutationFn: (d) => zonesAPI.create(selectedRestaurant, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['zones'] }); toast.success('Zone creee'); setZoneModal(false); setEditZone(null); },
    onError: () => toast.error('Erreur'),
  });
  const updateZone = useMutation({
    mutationFn: ({ id, ...d }) => zonesAPI.update(selectedRestaurant, id, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['zones'] }); toast.success('Zone modifiee'); setZoneModal(false); setEditZone(null); },
    onError: () => toast.error('Erreur'),
  });
  const deleteZone = useMutation({
    mutationFn: (id) => zonesAPI.remove(selectedRestaurant, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['zones'] }); toast.success('Zone supprimee'); },
    onError: () => toast.error('Erreur'),
  });

  // Table mutations
  const createTable = useMutation({
    mutationFn: (d) => tablesAPI.create(selectedRestaurant, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Table creee'); setTableModal(false); setEditTable(null); },
    onError: () => toast.error('Erreur'),
  });
  const updateTable = useMutation({
    mutationFn: ({ id, ...d }) => tablesAPI.update(selectedRestaurant, id, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Table modifiee'); setTableModal(false); setEditTable(null); },
    onError: () => toast.error('Erreur'),
  });
  const deleteTable = useMutation({
    mutationFn: (id) => tablesAPI.remove(selectedRestaurant, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Table supprimee'); },
    onError: () => toast.error('Erreur'),
  });

  // Changer le statut d'une table
  const changeTableStatus = useMutation({
    mutationFn: ({ id, status }) => updateTableStatus(selectedRestaurant, id, status),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Statut mis a jour'); },
    onError: () => toast.error('Erreur'),
  });

  // Reset toutes les tables
  const resetTables = useMutation({
    mutationFn: () => resetAllTables(selectedRestaurant),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Toutes les tables sont libres'); },
    onError: () => toast.error('Erreur'),
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const filteredTables = zoneFilter === 'all'
    ? tables
    : tables.filter(t => t.zone_id === zoneFilter || t.zone === zoneFilter);

  const getStatusStyle = (status) => {
    if (status === 'free' || status === 'available') return 'bg-green-100 text-green-700';
    if (status === 'occupied') return 'bg-red-100 text-red-700';
    if (status === 'waiting_payment') return 'bg-yellow-100 text-yellow-700';
    return 'bg-gray-100 text-gray-700';
  };

  const getStatusLabel = (status) => {
    if (status === 'free' || status === 'available') return 'Libre';
    if (status === 'occupied') return 'Occupee';
    if (status === 'waiting_payment') return 'Attente paiement';
    return status || '-';
  };

  const handleZoneSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    data.is_active = fd.has('is_active') ? 1 : 0;
    if (editZone) updateZone.mutate({ id: editZone.id, ...data });
    else createZone.mutate(data);
  };

  const handleTableSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    if (data.capacity) data.capacity = Number(data.capacity);
    if (data.zone_id === '') data.zone_id = null;
    if (editTable) updateTable.mutate({ id: editTable.id, ...data });
    else createTable.mutate(data);
  };

  const freeTables = tables.filter(t => t.status === 'free' || t.status === 'available').length;
  const occupiedTables = tables.filter(t => t.status === 'occupied').length;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Zones & Tables</h1>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Zones</p>
          <p className="text-2xl font-bold text-gray-900">{zones.length}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Tables</p>
          <p className="text-2xl font-bold text-gray-900">{tables.length}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Libres</p>
          <p className="text-2xl font-bold text-green-600">{freeTables}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Occupees</p>
          <p className="text-2xl font-bold text-red-600">{occupiedTables}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveTab('tables')}
          className={`flex items-center gap-2 px-4 py-2 text-sm rounded-lg ${activeTab === 'tables' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          <LayoutGrid className="w-4 h-4" /> Tables ({tables.length})
        </button>
        <button
          onClick={() => setActiveTab('zones')}
          className={`flex items-center gap-2 px-4 py-2 text-sm rounded-lg ${activeTab === 'zones' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          <MapPin className="w-4 h-4" /> Zones ({zones.length})
        </button>
      </div>

      {activeTab === 'tables' ? (
        <>
          {/* Zone filter + Add */}
          <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
            <div className="flex gap-2 items-center flex-wrap">
              <Filter className="w-4 h-4 text-gray-400" />
              <button
                onClick={() => setZoneFilter('all')}
                className={`px-3 py-1.5 text-sm rounded-lg ${zoneFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                Toutes
              </button>
              {zones.map(z => (
                <button
                  key={z.id}
                  onClick={() => setZoneFilter(z.id)}
                  className={`px-3 py-1.5 text-sm rounded-lg flex items-center gap-1.5 ${zoneFilter === z.id ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                >
                  {z.color && <span className="w-3 h-3 rounded-full" style={{ backgroundColor: z.color }} />}
                  {z.name}
                </button>
              ))}
            </div>
            <button
              onClick={() => { if (confirm('Remettre toutes les tables en statut "Libre" ?')) resetTables.mutate(); }}
              className="flex items-center gap-2 px-4 py-2 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600"
              disabled={resetTables.isPending}
            >
              <RotateCcw className="w-4 h-4" /> Reset tables
            </button>
            <button
              onClick={() => { setEditTable(null); setTableModal(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" /> Ajouter une table
            </button>
          </div>

          {/* Tables grid */}
          {loadingTables ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
            </div>
          ) : filteredTables.length === 0 ? (
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
              <LayoutGrid className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Aucune table.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredTables.map((t, i) => {
                const zone = zones.find(z => z.id === t.zone_id);
                return (
                  <div key={t.id || i} className="bg-white rounded-lg border border-gray-200 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-gray-900">{t.table_name || t.name}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusStyle(t.status)}`}>
                        {getStatusLabel(t.status)}
                      </span>
                    </div>
                    <div className="space-y-1 text-sm text-gray-500">
                      <p>Capacite: {t.capacity || '-'} places</p>
                      {zone && (
                        <p className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: zone.color || '#6366f1' }} />
                          {zone.name}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-2 border-t">
                      {/* Boutons de statut */}
                      <div className="flex gap-1">
                        <button
                          onClick={() => changeTableStatus.mutate({ id: t.id, status: 'free' })}
                          className={`p-1.5 rounded ${t.status === 'free' || t.status === 'available' ? 'bg-green-100 text-green-600' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}`}
                          title="Marquer libre"
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => changeTableStatus.mutate({ id: t.id, status: 'occupied' })}
                          className={`p-1.5 rounded ${t.status === 'occupied' ? 'bg-red-100 text-red-600' : 'text-gray-400 hover:text-red-600 hover:bg-red-50'}`}
                          title="Marquer occupee"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                      {/* Boutons actions */}
                      <div className="flex gap-1">
                        <button
                          onClick={() => { setEditTable(t); setTableModal(true); }}
                          className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { if (confirm(`Supprimer "${t.table_name || t.name}" ?`)) deleteTable.mutate(t.id); }}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Zones tab */
        <>
          <div className="flex justify-end mb-4">
            <button
              onClick={() => { setEditZone(null); setZoneModal(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" /> Ajouter une zone
            </button>
          </div>

          {loadingZones ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
            </div>
          ) : zones.length === 0 ? (
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
              <MapPin className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Aucune zone creee.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {zones.map((z, i) => {
                const zoneTables = tables.filter(t => t.zone_id === z.id);
                return (
                  <div key={z.id || i} className="bg-white rounded-lg border border-gray-200 p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full" style={{ backgroundColor: z.color || '#6366f1' }} />
                        <h3 className="font-semibold text-gray-900">{z.name}</h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${z.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {z.is_active ? 'Active' : 'Inactive'}
                        </span>
                        <button
                          onClick={() => { setEditZone(z); setZoneModal(true); }}
                          className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { if (confirm(`Supprimer "${z.name}" ?`)) deleteZone.mutate(z.id); }}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {z.description && <p className="text-sm text-gray-500 mb-2">{z.description}</p>}
                    <p className="text-sm text-gray-600">{zoneTables.length} table(s)</p>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Zone Modal */}
      {zoneModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">{editZone ? 'Modifier la zone' : 'Nouvelle zone'}</h3>
              <button onClick={() => { setZoneModal(false); setEditZone(null); }} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleZoneSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
                <input name="name" defaultValue={editZone?.name} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <input name="description" defaultValue={editZone?.description} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Couleur</label>
                <input name="color" type="color" defaultValue={editZone?.color || '#3498db'} className="w-16 h-10 border border-gray-300 rounded-lg" />
              </div>
              <div>
                <label className="flex items-center gap-2">
                  <input name="is_active" type="checkbox" defaultChecked={editZone ? editZone.is_active : true} value="1" />
                  <span className="text-sm">Active</span>
                </label>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                  {editZone ? 'Modifier' : 'Ajouter'}
                </button>
                <button type="button" onClick={() => { setZoneModal(false); setEditZone(null); }} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Table Modal */}
      {tableModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">{editTable ? 'Modifier la table' : 'Nouvelle table'}</h3>
              <button onClick={() => { setTableModal(false); setEditTable(null); }} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleTableSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom de la table</label>
                <input name="table_name" defaultValue={editTable?.table_name || editTable?.name} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Capacite</label>
                <input name="capacity" type="number" defaultValue={editTable?.capacity || 4} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Zone</label>
                <select name="zone_id" defaultValue={editTable?.zone_id || ''} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500">
                  <option value="">-- Sans zone --</option>
                  {zones.map(z => (
                    <option key={z.id} value={z.id}>{z.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                  {editTable ? 'Modifier' : 'Ajouter'}
                </button>
                <button type="button" onClick={() => { setTableModal(false); setEditTable(null); }} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
