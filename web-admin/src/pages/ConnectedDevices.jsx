import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getSyncStatus, devicesAPI } from '../api/restaurant';
import {
  Smartphone, Monitor, Wifi, WifiOff, Clock, Server, RefreshCw,
  Tablet, ShoppingBag, Trash2, Edit2, X, Check, AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';

const DEVICE_TYPES = [
  { value: 'mobile', label: 'Mobile', icon: Smartphone },
  { value: 'tablet', label: 'Tablette', icon: Tablet },
  { value: 'desktop', label: 'Desktop', icon: Monitor },
  { value: 'server', label: 'Serveur', icon: Server },
  { value: 'pos', label: 'Caisse', icon: ShoppingBag },
];

export default function ConnectedDevices() {
  const { selectedRestaurant } = useAuth();
  const queryClient = useQueryClient();
  const [editingDevice, setEditingDevice] = useState(null);
  const [selectedType, setSelectedType] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(null);

  const { data: devices = [], isLoading, refetch } = useQuery({
    queryKey: ['connected-devices', selectedRestaurant],
    queryFn: () => devicesAPI.getAll(selectedRestaurant).catch(() => []),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  const { data: syncData } = useQuery({
    queryKey: ['sync-status', selectedRestaurant],
    queryFn: () => getSyncStatus(selectedRestaurant),
    enabled: !!selectedRestaurant,
    refetchInterval: 30000,
  });

  // Mutations
  const updateTypeMutation = useMutation({
    mutationFn: ({ id, deviceType }) => devicesAPI.updateType(selectedRestaurant, id, deviceType),
    onSuccess: () => {
      queryClient.invalidateQueries(['connected-devices', selectedRestaurant]);
      setEditingDevice(null);
      setSelectedType('');
      toast.success('Type d\'appareil modifie');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la modification');
    },
  });

  const deleteDeviceMutation = useMutation({
    mutationFn: (id) => devicesAPI.remove(selectedRestaurant, id),
    onSuccess: () => {
      queryClient.invalidateQueries(['connected-devices', selectedRestaurant]);
      setShowDeleteModal(null);
      toast.success('Appareil supprime');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Erreur lors de la suppression');
    },
  });

  if (!selectedRestaurant) return <p className="text-gray-500">Selectionnez un restaurant</p>;

  const isOnline = syncData?.licenseStatus === 'active';
  const onlineDevices = devices.filter(d => d.is_online || d.status === 'online').length;

  const deviceIcon = (type) => {
    const found = DEVICE_TYPES.find(t => t.value === type);
    return found ? found.icon : Monitor;
  };

  const getTypeLabel = (type) => {
    const found = DEVICE_TYPES.find(t => t.value === type);
    return found ? found.label : type || 'Inconnu';
  };

  const handleStartEdit = (device) => {
    setEditingDevice(device.id);
    setSelectedType(device.type || device.device_type || '');
  };

  const handleSaveType = (deviceId) => {
    if (selectedType) {
      updateTypeMutation.mutate({ id: deviceId, deviceType: selectedType });
    }
  };

  const handleCancelEdit = () => {
    setEditingDevice(null);
    setSelectedType('');
  };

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
            Derniere sync: {formatDate(syncData.lastLicenseSync)}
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
            const deviceType = device.type || device.device_type;
            const Icon = deviceIcon(deviceType);
            const online = device.is_online || device.status === 'online';
            const isEditing = editingDevice === device.id;

            return (
              <div key={device.id || i} className="bg-white rounded-lg border border-gray-200 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${online ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-400'}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{device.name || device.device_name || `Appareil ${i + 1}`}</p>
                      {isEditing ? (
                        <div className="flex items-center gap-2 mt-1">
                          <select
                            value={selectedType}
                            onChange={(e) => setSelectedType(e.target.value)}
                            className="text-xs px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="">Choisir un type</option>
                            {DEVICE_TYPES.map(t => (
                              <option key={t.value} value={t.value}>{t.label}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => handleSaveType(device.id)}
                            disabled={!selectedType || updateTypeMutation.isPending}
                            className="p-1 text-green-600 hover:bg-green-50 rounded disabled:opacity-50"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            className="p-1 text-gray-500 hover:bg-gray-100 rounded"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500">{getTypeLabel(deviceType)}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${online ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {online ? 'En ligne' : 'Hors ligne'}
                    </span>
                    {!isEditing && (
                      <>
                        <button
                          onClick={() => handleStartEdit(device)}
                          className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg"
                          title="Modifier le type"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setShowDeleteModal(device)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {device.last_seen && (
                  <div className="flex items-center gap-1.5 mt-3 text-xs text-gray-400">
                    <Clock className="w-3.5 h-3.5" />
                    Derniere connexion: {formatDate(device.last_seen)}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mt-2">
                  {device.ip_address && (
                    <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded">IP: {device.ip_address}</span>
                  )}
                  {device.app_version && (
                    <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded">v{device.app_version}</span>
                  )}
                  {device.os && (
                    <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded">{device.os}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Info */}
      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-sm text-blue-700">
          Les appareils sont enregistres automatiquement lors de la premiere connexion.
          Vous pouvez modifier le type d'appareil ou supprimer les appareils non utilises.
        </p>
      </div>

      {/* Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowDeleteModal(null)} />
          <div className="relative bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                Supprimer l'appareil
              </h3>
              <button onClick={() => setShowDeleteModal(null)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-3">
                  {(() => {
                    const Icon = deviceIcon(showDeleteModal.type || showDeleteModal.device_type);
                    return <Icon className="w-8 h-8 text-gray-400" />;
                  })()}
                  <div>
                    <p className="font-semibold text-gray-900">
                      {showDeleteModal.name || showDeleteModal.device_name || 'Appareil'}
                    </p>
                    <p className="text-sm text-gray-500">
                      {getTypeLabel(showDeleteModal.type || showDeleteModal.device_type)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 p-3 bg-yellow-50 rounded-lg">
                <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-yellow-700">
                  <p className="font-medium">Attention</p>
                  <p>Cet appareil devra se reconnecter et sera re-enregistre automatiquement.</p>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowDeleteModal(null)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Annuler
                </button>
                <button
                  onClick={() => deleteDeviceMutation.mutate(showDeleteModal.id)}
                  disabled={deleteDeviceMutation.isPending}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {deleteDeviceMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Suppression...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Supprimer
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
