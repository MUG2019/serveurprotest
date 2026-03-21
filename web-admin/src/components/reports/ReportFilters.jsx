/**
 * ReportFilters - Composant de filtres pour les rapports web
 * Inclut les filtres de période
 */
import React, { useState } from 'react';
import { Calendar, CalendarRange } from 'lucide-react';
import { DateRangePickerModal } from '../DatePickerModal';

const PERIOD_FILTERS = [
  { key: 'today', label: "Aujourd'hui" },
  { key: 'yesterday', label: 'Hier' },
  { key: 'week', label: '7 jours' },
  { key: 'month', label: '30 jours' },
  { key: 'custom', label: 'Personnalisé' },
];

const ReportFilters = ({
  selectedPeriod,
  onPeriodChange,
  customStartDate,
  customEndDate,
  onCustomDateChange,
}) => {
  const [showDatePicker, setShowDatePicker] = useState(false);

  const handlePeriodPress = (periodKey) => {
    if (periodKey === 'custom') {
      setShowDatePicker(true);
    } else {
      onPeriodChange(periodKey);
    }
  };

  const handleCustomDateConfirm = ({ start, end }) => {
    onCustomDateChange(start.getTime(), end.getTime());
    onPeriodChange('custom');
    setShowDatePicker(false);
  };

  const formatCustomDateRange = () => {
    if (!customStartDate || !customEndDate) return 'Personnalisé';
    const formatDate = (date) => {
      const d = new Date(date);
      return `${d.getDate()}/${d.getMonth() + 1}`;
    };
    return `${formatDate(customStartDate)} - ${formatDate(customEndDate)}`;
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-4">
      <div className="flex items-center gap-2 mb-3">
        <Calendar className="w-4 h-4 text-gray-500" />
        <span className="text-xs text-gray-500 uppercase tracking-wide font-medium">Période</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {PERIOD_FILTERS.map((filter) => (
          <button
            key={filter.key}
            onClick={() => handlePeriodPress(filter.key)}
            className={`
              inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all
              ${selectedPeriod === filter.key
                ? 'bg-slate-800 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }
            `}
          >
            {filter.key === 'custom' && <CalendarRange className="w-3.5 h-3.5" />}
            {filter.key === 'custom' && selectedPeriod === 'custom'
              ? formatCustomDateRange()
              : filter.label}
          </button>
        ))}
      </div>

      <DateRangePickerModal
        isOpen={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        onSelect={handleCustomDateConfirm}
        startValue={customStartDate}
        endValue={customEndDate}
        title="Sélectionner une période"
      />
    </div>
  );
};

export default ReportFilters;
