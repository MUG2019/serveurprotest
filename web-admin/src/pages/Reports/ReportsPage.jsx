/**
 * ReportsPage - Page principale des rapports web
 * Container avec filtres, navigation par onglets, et contenu dynamique
 */
import React, { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import PageHeader from '../../components/PageHeader';
import { ReportFilters, ReportTabNavigation, ReportExportButtons } from '../../components/reports';
import { getFinanceReport, getStaffPerformance, getStockStats } from '../../api/restaurant';
import {
  SalesReportTab,
  FinanceReportTab,
  StaffReportTab,
  StockReportTab,
} from './tabs';

// Calcul des dates selon la période sélectionnée
const calculateDateRange = (period, customStart = null, customEnd = null) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start, end;

  switch (period) {
    case 'today':
      start = today;
      end = new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1);
      break;
    case 'yesterday':
      start = new Date(today.getTime() - 24 * 60 * 60 * 1000);
      end = new Date(today.getTime() - 1);
      break;
    case 'week':
      start = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      end = now;
      break;
    case 'month':
      start = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      end = now;
      break;
    case 'custom':
      if (customStart && customEnd) {
        start = new Date(customStart);
        end = new Date(customEnd);
      } else {
        start = today;
        end = now;
      }
      break;
    default:
      start = today;
      end = now;
  }

  return {
    start: start.getTime(),
    end: end.getTime(),
  };
};

