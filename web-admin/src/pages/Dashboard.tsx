/**
 * Dashboard Page
 * Main admin dashboard with KPIs and charts - matching mobile dashboard
 */

import { useState, useMemo, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  DollarSign,
  ShoppingCart,
  TrendingUp,
  Clock,
  CheckCircle,
  CreditCard,
  Package,
  AlertTriangle,
  Bell,
  Wifi,
  Monitor,
  Calendar,
  ChevronRight,
  Briefcase,
  Users,
  Settings,
  Table2,
  FileText,
  Save,
  BarChart3,
  PieChart,
  Smartphone,
  Building2,
  UtensilsCrossed,
  ShoppingBag,
  Truck,
  FolderOpen,
  List,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { formatCurrency, getDayBounds, getWeekBounds, getMonthBounds, getYearBounds } from '@/lib/utils'
import { useRestaurantStore } from '@/stores/restaurantStore'
import apiClient from '@/api/client'
import { STATS, STOCK, ALERTS, DEVICES } from '@/api/endpoints'
import type { DashboardStats } from '@/types'
import { useNavigate } from 'react-router-dom'

const COLORS = ['#059669', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6']

type DateFilter = 'today' | 'week' | 'month' | 'year' | 'custom'

const dateFilterOptions: { key: DateFilter; label: string }[] = [
  { key: 'today', label: "Aujourd'hui" },
  { key: 'week', label: '7 jours' },
  { key: 'month', label: '30 jours' },
  { key: 'year', label: '1 an' },
]

interface StockStats {
  totalIngredients: number
  lowStockCount: number
  outOfStockCount: number
  totalValue: number
  recentMovements?: {
    ingredient_name: string
    type: string
    quantity: number
    unit: string
  }[]
}

interface PaymentStat {
  payment_method: string
  total: number
  count: number
}

interface OrderTypeStat {
  order_type: 'dine_in' | 'takeaway' | 'delivery'
  total: number
  count: number
}

interface DeviceStats {
  online: number
  total: number
}

export function Dashboard() {
  const { info: restaurantInfo, fetchRestaurantInfo } = useRestaurantStore()
  const currency = restaurantInfo?.currency || 'GNF'
  const navigate = useNavigate()
  const [dateFilter, setDateFilter] = useState<DateFilter>('today')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [customDateRange, setCustomDateRange] = useState<{ start: Date; end: Date } | null>(null)
  const [tempStartDate, setTempStartDate] = useState('')
  const [tempEndDate, setTempEndDate] = useState('')

  // Fetch restaurant info if not available
  useEffect(() => {
    if (!restaurantInfo) {
      fetchRestaurantInfo()
    }
  }, [restaurantInfo, fetchRestaurantInfo])

  const dateRange = useMemo(() => {
    const now = new Date()
    if (dateFilter === 'custom' && customDateRange) {
      return {
        start: customDateRange.start.getTime(),
        end: customDateRange.end.getTime(),
      }
    }
    switch (dateFilter) {
      case 'today':
        return getDayBounds(now)
      case 'week':
        return getWeekBounds(now)
      case 'month':
        return getMonthBounds(now)
      case 'year':
        return getYearBounds(now)
      default:
        return getDayBounds(now)
    }
  }, [dateFilter, customDateRange])

  // Main dashboard stats
  const { data: dashboardData, isLoading: dashboardLoading } = useQuery<DashboardStats>({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const response = await apiClient.get(STATS.DASHBOARD)
      return response.data?.data || response.data
    },
    refetchInterval: 30000,
  })

  // Filtered stats
  const { data: filteredStats, isLoading: filteredLoading } = useQuery<DashboardStats>({
    queryKey: ['dashboard-filtered-stats', dateRange],
    queryFn: async () => {
      const response = await apiClient.get(STATS.FILTERED, {
        params: { start: dateRange.start, end: dateRange.end },
      })
      return response.data?.data || response.data
    },
    refetchInterval: 30000,
  })

  // Stock stats
  const { data: stockStats } = useQuery<StockStats>({
    queryKey: ['stock-stats'],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.STATS)
      return response.data?.data || response.data
    },
    refetchInterval: 60000,
  })

  // Payment stats
  const { data: paymentStats } = useQuery<PaymentStat[]>({
    queryKey: ['payment-stats', dateRange],
    queryFn: async () => {
      const response = await apiClient.get(STATS.PAYMENT_STATS, {
        params: { start: dateRange.start, end: dateRange.end },
      })
      return response.data?.data || response.data || []
    },
  })

  // Order type stats
  const { data: orderTypeStats } = useQuery<OrderTypeStat[]>({
    queryKey: ['order-type-stats', dateRange],
    queryFn: async () => {
      const response = await apiClient.get(STATS.ORDER_TYPE_STATS, {
        params: { start: dateRange.start, end: dateRange.end },
      })
      return response.data?.data || response.data || []
    },
  })

  // Unread alerts count
  const { data: alertsData } = useQuery({
    queryKey: ['unread-alerts'],
    queryFn: async () => {
      const response = await apiClient.get(ALERTS.UNREAD_COUNT)
      return response.data?.data || response.data || { count: 0 }
    },
    refetchInterval: 30000,
  })

  // Devices stats
  const { data: devicesData } = useQuery<DeviceStats>({
    queryKey: ['devices-stats'],
    queryFn: async () => {
      const response = await apiClient.get(DEVICES.LIST)
      const devices = response.data?.data || response.data || []
      return {
        total: devices.length,
        online: devices.filter((d: any) => d.is_online).length,
      }
    },
    refetchInterval: 30000,
  })

  const handleCustomDateApply = () => {
    if (tempStartDate && tempEndDate) {
      const startDate = new Date(tempStartDate)
      const endDate = new Date(tempEndDate)
      startDate.setHours(0, 0, 0, 0)
      endDate.setHours(23, 59, 59, 999)
      setCustomDateRange({ start: startDate, end: endDate })
      setDateFilter('custom')
      setShowDatePicker(false)
    }
  }

  const getFilterLabel = () => {
    if (dateFilter === 'custom' && customDateRange) {
      const formatDate = (d: Date) => d.toLocaleDateString('fr-FR')
      return `${formatDate(customDateRange.start)} - ${formatDate(customDateRange.end)}`
    }
    const labels: Record<DateFilter, string> = {
      today: "Aujourd'hui",
      week: '7 jours',
      month: '30 jours',
      year: '1 an',
      custom: 'Personnalise',
    }
    return labels[dateFilter]
  }

  const getPaymentIcon = (method: string) => {
    const m = method?.toLowerCase() || ''
    if (m.includes('espece') || m.includes('cash')) return DollarSign
    if (m.includes('carte') || m.includes('card')) return CreditCard
    if (m.includes('mobile')) return Smartphone
    return DollarSign
  }

  const orderTypeInfo: Record<string, { icon: typeof UtensilsCrossed; label: string; color: string }> = {
    dine_in: { icon: UtensilsCrossed, label: 'Sur place', color: '#059669' },
    takeaway: { icon: ShoppingBag, label: 'A emporter', color: '#F59E0B' },
    delivery: { icon: Truck, label: 'Livraison', color: '#3B82F6' },
  }

  const adminMenuItems = [
    { title: 'Info Restaurant', icon: Building2, path: '/settings/restaurant' },
    { title: 'Tables', icon: Table2, path: '/tables' },
    { title: 'Paiements', icon: CreditCard, path: '/payment-methods' },
    { title: 'Depenses', icon: TrendingUp, path: '/expenses' },
    { title: 'Cat. Depenses', icon: FolderOpen, path: '/expense-categories' },
    { title: 'Alertes', icon: Bell, path: '/alerts' },
    { title: 'Utilisateurs', icon: Users, path: '/users' },
    { title: 'Categories Menu', icon: List, path: '/categories' },
    { title: 'Appareils', icon: Smartphone, path: '/devices' },
    { title: 'Sauvegardes', icon: Save, path: '/backups' },
    { title: 'Logs Audit', icon: FileText, path: '/audit-logs' },
    { title: 'Rapports', icon: BarChart3, path: '/reports' },
  ]

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  }

  const isLoading = dashboardLoading || filteredLoading

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Tableau de bord" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    )
  }

  // Get values from filtered stats or dashboard data
  const stats = filteredStats || dashboardData
  const sales = stats?.sales || {}
  const servedRevenue = sales.served_revenue ?? sales.total_sales ?? 0
  const servedOrders = sales.served_orders ?? sales.total_orders ?? 0
  const activeOrders = sales.active_orders ?? dashboardData?.pendingOrders ?? 0
  const cashBalance = dashboardData?.cash?.balance ?? 0

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-6"
    >
      <PageHeader
        title="Tableau de bord"
        description={restaurantInfo?.name || "Vue d'ensemble de votre activite"}
      />

      {/* Date Filters */}
      <motion.div variants={itemVariants} className="flex flex-wrap gap-2">
        {dateFilterOptions.map((f) => (
          <button
            key={f.key}
            onClick={() => setDateFilter(f.key)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
              dateFilter === f.key
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
        <button
          onClick={() => setShowDatePicker(true)}
          className={`px-4 py-2 rounded-full text-sm font-medium transition-colors flex items-center gap-2 border-2 border-dashed ${
            dateFilter === 'custom'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
          }`}
        >
          <Calendar size={14} />
          {dateFilter === 'custom' && customDateRange ? getFilterLabel() : 'Personnalise'}
        </button>
      </motion.div>

      {/* Period Label */}
      <div className="text-sm text-slate-500">
        Periode: <span className="font-medium text-slate-700">{getFilterLabel()}</span>
      </div>

      {/* KPI Cards */}
      <motion.div
        variants={itemVariants}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <StatCard
          title="CA Confirme"
          value={servedRevenue}
          icon={DollarSign}
          isCurrency
          color="emerald"
        />
        <StatCard
          title="Servies"
          value={servedOrders}
          icon={CheckCircle}
          color="emerald"
        />
        <StatCard
          title="En Cours"
          value={activeOrders}
          icon={Clock}
          color="amber"
        />
        <StatCard
          title="Solde Caisse"
          value={cashBalance}
          icon={Briefcase}
          isCurrency
          color="blue"
        />
      </motion.div>

      {/* Sales Details */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 size={20} className="text-emerald-600" />
              Details Ventes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-50 rounded-lg p-4 text-center">
                <p className="text-sm text-slate-500 mb-1">Total commandes</p>
                <p className="text-xl font-bold text-slate-900">
                  {sales.total_orders ?? dashboardData?.todayOrders ?? 0}
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4 text-center">
                <p className="text-sm text-slate-500 mb-1">Panier moyen</p>
                <p className="text-xl font-bold text-slate-900">
                  {formatCurrency(sales.average_order ?? dashboardData?.averageTicket ?? 0, currency)}
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4 text-center">
                <p className="text-sm text-slate-500 mb-1">Annulees</p>
                <p className={`text-xl font-bold ${(sales.cancelled_orders ?? 0) > 0 ? 'text-red-600' : 'text-slate-900'}`}>
                  {sales.cancelled_orders ?? 0}
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4 text-center">
                <p className="text-sm text-slate-500 mb-1">Tables</p>
                <p className="text-xl font-bold text-slate-900">
                  {dashboardData?.tables?.occupied ?? 0}/{dashboardData?.tables?.total ?? 0}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Alerts Banner */}
      {alertsData && alertsData.count > 0 && (
        <motion.div variants={itemVariants}>
          <button
            onClick={() => navigate('/alerts')}
            className="w-full flex items-center gap-4 bg-red-50 p-4 rounded-xl border border-red-200 hover:bg-red-100 transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
              <Bell size={20} className="text-red-600" />
            </div>
            <span className="flex-1 text-left font-medium text-red-700">
              {alertsData.count} alerte(s) non lue(s)
            </span>
            <ChevronRight size={20} className="text-red-600" />
          </button>
        </motion.div>
      )}

      {/* Stock Stats */}
      {stockStats && (
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package size={20} className="text-emerald-600" />
                Gestion des Stocks
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <div className="bg-emerald-50 rounded-lg p-4 text-center">
                  <p className="text-2xl font-bold text-slate-900">{stockStats.totalIngredients ?? 0}</p>
                  <p className="text-sm text-slate-500">Ingredients</p>
                </div>
                <div className={`rounded-lg p-4 text-center ${stockStats.lowStockCount > 0 ? 'bg-amber-50' : 'bg-slate-50'}`}>
                  <p className={`text-2xl font-bold ${stockStats.lowStockCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
                    {stockStats.lowStockCount ?? 0}
                  </p>
                  <p className="text-sm text-slate-500">Stock bas</p>
                </div>
                <div className={`rounded-lg p-4 text-center ${stockStats.outOfStockCount > 0 ? 'bg-red-50' : 'bg-slate-50'}`}>
                  <p className={`text-2xl font-bold ${stockStats.outOfStockCount > 0 ? 'text-red-600' : 'text-slate-900'}`}>
                    {stockStats.outOfStockCount ?? 0}
                  </p>
                  <p className="text-sm text-slate-500">Rupture</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-4 text-center">
                  <p className="text-2xl font-bold text-slate-900">
                    {new Intl.NumberFormat('fr-FR').format(stockStats.totalValue ?? 0)}
                  </p>
                  <p className="text-sm text-slate-500">Valeur ({currency})</p>
                </div>
              </div>

              {/* Stock Alert Banner */}
              {(stockStats.lowStockCount > 0 || stockStats.outOfStockCount > 0) && (
                <div className="flex items-center gap-3 bg-amber-50 border-l-4 border-amber-500 p-3 rounded-r-lg mb-4">
                  <AlertTriangle size={18} className="text-amber-600" />
                  <span className="text-sm text-slate-700">
                    {stockStats.outOfStockCount > 0
                      ? `${stockStats.outOfStockCount} ingredient(s) en rupture`
                      : `${stockStats.lowStockCount} ingredient(s) en stock bas`}
                  </span>
                </div>
              )}

              {/* Recent Movements */}
              {stockStats.recentMovements && stockStats.recentMovements.length > 0 && (
                <div className="bg-slate-50 rounded-lg p-4">
                  <p className="text-sm text-slate-500 mb-3">Derniers mouvements</p>
                  <div className="space-y-2">
                    {stockStats.recentMovements.slice(0, 3).map((movement, index) => {
                      const IconComponent = movement.type === 'purchase' ? Download
                        : movement.type === 'usage' ? Upload
                        : movement.type === 'waste' ? Trash2
                        : RefreshCw
                      return (
                        <div key={index} className="flex items-center gap-3 py-2 border-b border-slate-200 last:border-0">
                          <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center">
                            <IconComponent size={14} className={movement.quantity > 0 ? 'text-emerald-600' : 'text-red-600'} />
                          </div>
                          <span className="flex-1 text-sm text-slate-700 truncate">{movement.ingredient_name}</span>
                          <span className={`text-sm font-medium ${movement.quantity > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {movement.quantity > 0 ? '+' : ''}{movement.quantity} {movement.unit}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Financial Overview */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp size={20} className="text-emerald-600" />
              Apercu Financier
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 rounded-lg p-4 text-center">
                <p className="text-sm text-slate-500 mb-2">Cette semaine</p>
                <p className="text-2xl font-bold text-emerald-600">
                  {formatCurrency(dashboardData?.week?.served_revenue ?? dashboardData?.weekSales ?? 0, currency)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {dashboardData?.week?.served_orders ?? 0} servies / {dashboardData?.week?.orders ?? dashboardData?.weekOrders ?? 0} total
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4 text-center">
                <p className="text-sm text-slate-500 mb-2">Ce mois</p>
                <p className="text-2xl font-bold text-emerald-600">
                  {formatCurrency(dashboardData?.month?.served_revenue ?? dashboardData?.monthSales ?? 0, currency)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {dashboardData?.month?.served_orders ?? 0} servies / {dashboardData?.month?.orders ?? dashboardData?.monthOrders ?? 0} total
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Order Type Stats */}
      {orderTypeStats && orderTypeStats.length > 0 && (
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieChart size={20} className="text-emerald-600" />
                Ventes par Type
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {orderTypeStats.map((stat) => {
                  const info = orderTypeInfo[stat.order_type] || { icon: Package, label: stat.order_type, color: '#64748B' }
                  const IconComponent = info.icon
                  return (
                    <div
                      key={stat.order_type}
                      className="flex items-center justify-between bg-slate-50 p-4 rounded-lg border-l-4"
                      style={{ borderLeftColor: info.color }}
                    >
                      <div className="flex items-center gap-3">
                        <IconComponent size={20} style={{ color: info.color }} />
                        <span className="font-medium text-slate-700">{info.label}</span>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-600">{formatCurrency(stat.total, currency)}</p>
                        <p className="text-xs text-slate-500">{stat.count} commande(s)</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Payment Stats */}
      {paymentStats && paymentStats.length > 0 && (
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard size={20} className="text-emerald-600" />
                Paiements par Mode
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 mb-4">
                {paymentStats.map((stat, index) => {
                  const IconComponent = getPaymentIcon(stat.payment_method)
                  return (
                    <div key={index} className="flex items-center justify-between bg-slate-50 p-4 rounded-lg">
                      <div className="flex items-center gap-3">
                        <IconComponent size={20} className="text-emerald-600" />
                        <span className="font-medium text-slate-700">{stat.payment_method}</span>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-600">{formatCurrency(stat.total, currency)}</p>
                        <p className="text-xs text-slate-500">{stat.count} transaction(s)</p>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                <span className="font-semibold text-slate-700">Total encaisse</span>
                <span className="text-xl font-bold text-emerald-600">
                  {formatCurrency(paymentStats.reduce((sum, s) => sum + (s.total || 0), 0), currency)}
                </span>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Chart */}
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle>Revenus par heure</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={dashboardData?.hourlyRevenue || []}
                    margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="hour"
                      tickFormatter={(h) => `${h}h`}
                      tick={{ fill: '#64748B', fontSize: 12 }}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCurrency(v, currency)}
                      tick={{ fill: '#64748B', fontSize: 12 }}
                    />
                    <Tooltip
                      formatter={(value: number) => [formatCurrency(value, currency), 'Revenus']}
                      labelFormatter={(h) => `${h}h00`}
                      contentStyle={{
                        backgroundColor: '#fff',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#059669"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorRevenue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Order Types Pie Chart */}
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
              <CardTitle>Repartition par type</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={dashboardData?.ordersByType || []}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="count"
                      nameKey="type"
                    >
                      {(dashboardData?.ordersByType || []).map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number, name: string) => [value, name]}
                      contentStyle={{
                        backgroundColor: '#fff',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                      }}
                    />
                  </RechartsPieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-center gap-4 mt-4">
                {(dashboardData?.ordersByType || []).map((item, index) => (
                  <div key={item.type} className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <span className="text-sm text-slate-600 capitalize">{item.type}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Top Items */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle>Articles les plus vendus</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(dashboardData?.topItems || []).slice(0, 5).map((item, index) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm font-medium">
                      {index + 1}
                    </span>
                    <span className="font-medium text-slate-900">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-slate-500">{item.quantity} vendus</span>
                    <span className="font-medium text-slate-900">
                      {formatCurrency(item.revenue, currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Admin Menu Grid */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings size={20} className="text-emerald-600" />
              Gestion
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {adminMenuItems.map((item) => {
                const IconComponent = item.icon
                return (
                  <button
                    key={item.path}
                    onClick={() => navigate(item.path)}
                    className="flex flex-col items-center p-4 bg-slate-50 rounded-lg border border-slate-200 hover:bg-emerald-50 hover:border-emerald-300 transition-colors"
                  >
                    <div className="w-11 h-11 rounded-full bg-emerald-100 flex items-center justify-center mb-2">
                      <IconComponent size={22} className="text-emerald-600" />
                    </div>
                    <span className="text-xs text-slate-600 text-center">{item.title}</span>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Connected Devices */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smartphone size={20} className="text-emerald-600" />
              Appareils Connectes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col items-center p-4 bg-emerald-50 rounded-lg border border-emerald-200">
                <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center mb-2">
                  <Wifi size={20} className="text-emerald-600" />
                </div>
                <span className="text-2xl font-bold text-emerald-600">{devicesData?.online ?? 0}</span>
                <span className="text-sm text-slate-500">En ligne</span>
              </div>
              <div className="flex flex-col items-center p-4 bg-slate-50 rounded-lg border border-slate-200">
                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-2">
                  <Monitor size={20} className="text-slate-500" />
                </div>
                <span className="text-2xl font-bold text-slate-700">{devicesData?.total ?? 0}</span>
                <span className="text-sm text-slate-500">Total</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Custom Date Range Picker Modal */}
      <Modal
        isOpen={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        title="Selectionner une periode"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Date de debut</label>
            <input
              type="date"
              value={tempStartDate}
              onChange={(e) => setTempStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Date de fin</label>
            <input
              type="date"
              value={tempEndDate}
              onChange={(e) => setTempEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>
          <div className="flex gap-3 pt-4">
            <Button
              variant="outline"
              onClick={() => setShowDatePicker(false)}
              className="flex-1"
            >
              Annuler
            </Button>
            <Button
              onClick={handleCustomDateApply}
              disabled={!tempStartDate || !tempEndDate}
              className="flex-1"
            >
              Appliquer
            </Button>
          </div>
        </div>
      </Modal>
    </motion.div>
  )
}

export default Dashboard
