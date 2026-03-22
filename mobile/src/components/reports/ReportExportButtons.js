/**
 * ReportExportButtons - Boutons d'export PDF et Excel pour les rapports
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import Icon from '../ui/Icon';
import Toast from 'react-native-toast-message';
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
  currency = 'GNF',
}) => {
  const [exporting, setExporting] = useState(null); // 'pdf' | 'excel' | null

  const handleExport = async (format) => {
    setExporting(format);

    try {
      let result;

      switch (selectedTab) {
        case 'sales':
          result = await exportSalesReport(salesData, period, format, currency);
          break;
        case 'finance':
          result = await exportFinanceReport(financeData, period, format, currency);
          break;
        case 'staff':
          result = await exportStaffReport(staffData, period, format, currency);
          break;
        case 'stock':
          result = await exportStockReport(stockData, period, format, currency);
          break;
        default:
          result = await exportSalesReport(salesData, period, format, currency);
      }

      if (result?.success) {
        Toast.show({
          type: 'success',
          text1: 'Export réussi',
          text2: `Le rapport ${format.toUpperCase()} a été généré`,
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Erreur export',
          text2: result?.error || 'Impossible de générer le fichier',
        });
      }
    } catch (error) {
      console.error('Export error:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Erreur lors de l\'export',
      });
    } finally {
      setExporting(null);
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.button, styles.pdfButton]}
        onPress={() => handleExport('pdf')}
        disabled={exporting !== null}
      >
        {exporting === 'pdf' ? (
          <ActivityIndicator size="small" color={colors.white} />
        ) : (
          <>
            <Icon name="file-text" size={18} color={colors.white} />
            <Text style={styles.buttonText}>PDF</Text>
          </>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.excelButton]}
        onPress={() => handleExport('excel')}
        disabled={exporting !== null}
      >
        {exporting === 'excel' ? (
          <ActivityIndicator size="small" color={colors.white} />
        ) : (
          <>
            <Icon name="grid" size={18} color={colors.white} />
            <Text style={styles.buttonText}>Excel</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.lg,
  },
  pdfButton: {
    backgroundColor: '#DC2626', // Rouge pour PDF
  },
  excelButton: {
    backgroundColor: '#059669', // Vert pour Excel
  },
  buttonText: {
    ...typography.button,
    color: colors.white,
    fontWeight: '600',
  },
});

export default ReportExportButtons;
