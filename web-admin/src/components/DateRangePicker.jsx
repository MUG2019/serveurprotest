import { useState } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';

const FILTER_OPTIONS = [
  { key: 'today', label: "Aujourd'hui" },
  { key: 'yesterday', label: 'Hier' },
  { key: 'week', label: '7 jours' },
  { key: 'month', label: '30 jours' },
  { key: 'year', label: '1 an' },
  { key: 'all', label: 'Tout' },
  { key: 'custom', label: 'Personnalisé' },
];

export function getDateRange(filter, customStart, customEnd) {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (filter) {
    case 'today':
      return {
        start: startOfDay.getTime(),
        end: now.getTime(),
      };
    case 'yesterday': {
      const yesterday = new Date(startOfDay);
      yesterday.setDate(yesterday.getDate() - 1);
      return {
        start: yesterday.getTime(),
        end: startOfDay.getTime() - 1,
      };
    }
    case 'week': {
      const weekAgo = new Date(startOfDay);
      weekAgo.setDate(weekAgo.getDate() - 7);
      return {
        start: weekAgo.getTime(),
        end: now.getTime(),
      };
    }
    case 'month': {
      const monthAgo = new Date(startOfDay);
      monthAgo.setDate(monthAgo.getDate() - 30);
      return {
        start: monthAgo.getTime(),
        end: now.getTime(),
      };
    }
    case 'year': {
      const yearAgo = new Date(startOfDay);
      yearAgo.setFullYear(yearAgo.getFullYear() - 1);
      return {
        start: yearAgo.getTime(),
        end: now.getTime(),
      };
    }
    case 'all':
      return {
        start: 0,
        end: now.getTime(),
      };
    case 'custom':
      return {
        start: customStart ? new Date(customStart).getTime() : startOfDay.getTime(),
        end: customEnd ? new Date(customEnd).setHours(23, 59, 59, 999) : now.getTime(),
      };
    default:
      return {
        start: startOfDay.getTime(),
        end: now.getTime(),
      };
  }
}

export default function DateRangePicker({
  value,
  onChange,
  options = FILTER_OPTIONS,
  showCustom = true,
  className = ''
}) {
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const filteredOptions = showCustom ? options : options.filter(o => o.key !== 'custom');

  const handleFilterChange = (filterKey) => {
    if (filterKey === 'custom') {
      setShowCustomModal(true);
    } else {
      onChange({ filter: filterKey });
    }
  };

  const handleCustomApply = () => {
    if (customStart && customEnd) {
      onChange({
        filter: 'custom',
        customStart,
        customEnd
      });
      setShowCustomModal(false);
    }
  };

  const formatCustomRange = () => {
    if (value.filter === 'custom' && value.customStart && value.customEnd) {
      const start = new Date(value.customStart).toLocaleDateString('fr-FR');
      const end = new Date(value.customEnd).toLocaleDateString('fr-FR');
      return `${start} - ${end}`;
    }
    return null;
  };

  return (
    <div className={`relative ${className}`}>
      <div className="flex gap-2 flex-wrap items-center">
        {filteredOptions.map((f) => (
          <button
            key={f.key}
            onClick={() => handleFilterChange(f.key)}
            className={`px-4 py-2 text-sm rounded-full whitespace-nowrap transition-colors ${
              value.filter === f.key
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {f.key === 'custom' && value.filter === 'custom' ? (
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {formatCustomRange() || 'Personnalisé'}
              </span>
            ) : (
              f.label
            )}
          </button>
        ))}
      </div>

      {/* Custom date modal */}
      {showCustomModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Période personnalisée</h3>
              <button
                onClick={() => setShowCustomModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date de début
                </label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date de fin
                </label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowCustomModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Annuler
              </button>
              <button
                onClick={handleCustomApply}
                disabled={!customStart || !customEnd}
                className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Appliquer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
