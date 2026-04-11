/**
 * Sales History Page
 * Complete sales dashboard with stats, filters, and order history
 * Aligned with mobile SalesHistoryScreen
 */

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Search,
  Eye,
  Download,
  Calendar,
  TrendingUp,
  ShoppingCart,
  CreditCard,
  Receipt,
  ChefHat,
  Truck,
  Coffee,
  DollarSign
} from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable, type Column } from '@/components/common/DataTable'
import { Pagination } from '@/components/common/Pagination'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { ORDERS, STATS } from '@/api/endpoints'
import type { Order } from '@/types'

// Date range presets
const dateRangeOptions = [
  { value: 'today', label: "Aujourd'hui" },
  { value: 'yesterday', label: 'Hier' },
  { value: 'week', label: 'Cette semaine' },
  { value: 'month', label: 'Ce mois' },
  { value: 'year', label: 'Cette année' },
]

const statusOptions = [
  { value: '', label: 'Tous les statuts' },
  { value: 'served', label: 'Servi' },
  { value: 'cancelled', label: 'Annulé' },
]

// Helper to get date range timestamps
function getDateRange(range: string): { start: number; end: number } {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const end = now.getTime()

  switch (range) {
    case 'today':
      return { start: today.getTime(), end }
    case 'yesterday': {
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)
      return { start: yesterday.getTime(), end: today.getTime() }
    }
    case 'week': {
      const weekStart = new Date(today)
      weekStart.setDate(weekStart.getDate() - 7)
      return { start: weekStart.getTime(), end }
    }
    case 'month': {
      const monthStart = new Date(today)
      monthStart.setDate(monthStart.getDate() - 30)
      return { start: monthStart.getTime(), end }
    }
    case 'year': {
      const yearStart = new Date(today)
      yearStart.setFullYear(yearStart.getFullYear() - 1)
      return { start: yearStart.getTime(), end }
    }
    default:
      return { start: today.getTime(), end }
  }
}

// Order type labels in French
const orderTypeLabels: Record<string, string> = {
  dine_in: 'Sur place',
  takeaway: 'À emporter',
  delivery: 'Livraison',
  table: 'Table',
}

// Order type icons
const orderTypeIcons: Record<string, typeof ChefHat> = {
  dine_in: ChefHat,
  takeaway: Coffee,
  delivery: Truck,
  table: ChefHat,
}

interface PaymentStat {
  payment_method: string
  count: number
  total: number
}

interface OrderTypeStat {
  order_type: string
  count: number
  total: number
}

interface TopItem {
  name: string
  menu_item_id: string
  total_quantity: number
  total_revenue: number
  quantity?: number
  revenue?: number
}

