import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { expensesAPI, expenseCategoriesAPI } from '../api/restaurant';
import {
  Receipt, Plus, Edit2, Trash2, X, DollarSign, TrendingDown, PieChart, Filter
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';
import toast from 'react-hot-toast';

export default function Expenses() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [dateFilter, setDateFilter] = useState({ filter: 'month' });
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [activeTab, setActiveTab] = useState('expenses'); // 'expenses' | 'categories'
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editCat, setEditCat] = useState(null);

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ['expenses', selectedRestaurant],
    queryFn: () => expensesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['expense-categories', selectedRestaurant],
    queryFn: () => expenseCategoriesAPI.getAll(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  // Expense mutations
  const createExpense = useMutation({
    mutationFn: (d) => expensesAPI.create(selectedRestaurant, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['expenses'] }); toast.success('Depense ajoutee'); closeModal(); },
    onError: () => toast.error('Erreur'),
  });
  const updateExpense = useMutation({
    mutationFn: ({ id, ...d }) => expensesAPI.update(selectedRestaurant, id, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['expenses'] }); toast.success('Depense modifiee'); closeModal(); },
    onError: () => toast.error('Erreur'),
  });
  const deleteExpense = useMutation({
    mutationFn: (id) => expensesAPI.remove(selectedRestaurant, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['expenses'] }); toast.success('Depense supprimee'); },
    onError: () => toast.error('Erreur'),
  });

  // Category mutations
  const createCat = useMutation({
    mutationFn: (d) => expenseCategoriesAPI.create(selectedRestaurant, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['expense-categories'] }); toast.success('Categorie ajoutee'); closeCatModal(); },
    onError: () => toast.error('Erreur'),
  });
  const updateCat = useMutation({
    mutationFn: ({ id, ...d }) => expenseCategoriesAPI.update(selectedRestaurant, id, d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['expense-categories'] }); toast.success('Categorie modifiee'); closeCatModal(); },
    onError: () => toast.error('Erreur'),
  });
  const deleteCat = useMutation({
    mutationFn: (id) => expenseCategoriesAPI.remove(selectedRestaurant, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['expense-categories'] }); toast.success('Categorie supprimee'); },
    onError: () => toast.error('Erreur'),
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const closeModal = () => { setModalOpen(false); setEditItem(null); };
  const closeCatModal = () => { setCatModalOpen(false); setEditCat(null); };

  // Filter expenses by date
  const dateFiltered = expenses.filter(e => {
    const ts = e.created_at || e.date;
    if (!ts) return true;
    return ts >= dateRange.start && ts <= dateRange.end;
  });

  // Filter by category
  const filtered = categoryFilter === 'all'
    ? dateFiltered
    : dateFiltered.filter(e => (e.category_id || e.category_name || e.category) === categoryFilter);

  // Stats
  const totalExpenses = dateFiltered.reduce((s, e) => s + (e.amount || 0), 0);
  const avgExpense = dateFiltered.length > 0 ? Math.round(totalExpenses / dateFiltered.length) : 0;

  // Group by category
  const expensesByCategory = {};
  dateFiltered.forEach(e => {
    const catId = e.category_id;
    const cat = categories.find(c => c.id === catId);
    const catName = cat?.name || e.category_name || e.category || 'Autre';
    if (!expensesByCategory[catName]) expensesByCategory[catName] = { total: 0, count: 0, icon: cat?.icon };
    expensesByCategory[catName].total += e.amount || 0;
    expensesByCategory[catName].count++;
  });

  const maxCatAmount = Math.max(...Object.values(expensesByCategory).map(c => c.total), 1);

  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const handleExpenseSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    data.amount = Number(data.amount);
    if (editItem) {
      updateExpense.mutate({ id: editItem.id, ...data });
    } else {
      createExpense.mutate(data);
    }
  };

  const handleCatSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    if (data.sort_order) data.sort_order = Number(data.sort_order);
    if (editCat) {
      updateCat.mutate({ id: editCat.id, ...data });
    } else {
      createCat.mutate(data);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Depenses</h1>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveTab('expenses')}
          className={`flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-colors ${
            activeTab === 'expenses' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <Receipt className="w-4 h-4" />
          Depenses ({expenses.length})
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          className={`flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-colors ${
            activeTab === 'categories' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <PieChart className="w-4 h-4" />
          Categories ({categories.length})
        </button>
      </div>

      {activeTab === 'expenses' ? (
        <>
          {/* Date filter */}
          <DateRangePicker value={dateFilter} onChange={setDateFilter} showCustom={true} className="mb-6" />

          {/* Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-red-50 text-red-600">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Total depenses</p>
                  <p className="text-xl font-bold text-red-600">{formatCurrency(totalExpenses)}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Nombre</p>
                  <p className="text-xl font-bold text-gray-900">{dateFiltered.length}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-blue-50 text-blue-600">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Moyenne</p>
                  <p className="text-xl font-bold text-gray-900">{formatCurrency(avgExpense)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Category breakdown */}
          {Object.keys(expensesByCategory).length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
              <h2 className="text-lg font-semibold mb-4">Repartition par categorie</h2>
              <div className="space-y-3">
                {Object.entries(expensesByCategory)
                  .sort((a, b) => b[1].total - a[1].total)
                  .map(([cat, data]) => (
                    <div key={cat} className="flex items-center gap-3">
                      <span className="text-sm text-gray-700 w-32 truncate">{data.icon ? `${data.icon} ` : ''}{cat}</span>
                      <div className="flex-1 bg-gray-100 rounded-full h-3">
                        <div
                          className="bg-red-500 rounded-full h-3 transition-all"
                          style={{ width: `${(data.total / maxCatAmount) * 100}%` }}
                        />
                      </div>
                      <span className="text-sm font-bold text-gray-900 w-36 text-right">{formatCurrency(data.total)}</span>
                      <span className="text-xs text-gray-400 w-16 text-right">{data.count}x</span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Category filter + Add button */}
          <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
            <div className="flex gap-2 items-center flex-wrap">
              <Filter className="w-4 h-4 text-gray-400" />
              <button
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 text-sm rounded-lg ${categoryFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                Toutes
              </button>
              {categories.map(c => (
                <button
                  key={c.id}
                  onClick={() => setCategoryFilter(c.id)}
                  className={`px-3 py-1.5 text-sm rounded-lg ${categoryFilter === c.id ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                >
                  {c.icon ? `${c.icon} ` : ''}{c.name}
                </button>
              ))}
            </div>
            <button
              onClick={() => { setEditItem(null); setModalOpen(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" /> Ajouter
            </button>
          </div>

          {/* Expenses table */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
              <Receipt className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Aucune depense pour cette periode.</p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto max-h-[60vh]">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      {['Date', 'Description', 'Categorie', 'Montant', ''].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filtered.map((e, i) => {
                      const cat = categories.find(c => c.id === e.category_id);
                      return (
                        <tr key={e.id || i} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm whitespace-nowrap">
                            {(e.created_at || e.date) ? new Date(e.created_at || e.date).toLocaleDateString('fr-FR') : '-'}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-900">{e.description || '-'}</td>
                          <td className="px-4 py-3 text-sm">
                            <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                              {cat?.icon ? `${cat.icon} ` : ''}{cat?.name || e.category_name || e.category || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm font-bold text-red-600">{formatCurrency(e.amount)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => { setEditItem(e); setModalOpen(true); }}
                                className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => { if (confirm('Supprimer cette depense ?')) deleteExpense.mutate(e.id); }}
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
        </>
      ) : (
        /* Categories tab */
        <>
          <div className="flex justify-end mb-4">
            <button
              onClick={() => { setEditCat(null); setCatModalOpen(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" /> Ajouter une categorie
            </button>
          </div>

          {categories.length === 0 ? (
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
              <PieChart className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Aucune categorie de depense.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((c, i) => {
                const catExpenses = expenses.filter(e => e.category_id === c.id);
                const catTotal = catExpenses.reduce((s, e) => s + (e.amount || 0), 0);
                return (
                  <div key={c.id || i} className="bg-white rounded-lg border border-gray-200 p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        {c.icon && <span className="text-2xl">{c.icon}</span>}
                        <h3 className="font-semibold text-gray-900">{c.name}</h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => { setEditCat(c); setCatModalOpen(true); }}
                          className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { if (confirm(`Supprimer "${c.name}" ?`)) deleteCat.mutate(c.id); }}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {c.color && <div className="w-full h-1 rounded mb-3" style={{ backgroundColor: c.color }} />}
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">{catExpenses.length} depense(s)</span>
                      <span className="font-bold text-red-600">{formatCurrency(catTotal)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">{editItem ? 'Modifier la depense' : 'Nouvelle depense'}</h3>
              <button onClick={closeModal} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleExpenseSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Montant (GNF)</label>
                <input name="amount" type="number" defaultValue={editItem?.amount} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <input name="description" defaultValue={editItem?.description} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Categorie</label>
                <select name="category_id" defaultValue={editItem?.category_id || ''} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500">
                  <option value="">-- Choisir --</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.icon ? `${c.icon} ` : ''}{c.name}</option>
                  ))}
                </select>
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

      {/* Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">{editCat ? 'Modifier la categorie' : 'Nouvelle categorie'}</h3>
              <button onClick={closeCatModal} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCatSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
                <input name="name" defaultValue={editCat?.name} required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Icone (emoji)</label>
                <input name="icon" defaultValue={editCat?.icon} placeholder="ex: 🍽️" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Couleur</label>
                <input name="color" type="color" defaultValue={editCat?.color || '#ef4444'} className="w-16 h-10 border border-gray-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Ordre</label>
                <input name="sort_order" type="number" defaultValue={editCat?.sort_order || 0} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                  {editCat ? 'Modifier' : 'Ajouter'}
                </button>
                <button type="button" onClick={closeCatModal} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
