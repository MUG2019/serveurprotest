import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getSyncStatus, getConnectedDevices } from '../api/restaurant';
import { Smartphone, Monitor, Wifi, WifiOff, Clock, Server, RefreshCw } from 'lucide-react';

export default function ConnectedDevices() {
  const { selectedRestaurant } = useAuth();

  const { data: devices = [], isLoading, refetch } = useQuery({
    queryKey: ['connected-devices', selectedRestaurant],
    queryFn: () => getConnectedDevices(selectedRestaurant).catch(() => []),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  const { data: syncData } = useQuery({
    queryKey: ['sync-status', selectedRestaurant],
    queryFn: () => getSyncStatus(selectedRestaurant),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const isOnline = syncData?.licenseStatus === 'active';
  const onlineDevices = devices.filter(d => d.is_online || d.status === 'online').length;

  const deviceIcon = (type) => {
    if (type === 'mobile' || type === 'tablet') return Smartphone;
    if (type === 'server' || type === 'desktop') return Server;
    return Monitor;
  };

  const getTypeLabel = (type) => {
    const labels = {
      mobile: 'Mobile', tablet: 'Tablette', desktop: 'Desktop',
      server: 'Serveur', pos: 'Caisse'
    };
    return labels[type] || type || 'Inconnu';
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Appareils connectes</h1>
        <button
          onClick={() => refetch()}
          className="flex items-center gap-2 px-3 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
        >
          <RefreshCw className="w-4 h-4" /> Actualiser
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Total appareils</p>
          <p className="text-2xl font-bold text-gray-900">{devices.length}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">En ligne</p>
          <p className="text-2xl font-bold text-green-600">{onlineDevices}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Hors ligne</p>
          <p className="text-2xl font-bold text-gray-400">{devices.length - onlineDevices}</p>
        </div>
      </div>

      {/* Server status */}
      <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isOnline ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
              <Server className="w-5 h-5" />
            </div>
            <div>
              <p className="font-medium text-gray-900">Serveur principal</p>
              <p className="text-sm text-gray-500">
                {isOnline ? 'Connecte et synchronise' : 'Hors ligne ou licence inactive'}
              </p>
            </div>
          </div>
          <span className={`flex items-center gap-1.5 text-sm ${isOnline ? 'text-green-600' : 'text-red-600'}`}>
            {isOnline ? <><Wifi className="w-4 h-4" /> En ligne</> : <><WifiOff className="w-4 h-4" /> Hors ligne</>}
          </span>
        </div>
        {syncData?.lastLicenseSync && (
          <div className="flex items-center gap-1.5 mt-3 text-xs text-gray-400">
            <Clock className="w-3.5 h-3.5" />
            Derniere sync: {new Date(syncData.lastLicenseSync).toLocaleString('fr-FR')}
          </div>
        )}
      </div>

      {/* Devices list */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : devices.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <Smartphone className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucun appareil enregistre.</p>
          <p className="text-sm text-gray-400 mt-1">Les appareils mobiles connectes apparaitront ici apres synchronisation.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {devices.map((device, i) => {
            const Icon = deviceIcon(device.type || device.device_type);
            const online = device.is_online || device.status === 'online';
            return (
              <div key={device.id || i} className="bg-white rounded-lg border border-gray-200 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${online ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-400'}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{device.name || device.device_name || `Appareil ${i + 1}`}</p>
                      <p className="text-xs text-gray-500">{getTypeLabel(device.type || device.device_type)}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${online ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {online ? 'En ligne' : 'Hors ligne'}
                  </span>
                </div>
                {device.last_seen && (
                  <div className="flex items-center gap-1.5 mt-3 text-xs text-gray-400">
                    <Clock className="w-3.5 h-3.5" />
                    Derniere connexion: {new Date(device.last_seen).toLocaleString('fr-FR')}
                  </div>
                )}
                {device.ip_address && (
                  <p className="text-xs text-gray-400 mt-1">IP: {device.ip_address}</p>
                )}
                {device.app_version && (
                  <p className="text-xs text-gray-400 mt-1">Version: {device.app_version}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Info */}
      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-sm text-blue-700">
          Les appareils sont enregistres automatiquement par le serveur local du restaurant.
          La gestion des appareils (ajout, modification, suppression) se fait depuis l'application desktop.
        </p>
      </div>
    </div>
  );
}
