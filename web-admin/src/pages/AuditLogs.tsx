/**
 * Audit Logs Page
 * View system audit logs
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Search } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable, type Column } from '@/components/common/DataTable'
import { Pagination } from '@/components/common/Pagination'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { formatDateTime } from '@/lib/utils'
import apiClient from '@/api/client'
import { AUDIT_LOGS } from '@/api/endpoints'
import type { AuditLog } from '@/types'

const actionOptions = [
  { value: '', label: 'Toutes les actions' },
  { value: 'create', label: 'Création' },
  { value: 'update', label: 'Modification' },
  { value: 'delete', label: 'Suppression' },
  { value: 'login', label: 'Connexion' },
  { value: 'logout', label: 'Déconnexion' },
]

const entityOptions = [
  { value: '', label: 'Toutes les entités' },
  { value: 'order', label: 'Commandes' },
  { value: 'menu_item', label: 'Articles menu' },
  { value: 'user', label: 'Utilisateurs' },
  { value: 'table', label: 'Tables' },
  { value: 'expense', label: 'Dépenses' },
  { value: 'cash', label: 'Caisse' },
]

const actionVariants: Record<string, 'success' | 'info' | 'error' | 'warning'> = {
  create: 'success',
  update: 'info',
  delete: 'error',
  login: 'success',
  logout: 'warning',
}

export function AuditLogs() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [entityFilter, setEntityFilter] = useState('')
  const pageSize = 20

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', page, search, actionFilter, entityFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      })
      if (search) params.append('search', search)
      if (actionFilter) params.append('action', actionFilter)
      if (entityFilter) params.append('entity', entityFilter)

      const response = await apiClient.get(`${AUDIT_LOGS.LIST}?${params}`)
      const result = response.data || {}

      // Normalize snake_case from API to camelCase
      const logs = (result.data || result.logs || result || [])
      const normalizedLogs = (Array.isArray(logs) ? logs : []).map((log: any) => ({
        id: log.id,
        action: log.action,
        entity: log.entity || log.entity_type,
        entityId: log.entity_id || log.entityId,
        userId: log.user_id || log.userId,
        user: log.user || { name: log.user_name || log.userName || '-' },
        ipAddress: log.ip_address || log.ipAddress,
        createdAt: log.created_at || log.createdAt,
        details: log.details,
      }))

      return {
        data: normalizedLogs,
        total: result.total || result.count || normalizedLogs.length,
        totalPages: result.totalPages || result.total_pages || Math.ceil((result.total || normalizedLogs.length) / pageSize),
      }
    },
  })

  const columns: Column<AuditLog>[] = [
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (log) => formatDateTime(log.createdAt),
    },
    {
      key: 'action',
      header: 'Action',
      render: (log) => (
        <Badge variant={actionVariants[log.action] || 'default'}>
          {log.action}
        </Badge>
      ),
    },
    {
      key: 'entity',
      header: 'Entité',
      render: (log) => (
        <span className="capitalize">{log.entity.replace('_', ' ')}</span>
      ),
    },
    {
      key: 'entityId',
      header: 'ID',
      render: (log) => (
        <span className="font-mono text-xs">{log.entityId}</span>
      ),
    },
    {
      key: 'user',
      header: 'Utilisateur',
      render: (log) => log.user?.name || '-',
    },
    {
      key: 'ipAddress',
      header: 'IP',
      render: (log) => (
        <span className="font-mono text-xs text-slate-500">
          {log.ipAddress || '-'}
        </span>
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
        title="Journaux d'audit"
        description="Consultez l'historique des actions"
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
          options={actionOptions}
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="w-full sm:w-40"
        />
        <Select
          options={entityOptions}
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="w-full sm:w-40"
        />
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={data?.data || []}
        keyExtractor={(log) => log.id}
        isLoading={isLoading}
        emptyTitle="Aucun log"
        emptyDescription="Aucune activité enregistrée"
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

export default AuditLogs
