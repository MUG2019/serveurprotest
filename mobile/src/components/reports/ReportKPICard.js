/**
 * ReportKPICard - Carte KPI réutilisable pour les rapports
 * Affiche une métrique avec icône, valeur, et optionnellement une tendance
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import Icon from '../ui/Icon';

const ReportKPICard = ({
  title,
  value,
  icon,
  iconColor = colors.accent,
  trend,
  trendValue,
  format = 'number',
  subtitle,
  compact = false,
  currency = 'GNF',
}) => {
  const formatValue = (val) => {
    if (val === null || val === undefined) return '-';
    switch (format) {
      case 'currency':
        return `${Number(val).toLocaleString('fr-FR')} ${currency}`;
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
    if (trend === 'up') return 'trending-up';
    if (trend === 'down') return 'trending-down';
    return 'minus';
  };

  const getTrendColor = () => {
    if (!trend) return colors.textSecondary;
    if (trend === 'up') return colors.success;
    if (trend === 'down') return colors.error;
    return colors.textSecondary;
  };

  if (compact) {
    return (
      <View style={styles.compactCard}>
        <View style={[styles.iconContainerCompact, { backgroundColor: iconColor + '15' }]}>
          <Icon name={icon} size={16} color={iconColor} />
        </View>
        <View style={styles.compactContent}>
          <Text style={styles.compactTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.compactValue}>{formatValue(value)}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.iconContainer, { backgroundColor: iconColor + '15' }]}>
          <Icon name={icon} size={20} color={iconColor} />
        </View>
        {trend && (
          <View style={[styles.trendBadge, { backgroundColor: getTrendColor() + '15' }]}>
            <Icon name={getTrendIcon()} size={12} color={getTrendColor()} />
            {trendValue && (
              <Text style={[styles.trendText, { color: getTrendColor() }]}>
                {trendValue}
              </Text>
            )}
          </View>
        )}
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.value}>{formatValue(value)}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
    minWidth: 140,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
  },
  value: {
    ...typography.h4,
    color: colors.text,
    fontWeight: '700',
  },
  subtitle: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.round,
    gap: 2,
  },
  trendText: {
    ...typography.caption,
    fontWeight: '600',
  },
  // Compact styles
  compactCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    ...shadows.sm,
    flex: 1,
  },
  iconContainerCompact: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  compactContent: {
    flex: 1,
  },
  compactTitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  compactValue: {
    ...typography.body1Medium,
    color: colors.text,
    fontWeight: '600',
  },
});

export default ReportKPICard;
