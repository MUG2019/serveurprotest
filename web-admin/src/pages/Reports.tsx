/**
 * Reports Page
 * Generate and export reports with multiple tabs
 */

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  FileText,
  Download,
  Calendar,
  TrendingUp,
  DollarSign,
  Package,
  Users,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { DataTable, type Column } from '@/components/common/DataTable'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Tabs, type Tab } from '@/components/ui/Tabs'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { formatCurrency, formatDate, getMonthBounds } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { REPORTS } from '@/api/endpoints'

interface ReportData {
  sales: {
    totalRevenue: number
    totalOrders: number
    averageTicket: number
    dailyData: { date: string; revenue: number; orders: number }[]
  }
  finance: {
    revenue: number
    expenses: number
    profit: number
    profitMargin: number
    expensesByCategory: { category: string; amount: number }[]
  }
  stock: {
    totalValue: number
    lowStockItems: number
    movements: { date: string; purchases: number; consumption: number }[]
  }
  staff: {
    totalUsers: number
    salesByUser: { name: string; orders: number; revenue: number }[]
  }
}

export function Reports() {
  const { currency } = useUIStore()
  const [startDate, setStartDate] = useState(() => {
    const { start } = getMonthBounds()
    return new Date(start).toISOString().split('T')[0]
  })
  const [endDate, setEndDate] = useState(() => {
    const { end } = getMonthBounds()
    return new Date(end).toISOString().split('T')[0]
  })

  const dateRange = useMemo(
    () => ({
      start: new Date(startDate).getTime(),
      end: new Date(endDate).getTime(),
    }),
    [startDate, endDate]
  )

  // Fetch report data (aligned with mobile - uses /api/stats/finance/report)
  const { data } = useQuery<ReportData>({
    queryKey: ['reports', dateRange],
    queryFn: async () => {
      // Finance report contains all the data like mobile
      const financeRes = await apiClient.get(REPORTS.FINANCE, { params: dateRange })
      const reportData = financeRes.data || {}

      // Map the finance report data to our expected format
      // Handle both snake_case from API and camelCase
      return {
        sales: {
          totalRevenue: reportData.total_revenue || reportData.totalRevenue || 0,
          totalOrders: reportData.total_orders || reportData.totalOrders || 0,
          averageTicket: reportData.average_ticket || reportData.averageTicket || 0,
          dailyData: (reportData.daily_data || reportData.dailyData || []).map((d: any) => ({
            date: d.date,
            revenue: d.revenue || d.total || 0,
            orders: d.orders || d.count || 0,
          })),
        },
        finance: {
          revenue: reportData.total_revenue || reportData.totalRevenue || 0,
          expenses: reportData.total_expenses || reportData.totalExpenses || 0,
          profit: reportData.net_profit || reportData.netProfit || reportData.profit || 0,
          profitMargin: reportData.profit_margin || reportData.profitMargin || 0,
          expensesByCategory: (reportData.expenses_by_category || reportData.expensesByCategory || []).map((e: any) => ({
            category: e.category || e.name,
            amount: e.amount || e.total || 0,
          })),
        },
        stock: {
          totalValue: reportData.stock_value || reportData.stockValue || 0,
          lowStockItems: reportData.low_stock_count || reportData.lowStockCount || 0,
          movements: (reportData.stock_movements || reportData.stockMovements || []).map((m: any) => ({
            date: m.date,
            purchases: m.purchases || m.entries || 0,
            consumption: m.consumption || m.exits || 0,
          })),
        },
        staff: {
          totalUsers: reportData.total_staff || reportData.totalStaff || reportData.staff?.length || 0,
          salesByUser: (reportData.staff_performance || reportData.staffPerformance || reportData.staff || []).map((s: any) => ({
            name: s.name || s.user_name || s.userName || 'Inconnu',
            orders: s.orders || s.order_count || s.orderCount || 0,
            revenue: s.revenue || s.total || s.total_revenue || 0,
          })),
        },
      }
    },
  })

  // Export functions
  const exportToPDF = () => {
    const doc = new jsPDF()
    doc.setFontSize(18)
    doc.text('Rapport de Performance', 14, 22)
    doc.setFontSize(10)
    doc.text(`Période: ${formatDate(startDate)} - ${formatDate(endDate)}`, 14, 30)

    // Sales summary
    doc.setFontSize(14)
    doc.text('Ventes', 14, 45)
    autoTable(doc, {
      startY: 50,
      head: [['Métrique', 'Valeur']],
      body: [
        ['Chiffre d\'affaires', formatCurrency(data?.sales.totalRevenue || 0, currency)],
        ['Nombre de commandes', data?.sales.totalOrders?.toString() || '0'],
        ['Ticket moyen', formatCurrency(data?.sales.averageTicket || 0, currency)],
      ],
    })

    // Finance summary
    const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
    doc.text('Finance', 14, finalY + 15)
    autoTable(doc, {
      startY: finalY + 20,
      head: [['Métrique', 'Valeur']],
      body: [
        ['Revenus', formatCurrency(data?.finance.revenue || 0, currency)],
        ['Dépenses', formatCurrency(data?.finance.expenses || 0, currency)],
        ['Bénéfice', formatCurrency(data?.finance.profit || 0, currency)],
        ['Marge', `${(data?.finance.profitMargin || 0).toFixed(1)}%`],
      ],
    })

    doc.save(`rapport_${startDate}_${endDate}.pdf`)
  }

  const exportToExcel = () => {
    const wb = XLSX.utils.book_new()

    // Sales sheet
    const salesData = [
      ['Rapport de Ventes'],
      ['Période', `${formatDate(startDate)} - ${formatDate(endDate)}`],
      [],
      ['Date', 'Revenus', 'Commandes'],
      ...(data?.sales.dailyData || []).map((d) => [d.date, d.revenue, d.orders]),
    ]
    const salesSheet = XLSX.utils.aoa_to_sheet(salesData)
    XLSX.utils.book_append_sheet(wb, salesSheet, 'Ventes')

    // Staff sheet
    const staffData = [
      ['Rapport Staff'],
      [],
      ['Nom', 'Commandes', 'Revenus'],
      ...(data?.staff.salesByUser || []).map((u) => [u.name, u.orders, u.revenue]),
    ]
    const staffSheet = XLSX.utils.aoa_to_sheet(staffData)
    XLSX.utils.book_append_sheet(wb, staffSheet, 'Staff')

    XLSX.writeFile(wb, `rapport_${startDate}_${endDate}.xlsx`)
  }

  const salesColumns: Column<{ name: string; orders: number; revenue: number }>[] = [
    { key: 'name', header: 'Utilisateur' },
    { key: 'orders', header: 'Commandes' },
    {
      key: 'revenue',
      header: 'Revenus',
      render: (item) => formatCurrency(item.revenue, currency),
    },
  ]

  const tabs: Tab[] = [
    {
      id: 'sales',
      label: 'Ventes',
      icon: <TrendingUp className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard
              title="Chiffre d'affaires"
              value={data?.sales.totalRevenue || 0}
              icon={DollarSign}
              isCurrency
              color="emerald"
            />
            <StatCard
              title="Commandes"
              value={data?.sales.totalOrders || 0}
              icon={FileText}
              color="blue"
            />
            <StatCard
              title="Ticket moyen"
              value={data?.sales.averageTicket || 0}
              icon={TrendingUp}
              isCurrency
              color="amber"
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Évolution des ventes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data?.sales.dailyData || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      stroke="#059669"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      id: 'finance',
      label: 'Finance',
      icon: <DollarSign className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <StatCard
              title="Revenus"
              value={data?.finance.revenue || 0}
              icon={TrendingUp}
              isCurrency
              color="emerald"
            />
            <StatCard
              title="Dépenses"
              value={data?.finance.expenses || 0}
              icon={TrendingUp}
              isCurrency
              color="red"
            />
            <StatCard
              title="Bénéfice"
              value={data?.finance.profit || 0}
              icon={DollarSign}
              isCurrency
              color="blue"
            />
            <StatCard
              title="Marge"
              value={data?.finance.profitMargin || 0}
              icon={TrendingUp}
              color="amber"
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Dépenses par catégorie</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.finance.expensesByCategory || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="category" tick={{ fill: '#64748B', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="amount" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      id: 'stock',
      label: 'Stock',
      icon: <Package className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StatCard
              title="Valeur du stock"
              value={data?.stock.totalValue || 0}
              icon={Package}
              isCurrency
              color="emerald"
            />
            <StatCard
              title="Articles en alerte"
              value={data?.stock.lowStockItems || 0}
              icon={Package}
              color="amber"
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Mouvements de stock</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data?.stock.movements || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="purchases"
                      name="Achats"
                      stroke="#059669"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="consumption"
                      name="Consommation"
                      stroke="#EF4444"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      ),
    },
    {
      id: 'staff',
      label: 'Staff',
      icon: <Users className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          <StatCard
            title="Utilisateurs actifs"
            value={data?.staff.totalUsers || 0}
            icon={Users}
            color="blue"
          />
          <Card padding="none">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">
                Performance par utilisateur
              </h3>
            </div>
            <DataTable<{ name: string; orders: number; revenue: number }>
              columns={salesColumns}
              data={data?.staff.salesByUser || []}
              keyExtractor={(item) => item.name}
              emptyTitle="Aucune donnée"
            />
          </Card>
        </div>
      ),
    },
  ]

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
              PDF
            </Button>
            <Button
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={exportToExcel}
            >
              Excel
            </Button>
          </div>
        }
      />

      {/* Date Filters */}
      <Card>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 items-end">
            <Input
              type="date"
              label="Date de début"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              leftIcon={<Calendar className="h-4 w-4" />}
            />
            <Input
              type="date"
              label="Date de fin"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              leftIcon={<Calendar className="h-4 w-4" />}
            />
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs tabs={tabs} />
    </motion.div>
  )
}

export default Reports
