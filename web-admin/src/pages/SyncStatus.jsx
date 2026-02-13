import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getSyncStatus } from '../api/restaurant';

export default function SyncStatus() {
  const { restaurantId } = useAuth();
  const { data: sync, isLoading } = useQuery({
    queryKey: ['sync-status', restaurantId],
    queryFn: () => getSyncStatus(restaurantId),
    refetchInterval: 30000,
  });

  if (isLoading) return <div className="p-6">Chargement...</div>;

  const s = sync || {};

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-2xl font-bold mb-6">État de la synchronisation</h1>
      <div className="bg-white rounded-lg shadow p-6 space-y-4">
        {[
          { label: 'Dernière sync locale', value: s.last_local_sync ? new Date(s.last_local_sync).toLocaleString('fr-FR') : 'Jamais' },
          { label: 'Version locale', value: s.last_local_version ?? '-' },
          { label: 'Version cloud', value: s.last_cloud_version ?? '-' },
          { label: 'Changements en attente (cloud)', value: s.pending_cloud_changes ?? '-' },
          { label: 'Changements en attente (local)', value: s.pending_local_changes ?? '-' },
        ].map((item) => (
          <div key={item.label} className="flex justify-between border-b border-gray-100 pb-2">
            <span className="text-gray-600">{item.label}</span>
            <span className="font-medium">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
