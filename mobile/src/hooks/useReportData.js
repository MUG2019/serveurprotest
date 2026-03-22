/**
 * useReportData - Hook personnalisé pour gérer les données des rapports
 * Gère le chargement, le filtrage par période, et le rafraîchissement automatique
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { fetchFromServer } from '../utils/api';

// Calcul des dates selon la période sélectionnée
export const calculateDateRange = (period, customStart = null, customEnd = null) => {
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

const useReportData = (options = {}) => {
  const {
    autoRefresh = true,
    refreshInterval = 30000, // 30 secondes
    initialPeriod = 'today',
  } = options;

  const [period, setPeriod] = useState(initialPeriod);
  const [customStartDate, setCustomStartDate] = useState(null);
  const [customEndDate, setCustomEndDate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Données des différents rapports
  const [reportData, setReportData] = useState(null);
  const [staffData, setStaffData] = useState([]);
  const [stockData, setStockData] = useState(null);

  const intervalRef = useRef(null);

  // Calcul de la plage de dates actuelle
  const dateRange = calculateDateRange(period, customStartDate, customEndDate);

  // Fonction principale de chargement des données
  const loadAllData = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError(null);

    try {
      const { start, end } = calculateDateRange(period, customStartDate, customEndDate);

      // Chargement en parallèle de toutes les données
      const [financeRes, staffRes, stockRes] = await Promise.all([
        fetchFromServer(`/api/stats/finance/report?start=${start}&end=${end}`).catch((e) => {
          console.warn('Finance report error:', e);
          return null;
        }),
        fetchFromServer(`/api/stats/staff-performance?start=${start}&end=${end}`).catch((e) => {
          console.warn('Staff performance error:', e);
          return null;
        }),
        fetchFromServer('/api/stock/stats').catch((e) => {
          console.warn('Stock stats error:', e);
          return null;
        }),
      ]);

      // Parser les réponses JSON
      let financeResponse = null;
      let staffResponse = null;
      let stockResponse = null;

      if (financeRes) {
        console.log('[Reports] Finance status:', financeRes.status, financeRes.ok);
        if (financeRes.ok) {
          financeResponse = await financeRes.json();
          console.log('[Reports] Finance response:', JSON.stringify(financeResponse).substring(0, 500));
        } else {
          const errorText = await financeRes.text();
          console.warn('[Reports] Finance error:', errorText);
        }
      }

      if (staffRes?.ok) {
        staffResponse = await staffRes.json();
      }

      if (stockRes?.ok) {
        stockResponse = await stockRes.json();
      }

      console.log('[Reports] Finance data:', financeResponse?.data?.summary);
      console.log('[Reports] Staff data:', staffResponse?.data?.length || 0, 'members');
      console.log('[Reports] Stock data:', stockResponse?.data?.totalIngredients);

      // Traitement des données financières
      if (financeResponse?.success && financeResponse.data) {
        setReportData(financeResponse.data);
      }

      // Traitement des données personnel
      if (staffResponse?.success) {
        const staffList = staffResponse.data || [];
        setStaffData(Array.isArray(staffList) ? staffList : []);
      }

      // Traitement des données stock
      if (stockResponse?.success && stockResponse.data) {
        setStockData(stockResponse.data);
      }
    } catch (err) {
      console.error('Error loading report data:', err);
      setError(err.message || 'Erreur de chargement des données');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period, customStartDate, customEndDate]);

  // Rafraîchissement manuel
  const refresh = useCallback(() => {
    setRefreshing(true);
    loadAllData(false);
  }, [loadAllData]);

  // Changement de période
  const handlePeriodChange = useCallback((newPeriod) => {
    setPeriod(newPeriod);
  }, []);

  // Changement de dates personnalisées
  const handleCustomDateChange = useCallback((start, end) => {
    setCustomStartDate(start);
    setCustomEndDate(end);
  }, []);

  // Chargement initial et lors des changements de période
  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // Configuration du rafraîchissement automatique
  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(() => {
        loadAllData(false);
      }, refreshInterval);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh, refreshInterval, loadAllData]);

  // Extraction des données pour chaque onglet (mémoïsées pour éviter recalculs)
  const salesData = useMemo(() => reportData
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
    : null, [reportData]);

  const financeData = useMemo(() => reportData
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
    : null, [reportData]);

  const staffPerformanceData = useMemo(() => ({
    staff: staffData,
    summary: {
      totalStaff: staffData.length,
      activeStaff: staffData.filter((s) => (s.orders_count || 0) > 0).length,
      totalOrders: staffData.reduce((sum, s) => sum + (s.orders_count || 0), 0),
      totalRevenue: staffData.reduce((sum, s) => sum + (s.total_revenue || 0), 0),
    },
  }), [staffData]);

  // Utiliser les données stock du rapport principal si disponibles (mémoïsé)
  const stockDataFormatted = useMemo(() => {
    const stockFromReport = reportData?.stock;
    if (stockFromReport) {
      return {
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
      };
    }
    if (stockData) {
      return {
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
      };
    }
    return null;
  }, [reportData, stockData]);

  return {
    // État
    loading,
    refreshing,
    error,

    // Période
    period,
    setPeriod: handlePeriodChange,
    customStartDate,
    customEndDate,
    setCustomDates: handleCustomDateChange,
    dateRange,

    // Actions
    refresh,
    reload: loadAllData,

    // Données brutes
    reportData,
    staffData,
    stockData,

    // Données formatées par onglet
    salesData,
    financeData,
    staffPerformanceData,
    stockDataFormatted,
  };
};

export default useReportData;
