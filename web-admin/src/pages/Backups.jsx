import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getSyncStatus, getAuditLogs } from '../api/restaurant';
import {
  Database, Clock, CheckCircle, AlertTriangle, RefreshCw, Shield, Cloud,
  HardDrive, ArrowUpDown, Calendar, FileText, Server, Wifi
} from 'lucide-react';

export default function Backups() {
  const { selectedRestaurant } = useAuth();
  const [lastRefresh, setLastRefresh] = useState(Date.now());

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setLastRefresh(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const { data: syncData, isLoading } = useQuery({
    queryKey: ['sync-status', selectedRestaurant, lastRefresh],
    queryFn: () => getSyncStatus(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['audit-logs', selectedRestaurant],
    queryFn: () => getAuditLogs(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Sélectionnez un restaurant</p>;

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
    if (seconds < 60) return 'À l\'instant';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `Il y a ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Il y a ${hours}h`;
    const days = Math.floor(hours / 24);
    return `Il y a ${days}j`;
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Sauvegardes & Synchronisation</h1>
        <button
          onClick={() => setLastRefresh(Date.now())}
          className="flex items-center gap-2 px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
        >
          <RefreshCw className="w-4 h-4" />
          Actualiser
        </button>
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
                    ? 'Vos données sont automatiquement synchronisées avec le serveur local du restaurant.'
                    : 'La licence n\'est pas active. Activez une licence pour activer la synchronisation.'}
                </p>
                {lastSync && (
                  <p className="text-xs text-gray-500 mt-2">
                    Dernière synchronisation: {formatTimeAgo(lastSync)}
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
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Dernière sync</p>
                  <p className="text-sm font-bold text-gray-900">{formatDate(lastSync)}</p>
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
              <h3 className="font-medium text-gray-900 mb-3">Comment ça fonctionne</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-blue-100 text-blue-600 flex-shrink-0">
                    <span className="font-bold text-sm">1</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Stockage local</p>
                    <p className="text-sm text-gray-500">Les données sont d'abord stockées sur le serveur desktop.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-green-100 text-green-600 flex-shrink-0">
                    <span className="font-bold text-sm">2</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Sync bidirectionnelle</p>
                    <p className="text-sm text-gray-500">Les changements sont envoyés au cloud toutes les 60 secondes.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-purple-100 text-purple-600 flex-shrink-0">
                    <span className="font-bold text-sm">3</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Accès distant</p>
                    <p className="text-sm text-gray-500">Vous pouvez gérer vos données depuis n'importe où via ce portail.</p>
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
                  Les sauvegardes manuelles (création, restauration, suppression) sont gérées directement depuis l'application desktop du restaurant.
                  Ce portail affiche l'état de la synchronisation cloud en temps réel.
                </p>
              </div>
            </div>
          </div>

          {/* Last refresh info */}
          <p className="text-xs text-gray-400 text-center mt-4">
            Dernière actualisation: {new Date(lastRefresh).toLocaleTimeString('fr-FR')}
          </p>
        </>
      )}
    </div>
  );
}