export function Sales() {
  const { currency } = useUIStore()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('served')
  const [dateRange, setDateRange] = useState('today')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const pageSize = 20

  // Calculate date range
  const { start, end } = useMemo(() => getDateRange(dateRange), [dateRange])

  // Fetch payment stats
  const { data: paymentStats } = useQuery({
    queryKey: ['payment-stats', dateRange, start, end],
    queryFn: async () => {
      const response = await apiClient.get(`${STATS.PAYMENT_STATS}?start=${start}&end=${end}`)
      return response.data as PaymentStat[]
    },
  })

  // Fetch order type stats
  const { data: orderTypeStats } = useQuery({
    queryKey: ['order-type-stats', dateRange, start, end],
    queryFn: async () => {
      const response = await apiClient.get(`${STATS.ORDER_TYPE_STATS}?start=${start}&end=${end}`)
      return response.data as OrderTypeStat[]
    },
  })

  // Fetch top items
  const { data: topItems } = useQuery({
    queryKey: ['top-items', dateRange, start, end],
    queryFn: async () => {
      const response = await apiClient.get(`${STATS.TOP_ITEMS}?start=${start}&end=${end}&limit=10`)
      return response.data as TopItem[]
    },
  })

  // Fetch orders (like mobile: get all served orders then filter locally)
  const { data: ordersData, isLoading } = useQuery({
    queryKey: ['orders', statusFilter],
    queryFn: async () => {
      const status = statusFilter || 'served'
      const response = await apiClient.get(`${ORDERS.LIST}?status=${status}`)
      return response.data
    },
  })

  // Filter orders by date range and search (like mobile)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filteredOrders = useMemo((): any[] => {
    if (!ordersData) return []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let filtered: any[] = Array.isArray(ordersData) ? ordersData : (ordersData.data || [])

    // Filter by date range
    filtered = filtered.filter((o) => {
      const createdAt = o.createdAt || o.created_at
      return createdAt >= start && createdAt <= end
    })

    // Filter by search
    if (search) {
      const searchLower = search.toLowerCase()
      filtered = filtered.filter((o) =>
        o.id?.toLowerCase().includes(searchLower) ||
        o.tableName?.toLowerCase().includes(searchLower) ||
        o.table_name?.toLowerCase().includes(searchLower)
      )
    }

    // Sort by date descending
    return filtered.sort((a, b) => {
      const aDate = a.createdAt || a.created_at || 0
      const bDate = b.createdAt || b.created_at || 0
      return bDate - aDate
    })
  }, [ordersData, start, end, search])

  // Paginate orders
  const paginatedOrders = useMemo(() => {
    const startIndex = (page - 1) * pageSize
    return filteredOrders.slice(startIndex, startIndex + pageSize)
  }, [filteredOrders, page, pageSize])

  const totalPages = Math.ceil(filteredOrders.length / pageSize)

  // Calculate summary stats from filtered orders (like mobile)
  const summary = useMemo(() => {
    const totalRevenue = filteredOrders.reduce((sum: number, o) => {
      return sum + (o.total || o.total_amount || 0)
    }, 0)
    const totalOrders = filteredOrders.length
    const avgTicket = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0
    const cancelledOrders = filteredOrders.filter((o) => o.status === 'cancelled').length

    return {
      totalRevenue,
      totalOrders,
      avgTicket,
      cancelledOrders,
    }
  }, [filteredOrders])

  // Calculate total from payment stats
  const totalPayments = useMemo(() => {
    if (!paymentStats) return 0
    return paymentStats.reduce((sum, stat) => sum + stat.total, 0)
  }, [paymentStats])

  // Calculate total from order type stats
  const totalOrderTypes = useMemo(() => {
    if (!orderTypeStats) return 0
    return orderTypeStats.reduce((sum, stat) => sum + stat.total, 0)
  }, [orderTypeStats])

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const columns: Column<any>[] = [
    {
      key: 'id',
      header: 'ID',
      width: '100px',
      render: (order) => (
        <span className="font-mono text-sm">{order.id?.slice(0, 8)}</span>
      ),
    },
    {
      key: 'tableName',
      header: 'Table',
      render: (order) => order.tableName || order.table_name || '-',
    },
    {
      key: 'orderType',
      header: 'Type',
      render: (order) => {
        const orderType = order.orderType || order.order_type || 'dine_in'
        const Icon = orderTypeIcons[orderType] || ChefHat
        return (
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-slate-400" />
            <span>{orderTypeLabels[orderType] || orderType}</span>
          </div>
        )
      },
    },
    {
      key: 'items',
      header: 'Articles',
      render: (order) => `${order.items?.length || 0} article(s)`,
    },
    {
      key: 'total',
      header: 'Total',
      render: (order) => (
        <span className="font-semibold text-green-600">
          {formatCurrency(order.total || order.total_amount || 0, currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (order) => <StatusBadge status={order.status} type="order" />,
    },
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (order) => formatDateTime(order.createdAt || order.created_at),
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Historique des ventes"
        description="Analyse complète de vos ventes"
        actions={
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />}>
            Exporter
          </Button>
        }
      />

      {/* Date Range Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <Calendar className="h-5 w-5 text-slate-400" />
        {dateRangeOptions.map((option) => (
          <Button
            key={option.value}
            variant={dateRange === option.value ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              setDateRange(option.value)
              setPage(1)
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {/* Summary Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-5 text-white"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm">Chiffre d'affaires</p>
              <p className="text-2xl font-bold mt-1">
                {formatCurrency(summary.totalRevenue, currency)}
              </p>
            </div>
            <div className="p-3 bg-white/20 rounded-lg">
              <DollarSign className="h-6 w-6" />
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-5 text-white"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm">Commandes servies</p>
              <p className="text-2xl font-bold mt-1">{summary.totalOrders}</p>
            </div>
            <div className="p-3 bg-white/20 rounded-lg">
              <ShoppingCart className="h-6 w-6" />
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl p-5 text-white"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm">Ticket moyen</p>
              <p className="text-2xl font-bold mt-1">
                {formatCurrency(summary.avgTicket, currency)}
              </p>
            </div>
            <div className="p-3 bg-white/20 rounded-lg">
              <TrendingUp className="h-6 w-6" />
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl p-5 text-white"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-orange-100 text-sm">Commandes annulées</p>
              <p className="text-2xl font-bold mt-1">{summary.cancelledOrders}</p>
            </div>
            <div className="p-3 bg-white/20 rounded-lg">
              <Receipt className="h-6 w-6" />
            </div>
          </div>
        </motion.div>
      </div>

      {/* Stats Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Payment Methods */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <CreditCard className="h-5 w-5 text-blue-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Par méthode de paiement
            </h3>
          </div>
          {paymentStats && paymentStats.length > 0 ? (
            <div className="space-y-3">
              {paymentStats.map((stat, index) => {
                const percentage = totalPayments > 0 ? (stat.total / totalPayments) * 100 : 0
                return (
                  <div key={index}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-600 dark:text-slate-300">
                        {stat.payment_method}
                      </span>
                      <span className="font-medium text-slate-900 dark:text-white">
                        {formatCurrency(stat.total, currency)}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all duration-500"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {stat.count} transaction(s) • {percentage.toFixed(1)}%
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-slate-500 text-sm">Aucune donnée disponible</p>
          )}
        </div>

        {/* Order Types */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Receipt className="h-5 w-5 text-purple-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Par type de commande
            </h3>
          </div>
          {orderTypeStats && orderTypeStats.length > 0 ? (
            <div className="space-y-3">
              {orderTypeStats.map((stat, index) => {
                const percentage = totalOrderTypes > 0 ? (stat.total / totalOrderTypes) * 100 : 0
                const Icon = orderTypeIcons[stat.order_type] || ChefHat
                return (
                  <div key={index}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <Icon className="h-4 w-4" />
                        {orderTypeLabels[stat.order_type] || stat.order_type}
                      </span>
                      <span className="font-medium text-slate-900 dark:text-white">
                        {formatCurrency(stat.total, currency)}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-500 rounded-full transition-all duration-500"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {stat.count} commande(s) • {percentage.toFixed(1)}%
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-slate-500 text-sm">Aucune donnée disponible</p>
          )}
        </div>

        {/* Top Items */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-5 w-5 text-green-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Articles les plus vendus
            </h3>
          </div>
          {topItems && topItems.length > 0 ? (
            <div className="space-y-2">
              {topItems.slice(0, 5).map((item, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-700 last:border-0"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 flex items-center justify-center bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 rounded-full text-xs font-bold">
                      {index + 1}
                    </span>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white text-sm">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.total_quantity || item.quantity || 0} vendus
                      </p>
                    </div>
                  </div>
                  <span className="font-semibold text-green-600 text-sm">
                    {formatCurrency(item.total_revenue || item.revenue || 0, currency)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-500 text-sm">Aucune donnée disponible</p>
          )}
        </div>
      </div>

      {/* Orders Table Section */}
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-700">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-4">
            Liste des commandes
          </h3>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              placeholder="Rechercher..."
              leftIcon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="flex-1"
            />
            <Select
              options={statusOptions}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="w-full sm:w-48"
            />
          </div>
        </div>

        {/* Table */}
        <DataTable<Order>
          columns={columns}
          data={paginatedOrders}
          keyExtractor={(order) => order.id}
          isLoading={isLoading}
          emptyTitle="Aucune commande"
          emptyDescription="Aucune commande pour cette période"
          onRowClick={(order) => setSelectedOrder(order)}
          rowActions={(order) => (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e: React.MouseEvent) => {
                e.stopPropagation()
                setSelectedOrder(order)
              }}
              leftIcon={<Eye className="h-4 w-4" />}
            />
          )}
        />

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-700">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={filteredOrders.length}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Order Detail Modal */}
      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Commande ${selectedOrder?.id.slice(0, 8)}`}
        size="lg"
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-slate-500">Table</p>
                <p className="font-medium">{selectedOrder.tableName || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-slate-500">Type</p>
                <p className="font-medium">
                  {orderTypeLabels[selectedOrder.orderType] || selectedOrder.orderType}
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-500">Statut</p>
                <StatusBadge status={selectedOrder.status} type="order" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Date</p>
                <p className="font-medium">{formatDateTime(selectedOrder.createdAt)}</p>
              </div>
            </div>

            <div className="border-t pt-4">
              <p className="font-medium mb-2">Articles</p>
              <div className="space-y-2">
                {selectedOrder.items?.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between py-2 border-b border-slate-100 last:border-0"
                  >
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-sm text-slate-500">x{item.quantity}</p>
                    </div>
                    <p className="font-medium">
                      {formatCurrency(item.price * item.quantity, currency)}
                    </p>
                  </div>
                )) || <p className="text-slate-500">Aucun article</p>}
              </div>
            </div>

            <div className="border-t pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Sous-total</span>
                <span>{formatCurrency(selectedOrder.subtotal || 0, currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Taxes</span>
                <span>{formatCurrency(selectedOrder.tax || 0, currency)}</span>
              </div>
              <div className="flex justify-between font-bold text-lg">
                <span>Total</span>
                <span className="text-green-600">
                  {formatCurrency(selectedOrder.total, currency)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </motion.div>
  )
}

export default Sales
