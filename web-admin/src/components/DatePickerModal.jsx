import { useState, useEffect, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight, X, Calendar, Check } from 'lucide-react';

// Noms des jours en français
const DAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const DAYS_FULL_FR = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

// Noms des mois en français
const MONTHS_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

const MONTHS_SHORT_FR = [
  'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'
];

// Années disponibles (10 ans en arrière et 5 ans en avant)
const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 16 }, (_, i) => currentYear - 10 + i);

/**
 * Composant DatePickerModal - Style iOS/Android
 *
 * @param {Object} props
 * @param {boolean} props.isOpen - Contrôle l'affichage du modal
 * @param {Function} props.onClose - Callback pour fermer le modal
 * @param {Function} props.onSelect - Callback avec la date sélectionnée (Date object)
 * @param {Date|string|number} props.value - Valeur initiale
 * @param {Date|string|number} props.minDate - Date minimum sélectionnable
 * @param {Date|string|number} props.maxDate - Date maximum sélectionnable
 * @param {string} props.title - Titre du modal
 * @param {'date'|'month'|'year'} props.mode - Mode de sélection
 */
export default function DatePickerModal({
  isOpen,
  onClose,
  onSelect,
  value,
  minDate,
  maxDate,
  title = 'Sélectionner une date',
  mode = 'date'
}) {
  // Parse initial value
  const parseDate = (val) => {
    if (!val) return new Date();
    if (val instanceof Date) return val;
    const parsed = new Date(val);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  };

  const initialDate = parseDate(value);
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [viewDate, setViewDate] = useState(initialDate);
  const [viewMode, setViewMode] = useState(mode); // 'date', 'month', 'year'
  const [isAnimating, setIsAnimating] = useState(false);
  const [slideDirection, setSlideDirection] = useState('');

  // Reset when modal opens
  useEffect(() => {
    if (isOpen) {
      const date = parseDate(value);
      setSelectedDate(date);
      setViewDate(date);
      setViewMode(mode);
    }
  }, [isOpen, value, mode]);

  // Parse min/max dates
  const minDateParsed = minDate ? parseDate(minDate) : null;
  const maxDateParsed = maxDate ? parseDate(maxDate) : null;

  // Check if date is in valid range
  const isDateInRange = useCallback((date) => {
    if (minDateParsed && date < minDateParsed) return false;
    if (maxDateParsed && date > maxDateParsed) return false;
    return true;
  }, [minDateParsed, maxDateParsed]);

  // Get days in month
  const getDaysInMonth = (year, month) => {
    return new Date(year, month + 1, 0).getDate();
  };

  // Get first day of month (0 = Sunday, adjust for Monday start)
  const getFirstDayOfMonth = (year, month) => {
    const day = new Date(year, month, 1).getDay();
    return day === 0 ? 6 : day - 1; // Adjust for Monday start
  };

  // Generate calendar days
  const calendarDays = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);
    const daysInPrevMonth = getDaysInMonth(year, month - 1);

    const days = [];

    // Previous month days
    for (let i = firstDay - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const date = new Date(year, month - 1, day);
      days.push({
        day,
        date,
        isCurrentMonth: false,
        isToday: false,
        isSelected: false,
        isDisabled: !isDateInRange(date)
      });
    }

    // Current month days
    const today = new Date();
    for (let i = 1; i <= daysInMonth; i++) {
      const date = new Date(year, month, i);
      const isToday = date.toDateString() === today.toDateString();
      const isSelected = date.toDateString() === selectedDate.toDateString();
      days.push({
        day: i,
        date,
        isCurrentMonth: true,
        isToday,
        isSelected,
        isDisabled: !isDateInRange(date)
      });
    }

    // Next month days
    const remainingDays = 42 - days.length; // 6 rows * 7 days
    for (let i = 1; i <= remainingDays; i++) {
      const date = new Date(year, month + 1, i);
      days.push({
        day: i,
        date,
        isCurrentMonth: false,
        isToday: false,
        isSelected: false,
        isDisabled: !isDateInRange(date)
      });
    }

    return days;
  }, [viewDate, selectedDate, isDateInRange]);

  // Navigation handlers
  const goToPrevMonth = () => {
    setSlideDirection('slide-right');
    setIsAnimating(true);
    setTimeout(() => {
      setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
      setIsAnimating(false);
    }, 150);
  };

  const goToNextMonth = () => {
    setSlideDirection('slide-left');
    setIsAnimating(true);
    setTimeout(() => {
      setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
      setIsAnimating(false);
    }, 150);
  };

  const goToPrevYear = () => {
    setViewDate(new Date(viewDate.getFullYear() - 1, viewDate.getMonth(), 1));
  };

  const goToNextYear = () => {
    setViewDate(new Date(viewDate.getFullYear() + 1, viewDate.getMonth(), 1));
  };

  // Selection handlers
  const handleDayClick = (dayInfo) => {
    if (dayInfo.isDisabled) return;
    setSelectedDate(dayInfo.date);
  };

  const handleMonthSelect = (monthIndex) => {
    setViewDate(new Date(viewDate.getFullYear(), monthIndex, 1));
    setViewMode('date');
  };

  const handleYearSelect = (year) => {
    setViewDate(new Date(year, viewDate.getMonth(), 1));
    setViewMode('month');
  };

  const handleConfirm = () => {
    onSelect(selectedDate);
    onClose();
  };

  const handleToday = () => {
    const today = new Date();
    setSelectedDate(today);
    setViewDate(today);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Content - iOS style bottom sheet on mobile, centered on desktop */}
      <div className="relative w-full sm:w-auto sm:max-w-sm mx-0 sm:mx-4 bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden transform transition-all duration-300 ease-out animate-slide-up">
        {/* Handle bar (mobile) */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-gray-300 rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <button
            onClick={onClose}
            className="text-indigo-600 font-medium text-base hover:text-indigo-700 active:scale-95 transition-transform"
          >
            Annuler
          </button>
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          <button
            onClick={handleConfirm}
            className="text-indigo-600 font-semibold text-base hover:text-indigo-700 active:scale-95 transition-transform"
          >
            OK
          </button>
        </div>

        {/* Selected date display */}
        <div className="px-4 py-3 bg-gradient-to-r from-indigo-500 to-indigo-600 text-white">
          <p className="text-sm opacity-80">
            {DAYS_FULL_FR[selectedDate.getDay() === 0 ? 6 : selectedDate.getDay() - 1]}
          </p>
          <p className="text-2xl font-bold">
            {selectedDate.getDate()} {MONTHS_FR[selectedDate.getMonth()]} {selectedDate.getFullYear()}
          </p>
        </div>

        {/* View mode selector */}
        {viewMode === 'date' && (
          <>
            {/* Month/Year Navigation */}
            <div className="flex items-center justify-between px-4 py-3 bg-gray-50">
              <button
                onClick={goToPrevMonth}
                className="p-2 rounded-full hover:bg-gray-200 active:bg-gray-300 transition-colors"
              >
                <ChevronLeft className="w-5 h-5 text-gray-600" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setViewMode('month')}
                  className="px-3 py-1.5 rounded-lg hover:bg-gray-200 active:bg-gray-300 transition-colors font-medium text-gray-900"
                >
                  {MONTHS_FR[viewDate.getMonth()]}
                </button>
                <button
                  onClick={() => setViewMode('year')}
                  className="px-3 py-1.5 rounded-lg hover:bg-gray-200 active:bg-gray-300 transition-colors font-medium text-gray-900"
                >
                  {viewDate.getFullYear()}
                </button>
              </div>

              <button
                onClick={goToNextMonth}
                className="p-2 rounded-full hover:bg-gray-200 active:bg-gray-300 transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            {/* Days of week header */}
            <div className="grid grid-cols-7 px-2 py-2 bg-gray-50 border-b border-gray-100">
              {DAYS_FR.map((day) => (
                <div key={day} className="text-center text-xs font-medium text-gray-500 py-1">
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar grid */}
            <div className={`grid grid-cols-7 gap-1 p-2 transition-opacity duration-150 ${isAnimating ? 'opacity-50' : 'opacity-100'}`}>
              {calendarDays.map((dayInfo, index) => (
                <button
                  key={index}
                  onClick={() => handleDayClick(dayInfo)}
                  disabled={dayInfo.isDisabled}
                  className={`
                    aspect-square flex items-center justify-center rounded-full text-sm font-medium
                    transition-all duration-200 active:scale-90
                    ${dayInfo.isSelected
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200'
                      : dayInfo.isToday
                        ? 'bg-indigo-100 text-indigo-700 font-bold'
                        : dayInfo.isCurrentMonth
                          ? 'text-gray-900 hover:bg-gray-100'
                          : 'text-gray-300'
                    }
                    ${dayInfo.isDisabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}
                  `}
                >
                  {dayInfo.day}
                </button>
              ))}
            </div>

            {/* Quick actions */}
            <div className="px-4 py-3 border-t border-gray-100 flex gap-2">
              <button
                onClick={handleToday}
                className="flex-1 py-2.5 px-4 bg-gray-100 text-gray-700 rounded-xl font-medium hover:bg-gray-200 active:bg-gray-300 transition-colors"
              >
                Aujourd'hui
              </button>
            </div>
          </>
        )}

        {/* Month selector view */}
        {viewMode === 'month' && (
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={goToPrevYear}
                className="p-2 rounded-full hover:bg-gray-100 active:bg-gray-200 transition-colors"
              >
                <ChevronLeft className="w-5 h-5 text-gray-600" />
              </button>
              <button
                onClick={() => setViewMode('year')}
                className="text-lg font-semibold text-gray-900 hover:text-indigo-600"
              >
                {viewDate.getFullYear()}
              </button>
              <button
                onClick={goToNextYear}
                className="p-2 rounded-full hover:bg-gray-100 active:bg-gray-200 transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {MONTHS_SHORT_FR.map((month, index) => {
                const isSelected = viewDate.getMonth() === index;
                const isCurrent = new Date().getMonth() === index && viewDate.getFullYear() === new Date().getFullYear();
                return (
                  <button
                    key={month}
                    onClick={() => handleMonthSelect(index)}
                    className={`
                      py-3 rounded-xl text-sm font-medium transition-all duration-200 active:scale-95
                      ${isSelected
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200'
                        : isCurrent
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                      }
                    `}
                  >
                    {month}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Year selector view */}
        {viewMode === 'year' && (
          <div className="p-4 max-h-80 overflow-y-auto">
            <div className="grid grid-cols-4 gap-2">
              {YEARS.map((year) => {
                const isSelected = viewDate.getFullYear() === year;
                const isCurrent = new Date().getFullYear() === year;
                return (
                  <button
                    key={year}
                    onClick={() => handleYearSelect(year)}
                    className={`
                      py-3 rounded-xl text-sm font-medium transition-all duration-200 active:scale-95
                      ${isSelected
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200'
                        : isCurrent
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                      }
                    `}
                  >
                    {year}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Safe area padding for iPhone notch */}
        <div className="h-safe-area-inset-bottom sm:hidden" />
      </div>

      {/* Animation styles */}
      <style>{`
        @keyframes slide-up {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        .animate-slide-up {
          animation: slide-up 0.3s ease-out forwards;
        }
        .h-safe-area-inset-bottom {
          height: env(safe-area-inset-bottom, 0px);
        }
      `}</style>
    </div>
  );
}

/**
 * Composant DateRangePickerModal - Pour sélection de plage de dates
 */
export function DateRangePickerModal({
  isOpen,
  onClose,
  onSelect,
  startValue,
  endValue,
  minDate,
  maxDate,
  title = 'Sélectionner une période'
}) {
  const [activeField, setActiveField] = useState('start'); // 'start' or 'end'
  const [startDate, setStartDate] = useState(startValue ? new Date(startValue) : new Date());
  const [endDate, setEndDate] = useState(endValue ? new Date(endValue) : new Date());
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStartDate(startValue ? new Date(startValue) : new Date());
      setEndDate(endValue ? new Date(endValue) : new Date());
      setActiveField('start');
      setShowPicker(false);
    }
  }, [isOpen, startValue, endValue]);

  const handleDateSelect = (date) => {
    if (activeField === 'start') {
      setStartDate(date);
      // Auto switch to end date if start is after end
      if (date > endDate) {
        setEndDate(date);
      }
      setActiveField('end');
    } else {
      // Ensure end date is not before start date
      if (date < startDate) {
        setEndDate(startDate);
      } else {
        setEndDate(date);
      }
    }
    setShowPicker(false);
  };

  const handleConfirm = () => {
    onSelect({ start: startDate, end: endDate });
    onClose();
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Content */}
      <div className="relative w-full sm:w-auto sm:max-w-sm mx-0 sm:mx-4 bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden animate-slide-up">
        {/* Handle bar (mobile) */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-gray-300 rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <button
            onClick={onClose}
            className="text-indigo-600 font-medium text-base"
          >
            Annuler
          </button>
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          <button
            onClick={handleConfirm}
            className="text-indigo-600 font-semibold text-base"
          >
            OK
          </button>
        </div>

        {/* Date range display */}
        <div className="p-4 space-y-3">
          {/* Start date */}
          <button
            onClick={() => { setActiveField('start'); setShowPicker(true); }}
            className={`w-full p-4 rounded-xl border-2 transition-all text-left ${
              activeField === 'start' && showPicker
                ? 'border-indigo-500 bg-indigo-50'
                : 'border-gray-200 bg-gray-50 hover:border-gray-300'
            }`}
          >
            <p className="text-xs text-gray-500 mb-1">Date de début</p>
            <p className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-500" />
              {formatDate(startDate)}
            </p>
          </button>

          {/* Arrow */}
          <div className="flex justify-center">
            <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
              <ChevronRight className="w-4 h-4 text-gray-400 rotate-90" />
            </div>
          </div>

          {/* End date */}
          <button
            onClick={() => { setActiveField('end'); setShowPicker(true); }}
            className={`w-full p-4 rounded-xl border-2 transition-all text-left ${
              activeField === 'end' && showPicker
                ? 'border-indigo-500 bg-indigo-50'
                : 'border-gray-200 bg-gray-50 hover:border-gray-300'
            }`}
          >
            <p className="text-xs text-gray-500 mb-1">Date de fin</p>
            <p className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-500" />
              {formatDate(endDate)}
            </p>
          </button>
        </div>

        {/* Quick presets */}
        <div className="px-4 pb-4">
          <p className="text-xs text-gray-500 mb-2">Raccourcis</p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Aujourd'hui", days: 0 },
              { label: '7 jours', days: 7 },
              { label: '30 jours', days: 30 },
              { label: '3 mois', days: 90 },
            ].map((preset) => (
              <button
                key={preset.label}
                onClick={() => {
                  const end = new Date();
                  const start = new Date();
                  start.setDate(start.getDate() - preset.days);
                  setStartDate(start);
                  setEndDate(end);
                }}
                className="px-3 py-1.5 bg-gray-100 rounded-full text-sm text-gray-700 hover:bg-gray-200 active:bg-gray-300 transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Safe area padding */}
        <div className="h-safe-area-inset-bottom sm:hidden" />
      </div>

      {/* Nested date picker */}
      <DatePickerModal
        isOpen={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={handleDateSelect}
        value={activeField === 'start' ? startDate : endDate}
        minDate={activeField === 'end' ? startDate : minDate}
        maxDate={maxDate}
        title={activeField === 'start' ? 'Date de début' : 'Date de fin'}
      />

      <style>{`
        @keyframes slide-up {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        .animate-slide-up {
          animation: slide-up 0.3s ease-out forwards;
        }
        .h-safe-area-inset-bottom {
          height: env(safe-area-inset-bottom, 0px);
        }
      `}</style>
    </div>
  );
}

/**
 * Hook pour utiliser facilement le date picker
 */
export function useDatePicker() {
  const [isOpen, setIsOpen] = useState(false);
  const [value, setValue] = useState(null);
  const [onSelectCallback, setOnSelectCallback] = useState(null);

  const open = (initialValue, callback) => {
    setValue(initialValue);
    setOnSelectCallback(() => callback);
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
  };

  const handleSelect = (date) => {
    if (onSelectCallback) {
      onSelectCallback(date);
    }
    close();
  };

  return {
    isOpen,
    value,
    open,
    close,
    handleSelect,
    DatePickerModal: (props) => (
      <DatePickerModal
        isOpen={isOpen}
        onClose={close}
        onSelect={handleSelect}
        value={value}
        {...props}
      />
    )
  };
}
