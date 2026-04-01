/**
 * StatusBadge Component
 * Semantic status indicator for orders, tables, etc.
 */

import { cn } from '@/lib/utils'
import type { OrderStatus, TableStatus } from '@/types'

type StatusType = OrderStatus | TableStatus | string

interface StatusConfig {
  label: string
  className: string
}

const orderStatusConfig: Record<OrderStatus, StatusConfig> = {
  new: { label: 'Nouveau', className: 'bg-red-50 text-red-700 border-red-200' },
  preparing: { label: 'En préparation', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  ready: { label: 'Prêt', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  served: { label: 'Servi', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  cancelled: { label: 'Annulé', className: 'bg-red-50 text-red-600 border-red-200' },
}

const tableStatusConfig: Record<TableStatus, StatusConfig> = {
  free: { label: 'Libre', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  occupied: { label: 'Occupée', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  reserved: { label: 'Réservée', className: 'bg-blue-50 text-blue-700 border-blue-200' },
}

const stockStatusConfig: Record<string, StatusConfig> = {
  ok: { label: 'OK', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  low: { label: 'Faible', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  out: { label: 'Épuisé', className: 'bg-red-50 text-red-700 border-red-200' },
}

const genericStatusConfig: Record<string, StatusConfig> = {
  active: { label: 'Actif', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  inactive: { label: 'Inactif', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  pending: { label: 'En attente', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  completed: { label: 'Terminé', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  failed: { label: 'Échoué', className: 'bg-red-50 text-red-700 border-red-200' },
  online: { label: 'En ligne', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  offline: { label: 'Hors ligne', className: 'bg-slate-100 text-slate-600 border-slate-200' },
}

export interface StatusBadgeProps {
  status: StatusType
  type?: 'order' | 'table' | 'stock' | 'generic'
  size?: 'sm' | 'md'
  className?: string
  showDot?: boolean
}

export function StatusBadge({
  status,
  type = 'generic',
  size = 'sm',
  className,
  showDot = false,
}: StatusBadgeProps) {
  let config: StatusConfig | undefined

  switch (type) {
    case 'order':
      config = orderStatusConfig[status as OrderStatus]
      break
    case 'table':
      config = tableStatusConfig[status as TableStatus]
      break
    case 'stock':
      config = stockStatusConfig[status]
      break
    default:
      config = genericStatusConfig[status]
  }

  if (!config) {
    config = { label: status, className: 'bg-slate-100 text-slate-600 border-slate-200' }
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium rounded-full border',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
        config.className,
        className
      )}
    >
      {showDot && (
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
      )}
      {config.label}
    </span>
  )
}

export default StatusBadge
