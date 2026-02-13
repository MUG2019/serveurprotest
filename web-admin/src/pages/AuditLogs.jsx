import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getAuditLogs } from '../api/restaurant';
import { FileText, Activity, Clock, User, Globe, Hash } from 'lucide-react';

export default function AuditLogs() {
  const { selectedRestaurant } = useAuth();
  const [activeTab, setActiveTab] = useState('audit'); // 'audit' or 'activity'
  const [searchTerm, setSearchTerm] = useState('');

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['audit-logs', selectedRestaurant],
    queryFn: () => getAuditLogs(selectedRestaurant),
    enabled: !!selectedRestaurant,
  });

  if (!selectedRestaurant) {
    return <p className="text-gray-500">Sélectionnez un restaurant</p>;
  }

  // Separate audit logs and activity logs
  const auditLogs = logs.filter(log =>
    ['create', 'update', 'delete', 'insert', 'edit', 'remove'].some(a =>
      (log.action || '').toLowerCase().includes(a)
    )
  );

  const activityLogs = logs.filter(log =>
    ['login', 'logout', 'view', 'access', 'backup', 'restore', 'export', 'sync'].some(a =>
      (log.action || '').toLowerCase().includes(a)
    ) || !auditLogs.includes(log)
  );

  const currentLogs = activeTab === 'audit' ? auditLogs : activityLogs;

  // Filter by search
  const filteredLogs = currentLogs.filter(log => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      (log.username || '').toLowerCase().includes(search) ||
      (log.action || '').toLowerCase().includes(search) ||
      (log.entity_type || '').toLowerCase().includes(search) ||
      (log.details || '').toLowerCase().includes(search)
    );
  });

  const getActionColor = (action) => {
    const a = (action || '').toLowerCase();
    if (a.includes('create') || a.includes('insert') || a.includes('add')) {
      return 'bg-green-100 text-green-800';
    }
    if (a.includes('update') || a.includes('edit') || a.includes('modify')) {
      return 'bg-orange-100 text-orange-800';
    }
    if (a.includes('delete') || a.includes('remove')) {
      return 'bg-red-100 text-red-800';
    }
    if (a.includes('login')) {
      return 'bg-blue-100 text-blue-800';
    }
    if (a.includes('logout')) {
      return 'bg-gray-100 text-gray-800';
    }
    if (a.includes('backup') || a.includes('restore')) {
      return 'bg-purple-100 text-purple-800';
    }
    return 'bg-gray-100 text-gray-700';
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Journal d'audit</h1>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-colors ${
            activeTab === 'audit'
              ? 'bg-indigo-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <FileText className="w-4 h-4" />
          Audit ({auditLogs.length})
        </button>
        <button
          onClick={() => setActiveTab('activity')}
          className={`flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-colors ${
            activeTab === 'activity'
              ? 'bg-indigo-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <Activity className="w-4 h-4" />
          Activité ({activityLogs.length})
        </button>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          type="text"
          placeholder="Rechercher..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full md:w-64 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
        />
      </div>

      {/* Logs table */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucun log disponible</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Date/Heure
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    <div className="flex items-center gap-1">
                      <User className="w-3 h-3" />
                      Utilisateur
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Action
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Entité
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    <div className="flex items-center gap-1">
                      <Hash className="w-3 h-3" />
                      ID
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    <div className="flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      IP
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Détails
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredLogs.map((log, i) => (
                  <tr key={log.id || i} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm whitespace-nowrap text-gray-600">
                      {formatDate(log.created_at)}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className="font-medium text-gray-900">
                        {log.username || log.user_id || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${getActionColor(log.action)}`}>
                        {log.action || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {log.entity_type || '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-400 font-mono text-xs">
                      {log.entity_id ? log.entity_id.substring(0, 8) + '...' : '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-400 font-mono text-xs">
                      {log.ip_address || log.ip || '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs">
                      <div className="truncate" title={log.details || ''}>
                        {log.details || '-'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mt-4 flex flex-wrap gap-3 text-xs text-gray-500">
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-green-100"></span> Création
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-orange-100"></span> Modification
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-red-100"></span> Suppression
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-blue-100"></span> Connexion
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-purple-100"></span> Sauvegarde
        </span>
      </div>
    </div>
  );
}
