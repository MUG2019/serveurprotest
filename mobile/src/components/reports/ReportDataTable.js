/**
 * ReportDataTable - Table de données style Excel pour les rapports
 * Supporte colonnes, formatage, totaux, et médailles
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import Icon from '../ui/Icon';

const EXCEL_COLORS = {
  header: '#4472C4',
  headerText: '#FFFFFF',
  rowEven: '#FFFFFF',
  rowOdd: '#D6DCE5',
  total: '#FFC000',
  totalText: '#000000',
  border: '#8EA9DB',
};

const MEDALS = ['🥇', '🥈', '🥉'];

const ReportDataTable = ({
  title,
  icon,
  columns,
  data = [],
  totalRow,
  emptyMessage = 'Aucune donnée disponible',
  showMedals = false,
  maxRows,
  compact = false,
  currency = 'GNF',
}) => {
  const displayData = maxRows ? data.slice(0, maxRows) : data;

  const formatValue = (value, format, row) => {
    if (value === null || value === undefined) return '-';

    switch (format) {
      case 'currency':
        return `${Number(value).toLocaleString('fr-FR')} ${currency}`;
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

  const getAlignment = (align) => {
    switch (align) {
      case 'right': return 'flex-end';
      case 'center': return 'center';
      default: return 'flex-start';
    }
  };

  const getTextAlign = (align) => {
    switch (align) {
      case 'right': return 'right';
      case 'center': return 'center';
      default: return 'left';
    }
  };

  if (!data || data.length === 0) {
    return (
      <View style={styles.container}>
        {title && (
          <View style={styles.titleContainer}>
            {icon && <Icon name={icon} size={18} color={colors.primary} />}
            <Text style={styles.title}>{title}</Text>
          </View>
        )}
        <View style={styles.emptyContainer}>
          <Icon name="inbox" size={32} color={colors.textTertiary} />
          <Text style={styles.emptyText}>{emptyMessage}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {title && (
        <View style={styles.titleContainer}>
          {icon && <Icon name={icon} size={18} color={colors.primary} />}
          <Text style={styles.title}>{title}</Text>
          {maxRows && data.length > maxRows && (
            <Text style={styles.countBadge}>{data.length} total</Text>
          )}
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.tableContainer}>
          {/* Header Row */}
          <View style={[styles.row, styles.headerRow]}>
            {showMedals && (
              <View style={[styles.cell, styles.medalCell, { justifyContent: 'center' }]}>
                <Text style={styles.headerText}>#</Text>
              </View>
            )}
            {columns.map((col, idx) => (
              <View
                key={idx}
                style={[
                  styles.cell,
                  { width: col.width || 100, justifyContent: getAlignment(col.align) },
                ]}
              >
                <Text style={[styles.headerText, { textAlign: getTextAlign(col.align) }]}>
                  {col.header}
                </Text>
              </View>
            ))}
          </View>

          {/* Data Rows */}
          {displayData.map((row, rowIdx) => (
            <View
              key={rowIdx}
              style={[
                styles.row,
                { backgroundColor: rowIdx % 2 === 0 ? EXCEL_COLORS.rowEven : EXCEL_COLORS.rowOdd },
              ]}
            >
              {showMedals && (
                <View style={[styles.cell, styles.medalCell, { justifyContent: 'center' }]}>
                  <Text style={styles.medalText}>
                    {rowIdx < 3 ? MEDALS[rowIdx] : `${rowIdx + 1}.`}
                  </Text>
                </View>
              )}
              {columns.map((col, colIdx) => (
                <View
                  key={colIdx}
                  style={[
                    styles.cell,
                    { width: col.width || 100, justifyContent: getAlignment(col.align) },
                  ]}
                >
                  <Text
                    style={[
                      styles.cellText,
                      { textAlign: getTextAlign(col.align) },
                      col.bold && styles.boldText,
                    ]}
                    numberOfLines={compact ? 1 : 2}
                  >
                    {formatValue(row[col.key], col.format, row)}
                  </Text>
                </View>
              ))}
            </View>
          ))}

          {/* Total Row */}
          {totalRow && (
            <View style={[styles.row, styles.totalRow]}>
              {showMedals && <View style={[styles.cell, styles.medalCell]} />}
              {columns.map((col, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.cell,
                    { width: col.width || 100, justifyContent: getAlignment(col.align) },
                  ]}
                >
                  <Text
                    style={[
                      styles.totalText,
                      { textAlign: getTextAlign(col.align) },
                    ]}
                  >
                    {totalRow[col.key] !== undefined
                      ? formatValue(totalRow[col.key], col.format, totalRow)
                      : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    marginBottom: spacing.lg,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  title: {
    ...typography.h6,
    color: colors.text,
    flex: 1,
  },
  countBadge: {
    ...typography.caption,
    color: colors.textSecondary,
    backgroundColor: colors.backgroundAlt,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.round,
  },
  tableContainer: {
    borderWidth: 1,
    borderColor: EXCEL_COLORS.border,
    margin: spacing.md,
    marginTop: 0,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: EXCEL_COLORS.border,
  },
  headerRow: {
    backgroundColor: EXCEL_COLORS.header,
  },
  totalRow: {
    backgroundColor: EXCEL_COLORS.total,
  },
  cell: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRightWidth: 1,
    borderRightColor: EXCEL_COLORS.border,
  },
  medalCell: {
    width: 40,
    alignItems: 'center',
  },
  headerText: {
    ...typography.captionMedium,
    color: EXCEL_COLORS.headerText,
    fontWeight: '600',
  },
  cellText: {
    ...typography.body2,
    color: colors.text,
  },
  boldText: {
    fontWeight: '600',
  },
  totalText: {
    ...typography.body2,
    color: EXCEL_COLORS.totalText,
    fontWeight: '700',
  },
  medalText: {
    fontSize: 16,
  },
  emptyContainer: {
    padding: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    ...typography.body2,
    color: colors.textTertiary,
    textAlign: 'center',
  },
});

export default ReportDataTable;
