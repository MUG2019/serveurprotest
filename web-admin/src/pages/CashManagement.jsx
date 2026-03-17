import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getCashMovements, getStockCashData, transferToStockCash, createCashMovement } from '../api/restaurant';
import {
  Banknote, ArrowUpCircle, ArrowDownCircle, Clock, RefreshCw,
  Send, X, Package, ArrowRight, AlertCircle, CheckCircle, Plus
} from 'lucide-react';
import DateRangePicker, { getDateRange } from '../components/DateRangePicker';
import toast from 'react-hot-toast';

export default function CashManagement() {
  const { selectedRestaurant, user } = useAuth();
  const queryClient = useQueryClient();
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState({ filter: 'today' });
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  // Nouveau: modal pour ajouter un mouvement
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [movementType, setMovementType] = useState('deposit');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementNotes, setMovementNotes] = useState('');

  const { data: movements = [], isLoading, refetch } = useQuery({
    queryKey: ['cash-movements', selectedRestaurant],
    queryFn: () => getCashMovements(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  // Query pour le solde de la caisse stock
  const { data: stockCashData } = useQuery({
    queryKey: ['stock-cash-data', selectedRestaurant],
    queryFn: () => getStockCashData(selectedRestaurant).catch(() => ({ balance: 0 })),
    enabled: !!selectedRestaurant,
  });

  // Mutation pour le transfert vers caisse stock
  const transferMutation = useMutation({
    mutationFn: async ({ amount, notes }) => {
      const result = await transferToStockCash(selectedRestaurant, {
        amount: parseFloat(amount),
        notes,
        created_by: user?.id,
      });
      if (!result.success) throw new Error(result.error || 'Erreur de transfert');
      return result;
    },
    onSuccess: (data) => {
      toast.success(`Transfert de ${formatCurrency(data.data.amount)} effectue`);
      queryClient.invalidateQueries(['cash-movements', selectedRestaurant]);
      queryClient.invalidateQueries(['stock-cash-data', selectedRestaurant]);
      setShowTransferModal(false);
      setTransferAmount('');
      setTransferNotes('');
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  // Mutation pour créer un mouvement de caisse (dépôt/retrait)
  const movementMutation = useMutation({
    mutationFn: async ({ type, amount, notes }) => {
      const result = await createCashMovement(selectedRestaurant, {
        type,
        amount: parseFloat(amount),
        notes,
        created_by: user?.id,
      });
      if (result && !result.success) throw new Error(result.error || 'Erreur');
      return result;
    },
    onSuccess: () => {
      toast.success(movementType === 'deposit' ? 'Depot enregistre' : 'Retrait enregistre');
      queryClient.invalidateQueries(['cash-movements', selectedRestaurant]);
      setShowMovementModal(false);
      setMovementAmount('');
      setMovementNotes('');
    },
    onError: (error) => {
      toast.error(error.message || 'Erreur lors de l\'enregistrement');
    },
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const dateRange = getDateRange(dateFilter.filter, dateFilter.customStart, dateFilter.customEnd);

  // Filter by date
  const dateFiltered = movements.filter(m => {
    const ts = m.created_at;
    return ts >= dateRange.start && ts <= dateRange.end;
  });

  // Filter by type
  const filtered = typeFilter === 'all' ? dateFiltered : dateFiltered.filter((m) => m.type === typeFilter);

  // Calculate totals for the period
  const totalIn = dateFiltered
    .filter((m) => m.type === 'in' || m.type === 'open' || m.type === 'opening' || m.type === 'deposit')
    .reduce((s, m) => s + Math.abs(m.amount || 0), 0);
  const totalOut = dateFiltered
    .filter((m) => m.type === 'out' || m.type === 'close' || m.type === 'closing' || m.type === 'withdrawal')
    .reduce((s, m) => s + Math.abs(m.amount || 0), 0);
  const balance = totalIn - totalOut;

  // Solde actuel de la caisse admin (dernier mouvement)
  const currentAdminBalance = movements.length > 0 ? (movements[0]?.balance || 0) : 0;

  const formatCurrency = (amount) => new Intl.NumberFormat('fr-FR').format(amount || 0) + ' GNF';

  const getTypeLabel = (type) => {
    switch (type) {
      case 'open':
      case 'opening': return 'Ouverture';
      case 'close':
      case 'closing': return 'Fermeture';
      case 'in':
      case 'deposit': return 'Depot';
      case 'out':
      case 'withdrawal': return 'Retrait';
      case 'transfer':
      case 'transfer_stock': return 'Transfert';
      default: return type || '-';
    }
  };

  const getTypeStyle = (type) => {
    if (type === 'in' || type === 'open' || type === 'opening' || type === 'deposit') {
      return 'bg-green-100 text-green-700';
    }
    return 'bg-red-100 text-red-700';
  };

  const handleTransfer = () => {
    const amount = parseFloat(transferAmount);
    if (!amount || amount <= 0) {
      toast.error('Montant invalide');
      return;
    }
    if (amount > currentAdminBalance) {
      toast.error(`Solde insuffisant. Disponible: ${formatCurrency(currentAdminBalance)}`);
      return;
    }
    transferMutation.mutate({ amount, notes: transferNotes });
  };

  const handleMovement = () => {
    const amount = parseFloat(movementAmount);
    if (!amount || amount <= 0) {
      toast.error('Montant invalide');
      return;
    }
    if (movementType === 'withdrawal' && amount > currentAdminBalance) {
      toast.error(`Solde insuffisant. Disponible: ${formatCurrency(currentAdminBalance)}`);
      return;
    }
    movementMutation.mutate({ type: movementType, amount, notes: movementNotes });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Gestion de caisse</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setMovementType('deposit'); setShowMovementModal(true); }}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <ArrowUpCircle className="w-4 h-4" />
            Depot
          </button>
          <button
            onClick={() => { setMovementType('withdrawal'); setShowMovementModal(true); }}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            <ArrowDownCircle className="w-4 h-4" />
            Retrait
          </button>
          <button
            onClick={() => setShowTransferModal(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            <Send className="w-4 h-4" />
            Transfert Stock
          </button>
          <button
            onClick={() => refetch()}
            className="flex items-center gap-2 px-3 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Date filter */}
      <DateRangePicker
        value={dateFilter}
        onChange={setDateFilter}
        showCustom={true}
        className="mb-6"
      />

      {/* Summary cards - 4 colonnes avec caisse stock */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-green-50 text-green-600">
              <ArrowUpCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Entrees</p>
              <p className="text-xl font-bold text-green-600">{formatCurrency(totalIn)}</p>
              <p className="text-xs text-gray-400">{dateFiltered.filter(m => m.type === 'in' || m.type === 'deposit' || m.type === 'open').length} mouvement(s)</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-red-50 text-red-600">
              <ArrowDownCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Sorties</p>
              <p className="text-xl font-bold text-red-600">{formatCurrency(totalOut)}</p>
              <p className="text-xs text-gray-400">{dateFiltered.filter(m => m.type === 'out' || m.type === 'withdrawal' || m.type === 'close').length} mouvement(s)</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${currentAdminBalance >= 0 ? 'bg-indigo-50 text-indigo-600' : 'bg-orange-50 text-orange-600'}`}>
              <Banknote className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Solde Caisse Admin</p>
              <p className={`text-xl font-bold ${currentAdminBalance >= 0 ? 'text-indigo-600' : 'text-orange-600'}`}>
                {formatCurrency(currentAdminBalance)}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-purple-50 text-purple-600">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Solde Caisse Stock</p>
              <p className="text-xl font-bold text-purple-600">
                {formatCurrency(stockCashData?.balance || 0)}
              </p>
              <p className="text-xs text-gray-400">Gestion des stocks</p>
            </div>
          </div>
        </div>
      </div>

      {/* Type filter */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {[
          { value: 'all', label: 'Tout' },
          { value: 'open', label: 'Ouverture' },
          { value: 'in', label: 'Depots' },
          { value: 'out', label: 'Retraits' },
          { value: 'withdrawal', label: 'Transferts' },
          { value: 'close', label: 'Fermeture' },
        ].map((f) => (
          <button
            key={f.value}
            onClick={() => setTypeFilter(f.value)}
            className={`px-4 py-2 text-sm rounded-lg transition-colors ${
              typeFilter === f.value ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <Banknote className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucun mouvement de caisse pour cette periode.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto max-h-[60vh]">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  {['Date/Heure', 'Type', 'Montant', 'Solde', 'Utilisateur', 'Note'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filtered.map((m, i) => (
                  <tr key={m.id || i} className={`hover:bg-gray-50 ${m.notes?.includes('Transfert vers caisse stock') ? 'bg-purple-50' : ''}`}>
                    <td className="px-4 py-3 text-sm whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-gray-400" />
                        {m.created_at ? new Date(m.created_at).toLocaleString('fr-FR') : '-'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getTypeStyle(m.type)}`}>
                        {getTypeLabel(m.type)}
                      </span>
                      {m.notes?.includes('Transfert vers caisse stock') && (
                        <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700">
                          <Package className="w-3 h-3" />
                          Stock
                        </span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-sm font-bold ${
                      m.type === 'in' || m.type === 'open' || m.type === 'opening' || m.type === 'deposit' ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {(m.type === 'in' || m.type === 'open' || m.type === 'opening' || m.type === 'deposit') && '+'}
                      {formatCurrency(Math.abs(m.amount))}
                    </td>
                    <td className={`px-4 py-3 text-sm font-medium ${m.balance < 0 ? 'text-red-600' : 'text-gray-700'}`}>
                      {m.balance < 0 && '-'}{formatCurrency(Math.abs(m.balance))}
                    </td>
                    <td className="px-4 py-3 text-sm">{m.username || m.user_id || '-'}</td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs truncate" title={m.notes || m.note || m.reason || ''}>
                      {m.notes || m.note || m.reason || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de transfert vers caisse stock */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowTransferModal(false)} />
          <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Send className="w-5 h-5 text-indigo-600" />
                Transfert vers Caisse Stock
              </h3>
              <button onClick={() => setShowTransferModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Visualisation du transfert */}
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="text-center">
                  <Banknote className="w-8 h-8 text-indigo-600 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Caisse Admin</p>
                  <p className="font-bold text-indigo-600">{formatCurrency(currentAdminBalance)}</p>
                </div>
                <ArrowRight className="w-6 h-6 text-gray-400" />
                <div className="text-center">
                  <Package className="w-8 h-8 text-purple-600 mx-auto mb-1" />
                  <p className="text-xs text-gray-500">Caisse Stock</p>
                  <p className="font-bold text-purple-600">{formatCurrency(stockCashData?.balance || 0)}</p>
                </div>
              </div>

              {/* Montant */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Montant a transferer</label>
                <input
                  type="number"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                <p className="text-xs text-gray-400 mt-1">Disponible: {formatCurrency(currentAdminBalance)}</p>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optionnel)</label>
                <textarea
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Raison du transfert..."
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              {/* Avertissement */}
              <div className="flex items-start gap-2 p-3 bg-yellow-50 rounded-lg">
                <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-yellow-700">
                  <p className="font-medium">Attention</p>
                  <p>Ce transfert sera enregistre dans les deux caisses avec une liaison automatique.</p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowTransferModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Annuler
                </button>
                <button
                  onClick={handleTransfer}
                  disabled={transferMutation.isPending || !transferAmount}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {transferMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Transfert...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      Confirmer
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal pour ajouter un mouvement (dépôt/retrait) */}
      {showMovementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowMovementModal(false)} />
          <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                {movementType === 'deposit' ? (
                  <>
                    <ArrowUpCircle className="w-5 h-5 text-green-600" />
                    Nouveau depot
                  </>
                ) : (
                  <>
                    <ArrowDownCircle className="w-5 h-5 text-red-600" />
                    Nouveau retrait
                  </>
                )}
              </h3>
              <button onClick={() => setShowMovementModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Type selector */}
              <div className="flex gap-2">
                <button
                  onClick={() => setMovementType('deposit')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                    movementType === 'deposit'
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <ArrowUpCircle className="w-4 h-4 inline mr-2" />
                  Depot
                </button>
                <button
                  onClick={() => setMovementType('withdrawal')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                    movementType === 'withdrawal'
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <ArrowDownCircle className="w-4 h-4 inline mr-2" />
                  Retrait
                </button>
              </div>

              {/* Solde actuel */}
              <div className="p-3 bg-gray-50 rounded-lg text-center">
                <p className="text-xs text-gray-500">Solde actuel</p>
                <p className="text-xl font-bold text-indigo-600">{formatCurrency(currentAdminBalance)}</p>
              </div>

              {/* Montant */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Montant</label>
                <input
                  type="number"
                  value={movementAmount}
                  onChange={(e) => setMovementAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-lg"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Raison / Notes</label>
                <textarea
                  value={movementNotes}
                  onChange={(e) => setMovementNotes(e.target.value)}
                  placeholder="Ex: Ouverture de caisse, Retrait pour courses..."
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowMovementModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Annuler
                </button>
                <button
                  onClick={handleMovement}
                  disabled={movementMutation.isPending || !movementAmount}
                  className={`flex-1 px-4 py-2 text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${
                    movementType === 'deposit' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {movementMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Enregistrement...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      Confirmer
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
