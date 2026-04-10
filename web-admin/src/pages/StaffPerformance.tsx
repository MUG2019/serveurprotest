/**
 * Staff Performance Page
 * Track server/staff performance metrics
 */

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Users,
  DollarSign,
  Award,
  ChevronRight,
  ShoppingCart,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'

interface StaffMember {
  user_id: string
  name: string
  total_orders: number
  total_revenue: number
  average_order: number
}

interface StaffDetails {
  name: string
  stats: {
    total_orders: number
    total_sales: number
    average_order: number
    completed_orders: number
    cancelled_orders: number
  }
  daily: { date: string; orders: number; sales: number }[]
  top_items: { name: string; total_quantity: number; total_revenue: number }[]
}

type DateFilter = 'today' | 'week' | 'month' | 'year'

export function StaffPerformance() {
  const { currency } = useUIStore()
  const [dateFilter, setDateFilter] = useState<DateFilter>('month')
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)

  const getDateRange = useMemo(() => {
    const now = new Date()
    let start: number
    const end = now.getTime()

    switch (dateFilter) {
      case 'today':
        start = new Date(now.setHours(0, 0, 0, 0)).getTime()
        break
      case 'week':
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).getTime()
        break
      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
        break
      case 'year':
        start = new Date(now.getFullYear(), 0, 1).getTime()
        break
      default:
        start = 0
    }

    return { start, end }
  }, [dateFilter])

  // Fetch staff performance
  const { data: staffData, isLoading } = useQuery<StaffMember[]>({
    queryKey: ['staff-performance', dateFilter],
    queryFn: async () => {
      const { start, end } = getDateRange
      const response = await apiClient.get(`/stats/staff-performance?start=${start}&end=${end}`)
      return response.data?.data || response.data || []
    },
    refetchInterval: 30000,
  })

  // Fetch staff details
  const { data: staffDetails, isLoading: loadingDetails } = useQuery<StaffDetails>({
    queryKey: ['staff-details', selectedStaff?.user_id, dateFilter],
    queryFn: async () => {
      if (!selectedStaff) return null
      const { start, end } = getDateRange
      const response = await apiClient.get(
        `/stats/staff/${encodeURIComponent(selectedStaff.user_id)}?start=${start}&end=${end}`
      )
      return response.data?.data || response.data
    },
    enabled: !!selectedStaff && showDetailModal,
  })

  const handleStaffClick = (staff: StaffMember) => {
    setSelectedStaff(staff)
    setShowDetailModal(true)
  }

  const closeModal = () => {
    setShowDetailModal(false)
    setSelectedStaff(null)
  }

  const totalSales = staffData?.reduce((sum, s) => sum + (s.total_revenue || 0), 0) || 0
  const totalOrders = staffData?.reduce((sum, s) => sum + (s.total_orders || 0), 0) || 0
  const staffCount = staffData?.length || 0

  const getRankIcon = (index: number) => {
    switch (index) {
      case 0:
        return <span className="text-2xl">🥇</span>
      case 1:
        return <span className="text-2xl">🥈</span>
      case 2:
        return <span className="text-2xl">🥉</span>
      default:
        return <span className="text-lg font-bold text-slate-500">{index + 1}</span>
    }
  }

  const dateFilters: { key: DateFilter; label: string }[] = [
    { key: 'today', label: "Aujourd'hui" },
    { key: 'week', label: 'Cette semaine' },
    { key: 'month', label: 'Ce mois' },
    { key: 'year', label: 'Cette année' },
  ]

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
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
        title="Performance Équipe"
        description="Suivez les performances de vos serveurs et employés"
      />

      {/* Date Filters */}
      <Card>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {dateFilters.map((filter) => (
              <button
                key={filter.key}
                onClick={() => setDateFilter(filter.key)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                  dateFilter === filter.key
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="CA Total"
          value={totalSales}
          icon={DollarSign}
          isCurrency
          color="emerald"
        />
        <StatCard
          title="Commandes"
          value={totalOrders}
          icon={ShoppingCart}
          color="blue"
        />
        <StatCard
          title="Serveurs"
          value={staffCount}
          icon={Users}
          color="amber"
        />
      </div>

      {/* Performance Chart */}
      {staffData && staffData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Classement par CA</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={staffData.slice(0, 10)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fill: '#64748B', fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    width={100}
                  />
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value, currency)}
                  />
                  <Bar dataKey="total_revenue" fill="#059669" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Staff List */}
      <Card padding="none">
        <div className="p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-slate-500" />
            <h3 className="font-semibold text-slate-900">Classement des serveurs</h3>
          </div>
        </div>

        {staffData && staffData.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {staffData.map((staff, index) => (
              <button
                key={staff.user_id}
                onClick={() => handleStaffClick(staff)}
                className={`w-full flex items-center gap-4 p-4 hover:bg-slate-50 transition-colors text-left ${
                  index < 3 ? 'border-l-4 border-emerald-500' : ''
                }`}
              >
                <div className="w-10 flex justify-center">{getRankIcon(index)}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-900 truncate">{staff.name}</p>
                  <p className="text-sm text-slate-500">{staff.total_orders} commandes</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-emerald-600">
                    {formatCurrency(staff.total_revenue, currency)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Moy: {formatCurrency(staff.average_order, currency)}
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-400" />
              </button>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Users className="h-8 w-8 text-slate-400" />}
            title="Aucune donnée"
            description="Aucune vente pour cette période"
          />
        )}
      </Card>

      {/* Staff Detail Modal */}
      <Modal
        isOpen={showDetailModal}
        onClose={closeModal}
        title={staffDetails?.name || selectedStaff?.name || 'Détails'}
        size="lg"
      >
        {loadingDetails ? (
          <div className="flex justify-center py-8">
            <Spinner size="lg" />
          </div>
        ) : staffDetails ? (
          <div className="space-y-6">
            {/* Global Stats */}
            <div>
              <h4 className="text-sm font-semibold text-slate-700 mb-3">
                Statistiques globales
              </h4>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <p className="text-lg font-bold text-emerald-600">
                    {staffDetails.stats?.total_orders || 0}
                  </p>
                  <p className="text-xs text-slate-500">Commandes</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <p className="text-lg font-bold text-emerald-600">
                    {formatCurrency(staffDetails.stats?.total_sales || 0, currency)}
                  </p>
                  <p className="text-xs text-slate-500">CA Total</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <p className="text-lg font-bold text-emerald-600">
                    {formatCurrency(staffDetails.stats?.average_order || 0, currency)}
                  </p>
                  <p className="text-xs text-slate-500">Panier moyen</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <p className="text-lg font-bold text-emerald-500">
                    {staffDetails.stats?.completed_orders || 0}
                  </p>
                  <p className="text-xs text-slate-500">Servies</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <p className="text-lg font-bold text-red-500">
                    {staffDetails.stats?.cancelled_orders || 0}
                  </p>
                  <p className="text-xs text-slate-500">Annulées</p>
                </div>
              </div>
            </div>

            {/* Daily Sales */}
            {staffDetails.daily && staffDetails.daily.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-700 mb-3">
                  Ventes par jour
                </h4>
                <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                  {staffDetails.daily.map((day, idx) => (
                    <div key={idx} className="flex justify-between items-center py-2">
                      <span className="text-sm text-slate-600">
                        {formatDate(day.date)}
                      </span>
                      <div className="flex gap-4">
                        <span className="text-xs text-slate-500">
                          {day.orders} cmd
                        </span>
                        <span className="text-sm font-medium text-emerald-600">
                          {formatCurrency(day.sales, currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top Items */}
            {staffDetails.top_items && staffDetails.top_items.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-700 mb-3">
                  Articles les plus vendus
                </h4>
                <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                  {staffDetails.top_items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center py-2">
                      <span className="text-sm text-slate-600 truncate flex-1">
                        {item.name}
                      </span>
                      <div className="flex gap-4">
                        <span className="text-xs text-slate-500">
                          {item.total_quantity}x
                        </span>
                        <span className="text-sm font-medium text-emerald-600">
                          {formatCurrency(item.total_revenue, currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            icon={<Users className="h-8 w-8 text-slate-400" />}
            title="Aucune donnée"
            description="Impossible de charger les détails"
          />
        )}
      </Modal>
    </motion.div>
  )
}

export default StaffPerformance
