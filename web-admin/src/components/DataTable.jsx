import { Pencil, Trash2 } from 'lucide-react';
import Pagination from './Pagination';

/**
 * Composant de table de données avec pagination optionnelle
 * @param {Array} columns - Configuration des colonnes [{ key, label, render? }]
 * @param {Array} data - Données à afficher
 * @param {Function} onEdit - Callback d'édition (optionnel)
 * @param {Function} onDelete - Callback de suppression (optionnel)
 * @param {boolean} loading - État de chargement
 * @param {Object} pagination - Objet de pagination du serveur (optionnel)
 * @param {Function} onPageChange - Callback de changement de page (optionnel)
 * @param {Function} onLimitChange - Callback de changement de limite (optionnel)
 */
export default function DataTable({
  columns,
  data,
  onEdit,
  onDelete,
  loading,
  pagination,
  onPageChange,
  onLimitChange
}) {
  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <p className="text-center text-gray-500 py-12">Aucune donnée</p>;
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  {col.label}
                </th>
              ))}
              {(onEdit || onDelete) && (
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {data.map((row, i) => (
              <tr key={row.id || i} className="hover:bg-gray-50">
                {columns.map((col) => (
                  <td key={col.key} className="px-4 py-3 text-sm text-gray-700">
                    {col.render ? col.render(row[col.key], row) : row[col.key]}
                  </td>
                ))}
                {(onEdit || onDelete) && (
                  <td className="px-4 py-3 text-right space-x-2">
                    {onEdit && (
                      <button onClick={() => onEdit(row)} className="text-indigo-600 hover:text-indigo-800">
                        <Pencil className="w-4 h-4 inline" />
                      </button>
                    )}
                    {onDelete && (
                      <button onClick={() => onDelete(row)} className="text-red-600 hover:text-red-800">
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination && onPageChange && (
        <Pagination
          pagination={pagination}
          onPageChange={onPageChange}
          onLimitChange={onLimitChange}
        />
      )}
    </div>
  );
}
