/**
 * ReportsScreen - Écran principal des rapports
 * Container avec filtres, navigation par onglets, et contenu dynamique
 */
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import { spacing, borderRadius, shadows } from '../../../theme/spacing';
import Icon from '../../../components/ui/Icon';
import Header from '../../../components/ui/Header';
import { ReportFilters, ReportExportButtons } from '../../../components/reports';
import useReportData from '../../../hooks/useReportData';
import {
  SalesReportTab,
  FinanceReportTab,
  StaffReportTab,
  StockReportTab,
} from './tabs';
import { useCurrency } from '../../../context/AppContext';

const ReportsScreen = ({ navigation }) => {
  const [selectedTab, setSelectedTab] = useState('sales');
  const currency = useCurrency();

  const {
    loading,
    refreshing,
    error,
    period,
    setPeriod,
    customStartDate,
    customEndDate,
    setCustomDates,
    refresh,
    salesData,
    financeData,
    staffPerformanceData,
    stockDataFormatted,
  } = useReportData();

  const handleRefresh = useCallback(() => {
    refresh();
  }, [refresh]);

  const renderContent = () => {
    if (loading && !refreshing) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.loadingText}>Chargement des rapports...</Text>
        </View>
      );
    }

    if (error) {
      return (
        <View style={styles.errorContainer}>
          <Icon name="alert-circle" size={48} color={colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={refresh}>
            <Icon name="refresh-cw" size={16} color={colors.textWhite} />
            <Text style={styles.retryButtonText}>Réessayer</Text>
          </TouchableOpacity>
        </View>
      );
    }

    switch (selectedTab) {
      case 'sales':
        return <SalesReportTab data={salesData} loading={loading} currency={currency} />;
      case 'finance':
        return <FinanceReportTab data={financeData} loading={loading} currency={currency} />;
      case 'staff':
        return <StaffReportTab data={staffPerformanceData} loading={loading} currency={currency} />;
      case 'stock':
        return <StockReportTab data={stockDataFormatted} loading={loading} currency={currency} />;
      default:
        return <SalesReportTab data={salesData} loading={loading} currency={currency} />;
    }
  };

  return (
    <View style={styles.container}>
      <Header
        title="Rapports"
        leftIcon="arrow-left"
        onLeftPress={() => navigation.goBack()}
        rightIcon="refresh-cw"
        onRightPress={refresh}
        rightIconRotating={refreshing}
      />

      <ReportFilters
        selectedPeriod={period}
        onPeriodChange={setPeriod}
        selectedTab={selectedTab}
        onTabChange={setSelectedTab}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        onCustomDateChange={setCustomDates}
        showTabs={true}
      />

      <ReportExportButtons
        selectedTab={selectedTab}
        salesData={salesData}
        financeData={financeData}
        staffData={staffPerformanceData}
        stockData={stockDataFormatted}
        period={period}
        currency={currency}
      />

      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {renderContent()}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.massive,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.massive,
    paddingHorizontal: spacing.xl,
  },
  errorText: {
    ...typography.body1,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accent,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.lg,
    gap: spacing.sm,
  },
  retryButtonText: {
    ...typography.button,
    color: colors.textWhite,
  },
});

export default ReportsScreen;
