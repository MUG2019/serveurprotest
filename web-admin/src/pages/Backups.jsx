import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getSyncStatus, getAuditLogs, backupsAPI } from '../api/restaurant';
import {
  Database, Clock, CheckCircle, AlertTriangle, RefreshCw, Shield, Cloud,
  HardDrive, ArrowUpDown, Calendar, FileText, Server, Wifi, Download,
  Upload, Trash2, Plus, Archive, RotateCcw, X
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function Backups() {
  const { selectedRestaurant, user } = useAuth();
  const queryClient = useQueryClient();
  const [lastRefresh, setLastRefresh] = useState(Date.now());
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [selectedBackup, setSelectedBackup] = useState(null);
  const [backupName, setBackupName] = useState('');
  const [backupNotes, setBackupNotes] = useState('');

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setLastRefresh(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const { data: syncData, isLoading: loadingSync } = useQuery({
    queryKey: ['sync-status', selectedRestaurant, lastRefresh],
    queryFn: () => getSyncStatus(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: backups = [], isLoading: loadingBackups, refetch: refetchBackups } = useQuery({
    queryKey: ['backups', selectedRestaurant],
    queryFn: () => backupsAPI.getAll(selectedRestaurant).catch(() => []),
    enabled: !!selectedRestaurant,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['audit-logs', selectedRestaurant],
    queryFn: () => getAuditLogs(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  // Mutations
  const createBackupMutation = useMutation({
    mutationFn: (data) => backupsAPI.create(selectedRestaurant, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['backups', selectedRestaurant]);
      setShowCreateModal(false);
      setBackupName('');
      setBackupNotes('');
      toast.success('Sauvegarde creee avec succes');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la creation');
    },
  });

  const restoreBackupMutation = useMutation({
    mutationFn: (id) => backupsAPI.restore(selectedRestaurant, id),
    onSuccess: () => {
      queryClient.invalidateQueries(['backups', selectedRestaurant]);
      setShowRestoreModal(false);
      setSelectedBackup(null);
      toast.success('Sauvegarde restauree avec succes');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la restauration');
    },
  });

  const deleteBackupMutation = useMutation({
    mutationFn: (id) => backupsAPI.remove(selectedRestaurant, id),
    onSuccess: () => {
      queryClient.invalidateQueries(['backups', selectedRestaurant]);
      toast.success('Sauvegarde supprimee');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la suppression');
    },
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const isActive = syncData?.licenseStatus === 'active';
  const lastSync = syncData?.lastLicenseSync;
  const lastFullSync = syncData?.syncState?.last_full_sync;
  const pendingChanges = syncData?.pendingCloudChanges || 0;
  const localVersion = syncData?.syncState?.last_local_version || 0;
  const cloudVersion = syncData?.syncState?.last_cloud_version || 0;

  // Get recent sync-related logs
  const syncLogs = auditLogs
    .filter(log => {
      const action = (log.action || '').toLowerCase();
      return action.includes('sync') || action.includes('backup') || action.includes('restore');
    })
    .slice(0, 10);

  const formatDate = (timestamp) => {
    if (!timestamp) return 'Jamais';
    return new Date(timestamp).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return '';
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'A l\'instant';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `Il y a ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Il y a ${hours}h`;
    const days = Math.floor(hours / 24);
    return `Il y a ${days}j`;
  };

  const formatSize = (bytes) => {
    if (!bytes) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleCreateBackup = () => {
    createBackupMutation.mutate({
      name: backupName || `Sauvegarde ${new Date().toLocaleDateString('fr-FR')}`,
      notes: backupNotes,
      created_by: user?.id,
    });
  };

  const handleRestoreBackup = () => {
    if (selectedBackup) {
      restoreBackupMutation.mutate(selectedBackup.id);
    }
  };

  const handleDeleteBackup = (backup) => {
    if (confirm(`Supprimer la sauvegarde "${backup.name || 'Sans nom'}" ?`)) {
      deleteBackupMutation.mutate(backup.id);
    }
  };

  const isLoading = loadingSync || loadingBackups;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Sauvegardes & Synchronisation</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Nouvelle sauvegarde
          </button>
          <button
            onClick={() => { setLastRefresh(Date.now()); refetchBackups(); }}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            <RefreshCw className="w-4 h-4" />
            Actualiser
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : (
        <>
          {/* Backup status */}
          <div className={`rounded-lg p-6 mb-6 ${isActive ? 'bg-green-50 border border-green-200' : 'bg-yellow-50 border border-yellow-200'}`}>
            <div className="flex items-center gap-4">
              {isActive ? (
                <div className="relative">
                  <Cloud className="w-12 h-12 text-green-500" />
                  <CheckCircle className="w-5 h-5 text-green-600 absolute -bottom-1 -right-1 bg-white rounded-full" />
                </div>
              ) : (
                <AlertTriangle className="w-12 h-12 text-yellow-500" />
              )}
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-gray-900">
                  {isActive ? 'Synchronisation cloud active' : 'Synchronisation cloud inactive'}
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  {isActive
                    ? 'Vos donnees sont automatiquement synchronisees avec le serveur local du restaurant.'
                    : 'La licence n\'est pas active. Activez une licence pour activer la synchronisation.'}
                </p>
                {lastSync && (
                  <p className="text-xs text-gray-500 mt-2">
                    Derniere synchronisation: {formatTimeAgo(lastSync)}
                  </p>
                )}
              </div>
              {isActive && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-green-100 rounded-full">
                  <Wifi className="w-4 h-4 text-green-600" />
                  <span className="text-sm font-medium text-green-700">En ligne</span>
                </div>
              )}
            </div>
          </div>

          {/* Sync status cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-indigo-50 text-indigo-600">
                  <Archive className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Total sauvegardes</p>
                  <p className="text-2xl font-bold text-gray-900">{backups.length}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-blue-50 text-blue-600">
                  <HardDrive className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Version locale</p>
                  <p className="text-2xl font-bold text-gray-900">{localVersion}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-purple-50 text-purple-600">
                  <Cloud className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Version cloud</p>
                  <p className="text-2xl font-bold text-gray-900">{cloudVersion}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${pendingChanges > 0 ? 'bg-orange-50 text-orange-600' : 'bg-green-50 text-green-600'}`}>
                  <ArrowUpDown className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Modifications en attente</p>
                  <p className="text-2xl font-bold text-gray-900">{pendingChanges}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Backups list */}
          <div className="bg-white rounded-lg border border-gray-200 mb-6">
            <div className="p-4 border-b flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-indigo-600" />
                <h2 className="text-lg font-semibold">Sauvegardes disponibles</h2>
              </div>
              <span className="text-sm text-gray-500">{backups.length} sauvegarde(s)</span>
            </div>

            {backups.length === 0 ? (
              <div className="p-8 text-center">
                <Archive className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500">Aucune sauvegarde disponible</p>
                <p className="text-sm text-gray-400 mt-1">Creez votre premiere sauvegarde pour proteger vos donnees</p>
              </div>
            ) : (
              <div className="divide-y">
                {backups.map((backup, index) => (
                  <div key={backup.id || index} className="p-4 hover:bg-gray-50">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-600">
                        <Archive className="w-6 h-6" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-gray-900">{backup.name || `Sauvegarde #${index + 1}`}</p>
                          {backup.is_auto && (
                            <span className="px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-700">Auto</span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {formatDate(backup.created_at)}
                          </span>
                          {backup.size && (
                            <span className="flex items-center gap-1">
                              <HardDrive className="w-3.5 h-3.5" />
                              {formatSize(backup.size)}
                            </span>
                          )}
                          {backup.version && (
                            <span className="text-xs text-gray-400">v{backup.version}</span>
                          )}
                        </div>
                        {backup.notes && (
                          <p className="text-sm text-gray-400 mt-1 truncate">{backup.notes}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => { setSelectedBackup(backup); setShowRestoreModal(true); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-green-50 text-green-700 rounded-lg hover:bg-green-100"
                          title="Restaurer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          Restaurer
                        </button>
                        <button
                          onClick={() => handleDeleteBackup(backup)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sync architecture diagram */}
          <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
            <h2 className="text-lg font-semibold mb-4">Architecture de synchronisation</h2>

            <div className="flex flex-col md:flex-row items-center justify-center gap-4 py-6">
              {/* Local Server */}
              <div className="flex flex-col items-center p-4 bg-blue-50 rounded-xl w-48">
                <Server className="w-10 h-10 text-blue-600 mb-2" />
                <span className="font-medium text-gray-900">Serveur Local</span>
                <span className="text-xs text-gray-500 text-center mt-1">Application Desktop du restaurant</span>
              </div>

              {/* Sync arrows */}
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-2 text-green-600">
                  <RefreshCw className="w-6 h-6 animate-spin" style={{ animationDuration: '3s' }} />
                </div>
                <span className="text-xs text-gray-400 mt-1">Sync auto 60s</span>
              </div>

              {/* Cloud Server */}
              <div className="flex flex-col items-center p-4 bg-purple-50 rounded-xl w-48">
                <Cloud className="w-10 h-10 text-purple-600 mb-2" />
                <span className="font-medium text-gray-900">Serveur Cloud</span>
                <span className="text-xs text-gray-500 text-center mt-1">Portail Web Admin (ici)</span>
              </div>
            </div>

            <div className="border-t border-gray-100 pt-4 mt-4">
              <h3 className="font-medium text-gray-900 mb-3">Comment ca fonctionne</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-blue-100 text-blue-600 flex-shrink-0">
                    <span className="font-bold text-sm">1</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Stockage local</p>
                    <p className="text-sm text-gray-500">Les donnees sont d'abord stockees sur le serveur desktop.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-green-100 text-green-600 flex-shrink-0">
                    <span className="font-bold text-sm">2</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Sync bidirectionnelle</p>
                    <p className="text-sm text-gray-500">Les changements sont envoyes au cloud toutes les 60 secondes.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-purple-100 text-purple-600 flex-shrink-0">
                    <span className="font-bold text-sm">3</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Acces distant</p>
                    <p className="text-sm text-gray-500">Vous pouvez gerer vos donnees depuis n'importe ou via ce portail.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sync history */}
          {syncLogs.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h2 className="text-lg font-semibold">Historique des synchronisations</h2>
              </div>
              <div className="space-y-3">
                {syncLogs.map((log, i) => (
                  <div key={log.id || i} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center bg-indigo-100 text-indigo-600">
                      <RefreshCw className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{log.action}</p>
                      <p className="text-xs text-gray-500">
                        {log.username && `Par ${log.username} • `}
                        {formatDate(log.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Info box */}
          <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Shield className="w-5 h-5 text-blue-600 mt-0.5" />
              <div>
                <p className="font-medium text-blue-900">Sauvegardes automatiques</p>
                <p className="text-sm text-blue-700 mt-1">
                  Vous pouvez creer des sauvegardes manuelles a tout moment. Les sauvegardes automatiques sont gerees par le serveur local.
                </p>
              </div>
            </div>
          </div>

          {/* Last refresh info */}
          <p className="text-xs text-gray-400 text-center mt-4">
            Derniere actualisation: {new Date(lastRefresh).toLocaleTimeString('fr-FR')}
          </p>
        </>
      )}

      {/* Create Backup Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowCreateModal(false)} />
          <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Archive className="w-5 h-5 text-indigo-600" />
                Nouvelle sauvegarde
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom de la sauvegarde</label>
                <input
                  type="text"
                  value={backupName}
                  onChange={(e) => setBackupName(e.target.value)}
                  placeholder={`Sauvegarde ${new Date().toLocaleDateString('fr-FR')}`}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optionnel)</label>
                <textarea
                  value={backupNotes}
                  onChange={(e) => setBackupNotes(e.target.value)}
                  placeholder="Description de cette sauvegarde..."
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Annuler
                </button>
                <button
                  onClick={handleCreateBackup}
                  disabled={createBackupMutation.isPending}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {createBackupMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Creation...
                    </>
                  ) : (
                    <>
                      <Archive className="w-4 h-4" />
                      Creer
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Restore Backup Modal */}
      {showRestoreModal && selectedBackup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => { setShowRestoreModal(false); setSelectedBackup(null); }} />
          <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-green-600" />
                Restaurer la sauvegarde
              </h3>
              <button onClick={() => { setShowRestoreModal(false); setSelectedBackup(null); }} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="p-4 bg-gray-50 rounded-lg">
                <p className="font-semibold text-gray-900">{selectedBackup.name || 'Sans nom'}</p>
                <p className="text-sm text-gray-500 mt-1">
                  Creee le {formatDate(selectedBackup.created_at)}
                </p>
                {selectedBackup.notes && (
                  <p className="text-sm text-gray-400 mt-2">{selectedBackup.notes}</p>
                )}
              </div>

              <div className="flex items-start gap-2 p-3 bg-yellow-50 rounded-lg">
                <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-yellow-700">
                  <p className="font-medium">Attention</p>
                  <p>Cette action va restaurer les donnees a l'etat de cette sauvegarde. Les modifications recentes seront perdues.</p>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => { setShowRestoreModal(false); setSelectedBackup(null); }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Annuler
                </button>
                <button
                  onClick={handleRestoreBackup}
                  disabled={restoreBackupMutation.isPending}
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {restoreBackupMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Restauration...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      Restaurer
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
