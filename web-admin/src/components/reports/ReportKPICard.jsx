/**
 * ReportKPICard - Carte KPI réutilisable pour les rapports web
 * Affiche une métrique avec icône, valeur, et optionnellement une tendance
 */
import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

const ReportKPICard = ({
  title,
  value,
  icon: Icon,
  iconColor = 'text-emerald-600',
  iconBgColor = 'bg-emerald-50',
  trend,
  trendValue,
  format = 'number',
  subtitle,
  compact = false,
}) => {
  const formatValue = (val) => {
    if (val === null || val === undefined) return '-';
    switch (format) {
      case 'currency':
        return `${Number(val).toLocaleString('fr-FR')} F`;
      case 'percent':
        return `${Number(val).toFixed(1)}%`;
      case 'decimal':
        return Number(val).toFixed(2);
      default:
        return Number(val).toLocaleString('fr-FR');
    }
  };

  const getTrendIcon = () => {
    if (!trend) return null;
    if (trend === 'up') return <TrendingUp className="w-3 h-3" />;
    if (trend === 'down') return <TrendingDown className="w-3 h-3" />;
    return <Minus className="w-3 h-3" />;
  };

  const getTrendClasses = () => {
    if (!trend) return 'text-gray-500 bg-gray-100';
    if (trend === 'up') return 'text-green-600 bg-green-50';
    if (trend === 'down') return 'text-red-600 bg-red-50';
    return 'text-gray-500 bg-gray-100';
  };

  if (compact) {
    return (
      <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-100 flex items-center gap-3">
        <div className={`w-8 h-8 rounded-md flex items-center justify-center ${iconBgColor}`}>
          {Icon && <Icon className={`w-4 h-4 ${iconColor}`} />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-gray-500 truncate">{title}</p>
          <p className="text-sm font-semibold text-gray-900">{formatValue(value)}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 flex-1 min-w-[140px]">
      <div className="flex justify-between items-start mb-2">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${iconBgColor}`}>
          {Icon && <Icon className={`w-5 h-5 ${iconColor}`} />}
        </div>
        {trend && (
          <div className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getTrendClasses()}`}>
            {getTrendIcon()}
            {trendValue && <span>{trendValue}</span>}
          </div>
        )}
      </div>
      <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">{title}</p>
      <p className="text-xl font-bold text-gray-900">{formatValue(value)}</p>
      {subtitle && <p className="text-xs text-gray-400 mt-1">{subtitle}</p>}
    </div>
  );
};

export default ReportKPICard;
