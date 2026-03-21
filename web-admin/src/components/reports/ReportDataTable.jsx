/**
 * ReportDataTable - Table de données style Excel pour les rapports web
 * Supporte colonnes, formatage, totaux, et médailles
 */
import React from 'react';
import { Inbox } from 'lucide-react';

const EXCEL_COLORS = {
  header: 'bg-indigo-600',
  headerText: 'text-white',
  rowEven: 'bg-white',
  rowOdd: 'bg-gray-50',
  total: 'bg-amber-400',
  totalText: 'text-gray-900',
  border: 'border-indigo-200',
};

const MEDALS = ['🥇', '🥈', '🥉'];

const ReportDataTable = ({
  title,
  icon: Icon,
  columns,
  data = [],
  totalRow,
  emptyMessage = 'Aucune donnée disponible',
  showMedals = false,
  maxRows,
  compact = false,
}) => {
  const displayData = maxRows ? data.slice(0, maxRows) : data;

  const formatValue = (value, format, row) => {
    if (value === null || value === undefined) return '-';

    switch (format) {
      case 'currency':
        return `${Number(value).toLocaleString('fr-FR')} F`;
      case 'percent':
        return `${Number(value).toFixed(1)}%`;
      case 'number':
        return Number(value).toLocaleString('fr-FR');
      case 'medal':
        const index = data.indexOf(row);
        return index < 3 ? MEDALS[index] : `${index + 1}.`;
      default:
        return String(value);
    }
  };

  const getAlignClass = (align) => {
    switch (align) {
      case 'right': return 'text-right';
      case 'center': return 'text-center';
      default: return 'text-left';
    }
  };

  if (!data || data.length === 0) {
    return (
      <div className="bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100 mb-4">
        {title && (
          <div className="flex items-center gap-2 p-4 pb-3">
            {Icon && <Icon className="w-5 h-5 text-gray-700" />}
            <h3 className="text-base font-semibold text-gray-900 flex-1">{title}</h3>
          </div>
        )}
        <div className="py-8 flex flex-col items-center justify-center text-gray-400">
          <Inbox className="w-8 h-8 mb-2" />
          <p className="text-sm">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100 mb-4">
      {title && (
        <div className="flex items-center gap-2 p-4 pb-3">
          {Icon && <Icon className="w-5 h-5 text-gray-700" />}
          <h3 className="text-base font-semibold text-gray-900 flex-1">{title}</h3>
          {maxRows && data.length > maxRows && (
            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
              {data.length} total
            </span>
          )}
        </div>
      )}

      <div className="overflow-x-auto px-4 pb-4">
        <table className={`w-full border ${EXCEL_COLORS.border} border-collapse`}>
          <thead>
            <tr className={EXCEL_COLORS.header}>
              {showMedals && (
                <th className={`py-2 px-3 text-center ${EXCEL_COLORS.headerText} font-semibold text-xs border-r ${EXCEL_COLORS.border} w-10`}>
                  #
                </th>
              )}
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className={`py-2 px-3 ${getAlignClass(col.align)} ${EXCEL_COLORS.headerText} font-semibold text-xs border-r ${EXCEL_COLORS.border}`}
                  style={{ width: col.width }}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayData.map((row, rowIdx) => (
              <tr
                key={rowIdx}
                className={`${rowIdx % 2 === 0 ? EXCEL_COLORS.rowEven : EXCEL_COLORS.rowOdd} border-b ${EXCEL_COLORS.border}`}
              >
                {showMedals && (
                  <td className={`py-2 px-3 text-center border-r ${EXCEL_COLORS.border}`}>
                    <span className="text-base">
                      {rowIdx < 3 ? MEDALS[rowIdx] : `${rowIdx + 1}.`}
                    </span>
                  </td>
                )}
                {columns.map((col, colIdx) => (
                  <td
                    key={colIdx}
                    className={`py-2 px-3 ${getAlignClass(col.align)} text-sm text-gray-700 border-r ${EXCEL_COLORS.border} ${col.bold ? 'font-semibold' : ''} ${compact ? 'truncate max-w-[150px]' : ''}`}
                  >
                    {formatValue(row[col.key], col.format, row)}
                  </td>
                ))}
              </tr>
            ))}
            {totalRow && (
              <tr className={`${EXCEL_COLORS.total} font-bold`}>
                {showMedals && <td className={`py-2 px-3 border-r ${EXCEL_COLORS.border}`}></td>}
                {columns.map((col, idx) => (
                  <td
                    key={idx}
                    className={`py-2 px-3 ${getAlignClass(col.align)} text-sm ${EXCEL_COLORS.totalText} border-r ${EXCEL_COLORS.border}`}
                  >
                    {totalRow[col.key] !== undefined
                      ? formatValue(totalRow[col.key], col.format, totalRow)
                      : ''}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ReportDataTable;
