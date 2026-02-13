import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { menuAPI, categoriesAPI } from '../api/restaurant';
import { Plus, Edit2, Trash2, X, Search, Filter, Package, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Menu() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [availFilter, setAvailFilter] = useState('all'); // all | available | unavailable

  const { data: menuItems = [], isLoading: loadingMenu } = useQuery({
    queryKey: ['menu', selectedRestaurant],
    queryFn: () => menuAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: categories = [], isLoading: loadingCategories } = useQuery({
    queryKey: ['categories', selectedRestaurant],
    queryFn: () => categoriesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const createMut = useMutation({
    mutationFn: (d) => menuAPI.create(selectedRestaurant, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['menu'] }); toast.success('Article cree'); closeModal(); },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...d }) => menuAPI.update(selectedRestaurant, id, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['menu'] }); toast.success('Article modifie'); closeModal(); },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => menuAPI.remove(selectedRestaurant, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['menu'] }); toast.success('Article supprime'); },
    onError: (e) => toast.error(e.response?.data?.error || 'Erreur'),
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const closeModal = () => { setModalOpen(false); setEditItem(null); };

  // Filter
  let filtered = menuItems;
  if (categoryFilter !== 'all') {
    filtered = filtered.filter(item => item.category === categoryFilter || item.category_id === categoryFilter);
  }
  if (availFilter === 'available') filtered = filtered.filter(item => item.available);
  if (availFilter === 'unavailable') filtered = filtered.filter(item => !item.available);
  if (searchTerm) {
    const s = searchTerm.toLowerCase();
    filtered = filtered.filter(item => (item.name || '').toLowerCase().includes(s) || (item.description || '').toLowerCase().includes(s));
  }

  // Stats
  const totalItems = menuItems.length;
  const availableItems = menuItems.filter(i => i.available).length;
  const lowStock = menuItems.filter(i => i.stock_quantity !== null && i.stock_quantity !== undefined && i.stock_quantity <= 5).length;

  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const handleSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    // Convert numeric fields
    if (data.price) data.price = Number(data.price);
    if (data.stock_quantity && data.stock_quantity !== '') data.stock_quantity = Number(data.stock_quantity);
    else data.stock_quantity = null;
    data.available = fd.has('available') ? 1 : 0;
    if (data.description === '') data.description = null;

    if (editItem) {
      updateMut.mutate({ id: editItem.id, ...data });
    } else {
      createMut.mutate(data);
    }
  };

  const hasCategories = categories.length > 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Menu</h1>
        <button
          onClick={() => { setEditItem(null); setModalOpen(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" /> Ajouter
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Total articles</p>
          <p className="text-2xl font-bold text-gray-900">{totalItems}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Disponibles</p>
          <p className="text-2xl font-bold text-green-600">{availableItems}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Stock faible</p>
          <p className={`text-2xl font-bold ${lowStock > 0 ? 'text-orange-600' : 'text-gray-900'}`}>{lowStock}</p>
        </div>
      </div>

      {!loadingCategories && !hasCategories && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
          <p className="text-yellow-800">
            <strong>Attention :</strong> Aucune categorie n'a ete creee. Veuillez d'abord creer des categories.
          </p>
        </div>
      )}

      {/* Search + Filters */}
      <div className="flex flex-col md:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher un article..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-2 text-sm rounded-lg ${categoryFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            Toutes
          </button>
          {categories.map(c => (
            <button
              key={c.id}
              onClick={() => setCategoryFilter(c.name)}
              className={`px-3 py-2 text-sm rounded-lg ${categoryFilter === c.name ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Availability filter */}
      <div className="flex gap-2 mb-4">
        {[
          { value: 'all', label: 'Tous', icon: null },
          { value: 'available', label: 'Disponibles', icon: Eye },
          { value: 'unavailable', label: 'Indisponibles', icon: EyeOff },
        ].map(f => {
          const Icon = f.icon;
          return (
            <button
              key={f.value}
              onClick={() => setAvailFilter(f.value)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg ${availFilter === f.value ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            >
              {Icon && <Icon className="w-3.5 h-3.5" />}
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Menu items */}
      {loadingMenu ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucun article trouve.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto max-h-[60vh]">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  {['Nom', 'Categorie', 'Prix', 'Stock', 'Disponible', ''].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filtered.map((item, i) => (
                  <tr key={item.id || i} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{item.name}</p>
                      {item.description && <p className="text-xs text-gray-400 truncate max-w-xs">{item.description}</p>}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                        {item.category || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm font-bold text-gray-900">{formatCurrency(item.price)}</td>
                    <td className="px-4 py-3 text-sm">
                      {item.stock_quantity === null || item.stock_quantity === undefined ? (
                        <span className="text-gray-400">Illimite</span>
                      ) : (
                        <span className={item.stock_quantity <= 5 ? 'text-orange-600 font-bold' : 'text-gray-900'}>{item.stock_quantity}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${item.available ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {item.available ? 'Oui' : 'Non'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => { setEditItem(item); setModalOpen(true); }}
                          className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { if (confirm(`Supprimer "${item.name}" ?`)) deleteMut.mutate(item.id); }}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">{editItem ? 'Modifier l\'article' : 'Nouvel article'}</h3>
              <button onClick={closeModal} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto max-h-[calc(90vh-120px)]">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
                <input name="name" defaultValue={editItem?.name} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Categorie</label>
                {!hasCategories ? (
                  <p className="text-red-500 text-sm py-2">Aucune categorie disponible.</p>
                ) : (
                  <select name="category" defaultValue={editItem?.category || ''} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500">
                    <option value="">-- Selectionnez --</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.name}>{cat.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Prix (GNF)</label>
                <input name="price" type="number" defaultValue={editItem?.price} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea name="description" defaultValue={editItem?.description} rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Stock (vide = illimite)</label>
                <input name="stock_quantity" type="number" defaultValue={editItem?.stock_quantity} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="flex items-center gap-2">
                  <input name="available" type="checkbox" defaultChecked={editItem ? editItem.available : true} value="1" />
                  <span className="text-sm">Disponible</span>
                </label>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                  {editItem ? 'Modifier' : 'Ajouter'}
                </button>
                <button type="button" onClick={closeModal} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
