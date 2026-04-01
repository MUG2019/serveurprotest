/**
 * Sales History Page
 * View and filter order history
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Search, Eye, Download } from 'lucide-react'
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
import { ORDERS } from '@/api/endpoints'
import type { Order } from '@/types'

const statusOptions = [
  { value: '', label: 'Tous les statuts' },
  { value: 'new', label: 'Nouveau' },
  { value: 'preparing', label: 'En préparation' },
  { value: 'ready', label: 'Prêt' },
  { value: 'served', label: 'Servi' },
  { value: 'cancelled', label: 'Annulé' },
]

export function Sales() {
  const { currency } = useUIStore()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const pageSize = 20

  const { data, isLoading } = useQuery({
    queryKey: ['orders', page, search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      })
      if (search) params.append('search', search)
      if (statusFilter) params.append('status', statusFilter)

      const response = await apiClient.get(`${ORDERS.HISTORY}?${params}`)
      return response.data
    },
  })

  const columns: Column<Order>[] = [
    {
      key: 'id',
      header: 'ID',
      width: '120px',
      render: (order) => (
        <span className="font-mono text-sm">{order.id.slice(0, 8)}</span>
      ),
    },
    {
      key: 'tableName',
      header: 'Table',
      render: (order) => order.tableName || '-',
    },
    {
      key: 'orderType',
      header: 'Type',
      render: (order) => (
        <span className="capitalize">{order.orderType.replace('_', ' ')}</span>
      ),
    },
    {
      key: 'items',
      header: 'Articles',
      render: (order) => `${order.items.length} article(s)`,
    },
    {
      key: 'total',
      header: 'Total',
      render: (order) => (
        <span className="font-medium">{formatCurrency(order.total, currency)}</span>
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
      render: (order) => formatDateTime(order.createdAt),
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
        description="Consultez toutes les commandes"
        actions={
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />}>
            Exporter
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Rechercher..."
          leftIcon={<Search className="h-4 w-4" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <Select
          options={statusOptions}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full sm:w-48"
        />
      </div>

      {/* Table */}
      <DataTable<Order>
        columns={columns}
        data={data?.data || []}
        keyExtractor={(order) => order.id}
        isLoading={isLoading}
        emptyTitle="Aucune commande"
        emptyDescription="Aucune commande ne correspond à vos critères"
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
      {data && (
        <Pagination
          currentPage={page}
          totalPages={data.totalPages}
          totalItems={data.total}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      )}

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
                <p className="font-medium capitalize">
                  {selectedOrder.orderType.replace('_', ' ')}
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
                {selectedOrder.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between py-2 border-b border-slate-100"
                  >
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-sm text-slate-500">x{item.quantity}</p>
                    </div>
                    <p className="font-medium">
                      {formatCurrency(item.price * item.quantity, currency)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Sous-total</span>
                <span>{formatCurrency(selectedOrder.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Taxes</span>
                <span>{formatCurrency(selectedOrder.tax, currency)}</span>
              </div>
              <div className="flex justify-between font-bold text-lg">
                <span>Total</span>
                <span>{formatCurrency(selectedOrder.total, currency)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </motion.div>
  )
}

export default Sales
