/**
 * ReportFilters - Composant de filtres pour les rapports
 * Inclut les filtres de période et la navigation par onglets
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import Icon from '../ui/Icon';
import DateRangePickerModal from '../DateRangePickerModal';

const PERIOD_FILTERS = [
  { key: 'today', label: "Aujourd'hui", icon: 'calendar' },
  { key: 'yesterday', label: 'Hier', icon: 'calendar' },
  { key: 'week', label: '7 jours', icon: 'calendar' },
  { key: 'month', label: '30 jours', icon: 'calendar' },
  { key: 'custom', label: 'Personnalisé', icon: 'edit-2' },
];

const REPORT_TABS = [
  { key: 'sales', label: 'Ventes', icon: 'trending-up', color: '#10B981' },
  { key: 'finance', label: 'Finance', icon: 'wallet', color: '#3B82F6' },
  { key: 'staff', label: 'Personnel', icon: 'users', color: '#8B5CF6' },
  { key: 'stock', label: 'Stock', icon: 'package', color: '#F59E0B' },
];

const ReportFilters = ({
  selectedPeriod,
  onPeriodChange,
  selectedTab,
  onTabChange,
  customStartDate,
  customEndDate,
  onCustomDateChange,
  showTabs = true,
}) => {
  const [showDatePicker, setShowDatePicker] = useState(false);

  const handlePeriodPress = (periodKey) => {
    if (periodKey === 'custom') {
      setShowDatePicker(true);
    } else {
      onPeriodChange(periodKey);
    }
  };

  const handleCustomDateConfirm = (start, end) => {
    onCustomDateChange(start, end);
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
    <View style={styles.container}>
      {/* Period Filters */}
      <View style={styles.periodSection}>
        <Text style={styles.sectionLabel}>Période</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.periodScrollContent}
        >
          {PERIOD_FILTERS.map((filter) => (
            <TouchableOpacity
              key={filter.key}
              style={[
                styles.periodButton,
                selectedPeriod === filter.key && styles.periodButtonActive,
              ]}
              onPress={() => handlePeriodPress(filter.key)}
            >
              <Icon
                name={filter.icon}
                size={14}
                color={selectedPeriod === filter.key ? colors.textWhite : colors.textSecondary}
              />
              <Text
                style={[
                  styles.periodButtonText,
                  selectedPeriod === filter.key && styles.periodButtonTextActive,
                ]}
              >
                {filter.key === 'custom' && selectedPeriod === 'custom'
                  ? formatCustomDateRange()
                  : filter.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Tab Navigation */}
      {showTabs && (
        <View style={styles.tabSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabScrollContent}
          >
            {REPORT_TABS.map((tab) => (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.tabButton,
                  selectedTab === tab.key && [
                    styles.tabButtonActive,
                    { backgroundColor: tab.color + '15', borderColor: tab.color },
                  ],
                ]}
                onPress={() => onTabChange(tab.key)}
              >
                <Icon
                  name={tab.icon}
                  size={16}
                  color={selectedTab === tab.key ? tab.color : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.tabButtonText,
                    selectedTab === tab.key && { color: tab.color, fontWeight: '600' },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Custom Date Picker Modal */}
      <DateRangePickerModal
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        onApply={handleCustomDateConfirm}
        initialStartDate={customStartDate ? new Date(customStartDate) : new Date()}
        initialEndDate={customEndDate ? new Date(customEndDate) : new Date()}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  periodSection: {
    marginBottom: spacing.md,
  },
  sectionLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  periodScrollContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  periodButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.backgroundAlt,
    borderRadius: borderRadius.round,
    gap: spacing.xs,
  },
  periodButtonActive: {
    backgroundColor: colors.primary,
  },
  periodButtonText: {
    ...typography.captionMedium,
    color: colors.textSecondary,
  },
  periodButtonTextActive: {
    color: colors.textWhite,
  },
  tabSection: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  tabScrollContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.backgroundAlt,
    borderRadius: borderRadius.lg,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: spacing.sm,
  },
  tabButtonActive: {
    borderWidth: 2,
  },
  tabButtonText: {
    ...typography.body2Medium,
    color: colors.textSecondary,
  },
});

export default ReportFilters;
