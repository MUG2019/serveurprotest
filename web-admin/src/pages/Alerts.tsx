/**
 * Alerts Page
 * View and manage system alerts
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Bell, CheckCircle, AlertTriangle, Info, Package, Clock } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDateTime } from '@/lib/utils'
import apiClient from '@/api/client'
import { ALERTS } from '@/api/endpoints'
import type { Alert } from '@/types'

const alertIcons = {
  stock_low: Package,
  order_delayed: Clock,
  system: AlertTriangle,
  info: Info,
}

const alertVariants = {
  stock_low: 'warning',
  order_delayed: 'error',
  system: 'error',
  info: 'info',
} as const

export function Alerts() {
  const queryClient = useQueryClient()

  const { data: alerts, isLoading } = useQuery<Alert[]>({
    queryKey: ['alerts'],
    queryFn: async () => {
      // Pass status=all to get all alerts (backend defaults to unread only)
      const response = await apiClient.get(ALERTS.LIST, {
        params: { status: 'all', limit: 100 }
      })
      // API returns { success: true, data: alerts[], stats: {...} }
      const data = response.data?.data || response.data || []
      // Normalize snake_case from API to camelCase
      return (Array.isArray(data) ? data : []).map((a: any) => ({
        id: a.id,
        type: a.type || a.alert_type || 'info',
        title: a.title || 'Alerte',
        message: a.message || '',
        read: a.read === 1 || a.read === true || a.is_read === 1 || a.is_read === true,
        createdAt: a.created_at || a.createdAt,
      }))
    },
  })

  const markReadMutation = useMutation({
    mutationFn: async (id: number) => {
      // Backend uses PUT for marking individual alerts as read
      return apiClient.put(ALERTS.MARK_READ(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] })
    },
  })

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      return apiClient.post(ALERTS.MARK_ALL_READ)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] })
    },
  })

  const unreadCount = alerts?.filter((a) => !a.read).length || 0

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Alertes"
        description={`${unreadCount} alerte(s) non lue(s)`}
        actions={
          unreadCount > 0 && (
            <Button
              variant="outline"
              leftIcon={<CheckCircle className="h-4 w-4" />}
              onClick={() => markAllReadMutation.mutate()}
              isLoading={markAllReadMutation.isPending}
            >
              Tout marquer comme lu
            </Button>
          )
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : alerts?.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-8 w-8 text-slate-400" />}
          title="Aucune alerte"
          description="Vous n'avez aucune alerte pour le moment"
        />
      ) : (
        <div className="space-y-3">
          {alerts?.map((alert, index) => {
            const Icon = alertIcons[alert.type] || Info
            return (
              <motion.div
                key={alert.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card
                  className={`flex items-start gap-4 ${
                    !alert.read ? 'bg-blue-50/50 border-blue-200' : ''
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg ${
                      alertVariants[alert.type] === 'warning'
                        ? 'bg-amber-100 text-amber-600'
                        : alertVariants[alert.type] === 'error'
                        ? 'bg-red-100 text-red-600'
                        : 'bg-blue-100 text-blue-600'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-semibold text-slate-900">{alert.title}</h4>
                      {!alert.read && (
                        <Badge variant="info" size="sm">
                          Nouveau
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 mb-2">{alert.message}</p>
                    <p className="text-xs text-slate-400">
                      {formatDateTime(alert.createdAt)}
                    </p>
                  </div>
                  {!alert.read && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markReadMutation.mutate(alert.id)}
                      isLoading={markReadMutation.isPending}
                    >
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                  )}
                </Card>
              </motion.div>
            )
          })}
        </div>
      )}
    </motion.div>
  )
}

export default Alerts
