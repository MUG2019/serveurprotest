import { useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import DatePickerModal, { DateRangePickerModal } from './DatePickerModal';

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

  const filteredOptions = showCustom ? options : options.filter(o => o.key !== 'custom');

  const handleFilterChange = (filterKey) => {
    if (filterKey === 'custom') {
      setShowCustomModal(true);
    } else {
      onChange({ filter: filterKey });
    }
  };

  const handleCustomApply = ({ start, end }) => {
    // Convert Date objects to ISO strings for storage
    const startStr = start.toISOString().split('T')[0];
    const endStr = end.toISOString().split('T')[0];

    onChange({
      filter: 'custom',
      customStart: startStr,
      customEnd: endStr
    });
    setShowCustomModal(false);
  };

  const formatCustomRange = () => {
    if (value.filter === 'custom' && value.customStart && value.customEnd) {
      const start = new Date(value.customStart).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short'
      });
      const end = new Date(value.customEnd).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short'
      });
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
            className={`px-4 py-2 text-sm rounded-full whitespace-nowrap transition-all duration-200 active:scale-95 ${
              value.filter === f.key
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {f.key === 'custom' && value.filter === 'custom' ? (
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {formatCustomRange() || 'Personnalisé'}
              </span>
            ) : f.key === 'custom' ? (
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {f.label}
              </span>
            ) : (
              f.label
            )}
          </button>
        ))}
      </div>

      {/* Custom date range modal */}
      <DateRangePickerModal
        isOpen={showCustomModal}
        onClose={() => setShowCustomModal(false)}
        onSelect={handleCustomApply}
        startValue={value.customStart ? new Date(value.customStart) : new Date()}
        endValue={value.customEnd ? new Date(value.customEnd) : new Date()}
        title="Période personnalisée"
      />
    </div>
  );
}

/**
 * Composant simplifié pour sélection de date unique avec modal
 */
export function DateInput({
  value,
  onChange,
  label,
  placeholder = 'Sélectionner une date',
  minDate,
  maxDate,
  className = ''
}) {
  const [showPicker, setShowPicker] = useState(false);

  const formatDate = (date) => {
    if (!date) return placeholder;
    const d = new Date(date);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  };

  const handleSelect = (date) => {
    onChange(date);
    setShowPicker(false);
  };

  return (
    <div className={className}>
      {label && (
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {label}
        </label>
      )}
      <button
        type="button"
        onClick={() => setShowPicker(true)}
        className="w-full flex items-center gap-3 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-left hover:bg-gray-100 hover:border-gray-300 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
      >
        <Calendar className="w-5 h-5 text-indigo-500 flex-shrink-0" />
        <span className={`flex-1 ${value ? 'text-gray-900' : 'text-gray-400'}`}>
          {formatDate(value)}
        </span>
        <ChevronDown className="w-4 h-4 text-gray-400" />
      </button>

      <DatePickerModal
        isOpen={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={handleSelect}
        value={value}
        minDate={minDate}
        maxDate={maxDate}
      />
    </div>
  );
}
