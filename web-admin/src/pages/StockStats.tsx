/**
 * Stock Stats Page
 * View stock statistics (read-only)
 */

import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Package, AlertTriangle, TrendingDown, DollarSign } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { DataTable, type Column } from '@/components/common/DataTable'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card, CardContent } from '@/components/ui/Card'
import { formatCurrency } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { STOCK } from '@/api/endpoints'
import type { Ingredient } from '@/types'

interface StockStats {
  totalItems: number
  totalValue: number
  lowStockItems: number
  outOfStockItems: number
  ingredients: Ingredient[]
}

function getStockStatus(current: number, minimum: number): 'ok' | 'low' | 'out' {
  if (current <= 0) return 'out'
  if (current <= minimum) return 'low'
  return 'ok'
}

export function StockStats() {
  const { currency } = useUIStore()

  const { data, isLoading } = useQuery<StockStats>({
    queryKey: ['stock-stats'],
    queryFn: async () => {
      const response = await apiClient.get(STOCK.STATS)
      return response.data
    },
  })

  const columns: Column<Ingredient>[] = [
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

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Statistiques du stock"
        description="Vue d'ensemble du stock (lecture seule)"
      />

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total articles"
          value={data?.totalItems || 0}
          icon={Package}
          color="blue"
        />
        <StatCard
          title="Valeur du stock"
          value={data?.totalValue || 0}
          icon={DollarSign}
          isCurrency
          color="emerald"
        />
        <StatCard
          title="Stock faible"
          value={data?.lowStockItems || 0}
          icon={TrendingDown}
          color="amber"
        />
        <StatCard
          title="Rupture de stock"
          value={data?.outOfStockItems || 0}
          icon={AlertTriangle}
          color="red"
        />
      </div>

      {/* Low Stock Alerts */}
      {(data?.lowStockItems || 0) > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <p className="text-sm text-amber-800">
              <strong>{data?.lowStockItems}</strong> article(s) nécessitent un réapprovisionnement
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
          columns={columns}
          data={data?.ingredients || []}
          keyExtractor={(item) => item.id}
          isLoading={isLoading}
          emptyTitle="Aucun article"
          emptyDescription="Aucun article dans l'inventaire"
        />
      </Card>
    </motion.div>
  )
}

export default StockStats
