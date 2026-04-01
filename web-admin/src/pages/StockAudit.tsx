/**
 * Stock Audit Page
 * View stock movement history
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Package, Search, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable, type Column } from '@/components/common/DataTable'
import { Pagination } from '@/components/common/Pagination'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { STOCK } from '@/api/endpoints'
import type { StockMovement } from '@/types'

const typeOptions = [
  { value: '', label: 'Tous les types' },
  { value: 'purchase', label: 'Achat' },
  { value: 'consumption', label: 'Consommation' },
  { value: 'waste', label: 'Perte' },
  { value: 'adjustment', label: 'Ajustement' },
]

const typeVariants: Record<string, 'success' | 'error' | 'warning' | 'info'> = {
  purchase: 'success',
  consumption: 'info',
  waste: 'error',
  adjustment: 'warning',
}

const typeLabels: Record<string, string> = {
  purchase: 'Achat',
  consumption: 'Consommation',
  waste: 'Perte',
  adjustment: 'Ajustement',
}

const typeIcons: Record<string, typeof TrendingUp> = {
  purchase: TrendingUp,
  consumption: TrendingDown,
  waste: AlertTriangle,
  adjustment: Package,
}

export function StockAudit() {
  const { currency } = useUIStore()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const pageSize = 20

  const { data, isLoading } = useQuery({
    queryKey: ['stock-audit', page, search, typeFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      })
      if (search) params.append('search', search)
      if (typeFilter) params.append('type', typeFilter)

      const response = await apiClient.get(`${STOCK.AUDIT}?${params}`)
      return response.data
    },
  })

  const columns: Column<StockMovement>[] = [
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (movement) => formatDateTime(movement.createdAt),
    },
    {
      key: 'type',
      header: 'Type',
      render: (movement) => {
        const Icon = typeIcons[movement.type] || Package
        return (
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-slate-500" />
            <Badge variant={typeVariants[movement.type] || 'default'}>
              {typeLabels[movement.type] || movement.type}
            </Badge>
          </div>
        )
      },
    },
    {
      key: 'ingredient',
      header: 'Article',
      render: (movement) => movement.ingredient?.name || '-',
    },
    {
      key: 'quantity',
      header: 'Quantité',
      render: (movement) => (
        <span
          className={
            movement.type === 'purchase' || movement.type === 'adjustment'
              ? 'text-emerald-600 font-medium'
              : 'text-red-600 font-medium'
          }
        >
          {movement.type === 'purchase' || movement.type === 'adjustment' ? '+' : '-'}
          {Math.abs(movement.quantity)} {movement.ingredient?.unit || ''}
        </span>
      ),
    },
    {
      key: 'unitCost',
      header: 'Coût unitaire',
      render: (movement) =>
        movement.unitCost ? formatCurrency(movement.unitCost, currency) : '-',
    },
    {
      key: 'total',
      header: 'Total',
      render: (movement) =>
        movement.unitCost
          ? formatCurrency(movement.quantity * movement.unitCost, currency)
          : '-',
    },
    {
      key: 'notes',
      header: 'Notes',
      render: (movement) => (
        <span className="text-sm text-slate-500 truncate max-w-xs">
          {movement.notes || '-'}
        </span>
      ),
    },
    {
      key: 'createdBy',
      header: 'Par',
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Audit du stock"
        description="Historique des mouvements de stock"
      />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Rechercher un article..."
          leftIcon={<Search className="h-4 w-4" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <Select
          options={typeOptions}
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="w-full sm:w-48"
        />
      </div>

      {/* Table */}
      <DataTable<StockMovement>
        columns={columns}
        data={data?.data || []}
        keyExtractor={(movement) => movement.id}
        isLoading={isLoading}
        emptyTitle="Aucun mouvement"
        emptyDescription="Aucun mouvement de stock enregistré"
      />

      {/* Pagination */}
      {data && (
        <Pagination
          currentPage={page}
          totalPages={data.totalPages}
          totalItems={data.total}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      )}
    </motion.div>
  )
}

export default StockAudit
