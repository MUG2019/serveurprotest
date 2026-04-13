/**
 * Reports Page
 * Complete reports with multiple tabs matching mobile app
 */

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  FileText,
  Download,
  Calendar,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Package,
  Users,
  ShoppingCart,
  Award,
  Clock,
  XCircle,
  AlertTriangle,
  CreditCard,
  Wallet,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { DataTable } from '@/components/common/DataTable'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Tabs, type Tab } from '@/components/ui/Tabs'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatCurrency, formatDate, formatDateTime, getMonthBounds, getWeekBounds, getDayBounds, getYearBounds } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { REPORTS, STOCK } from '@/api/endpoints'

type DateFilter = 'today' | 'week' | 'month' | 'year' | 'custom'

const dateFilterOptions = [
  { value: 'today', label: "Aujourd'hui" },
  { value: 'week', label: 'Cette semaine' },
  { value: 'month', label: 'Ce mois' },
  { value: 'year', label: 'Cette année' },
  { value: 'custom', label: 'Personnalisé' },
]

const COLORS = ['#059669', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6']
const MEDALS = ['🥇', '🥈', '🥉']

interface StaffMember {
  id: string
  server_name?: string
  name?: string
  orders_count: number
  items_sold: number
  total_revenue: number
}

export function Reports() {
  const { currency } = useUIStore()
  const [dateFilter, setDateFilter] = useState<DateFilter>('month')
  const [customStartDate, setCustomStartDate] = useState(() => {
    const { start } = getMonthBounds()
    return new Date(start).toISOString().split('T')[0]
  })
  const [customEndDate, setCustomEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0]
  })

  const dateRange = useMemo(() => {
    const now = new Date()
    switch (dateFilter) {
      case 'today':
        return getDayBounds(now)
      case 'week':
        return getWeekBounds(now)
      case 'month':
        return getMonthBounds(now)
      case 'year':
        return getYearBounds(now)
      case 'custom':
        return {
          start: new Date(customStartDate).getTime(),
          end: new Date(customEndDate).setHours(23, 59, 59, 999),
        }
    }
  }, [dateFilter, customStartDate, customEndDate])

  // Fetch finance report data
  const { data: financeData, isLoading: loadingFinance } = useQuery({
    queryKey: ['reports-finance', dateRange],
    queryFn: async () => {
      const response = await apiClient.get(REPORTS.FINANCE, {
        params: { start: dateRange.start, end: dateRange.end },
      })
      return response.data?.data || response.data || {}
    },
  })

  // Fetch staff performance data - separate endpoint to avoid duplication
  const { data: staffData, isLoading: loadingStaff } = useQuery({
    queryKey: ['reports-staff', dateRange],
    queryFn: async () => {
      const response = await apiClient.get(REPORTS.STAFF, {
        params: { start: dateRange.start, end: dateRange.end },
      })
      const data = response.data?.data || response.data || []
      return Array.isArray(data) ? data : []
    },
  })

  // Fetch stock data
  const { data: stockData, isLoading: loadingStock } = useQuery({
    queryKey: ['reports-stock'],
    queryFn: async () => {
      const [ingredientsRes, movementsRes, wasteRes, purchasesRes] = await Promise.all([
        apiClient.get(STOCK.INGREDIENTS).catch(() => ({ data: [] })),
        apiClient.get(STOCK.MOVEMENTS, { params: { limit: 100 } }).catch(() => ({ data: [] })),
        apiClient.get(STOCK.WASTE, { params: { limit: 100 } }).catch(() => ({ data: [] })),
        apiClient.get(STOCK.PURCHASES, { params: { limit: 100 } }).catch(() => ({ data: [] })),
      ])

      const ingredients = Array.isArray(ingredientsRes.data) ? ingredientsRes.data : []
      const movements = Array.isArray(movementsRes.data) ? movementsRes.data : []
      const waste = Array.isArray(wasteRes.data) ? wasteRes.data : []
      const purchases = Array.isArray(purchasesRes.data) ? purchasesRes.data : []

      const totalValue = ingredients.reduce((sum: number, i: any) =>
        sum + ((i.current_stock || 0) * (i.cost_per_unit || 0)), 0)
      const lowStockItems = ingredients.filter((i: any) =>
        i.current_stock <= i.min_stock_level && i.current_stock > 0)
      const outOfStockItems = ingredients.filter((i: any) => i.current_stock <= 0)

      return {
        summary: {
          totalIngredients: ingredients.length,
          lowStockCount: lowStockItems.length,
          outOfStockCount: outOfStockItems.length,
          totalValue,
          totalPurchases: purchases.reduce((sum: number, p: any) => sum + (p.total_amount || 0), 0),
          totalWaste: waste.reduce((sum: number, w: any) => sum + (w.total_cost || 0), 0),
        },
        ingredients,
        movements,
        waste,
        purchases,
        lowStockItems,
        outOfStockItems,
      }
    },
  })

  // Process finance data for sales tab
  const salesData = useMemo(() => {
    if (!financeData) return null
    const summary = financeData.summary || {}
    const revenue = financeData.revenue || {}
    const analytics = financeData.analytics || {}

    return {
      summary: {
        totalRevenue: summary.totalRevenue || 0,
        totalOrders: summary.totalOrders || 0,
        averageOrder: summary.averageOrder || 0,
        tablesServed: summary.tablesServed || 0,
      },
      salesByType: (revenue.salesByType || []).map((item: any) => ({
        type: item.type === 'dine_in' ? 'Sur place' : item.type === 'takeaway' ? 'À emporter' : item.type === 'delivery' ? 'Livraison' : item.type || 'Sur place',
        count: item.count || 0,
        amount: item.amount || item.total || 0,
      })),
      salesByCategory: (revenue.salesByCategory || []).map((item: any) => ({
        category: item.category || 'Autre',
        count: item.count || 0,
        amount: item.amount || item.total || 0,
      })),
      topProducts: (financeData.topProducts || []).slice(0, 10).map((item: any, index: number) => ({
        rank: index + 1,
        name: item.name || 'Inconnu',
        quantity: item.quantity || item.quantity_sold || 0,
        revenue: item.revenue || item.total_revenue || 0,
      })),
      salesByHour: (analytics.salesByHour || []).map((item: any) => ({
        hour: `${String(item.hour).padStart(2, '0')}h`,
        orders: item.orders || item.orders_count || 0,
        revenue: item.revenue || item.total || 0,
      })),
      salesByDay: (analytics.salesByDayOfWeek || []).map((item: any) => {
        const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
        return {
          day: dayNames[item.dayOfWeek] || item.day_name || '-',
          orders: item.orders || item.orders_count || 0,
          revenue: item.revenue || item.total || 0,
        }
      }),
      ordersList: (revenue.ordersList || []).map((o: any) => ({
        id: o.id,
        date: formatDateTime(o.created_at),
        table: o.table_name || '-',
        server: o.server_name || '-',
        type: o.order_type === 'dine_in' ? 'Sur place' : o.order_type === 'takeaway' ? 'À emporter' : 'Livraison',
        total: o.total_amount || 0,
        status: o.status,
      })),
      peakHour: analytics.peakHour,
      bestDay: analytics.bestDay,
    }
  }, [financeData])

  // Process finance data for finance tab
  const financeTabData = useMemo(() => {
    if (!financeData) return null
    const summary = financeData.summary || {}
    const payments = financeData.payments || {}
    const expenses = financeData.expenses || {}

    return {
      summary: {
        totalRevenue: summary.totalRevenue || 0,
        totalExpenses: summary.totalExpenses || 0,
        netProfit: summary.netProfit || (summary.totalRevenue - summary.totalExpenses) || 0,
        cashBalance: summary.cashBalance || 0,
        totalTips: summary.totalTips || 0,
      },
      paymentsByMethod: (payments.byMethod || []).map((item: any) => ({
        method: item.method || item.name || 'Autre',
        count: item.count || 0,
        amount: item.amount || item.total || 0,
      })),
      expensesByCategory: (expenses.byCategory || []).map((item: any) => ({
        category: item.category || item.name || 'Autre',
        count: item.count || 0,
        amount: item.amount || item.total || 0,
      })),
      expensesList: (expenses.list || []).map((e: any) => ({
        id: e.id,
        date: formatDate(e.created_at || e.expense_date),
        category: e.category_name || e.category || '-',
        description: e.description || '-',
        amount: e.amount || 0,
      })),
    }
  }, [financeData])

  // Process staff data
  const staffTabData = useMemo(() => {
    if (!staffData || !Array.isArray(staffData)) return { staff: [], summary: { totalStaff: 0, activeStaff: 0, totalOrders: 0, totalRevenue: 0 } }

    // Sort by revenue descending
    const sortedStaff = [...staffData].sort((a: any, b: any) =>
      (b.total_revenue || 0) - (a.total_revenue || 0)
    )

    return {
      staff: sortedStaff,
      summary: {
        totalStaff: staffData.length,
        activeStaff: staffData.filter((s: any) => (s.orders_count || 0) > 0).length,
        totalOrders: staffData.reduce((sum: number, s: any) => sum + (s.orders_count || 0), 0),
        totalRevenue: staffData.reduce((sum: number, s: any) => sum + (s.total_revenue || 0), 0),
      },
    }
  }, [staffData])

  const isLoading = loadingFinance || loadingStaff || loadingStock

  // Helper to get period label
  const getPeriodLabel = () => {
    const labels: Record<string, string> = {
      today: "Aujourd'hui",
      week: 'Cette semaine',
      month: 'Ce mois',
      year: 'Cette année',
      custom: `${formatDate(customStartDate)} - ${formatDate(customEndDate)}`,
    }
    return labels[dateFilter] || 'Période'
  }

  const getFileName = (section?: string) => {
    const now = new Date().toISOString().split('T')[0]
    return section ? `rapport_${section}_${dateFilter}_${now}` : `rapport_${dateFilter}_${now}`
  }

  // Section-specific exports
  const exportSalesPDF = () => {
    const doc = new jsPDF()
    doc.setFontSize(20)
    doc.setTextColor(5, 150, 105)
    doc.text('Rapport des Ventes', 14, 22)
    doc.setTextColor(0, 0, 0)
    doc.setFontSize(10)
    doc.text(`Période: ${getPeriodLabel()}`, 14, 30)
    doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 36)

    autoTable(doc, {
      startY: 44,
      head: [['Indicateur', 'Valeur']],
      body: [
        ["Chiffre d'affaires", formatCurrency(salesData?.summary.totalRevenue || 0, currency)],
        ['Nombre de commandes', String(salesData?.summary.totalOrders || 0)],
        ['Panier moyen', formatCurrency(salesData?.summary.averageOrder || 0, currency)],
        ['Tables servies', String(salesData?.summary.tablesServed || 0)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
    })

    let finalY = (doc as any).lastAutoTable.finalY + 10
    const salesByType = salesData?.salesByType || []
    if (salesByType.length > 0) {
      doc.setFontSize(12)
      doc.text('Ventes par Type', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Type', 'Commandes', 'Montant']],
        body: salesByType.map((t: any) => [t.type, String(t.count), formatCurrency(t.amount, currency)]),
        headStyles: { fillColor: [59, 130, 246] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    const salesByCategory = salesData?.salesByCategory || []
    if (salesByCategory.length > 0) {
      doc.setFontSize(12)
      doc.text('Ventes par Catégorie', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Catégorie', 'Articles', 'Montant']],
        body: salesByCategory.map((c: any) => [c.category, String(c.count), formatCurrency(c.amount, currency)]),
        headStyles: { fillColor: [245, 158, 11] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    const topProducts = salesData?.topProducts || []
    if (topProducts.length > 0) {
      doc.setFontSize(12)
      doc.text('Top Produits', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Rang', 'Produit', 'Quantité', 'CA']],
        body: topProducts.map((p: any, i: number) => [String(i + 1), p.name, String(p.quantity), formatCurrency(p.revenue, currency)]),
        headStyles: { fillColor: [139, 92, 246] },
      })
    }

    doc.save(`${getFileName('ventes')}.pdf`)
  }

  const exportSalesExcel = () => {
    const wb = XLSX.utils.book_new()
    const data = [
      ['RAPPORT DES VENTES'],
      ['Période', getPeriodLabel()],
      ['Généré le', new Date().toLocaleDateString('fr-FR')],
      [],
      ['INDICATEURS'],
      ["CA Total", salesData?.summary.totalRevenue || 0],
      ['Commandes', salesData?.summary.totalOrders || 0],
      ['Panier Moyen', salesData?.summary.averageOrder || 0],
      ['Tables Servies', salesData?.summary.tablesServed || 0],
      [],
      ['VENTES PAR TYPE'],
      ['Type', 'Commandes', 'Montant'],
      ...(salesData?.salesByType || []).map((t: any) => [t.type, t.count, t.amount]),
      [],
      ['VENTES PAR CATÉGORIE'],
      ['Catégorie', 'Articles', 'Montant'],
      ...(salesData?.salesByCategory || []).map((c: any) => [c.category, c.count, c.amount]),
      [],
      ['TOP PRODUITS'],
      ['Rang', 'Produit', 'Quantité', 'CA'],
      ...(salesData?.topProducts || []).map((p: any, i: number) => [i + 1, p.name, p.quantity, p.revenue]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Ventes')
    XLSX.writeFile(wb, `${getFileName('ventes')}.xlsx`)
  }

  const exportFinancePDF = () => {
    const doc = new jsPDF()
    doc.setFontSize(20)
    doc.setTextColor(5, 150, 105)
    doc.text('Rapport Financier', 14, 22)
    doc.setTextColor(0, 0, 0)
    doc.setFontSize(10)
    doc.text(`Période: ${getPeriodLabel()}`, 14, 30)
    doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 36)

    autoTable(doc, {
      startY: 44,
      head: [['Indicateur', 'Valeur']],
      body: [
        ['Revenus', formatCurrency(financeTabData?.summary.totalRevenue || 0, currency)],
        ['Dépenses', formatCurrency(financeTabData?.summary.totalExpenses || 0, currency)],
        ['Bénéfice net', formatCurrency(financeTabData?.summary.netProfit || 0, currency)],
        ['Pourboires', formatCurrency(financeTabData?.summary.totalTips || 0, currency)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
    })

    let finalY = (doc as any).lastAutoTable.finalY + 10
    const paymentsByMethod = financeTabData?.paymentsByMethod || []
    if (paymentsByMethod.length > 0) {
      doc.setFontSize(12)
      doc.text('Paiements par Méthode', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Méthode', 'Transactions', 'Montant']],
        body: paymentsByMethod.map((p: any) => [p.method, String(p.count), formatCurrency(p.amount, currency)]),
        headStyles: { fillColor: [59, 130, 246] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    const expensesByCategory = financeTabData?.expensesByCategory || []
    if (expensesByCategory.length > 0) {
      doc.setFontSize(12)
      doc.text('Dépenses par Catégorie', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Catégorie', 'Montant']],
        body: expensesByCategory.map((e: any) => [e.category, formatCurrency(e.amount, currency)]),
        headStyles: { fillColor: [239, 68, 68] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    const expensesList = financeTabData?.expensesList || []
    if (expensesList.length > 0) {
      doc.setFontSize(12)
      doc.text('Liste des Dépenses', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Date', 'Catégorie', 'Description', 'Montant']],
        body: expensesList.slice(0, 50).map((e: any) => [e.date, e.category, e.description, formatCurrency(e.amount, currency)]),
        headStyles: { fillColor: [100, 116, 139] },
      })
    }

    doc.save(`${getFileName('finance')}.pdf`)
  }

  const exportFinanceExcel = () => {
    const wb = XLSX.utils.book_new()
    const data = [
      ['RAPPORT FINANCIER'],
      ['Période', getPeriodLabel()],
      ['Généré le', new Date().toLocaleDateString('fr-FR')],
      [],
      ['INDICATEURS'],
      ['Revenus', financeTabData?.summary.totalRevenue || 0],
      ['Dépenses', financeTabData?.summary.totalExpenses || 0],
      ['Bénéfice Net', financeTabData?.summary.netProfit || 0],
      ['Pourboires', financeTabData?.summary.totalTips || 0],
      [],
      ['PAIEMENTS PAR MÉTHODE'],
      ['Méthode', 'Transactions', 'Montant'],
      ...(financeTabData?.paymentsByMethod || []).map((p: any) => [p.method, p.count, p.amount]),
      [],
      ['DÉPENSES PAR CATÉGORIE'],
      ['Catégorie', 'Nombre', 'Montant'],
      ...(financeTabData?.expensesByCategory || []).map((e: any) => [e.category, e.count, e.amount]),
      [],
      ['LISTE DES DÉPENSES'],
      ['Date', 'Catégorie', 'Description', 'Montant'],
      ...(financeTabData?.expensesList || []).map((e: any) => [e.date, e.category, e.description, e.amount]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Finance')
    XLSX.writeFile(wb, `${getFileName('finance')}.xlsx`)
  }

  const exportStaffPDF = () => {
    const doc = new jsPDF()
    doc.setFontSize(20)
    doc.setTextColor(5, 150, 105)
    doc.text('Performance Personnel', 14, 22)
    doc.setTextColor(0, 0, 0)
    doc.setFontSize(10)
    doc.text(`Période: ${getPeriodLabel()}`, 14, 30)
    doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 36)

    autoTable(doc, {
      startY: 44,
      head: [['Indicateur', 'Valeur']],
      body: [
        ['Personnel total', String(staffTabData.summary.totalStaff)],
        ['Personnel actif', String(staffTabData.summary.activeStaff)],
        ['Total commandes', String(staffTabData.summary.totalOrders)],
        ['CA Total', formatCurrency(staffTabData.summary.totalRevenue, currency)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
    })

    const finalY = (doc as any).lastAutoTable.finalY + 10
    if (staffTabData.staff.length > 0) {
      doc.setFontSize(12)
      doc.text('Classement Détaillé', 14, finalY)
      const maxRevenue = staffTabData.staff[0]?.total_revenue || 1
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Rang', 'Nom', 'Commandes', 'Articles', 'CA', '% Meilleur']],
        body: staffTabData.staff.map((s: any, i: number) => [
          String(i + 1),
          s.server_name || s.name || 'Inconnu',
          String(s.orders_count || 0),
          String(s.items_sold || 0),
          formatCurrency(s.total_revenue || 0, currency),
          `${((s.total_revenue || 0) / maxRevenue * 100).toFixed(0)}%`,
        ]),
        headStyles: { fillColor: [139, 92, 246] },
      })
    }

    doc.save(`${getFileName('personnel')}.pdf`)
  }

  const exportStaffExcel = () => {
    const wb = XLSX.utils.book_new()
    const maxRevenue = staffTabData.staff[0]?.total_revenue || 1
    const data = [
      ['PERFORMANCE PERSONNEL'],
      ['Période', getPeriodLabel()],
      ['Généré le', new Date().toLocaleDateString('fr-FR')],
      [],
      ['RÉSUMÉ'],
      ['Personnel Total', staffTabData.summary.totalStaff],
      ['Personnel Actif', staffTabData.summary.activeStaff],
      ['Total Commandes', staffTabData.summary.totalOrders],
      ['CA Total', staffTabData.summary.totalRevenue],
      [],
      ['CLASSEMENT DÉTAILLÉ'],
      ['Rang', 'Nom', 'Commandes', 'Articles Vendus', 'CA', '% du Meilleur'],
      ...staffTabData.staff.map((s: any, i: number) => [
        i + 1,
        s.server_name || s.name || 'Inconnu',
        s.orders_count || 0,
        s.items_sold || 0,
        s.total_revenue || 0,
        `${((s.total_revenue || 0) / maxRevenue * 100).toFixed(1)}%`,
      ]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Personnel')
    XLSX.writeFile(wb, `${getFileName('personnel')}.xlsx`)
  }

  const exportStockPDF = () => {
    const doc = new jsPDF()
    doc.setFontSize(20)
    doc.setTextColor(5, 150, 105)
    doc.text('Rapport Stock', 14, 22)
    doc.setTextColor(0, 0, 0)
    doc.setFontSize(10)
    doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 30)

    autoTable(doc, {
      startY: 38,
      head: [['Indicateur', 'Valeur']],
      body: [
        ['Total ingrédients', String(stockData?.summary.totalIngredients || 0)],
        ['Stock bas', String(stockData?.summary.lowStockCount || 0)],
        ['Ruptures', String(stockData?.summary.outOfStockCount || 0)],
        ['Valeur du stock', formatCurrency(stockData?.summary.totalValue || 0, currency)],
        ['Total achats', formatCurrency(stockData?.summary.totalPurchases || 0, currency)],
        ['Total pertes', formatCurrency(stockData?.summary.totalWaste || 0, currency)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
    })

    let finalY = (doc as any).lastAutoTable.finalY + 10
    const lowStockItems = stockData?.lowStockItems || []
    if (lowStockItems.length > 0) {
      doc.setFontSize(12)
      doc.text('Alertes Stock Bas', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Article', 'Stock actuel', 'Stock minimum', 'Unité']],
        body: lowStockItems.map((item: any) => [item.name, String(item.current_stock), String(item.min_stock_level), item.unit]),
        headStyles: { fillColor: [245, 158, 11] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    const outOfStockItems = stockData?.outOfStockItems || []
    if (outOfStockItems.length > 0) {
      doc.setFontSize(12)
      doc.text('Ruptures de Stock', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Article', 'Stock minimum', 'Unité']],
        body: outOfStockItems.map((item: any) => [item.name, String(item.min_stock_level), item.unit]),
        headStyles: { fillColor: [239, 68, 68] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    const movements = stockData?.movements || []
    if (movements.length > 0) {
      doc.setFontSize(12)
      doc.text('Derniers Mouvements', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Date', 'Article', 'Type', 'Quantité']],
        body: movements.slice(0, 30).map((m: any) => [
          formatDateTime(m.created_at),
          m.ingredient_name || '-',
          m.type === 'in' ? 'Entrée' : m.type === 'out' ? 'Sortie' : m.type === 'waste' ? 'Perte' : m.type,
          `${m.type === 'in' ? '+' : '-'}${m.quantity}`,
        ]),
        headStyles: { fillColor: [100, 116, 139] },
      })
    }

    doc.save(`${getFileName('stock')}.pdf`)
  }

  const exportStockExcel = () => {
    const wb = XLSX.utils.book_new()
    const data = [
      ['RAPPORT STOCK'],
      ['Généré le', new Date().toLocaleDateString('fr-FR')],
      [],
      ['INDICATEURS'],
      ['Total Ingrédients', stockData?.summary.totalIngredients || 0],
      ['Stock Bas', stockData?.summary.lowStockCount || 0],
      ['Ruptures', stockData?.summary.outOfStockCount || 0],
      ['Valeur Stock', stockData?.summary.totalValue || 0],
      ['Total Achats', stockData?.summary.totalPurchases || 0],
      ['Total Pertes', stockData?.summary.totalWaste || 0],
      [],
      ['ALERTES STOCK BAS'],
      ['Article', 'Stock Actuel', 'Stock Minimum', 'Unité'],
      ...(stockData?.lowStockItems || []).map((item: any) => [item.name, item.current_stock, item.min_stock_level, item.unit]),
      [],
      ['RUPTURES DE STOCK'],
      ['Article', 'Stock Minimum', 'Unité'],
      ...(stockData?.outOfStockItems || []).map((item: any) => [item.name, item.min_stock_level, item.unit]),
      [],
      ['MOUVEMENTS RÉCENTS'],
      ['Date', 'Article', 'Type', 'Quantité'],
      ...(stockData?.movements || []).slice(0, 50).map((m: any) => [
        formatDateTime(m.created_at),
        m.ingredient_name || '-',
        m.type === 'in' ? 'Entrée' : m.type === 'out' ? 'Sortie' : m.type === 'waste' ? 'Perte' : m.type,
        m.type === 'in' ? m.quantity : -m.quantity,
      ]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Stock')
    XLSX.writeFile(wb, `${getFileName('stock')}.xlsx`)
  }

  // Export functions (global)
  const exportToPDF = () => {
    const doc = new jsPDF()

    // Header
    doc.setFontSize(20)
    doc.setTextColor(5, 150, 105) // emerald-600
    doc.text('Rapport Complet', 14, 22)
    doc.setTextColor(0, 0, 0)
    doc.setFontSize(10)
    doc.text(`Période: ${getPeriodLabel()}`, 14, 30)
    doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 36)

    // ========== VENTES ==========
    doc.setFontSize(14)
    doc.setTextColor(5, 150, 105)
    doc.text('1. VENTES', 14, 48)
    doc.setTextColor(0, 0, 0)

    autoTable(doc, {
      startY: 52,
      head: [['Indicateur', 'Valeur']],
      body: [
        ["Chiffre d'affaires", formatCurrency(salesData?.summary.totalRevenue || 0, currency)],
        ['Nombre de commandes', String(salesData?.summary.totalOrders || 0)],
        ['Panier moyen', formatCurrency(salesData?.summary.averageOrder || 0, currency)],
        ['Tables servies', String(salesData?.summary.tablesServed || 0)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
      alternateRowStyles: { fillColor: [240, 253, 244] },
    })

    // Ventes par type
    let finalY = (doc as any).lastAutoTable.finalY + 10
    if (salesData?.salesByType && salesData.salesByType.length > 0) {
      doc.setFontSize(12)
      doc.text('Ventes par Type', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Type', 'Commandes', 'Montant']],
        body: salesData.salesByType.map((t: any) => [
          t.type,
          String(t.count),
          formatCurrency(t.amount, currency),
        ]),
        headStyles: { fillColor: [59, 130, 246] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    // Top 10 produits
    if (salesData?.topProducts && salesData.topProducts.length > 0) {
      doc.setFontSize(12)
      doc.text('Top 10 Produits', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Rang', 'Produit', 'Quantité', 'CA']],
        body: salesData.topProducts.slice(0, 10).map((p: any, i: number) => [
          String(i + 1),
          p.name,
          String(p.quantity),
          formatCurrency(p.revenue, currency),
        ]),
        headStyles: { fillColor: [245, 158, 11] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    // ========== FINANCE (nouvelle page) ==========
    doc.addPage()
    doc.setFontSize(14)
    doc.setTextColor(5, 150, 105)
    doc.text('2. FINANCE', 14, 20)
    doc.setTextColor(0, 0, 0)

    autoTable(doc, {
      startY: 24,
      head: [['Indicateur', 'Valeur']],
      body: [
        ['Revenus', formatCurrency(financeTabData?.summary.totalRevenue || 0, currency)],
        ['Dépenses', formatCurrency(financeTabData?.summary.totalExpenses || 0, currency)],
        ['Bénéfice net', formatCurrency(financeTabData?.summary.netProfit || 0, currency)],
        ['Pourboires', formatCurrency(financeTabData?.summary.totalTips || 0, currency)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
      alternateRowStyles: { fillColor: [240, 253, 244] },
    })

    // Dépenses par catégorie
    finalY = (doc as any).lastAutoTable.finalY + 10
    if (financeTabData?.expensesByCategory && financeTabData.expensesByCategory.length > 0) {
      doc.setFontSize(12)
      doc.text('Dépenses par Catégorie', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Catégorie', 'Montant']],
        body: financeTabData.expensesByCategory.map((e: any) => [
          e.category,
          formatCurrency(e.amount, currency),
        ]),
        headStyles: { fillColor: [239, 68, 68] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    // ========== PERSONNEL ==========
    doc.setFontSize(14)
    doc.setTextColor(5, 150, 105)
    doc.text('3. PERFORMANCE PERSONNEL', 14, finalY)
    doc.setTextColor(0, 0, 0)

    autoTable(doc, {
      startY: finalY + 4,
      head: [['Indicateur', 'Valeur']],
      body: [
        ['Personnel total', String(staffTabData.summary.totalStaff)],
        ['Personnel actif', String(staffTabData.summary.activeStaff)],
        ['Total commandes', String(staffTabData.summary.totalOrders)],
        ['CA Total', formatCurrency(staffTabData.summary.totalRevenue, currency)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
    })

    // Classement personnel
    finalY = (doc as any).lastAutoTable.finalY + 10
    if (staffTabData.staff.length > 0) {
      doc.setFontSize(12)
      doc.text('Classement Personnel', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Rang', 'Nom', 'Commandes', 'Articles', 'CA']],
        body: staffTabData.staff.map((s: any, i: number) => [
          String(i + 1),
          s.server_name || s.name || 'Inconnu',
          String(s.orders_count || 0),
          String(s.items_sold || 0),
          formatCurrency(s.total_revenue || 0, currency),
        ]),
        headStyles: { fillColor: [139, 92, 246] },
      })
      finalY = (doc as any).lastAutoTable.finalY + 10
    }

    // ========== STOCK (nouvelle page) ==========
    doc.addPage()
    doc.setFontSize(14)
    doc.setTextColor(5, 150, 105)
    doc.text('4. STOCK', 14, 20)
    doc.setTextColor(0, 0, 0)

    autoTable(doc, {
      startY: 24,
      head: [['Indicateur', 'Valeur']],
      body: [
        ['Total ingrédients', String(stockData?.summary.totalIngredients || 0)],
        ['Stock bas', String(stockData?.summary.lowStockCount || 0)],
        ['Ruptures', String(stockData?.summary.outOfStockCount || 0)],
        ['Valeur du stock', formatCurrency(stockData?.summary.totalValue || 0, currency)],
        ['Total achats', formatCurrency(stockData?.summary.totalPurchases || 0, currency)],
        ['Total pertes', formatCurrency(stockData?.summary.totalWaste || 0, currency)],
      ],
      headStyles: { fillColor: [5, 150, 105] },
      alternateRowStyles: { fillColor: [240, 253, 244] },
    })

    // Alertes stock
    finalY = (doc as any).lastAutoTable.finalY + 10
    if (stockData?.lowStockItems && stockData.lowStockItems.length > 0) {
      doc.setFontSize(12)
      doc.text('Alertes Stock Bas', 14, finalY)
      autoTable(doc, {
        startY: finalY + 4,
        head: [['Article', 'Stock actuel', 'Stock minimum', 'Unité']],
        body: stockData.lowStockItems.map((item: any) => [
          item.name,
          String(item.current_stock),
          String(item.min_stock_level),
          item.unit,
        ]),
        headStyles: { fillColor: [245, 158, 11] },
      })
    }

    doc.save(`${getFileName()}.pdf`)
  }

  const exportToExcel = () => {
    const wb = XLSX.utils.book_new()

    // ========== Feuille Ventes ==========
    const salesSheetData = [
      ['RAPPORT DE VENTES'],
      ['Période', getPeriodLabel()],
      ['Généré le', new Date().toLocaleDateString('fr-FR')],
      [],
      ['INDICATEURS CLÉS'],
      ['CA Total', salesData?.summary.totalRevenue || 0],
      ['Commandes', salesData?.summary.totalOrders || 0],
      ['Panier Moyen', salesData?.summary.averageOrder || 0],
      ['Tables Servies', salesData?.summary.tablesServed || 0],
      [],
      ['VENTES PAR TYPE'],
      ['Type', 'Commandes', 'Montant'],
      ...(salesData?.salesByType || []).map((t: any) => [t.type, t.count, t.amount]),
      [],
      ['VENTES PAR CATÉGORIE'],
      ['Catégorie', 'Articles', 'Montant'],
      ...(salesData?.salesByCategory || []).map((c: any) => [c.category, c.count, c.amount]),
      [],
      ['TOP 10 PRODUITS'],
      ['Rang', 'Produit', 'Quantité', 'CA'],
      ...(salesData?.topProducts || []).slice(0, 10).map((p: any, i: number) => [i + 1, p.name, p.quantity, p.revenue]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(salesSheetData), 'Ventes')

    // ========== Feuille Finance ==========
    const financeSheetData = [
      ['RAPPORT FINANCIER'],
      ['Période', getPeriodLabel()],
      [],
      ['INDICATEURS'],
      ['Revenus', financeTabData?.summary.totalRevenue || 0],
      ['Dépenses', financeTabData?.summary.totalExpenses || 0],
      ['Bénéfice Net', financeTabData?.summary.netProfit || 0],
      ['Pourboires', financeTabData?.summary.totalTips || 0],
      [],
      ['PAIEMENTS PAR MÉTHODE'],
      ['Méthode', 'Transactions', 'Montant'],
      ...(financeTabData?.paymentsByMethod || []).map((p: any) => [p.method, p.count, p.amount]),
      [],
      ['DÉPENSES PAR CATÉGORIE'],
      ['Catégorie', 'Nombre', 'Montant'],
      ...(financeTabData?.expensesByCategory || []).map((e: any) => [e.category, e.count, e.amount]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(financeSheetData), 'Finance')

    // ========== Feuille Personnel ==========
    const staffSheetData = [
      ['PERFORMANCE PERSONNEL'],
      ['Période', getPeriodLabel()],
      [],
      ['RÉSUMÉ'],
      ['Personnel Total', staffTabData.summary.totalStaff],
      ['Personnel Actif', staffTabData.summary.activeStaff],
      ['Total Commandes', staffTabData.summary.totalOrders],
      ['CA Total', staffTabData.summary.totalRevenue],
      [],
      ['CLASSEMENT DÉTAILLÉ'],
      ['Rang', 'Nom', 'Commandes', 'Articles Vendus', 'CA', '% du Meilleur'],
      ...staffTabData.staff.map((s: any, i: number) => {
        const maxRevenue = staffTabData.staff[0]?.total_revenue || 1
        const percentage = ((s.total_revenue || 0) / maxRevenue * 100).toFixed(1)
        return [
          i + 1,
          s.server_name || s.name || 'Inconnu',
          s.orders_count || 0,
          s.items_sold || 0,
          s.total_revenue || 0,
          `${percentage}%`,
        ]
      }),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(staffSheetData), 'Personnel')

    // ========== Feuille Stock ==========
    const stockSheetData = [
      ['RAPPORT STOCK'],
      ['Généré le', new Date().toLocaleDateString('fr-FR')],
      [],
      ['INDICATEURS'],
      ['Total Ingrédients', stockData?.summary.totalIngredients || 0],
      ['Stock Bas', stockData?.summary.lowStockCount || 0],
      ['Ruptures', stockData?.summary.outOfStockCount || 0],
      ['Valeur Stock', stockData?.summary.totalValue || 0],
      ['Total Achats', stockData?.summary.totalPurchases || 0],
      ['Total Pertes', stockData?.summary.totalWaste || 0],
      [],
      ['ALERTES STOCK BAS'],
      ['Article', 'Stock Actuel', 'Stock Minimum', 'Unité', 'Statut'],
      ...(stockData?.lowStockItems || []).map((item: any) => [
        item.name,
        item.current_stock,
        item.min_stock_level,
        item.unit,
        'Stock Bas',
      ]),
      [],
      ['RUPTURES DE STOCK'],
      ['Article', 'Stock Actuel', 'Stock Minimum', 'Unité', 'Statut'],
      ...(stockData?.outOfStockItems || []).map((item: any) => [
        item.name,
        item.current_stock,
        item.min_stock_level,
        item.unit,
        'Rupture',
      ]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(stockSheetData), 'Stock')

    XLSX.writeFile(wb, `${getFileName()}.xlsx`)
  }

  // Sales Tab Content
  const SalesTabContent = () => (
    <div className="space-y-6">
      {/* Section Export Buttons */}
      <Card className="bg-emerald-50 border-emerald-200">
        <CardContent className="py-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-emerald-700">Exporter le rapport des ventes</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportSalesPDF} className="bg-white">
                PDF
              </Button>
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportSalesExcel} className="bg-white">
                Excel
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="Chiffre d'affaires"
          value={salesData?.summary.totalRevenue || 0}
          icon={TrendingUp}
          isCurrency
          color="emerald"
        />
        <StatCard
          title="Commandes"
          value={salesData?.summary.totalOrders || 0}
          icon={ShoppingCart}
          color="blue"
        />
        <StatCard
          title="Panier moyen"
          value={salesData?.summary.averageOrder || 0}
          icon={DollarSign}
          isCurrency
          color="amber"
        />
        <StatCard
          title="Tables servies"
          value={salesData?.summary.tablesServed || 0}
          icon={Users}
          color="slate"
        />
      </div>

      {/* Insights */}
      {(salesData?.peakHour || salesData?.bestDay) && (
        <div className="flex gap-4 flex-wrap">
          {salesData?.peakHour && (
            <div className="flex items-center gap-2 bg-amber-50 text-amber-700 px-4 py-2 rounded-lg">
              <Clock className="h-4 w-4" />
              <span>Heure de pointe: <strong>{salesData.peakHour.hour}h</strong></span>
            </div>
          )}
          {salesData?.bestDay && (
            <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-lg">
              <Calendar className="h-4 w-4" />
              <span>Meilleur jour: <strong>{salesData.bestDay.name}</strong></span>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales by Type */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Ventes par Type
            </CardTitle>
          </CardHeader>
          <CardContent>
            {salesData?.salesByType && salesData.salesByType.length > 0 ? (
              <div className="space-y-3">
                {salesData.salesByType.map((item: any, index: number) => (
                  <div key={index} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <div>
                      <p className="font-medium text-slate-900">{item.type}</p>
                      <p className="text-sm text-slate-500">{item.count} commandes</p>
                    </div>
                    <p className="font-semibold text-emerald-600">{formatCurrency(item.amount, currency)}</p>
                  </div>
                ))}
                <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <p className="font-bold text-slate-900">TOTAL</p>
                  <p className="font-bold text-emerald-600">
                    {formatCurrency(salesData.salesByType.reduce((s: number, i: any) => s + i.amount, 0), currency)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-slate-500 text-center py-8">Aucune donnée</p>
            )}
          </CardContent>
        </Card>

        {/* Sales by Category */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Ventes par Catégorie
            </CardTitle>
          </CardHeader>
          <CardContent>
            {salesData?.salesByCategory && salesData.salesByCategory.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={salesData.salesByCategory}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                      dataKey="amount"
                      nameKey="category"
                      label={({ category }) => category}
                    >
                      {salesData.salesByCategory.map((_: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatCurrency(value, currency)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-slate-500 text-center py-8">Aucune donnée</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top 10 Products */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-5 w-5" />
            Top 10 Produits
          </CardTitle>
        </CardHeader>
        <CardContent>
          {salesData?.topProducts && salesData.topProducts.length > 0 ? (
            <div className="space-y-2">
              {salesData.topProducts.map((product: any, index: number) => (
                <div
                  key={index}
                  className={`flex items-center gap-4 p-3 rounded-lg ${
                    index === 0 ? 'bg-amber-50 border border-amber-200' :
                    index === 1 ? 'bg-slate-100 border border-slate-200' :
                    index === 2 ? 'bg-orange-50 border border-orange-200' :
                    'bg-slate-50'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-lg">
                    {index < 3 ? MEDALS[index] : index + 1}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-slate-900">{product.name}</p>
                    <p className="text-sm text-slate-500">{product.quantity} vendus</p>
                  </div>
                  <p className="font-semibold text-emerald-600">{formatCurrency(product.revenue, currency)}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-500 text-center py-8">Aucun produit vendu</p>
          )}
        </CardContent>
      </Card>

      {/* Sales by Hour */}
      {salesData?.salesByHour && salesData.salesByHour.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Ventes par Heure
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesData.salesByHour}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="hour" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip formatter={(value: number) => formatCurrency(value, currency)} />
                  <Bar dataKey="revenue" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )

  // Finance Tab Content
  const FinanceTabContent = () => (
    <div className="space-y-6">
      {/* Section Export Buttons */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="py-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-blue-700">Exporter le rapport financier</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportFinancePDF} className="bg-white">
                PDF
              </Button>
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportFinanceExcel} className="bg-white">
                Excel
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="Revenus"
          value={financeTabData?.summary.totalRevenue || 0}
          icon={TrendingUp}
          isCurrency
          color="emerald"
        />
        <StatCard
          title="Dépenses"
          value={financeTabData?.summary.totalExpenses || 0}
          icon={TrendingDown}
          isCurrency
          color="red"
        />
        <StatCard
          title="Bénéfice net"
          value={financeTabData?.summary.netProfit || 0}
          icon={DollarSign}
          isCurrency
          color="blue"
        />
        <StatCard
          title="Pourboires"
          value={financeTabData?.summary.totalTips || 0}
          icon={Wallet}
          isCurrency
          color="amber"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payments by Method */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              Paiements par Méthode
            </CardTitle>
          </CardHeader>
          <CardContent>
            {financeTabData?.paymentsByMethod && financeTabData.paymentsByMethod.length > 0 ? (
              <div className="space-y-3">
                {financeTabData.paymentsByMethod.map((item: any, index: number) => (
                  <div key={index} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <div>
                      <p className="font-medium text-slate-900">{item.method}</p>
                      <p className="text-sm text-slate-500">{item.count} transactions</p>
                    </div>
                    <p className="font-semibold text-blue-600">{formatCurrency(item.amount, currency)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-500 text-center py-8">Aucune donnée</p>
            )}
          </CardContent>
        </Card>

        {/* Expenses by Category */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingDown className="h-5 w-5" />
              Dépenses par Catégorie
            </CardTitle>
          </CardHeader>
          <CardContent>
            {financeTabData?.expensesByCategory && financeTabData.expensesByCategory.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={financeTabData.expensesByCategory} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" tick={{ fill: '#64748B', fontSize: 11 }} />
                    <YAxis dataKey="category" type="category" tick={{ fill: '#64748B', fontSize: 11 }} width={100} />
                    <Tooltip formatter={(value: number) => formatCurrency(value, currency)} />
                    <Bar dataKey="amount" fill="#EF4444" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-slate-500 text-center py-8">Aucune dépense</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Expenses List */}
      {financeTabData?.expensesList && financeTabData.expensesList.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Liste des Dépenses ({financeTabData.expensesList.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              columns={[
                { key: 'date', header: 'Date' },
                { key: 'category', header: 'Catégorie' },
                { key: 'description', header: 'Description' },
                { key: 'amount', header: 'Montant', render: (item: any) => formatCurrency(item.amount, currency) },
              ]}
              data={financeTabData.expensesList}
              keyExtractor={(item: any) => item.id}
            />
          </CardContent>
        </Card>
      )}
    </div>
  )

  // Staff Tab Content
  const StaffTabContent = () => {
    const maxRevenue = staffTabData.staff[0]?.total_revenue || 1

    return (
      <div className="space-y-6">
        {/* Section Export Buttons */}
        <Card className="bg-purple-50 border-purple-200">
          <CardContent className="py-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-purple-700">Exporter le rapport du personnel</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportStaffPDF} className="bg-white">
                  PDF
                </Button>
                <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportStaffExcel} className="bg-white">
                  Excel
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <StatCard
            title="Personnel total"
            value={staffTabData.summary.totalStaff}
            icon={Users}
            color="slate"
          />
          <StatCard
            title="Personnel actif"
            value={staffTabData.summary.activeStaff}
            icon={Users}
            color="emerald"
          />
          <StatCard
            title="Total commandes"
            value={staffTabData.summary.totalOrders}
            icon={ShoppingCart}
            color="blue"
          />
          <StatCard
            title="CA Total"
            value={staffTabData.summary.totalRevenue}
            icon={TrendingUp}
            isCurrency
            color="emerald"
          />
        </div>

        {/* Staff Ranking */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5" />
              Classement Personnel
            </CardTitle>
          </CardHeader>
          <CardContent>
            {staffTabData.staff.length > 0 ? (
              <div className="space-y-3">
                {staffTabData.staff.map((member: StaffMember, index: number) => {
                  const percentage = ((member.total_revenue || 0) / maxRevenue) * 100
                  return (
                    <div
                      key={member.id || index}
                      className={`p-4 rounded-xl border-2 transition-all ${
                        index === 0 ? 'bg-amber-50 border-amber-300' :
                        index === 1 ? 'bg-slate-100 border-slate-300' :
                        index === 2 ? 'bg-orange-50 border-orange-300' :
                        'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        {/* Rank */}
                        <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold ${
                          index < 3 ? 'bg-white' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {index < 3 ? MEDALS[index] : index + 1}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {member.server_name || member.name || 'Inconnu'}
                          </p>
                          <div className="flex items-center gap-4 text-sm text-slate-500">
                            <span className="flex items-center gap-1">
                              <ShoppingCart className="h-3 w-3" />
                              {member.orders_count || 0} cmd
                            </span>
                            <span className="flex items-center gap-1">
                              <Package className="h-3 w-3" />
                              {member.items_sold || 0} articles
                            </span>
                          </div>
                          {/* Progress bar */}
                          <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>

                        {/* Revenue */}
                        <div className="text-right">
                          <p className="font-bold text-lg text-emerald-600">
                            {formatCurrency(member.total_revenue || 0, currency)}
                          </p>
                          <p className="text-xs text-slate-500">
                            {percentage.toFixed(0)}% du meilleur
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="text-center py-12">
                <Users className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                <p className="text-slate-500">Aucune donnée personnel pour cette période</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  // Stock Tab Content
  const StockTabContent = () => (
    <div className="space-y-6">
      {/* Section Export Buttons */}
      <Card className="bg-amber-50 border-amber-200">
        <CardContent className="py-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-amber-700">Exporter le rapport du stock</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportStockPDF} className="bg-white">
                PDF
              </Button>
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={exportStockExcel} className="bg-white">
                Excel
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          title="Ingrédients"
          value={stockData?.summary.totalIngredients || 0}
          icon={Package}
          color="slate"
        />
        <StatCard
          title="Stock bas"
          value={stockData?.summary.lowStockCount || 0}
          icon={AlertTriangle}
          color="amber"
        />
        <StatCard
          title="Rupture"
          value={stockData?.summary.outOfStockCount || 0}
          icon={XCircle}
          color="red"
        />
        <StatCard
          title="Valeur stock"
          value={stockData?.summary.totalValue || 0}
          icon={DollarSign}
          isCurrency
          color="emerald"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCard
          title="Total achats"
          value={stockData?.summary.totalPurchases || 0}
          icon={ShoppingCart}
          isCurrency
          color="blue"
        />
        <StatCard
          title="Total pertes"
          value={stockData?.summary.totalWaste || 0}
          icon={TrendingDown}
          isCurrency
          color="red"
        />
      </div>

      {/* Low Stock Alerts */}
      {stockData?.lowStockItems && stockData.lowStockItems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Alertes Stock Bas ({stockData.lowStockItems.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stockData.lowStockItems.slice(0, 10).map((item: any, index: number) => (
                <div key={item.id || index} className="flex items-center justify-between p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <div>
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="text-sm text-slate-500">{item.unit}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-amber-600">
                      {item.current_stock} / {item.min_stock_level}
                    </p>
                    <Badge variant="warning" size="sm">Stock bas</Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Out of Stock */}
      {stockData?.outOfStockItems && stockData.outOfStockItems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-500" />
              Ruptures de Stock ({stockData.outOfStockItems.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stockData.outOfStockItems.map((item: any, index: number) => (
                <div key={item.id || index} className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-200">
                  <div>
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="text-sm text-slate-500">{item.unit}</p>
                  </div>
                  <Badge variant="error" size="sm">Rupture</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Movements */}
      {stockData?.movements && stockData.movements.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Mouvements Récents ({stockData.movements.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              columns={[
                { key: 'created_at', header: 'Date', render: (m: any) => formatDateTime(m.created_at) },
                { key: 'ingredient_name', header: 'Article' },
                {
                  key: 'type',
                  header: 'Type',
                  render: (m: any) => (
                    <Badge variant={m.type === 'in' ? 'success' : m.type === 'waste' ? 'error' : 'warning'}>
                      {m.type === 'in' ? 'Entrée' : m.type === 'out' ? 'Sortie' : m.type === 'waste' ? 'Perte' : m.type}
                    </Badge>
                  )
                },
                {
                  key: 'quantity',
                  header: 'Qté',
                  render: (m: any) => (
                    <span className={m.type === 'in' ? 'text-emerald-600' : 'text-red-600'}>
                      {m.type === 'in' ? '+' : '-'}{m.quantity} {m.unit || ''}
                    </span>
                  )
                },
              ]}
              data={stockData.movements.slice(0, 20)}
              keyExtractor={(m: any) => m.id}
            />
          </CardContent>
        </Card>
      )}
    </div>
  )

  const tabs: Tab[] = [
    {
      id: 'sales',
      label: 'Ventes',
      icon: <TrendingUp className="h-4 w-4" />,
      content: <SalesTabContent />,
    },
    {
      id: 'finance',
      label: 'Finance',
      icon: <DollarSign className="h-4 w-4" />,
      content: <FinanceTabContent />,
    },
    {
      id: 'staff',
      label: 'Personnel',
      icon: <Users className="h-4 w-4" />,
      content: <StaffTabContent />,
    },
    {
      id: 'stock',
      label: 'Stock',
      icon: <Package className="h-4 w-4" />,
      content: <StockTabContent />,
    },
  ]

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Rapports" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Rapports"
        description="Analysez les performances de votre restaurant"
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={exportToPDF}
            >
              PDF Complet
            </Button>
            <Button
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={exportToExcel}
            >
              Excel Complet
            </Button>
          </div>
        }
      />

      {/* Date Filters */}
      <Card>
        <CardContent>
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex flex-wrap gap-2">
              {dateFilterOptions.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setDateFilter(option.value as DateFilter)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    dateFilter === option.value
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {dateFilter === 'custom' && (
              <div className="flex gap-3">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs tabs={tabs} />
    </motion.div>
  )
}

export default Reports
