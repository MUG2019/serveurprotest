/**
 * Stock Stats Page
 * View stock statistics with multiple tabs (aligned with mobile)
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Package,
  AlertTriangle,
  TrendingDown,
  DollarSign,
  ArrowDownCircle,
  ArrowUpCircle,
  Trash2,
  ShoppingBag,
  Bell,
  Calendar,
} from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { DataTable, type Column } from '@/components/common/DataTable'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card, CardContent } from '@/components/ui/Card'
import { Tabs, type Tab } from '@/components/ui/Tabs'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { STOCK } from '@/api/endpoints'
import type { Ingredient, StockMovement } from '@/types'

interface StockStats {
  totalItems: number
  totalValue: number
  lowStockItems: number
  outOfStockItems: number
  ingredients: Ingredient[]
}

interface StockLoss {
  id: number
  ingredientName: string
  quantity: number
  unit: string
  reason: string
  value: number
  createdBy: string
  createdAt: string
}

interface StockPurchase {
  id: number
  supplierName: string
  ingredientName: string
  quantity: number
  unit: string
  unitCost: number
  totalCost: number
  createdBy: string
  createdAt: string
}

interface StockAlert {
  id: number
  type: 'low_stock' | 'out_of_stock'
  ingredientName: string
  currentStock: number
  minimumStock: number
  unit: string
  createdAt: string
}

function getStockStatus(current: number, minimum: number): 'ok' | 'low' | 'out' {
  if (current <= 0) return 'out'
  if (current <= minimum) return 'low'
  return 'ok'
}

type PeriodFilter = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom'

const periodOptions = [
  { value: 'today', label: "Aujourd'hui" },
  { value: 'week', label: '7 derniers jours' },
  { value: 'month', label: '30 derniers jours' },
  { value: 'year', label: '12 derniers mois' },
  { value: 'all', label: 'Tout' },
  { value: 'custom', label: 'Personnalisé' },
]

export function StockStats() {
  const { currency } = useUIStore()
  const [period, setPeriod] = useState<PeriodFilter>('month')
  const [customStartDate, setCustomStartDate] = useState(() => {
    const date = new Date()
    date.setMonth(date.getMonth() - 1)
    return date.toISOString().split('T')[0]
  })
  const [customEndDate, setCustomEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0]
  })

  // Calculate date range based on period
  const getDateRange = () => {
    const now = new Date()
    const end = now.getTime()
    let start: number

    switch (period) {
      case 'today':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
        break
      case 'week':
        start = now.getTime() - 7 * 24 * 60 * 60 * 1000
        break
      case 'month':
        start = now.getTime() - 30 * 24 * 60 * 60 * 1000
        break
      case 'year':
        start = now.getTime() - 365 * 24 * 60 * 60 * 1000
        break
      case 'all':
        start = 0
        break
      case 'custom':
        start = new Date(customStartDate).getTime()
        return { start, end: new Date(customEndDate).setHours(23, 59, 59, 999) }
      default:
        start = now.getTime() - 30 * 24 * 60 * 60 * 1000
    }

    return { start, end }
  }

  const dateRange = getDateRange()

  // Fetch stock stats
  const { data: statsData, isLoading: loadingStats } = useQuery({
    queryKey: ['stock-stats'],
    queryFn: async (): Promise<StockStats> => {
      const response = await apiClient.get(STOCK.STATS)
      const data = response.data?.data || response.data || {}

      // API returns: lowStock (number), lowStockItems (array)
      // We need the COUNT, not the array
      const lowStockCount = typeof data.lowStock === 'number' ? data.lowStock
        : typeof data.lowStockCount === 'number' ? data.lowStockCount
        : (Array.isArray(data.lowStockItems) ? data.lowStockItems.length : 0)

      const outOfStockCount = typeof data.outOfStock === 'number' ? data.outOfStock
        : typeof data.outOfStockCount === 'number' ? data.outOfStockCount
        : 0

      return {
        totalItems: data.totalIngredients || data.total_items || data.totalItems || data.total || 0,
        totalValue: data.totalValue || data.total_value || 0,
        lowStockItems: lowStockCount,
        outOfStockItems: outOfStockCount,
        ingredients: [], // Will be fetched separately
      }
    },
  })

  // Fetch all ingredients for inventory
  const { data: ingredients, isLoading: loadingIngredients } = useQuery({
    queryKey: ['stock-ingredients'],
    queryFn: async (): Promise<Ingredient[]> => {
      const response = await apiClient.get(STOCK.INGREDIENTS)
      const data = response.data?.data || response.data || []
      return (Array.isArray(data) ? data : []).map((i: any) => ({
        id: i.id,
        name: i.name,
        currentStock: i.current_stock ?? i.currentStock ?? 0,
        minimumStock: i.minimum_stock ?? i.minimumStock ?? i.min_stock_level ?? i.min_stock ?? 0,
        unit: i.unit,
        costPerUnit: i.cost_per_unit ?? i.costPerUnit ?? 0,
        supplier: i.supplier,
      }))
    },
  })

  // Fetch stock movements
  const { data: movements, isLoading: loadingMovements } = useQuery({
    queryKey: ['stock-movements', dateRange.start, dateRange.end],
    queryFn: async (): Promise<any[]> => {
      const response = await apiClient.get(STOCK.MOVEMENTS, {
        params: { from: dateRange.start, to: dateRange.end },
      })
      const data = response.data?.data || response.data || []
      // Normalize snake_case from API to camelCase
      return (Array.isArray(data) ? data : []).map((m: any) => ({
        id: m.id,
        type: m.type || m.movement_type,
        quantity: m.quantity,
        unitCost: m.unit_cost ?? m.unitCost ?? m.cost_per_unit ?? 0,
        createdBy: m.created_by || m.createdBy || m.user_name || m.userName || '-',
        createdAt: m.created_at || m.createdAt,
        ingredient: m.ingredient || { name: m.ingredient_name || m.ingredientName || '-' },
      }))
    },
  })

  // Fetch stock waste (pertes)
  const { data: lossesData, isLoading: loadingLosses } = useQuery({
    queryKey: ['stock-waste', dateRange.start, dateRange.end],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.WASTE, {
        params: { from: dateRange.start, to: dateRange.end },
      })
      const responseData = response.data?.data || response.data || []
      const stats = response.data?.stats || {}
      // Normalize snake_case from API to camelCase
      const items = (Array.isArray(responseData) ? responseData : []).map((l: any) => ({
        id: l.id,
        ingredientName: l.ingredient_name || l.ingredientName || '-',
        quantity: l.quantity || 0,
        unit: l.unit || '-',
        reason: l.reason || l.waste_reason || 'other',
        value: l.total_cost ?? l.value ?? l.total_value ?? 0,
        createdBy: l.created_by || l.createdBy || l.user_name || '-',
        createdAt: l.created_at || l.createdAt || l.waste_date,
      }))
      return {
        items,
        stats: {
          totalCount: stats.total_count || items.length,
          totalValueLost: stats.total_value_lost || items.reduce((sum: number, l: any) => sum + (l.value || 0), 0),
        }
      }
    },
  })
  const losses = lossesData?.items || []

  // Fetch stock purchases
  const { data: purchasesData, isLoading: loadingPurchases } = useQuery({
    queryKey: ['stock-purchases', dateRange.start, dateRange.end],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.PURCHASES, {
        params: { from: dateRange.start, to: dateRange.end },
      })
      const data = response.data?.data || response.data || []
      // Flatten purchases items for display (each purchase can have multiple items)
      const items: any[] = []
      let totalValue = 0
      for (const purchase of (Array.isArray(data) ? data : [])) {
        const purchaseItems = purchase.items || []
        const supplierName = purchase.supplier_name || purchase.supplier || '-'
        const createdBy = purchase.created_by || purchase.createdBy || '-'
        const createdAt = purchase.created_at || purchase.createdAt

        if (purchaseItems.length > 0) {
          // If purchase has items, show each item
          for (const item of purchaseItems) {
            const unitCost = item.unit_price ?? item.unit_cost ?? 0
            const quantity = item.quantity || 0
            const total = item.total_price ?? item.total_cost ?? (quantity * unitCost)
            items.push({
              id: item.id || `${purchase.id}-${item.ingredient_id}`,
              supplierName,
              ingredientName: item.ingredient_name || item.ingredientName || '-',
              quantity,
              unit: item.unit || '-',
              unitCost,
              totalCost: total,
              createdBy,
              createdAt,
            })
            totalValue += total
          }
        } else {
          // If purchase has no items array, treat it as single item
          const unitCost = purchase.unit_price ?? purchase.unit_cost ?? 0
          const quantity = purchase.quantity || 0
          const total = purchase.total_amount ?? purchase.total_cost ?? (quantity * unitCost)
          items.push({
            id: purchase.id,
            supplierName,
            ingredientName: purchase.ingredient_name || purchase.ingredientName || '-',
            quantity,
            unit: purchase.unit || '-',
            unitCost,
            totalCost: total,
            createdBy,
            createdAt,
          })
          totalValue += total
        }
      }
      return { items, totalValue }
    },
  })
  const purchases = purchasesData?.items || []

  // Fetch stock alerts
  const { data: alertsData, isLoading: loadingAlerts } = useQuery({
    queryKey: ['stock-alerts'],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.ALERTS)
      const data = response.data?.data || response.data || {}

      // API returns { lowStock: [...], outOfStock: [...], summary: {...} }
      const lowStockItems = Array.isArray(data.lowStock) ? data.lowStock : []
      const outOfStockItems = Array.isArray(data.outOfStock) ? data.outOfStock : []

      // If data is directly an array (fallback)
      const directItems = Array.isArray(data) ? data : []

      // Normalize all items
      const normalizeAlert = (a: any, defaultType: string) => ({
        id: a.id,
        type: a.alert_type === 'out' ? 'out_of_stock' : a.alert_type === 'low' ? 'low_stock' : (a.type || defaultType),
        ingredientName: a.name || a.ingredient_name || a.ingredientName || '-',
        currentStock: a.quantity ?? a.current_stock ?? a.currentStock ?? 0,
        minimumStock: a.min_quantity ?? a.minimum_stock ?? a.minimumStock ?? 0,
        unit: a.unit || '-',
        createdAt: a.created_at || a.createdAt || Date.now(),
      })

      const items = [
        ...lowStockItems.map((a: any) => normalizeAlert(a, 'low_stock')),
        ...outOfStockItems.map((a: any) => normalizeAlert(a, 'out_of_stock')),
        ...directItems.map((a: any) => normalizeAlert(a, 'low_stock')),
      ]

      return {
        items,
        summary: data.summary || {
          lowStockCount: lowStockItems.length,
          outOfStockCount: outOfStockItems.length,
          totalAlerts: items.length,
        }
      }
    },
  })
  const alerts = alertsData?.items || []

  const ingredientColumns: Column<Ingredient>[] = [
    {
      key: 'name',
      header: 'Ingrédient',
      sortable: true,
    },
    {
      key: 'currentStock',
      header: 'Stock actuel',
      sortable: true,
      render: (item) => (
        <span className="font-medium">
          {item.currentStock} {item.unit}
        </span>
      ),
    },
    {
      key: 'minimumStock',
      header: 'Seuil minimum',
      render: (item) => (
        <span className="text-slate-500">
          {item.minimumStock} {item.unit}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (item) => {
        const status = getStockStatus(item.currentStock, item.minimumStock)
        return <StatusBadge status={status} type="stock" />
      },
    },
    {
      key: 'costPerUnit',
      header: 'Coût unitaire',
      render: (item) => formatCurrency(item.costPerUnit, currency),
    },
    {
      key: 'value',
      header: 'Valeur',
      render: (item) => (
        <span className="font-medium">
          {formatCurrency(item.currentStock * item.costPerUnit, currency)}
        </span>
      ),
    },
    {
      key: 'supplier',
      header: 'Fournisseur',
      render: (item) => item.supplier?.name || '-',
    },
  ]

  const movementColumns: Column<StockMovement>[] = [
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (item) => formatDateTime(item.createdAt),
    },
    {
      key: 'ingredient',
      header: 'Ingrédient',
      render: (item) => item.ingredient?.name || '-',
    },
    {
      key: 'type',
      header: 'Type',
      render: (item) => {
        const variants: Record<string, 'success' | 'error' | 'warning' | 'info'> = {
          purchase: 'success',
          consumption: 'error',
          waste: 'warning',
          adjustment: 'info',
        }
        const labels: Record<string, string> = {
          purchase: 'Achat',
          consumption: 'Consommation',
          waste: 'Perte',
          adjustment: 'Ajustement',
        }
        return (
          <Badge variant={variants[item.type] || 'default'}>
            {labels[item.type] || item.type}
          </Badge>
        )
      },
    },
    {
      key: 'quantity',
      header: 'Quantité',
      render: (item) => (
        <span className={item.type === 'purchase' ? 'text-emerald-600' : 'text-red-600'}>
          {item.type === 'purchase' ? '+' : '-'}
          {item.quantity}
        </span>
      ),
    },
    {
      key: 'unitCost',
      header: 'Coût unitaire',
      render: (item) => item.unitCost ? formatCurrency(item.unitCost, currency) : '-',
    },
    {
      key: 'createdBy',
      header: 'Par',
      render: (item) => item.createdBy,
    },
  ]

  const lossColumns: Column<StockLoss>[] = [
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (item) => formatDateTime(item.createdAt),
    },
    {
      key: 'ingredientName',
      header: 'Ingrédient',
    },
    {
      key: 'quantity',
      header: 'Quantité',
      render: (item) => (
        <span className="text-red-600">
          -{item.quantity} {item.unit}
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Motif',
    },
    {
      key: 'value',
      header: 'Valeur perdue',
      render: (item) => (
        <span className="font-medium text-red-600">
          {formatCurrency(item.value, currency)}
        </span>
      ),
    },
    {
      key: 'createdBy',
      header: 'Par',
    },
  ]

  const purchaseColumns: Column<StockPurchase>[] = [
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (item) => formatDateTime(item.createdAt),
    },
    {
      key: 'supplierName',
      header: 'Fournisseur',
    },
    {
      key: 'ingredientName',
      header: 'Ingrédient',
    },
    {
      key: 'quantity',
      header: 'Quantité',
      render: (item) => (
        <span className="text-emerald-600">
          +{item.quantity} {item.unit}
        </span>
      ),
    },
    {
      key: 'unitCost',
      header: 'Coût unitaire',
      render: (item) => formatCurrency(item.unitCost, currency),
    },
    {
      key: 'totalCost',
      header: 'Total',
      render: (item) => (
        <span className="font-medium">
          {formatCurrency(item.totalCost, currency)}
        </span>
      ),
    },
    {
      key: 'createdBy',
      header: 'Par',
    },
  ]

  const alertColumns: Column<StockAlert>[] = [
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (item) => formatDateTime(item.createdAt),
    },
    {
      key: 'ingredientName',
      header: 'Ingrédient',
    },
    {
      key: 'type',
      header: 'Type',
      render: (item) => (
        <Badge variant={item.type === 'out_of_stock' ? 'error' : 'warning'}>
          {item.type === 'out_of_stock' ? 'Rupture' : 'Stock bas'}
        </Badge>
      ),
    },
    {
      key: 'currentStock',
      header: 'Stock actuel',
      render: (item) => (
        <span className={item.type === 'out_of_stock' ? 'text-red-600' : 'text-amber-600'}>
          {item.currentStock} {item.unit}
        </span>
      ),
    },
    {
      key: 'minimumStock',
      header: 'Seuil minimum',
      render: (item) => `${item.minimumStock} ${item.unit}`,
    },
  ]

  const totalLossValue = lossesData?.stats?.totalValueLost || losses?.reduce((sum: number, l: any) => sum + (l.value || 0), 0) || 0
  const totalPurchaseValue = purchasesData?.totalValue || purchases?.reduce((sum: number, p: any) => sum + (p.totalCost || 0), 0) || 0

  const tabs: Tab[] = [
    {
      id: 'overview',
      label: "Vue d'ensemble",
      icon: <Package className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total articles"
              value={statsData?.totalItems || 0}
              icon={Package}
              color="blue"
            />
            <StatCard
              title="Valeur du stock"
              value={statsData?.totalValue || 0}
              icon={DollarSign}
              isCurrency
              color="emerald"
            />
            <StatCard
              title="Stock faible"
              value={statsData?.lowStockItems || 0}
              icon={TrendingDown}
              color="amber"
            />
            <StatCard
              title="Rupture de stock"
              value={statsData?.outOfStockItems || 0}
              icon={AlertTriangle}
              color="red"
            />
          </div>

          {/* Low Stock Alerts */}
          {(statsData?.lowStockItems || 0) > 0 && (
            <Card className="border-amber-200 bg-amber-50">
              <CardContent className="flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <p className="text-sm text-amber-800">
                  <strong>{statsData?.lowStockItems}</strong> article(s) nécessitent un réapprovisionnement
                </p>
              </CardContent>
            </Card>
          )}

          {/* Stock Table */}
          <Card padding="none">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">Inventaire complet</h3>
            </div>
            <DataTable<Ingredient>
              columns={ingredientColumns}
              data={ingredients || []}
              keyExtractor={(item) => item.id}
              isLoading={loadingStats || loadingIngredients}
              emptyTitle="Aucun article"
              emptyDescription="Aucun article dans l'inventaire"
            />
          </Card>
        </div>
      ),
    },
    {
      id: 'movements',
      label: 'Mouvements',
      icon: <ArrowDownCircle className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          {/* Period Filter */}
          <Card>
            <CardContent>
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex flex-wrap gap-2">
                  {periodOptions.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setPeriod(option.value as PeriodFilter)}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                        period === option.value
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {period === 'custom' && (
                  <div className="flex gap-3">
                    <Input
                      type="date"
                      label="Du"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      leftIcon={<Calendar className="h-4 w-4" />}
                      className="w-40"
                    />
                    <Input
                      type="date"
                      label="Au"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      leftIcon={<Calendar className="h-4 w-4" />}
                      className="w-40"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StatCard
              title="Entrées"
              value={movements?.filter((m) => m.type === 'purchase').length || 0}
              icon={ArrowUpCircle}
              color="emerald"
            />
            <StatCard
              title="Sorties"
              value={movements?.filter((m) => m.type !== 'purchase').length || 0}
              icon={ArrowDownCircle}
              color="red"
            />
          </div>

          {/* Movements Table */}
          <Card padding="none">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">Historique des mouvements</h3>
            </div>
            <DataTable<StockMovement>
              columns={movementColumns}
              data={movements || []}
              keyExtractor={(item) => item.id}
              isLoading={loadingMovements}
              emptyTitle="Aucun mouvement"
              emptyDescription="Aucun mouvement de stock enregistré"
            />
          </Card>
        </div>
      ),
    },
    {
      id: 'losses',
      label: 'Pertes',
      icon: <Trash2 className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          {/* Period Filter */}
          <Card>
            <CardContent>
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex flex-wrap gap-2">
                  {periodOptions.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setPeriod(option.value as PeriodFilter)}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                        period === option.value
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {period === 'custom' && (
                  <div className="flex gap-3">
                    <Input
                      type="date"
                      label="Du"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      leftIcon={<Calendar className="h-4 w-4" />}
                      className="w-40"
                    />
                    <Input
                      type="date"
                      label="Au"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      leftIcon={<Calendar className="h-4 w-4" />}
                      className="w-40"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StatCard
              title="Total pertes"
              value={losses?.length || 0}
              icon={Trash2}
              color="red"
            />
            <StatCard
              title="Valeur perdue"
              value={totalLossValue}
              icon={DollarSign}
              isCurrency
              color="red"
            />
          </div>

          {/* Losses Table */}
          <Card padding="none">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">Déclarations de pertes</h3>
            </div>
            <DataTable<StockLoss>
              columns={lossColumns}
              data={losses || []}
              keyExtractor={(item) => item.id}
              isLoading={loadingLosses}
              emptyTitle="Aucune perte"
              emptyDescription="Aucune perte déclarée"
            />
          </Card>
        </div>
      ),
    },
    {
      id: 'purchases',
      label: 'Achats',
      icon: <ShoppingBag className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          {/* Period Filter */}
          <Card>
            <CardContent>
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex flex-wrap gap-2">
                  {periodOptions.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setPeriod(option.value as PeriodFilter)}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                        period === option.value
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {period === 'custom' && (
                  <div className="flex gap-3">
                    <Input
                      type="date"
                      label="Du"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      leftIcon={<Calendar className="h-4 w-4" />}
                      className="w-40"
                    />
                    <Input
                      type="date"
                      label="Au"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      leftIcon={<Calendar className="h-4 w-4" />}
                      className="w-40"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StatCard
              title="Total achats"
              value={purchases?.length || 0}
              icon={ShoppingBag}
              color="emerald"
            />
            <StatCard
              title="Valeur achats"
              value={totalPurchaseValue}
              icon={DollarSign}
              isCurrency
              color="emerald"
            />
          </div>

          {/* Purchases Table */}
          <Card padding="none">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">Historique des achats</h3>
            </div>
            <DataTable<StockPurchase>
              columns={purchaseColumns}
              data={purchases || []}
              keyExtractor={(item) => item.id}
              isLoading={loadingPurchases}
              emptyTitle="Aucun achat"
              emptyDescription="Aucun achat enregistré"
            />
          </Card>
        </div>
      ),
    },
    {
      id: 'alerts',
      label: 'Alertes',
      icon: <Bell className="h-4 w-4" />,
      content: (
        <div className="space-y-6">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StatCard
              title="Stock bas"
              value={alerts?.filter((a) => a.type === 'low_stock').length || 0}
              icon={TrendingDown}
              color="amber"
            />
            <StatCard
              title="Ruptures"
              value={alerts?.filter((a) => a.type === 'out_of_stock').length || 0}
              icon={AlertTriangle}
              color="red"
            />
          </div>

          {/* Alerts List */}
          <Card padding="none">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">Alertes actives</h3>
            </div>
            <DataTable<StockAlert>
              columns={alertColumns}
              data={alerts || []}
              keyExtractor={(item) => item.id}
              isLoading={loadingAlerts}
              emptyTitle="Aucune alerte"
              emptyDescription="Tous les stocks sont à niveau"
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
        title="Statistiques du stock"
        description="Vue complète de votre inventaire"
      />

      {/* Tabs */}
      <Tabs tabs={tabs} />
    </motion.div>
  )
}

export default StockStats
