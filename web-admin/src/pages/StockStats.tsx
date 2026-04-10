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

export function StockStats() {
  const { currency } = useUIStore()
  const [startDate, setStartDate] = useState(() => {
    const date = new Date()
    date.setMonth(date.getMonth() - 1)
    return date.toISOString().split('T')[0]
  })
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0]
  })

  // Fetch stock stats
  const { data: statsData, isLoading: loadingStats } = useQuery<StockStats>({
    queryKey: ['stock-stats'],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.STATS)
      return response.data
    },
  })

  // Fetch stock movements
  const { data: movements, isLoading: loadingMovements } = useQuery<StockMovement[]>({
    queryKey: ['stock-movements', startDate, endDate],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.MOVEMENTS, {
        params: { start: new Date(startDate).getTime(), end: new Date(endDate).getTime() },
      })
      return response.data?.data || response.data || []
    },
  })

  // Fetch stock waste (pertes)
  const { data: losses, isLoading: loadingLosses } = useQuery<StockLoss[]>({
    queryKey: ['stock-waste', startDate, endDate],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.WASTE, {
        params: { start: new Date(startDate).getTime(), end: new Date(endDate).getTime() },
      })
      return response.data?.data || response.data || []
    },
  })

  // Fetch stock purchases
  const { data: purchases, isLoading: loadingPurchases } = useQuery<StockPurchase[]>({
    queryKey: ['stock-purchases', startDate, endDate],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.PURCHASES, {
        params: { start: new Date(startDate).getTime(), end: new Date(endDate).getTime() },
      })
      return response.data?.data || response.data || []
    },
  })

  // Fetch stock alerts
  const { data: alerts, isLoading: loadingAlerts } = useQuery<StockAlert[]>({
    queryKey: ['stock-alerts'],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.ALERTS)
      return response.data?.data || response.data || []
    },
  })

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

  const totalLossValue = losses?.reduce((sum, l) => sum + (l.value || 0), 0) || 0
  const totalPurchaseValue = purchases?.reduce((sum, p) => sum + (p.totalCost || 0), 0) || 0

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
              data={statsData?.ingredients || []}
              keyExtractor={(item) => item.id}
              isLoading={loadingStats}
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
          {/* Date Filter */}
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
          {/* Date Filter */}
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
          {/* Date Filter */}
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
