/**
 * ReportExportButtons - Boutons d'export PDF et Excel pour les rapports (Web)
 */
import React, { useState } from 'react';
import { FileText, Table, Loader2 } from 'lucide-react';
import {
  exportSalesReport,
  exportFinanceReport,
  exportStaffReport,
  exportStockReport,
} from '../../utils/reportExport';

const ReportExportButtons = ({
  selectedTab,
  salesData,
  financeData,
  staffData,
  stockData,
  period,
}) => {
  const [exporting, setExporting] = useState(null);

  const handleExport = async (format) => {
    setExporting(format);

    try {
      switch (selectedTab) {
        case 'sales':
          exportSalesReport(salesData, period, format);
          break;
        case 'finance':
          exportFinanceReport(financeData, period, format);
          break;
        case 'staff':
          exportStaffReport(staffData, period, format);
          break;
        case 'stock':
          exportStockReport(stockData, period, format);
          break;
        default:
          exportSalesReport(salesData, period, format);
      }
    } catch (error) {
      console.error('Export error:', error);
      alert('Erreur lors de l\'export: ' + error.message);
    } finally {
      setTimeout(() => setExporting(null), 500);
    }
  };

  return (
    <div className="flex gap-2">
      <button
        onClick={() => handleExport('pdf')}
        disabled={exporting !== null}
        className={`
          flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm
          bg-red-600 text-white hover:bg-red-700 transition-colors
          ${exporting !== null ? 'opacity-50 cursor-not-allowed' : ''}
        `}
      >
        {exporting === 'pdf' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <FileText className="w-4 h-4" />
        )}
        PDF
      </button>

      <button
        onClick={() => handleExport('excel')}
        disabled={exporting !== null}
        className={`
          flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm
          bg-emerald-600 text-white hover:bg-emerald-700 transition-colors
          ${exporting !== null ? 'opacity-50 cursor-not-allowed' : ''}
        `}
      >
        {exporting === 'excel' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Table className="w-4 h-4" />
        )}
        Excel
      </button>
    </div>
  );
};

export default ReportExportButtons;