const ReportsPage = () => {
  const { selectedRestaurant } = useAuth();
  const [selectedTab, setSelectedTab] = useState('sales');
  const [period, setPeriod] = useState('today');
  const [customStartDate, setCustomStartDate] = useState(null);
  const [customEndDate, setCustomEndDate] = useState(null);

  const dateRange = calculateDateRange(period, customStartDate, customEndDate);

  // Query for finance report
  const {
    data: reportData,
    isLoading: isLoadingReport,
    isFetching: isFetchingReport,
    refetch: refetchReport,
  } = useQuery({
    queryKey: ['finance-report', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getFinanceReport(selectedRestaurant, dateRange.start, dateRange.end),
    staleTime: 30000,
    enabled: !!selectedRestaurant,
  });

  // Query for staff performance
  const {
    data: staffData,
    isLoading: isLoadingStaff,
    refetch: refetchStaff,
  } = useQuery({
    queryKey: ['staff-performance', selectedRestaurant, dateRange.start, dateRange.end],
    queryFn: () => getStaffPerformance(selectedRestaurant, dateRange.start, dateRange.end),
    staleTime: 30000,
    enabled: !!selectedRestaurant,
  });

  // Query for stock stats
  const {
    data: stockData,
    isLoading: isLoadingStock,
    refetch: refetchStock,
  } = useQuery({
    queryKey: ['stock-stats', selectedRestaurant],
    queryFn: () => getStockStats(selectedRestaurant),
    staleTime: 30000,
    enabled: !!selectedRestaurant,
  });

  const handleRefresh = useCallback(() => {
    refetchReport();
    refetchStaff();
    refetchStock();
  }, [refetchReport, refetchStaff, refetchStock]);

  const handleCustomDateChange = (start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
  };

  // Format data for each tab
  const salesData = reportData
    ? {
        summary: {
          totalRevenue: reportData.summary?.totalRevenue || 0,
          totalOrders: reportData.summary?.totalOrders || 0,
          averageOrder: reportData.summary?.averageOrder || 0,
          tablesServed: reportData.summary?.tablesServed || 0,
        },
        salesByType: reportData.revenue?.salesByType || [],
        salesByCategory: reportData.revenue?.salesByCategory || [],
        salesByProduct: reportData.revenue?.salesByProduct || [],
        topProducts: reportData.topProducts || [],
        salesByHour: reportData.analytics?.salesByHour || [],
        salesByDay: reportData.analytics?.salesByDayOfWeek || [],
        ordersList: reportData.revenue?.ordersList || [],
        allProductsSold: reportData.allProductsSold || [],
        peakHour: reportData.analytics?.peakHour || null,
        bestDay: reportData.analytics?.bestDay || null,
      }
    : null;

  const financeData = reportData
    ? {
        summary: {
          totalRevenue: reportData.summary?.totalRevenue || 0,
          totalExpenses: reportData.summary?.totalExpenses || 0,
          netProfit: reportData.summary?.netProfit || 0,
          cashBalance: reportData.summary?.cashBalance || 0,
          totalPaymentsReceived: reportData.summary?.totalPaymentsReceived || 0,
          totalTips: reportData.summary?.totalTips || 0,
        },
        paymentsByMethod: reportData.payments?.byMethod || [],
        paymentsList: reportData.payments?.list || [],
        tips: reportData.payments?.tips || [],
        expensesByCategory: reportData.expenses?.byCategory || [],
        expensesList: reportData.expenses?.list || [],
        cashFlow: reportData.cashFlow || null,
        cashMovementsList: reportData.cashMovementsList || [],
        comparison: reportData.analytics?.comparison || null,
      }
    : null;

  const staffList = Array.isArray(staffData) ? staffData : staffData?.data || [];
  const staffPerformanceData = {
    staff: staffList,
    summary: {
      totalStaff: staffList.length,
      activeStaff: staffList.filter((s) => (s.orders_count || 0) > 0).length,
      totalOrders: staffList.reduce((sum, s) => sum + (s.orders_count || 0), 0),
      totalRevenue: staffList.reduce((sum, s) => sum + (s.total_revenue || 0), 0),
    },
  };

  // Utiliser les données stock du rapport principal si disponibles
  const stockFromReport = reportData?.stock;
  const stockDataFormatted = stockFromReport
    ? {
        summary: stockFromReport.summary || {
          totalIngredients: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
          totalValue: 0,
          totalPurchases: 0,
          totalOutputs: 0,
          totalWaste: 0,
        },
        stockCash: stockFromReport.stockCash || null,
        inventory: stockFromReport.inventory || [],
        purchases: stockFromReport.purchases || [],
        purchaseItems: stockFromReport.purchaseItems || [],
        outputs: stockFromReport.outputs || [],
        outputItems: stockFromReport.outputItems || [],
        waste: stockFromReport.waste || [],
        movements: stockFromReport.movements || [],
        lowStockItems: (stockFromReport.inventory || []).filter(
          (i) => i.current_stock <= i.min_stock_level
        ),
      }
    : stockData
    ? {
        summary: {
          totalIngredients: stockData.totalIngredients || 0,
          lowStockCount: stockData.lowStockCount || 0,
          outOfStockCount: stockData.outOfStockCount || 0,
          totalValue: stockData.totalValue || 0,
          totalPurchases: 0,
          totalOutputs: 0,
          totalWaste: 0,
        },
        stockCash: null,
        inventory: [],
        purchases: [],
        purchaseItems: [],
        outputs: [],
        outputItems: [],
        waste: [],
        movements: stockData.recentMovements || [],
        lowStockItems: stockData.lowStockItems || [],
      }
    : null;

  const isLoading = isLoadingReport || isLoadingStaff || isLoadingStock;
  const isFetching = isFetchingReport;

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-16">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mb-3" />
          <p className="text-gray-500">Chargement des rapports...</p>
        </div>
      );
    }

    switch (selectedTab) {
      case 'sales':
        return <SalesReportTab data={salesData} loading={isLoading} />;
      case 'finance':
        return <FinanceReportTab data={financeData} loading={isLoading} />;
      case 'staff':
        return <StaffReportTab data={staffPerformanceData} loading={isLoading} />;
      case 'stock':
        return <StockReportTab data={stockDataFormatted} loading={isLoading} />;
      default:
        return <SalesReportTab data={salesData} loading={isLoading} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <PageHeader
        title="Rapports"
        subtitle="Vue d'ensemble des performances"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4 mb-4">
          <div className="flex-1">
            <ReportFilters
              selectedPeriod={period}
              onPeriodChange={setPeriod}
              customStartDate={customStartDate}
              customEndDate={customEndDate}
              onCustomDateChange={handleCustomDateChange}
            />
          </div>
          <div className="flex items-start gap-2">
            <ReportExportButtons
              selectedTab={selectedTab}
              salesData={salesData}
              financeData={financeData}
              staffData={staffPerformanceData}
              stockData={stockDataFormatted}
              period={period}
            />
            <button
              onClick={handleRefresh}
              disabled={isFetching}
              className={`
                flex items-center gap-2 px-4 py-2 bg-white rounded-lg border border-gray-200
                text-sm font-medium text-gray-700 hover:bg-gray-50 transition-all
                ${isFetching ? 'opacity-50 cursor-not-allowed' : ''}
              `}
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <ReportTabNavigation
          selectedTab={selectedTab}
          onTabChange={setSelectedTab}
        />

        {/* Content */}
        {renderContent()}
      </div>
    </div>
  );
};

export default ReportsPage;
