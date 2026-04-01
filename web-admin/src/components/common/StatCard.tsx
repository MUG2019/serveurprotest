/**
 * StatCard Component
 * Dashboard stat card with count-up animation
 */

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, type LucideIcon } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'

export interface StatCardProps {
  title: string
  value: number
  previousValue?: number
  icon: LucideIcon
  isCurrency?: boolean
  trend?: 'up' | 'down' | 'neutral'
  trendValue?: number
  color?: 'emerald' | 'blue' | 'amber' | 'red' | 'slate'
}

const colorClasses = {
  emerald: 'bg-emerald-50 text-emerald-600',
  blue: 'bg-blue-50 text-blue-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-red-50 text-red-600',
  slate: 'bg-slate-100 text-slate-600',
}

export function StatCard({
  title,
  value,
  previousValue,
  icon: Icon,
  isCurrency = false,
  trend,
  trendValue,
  color = 'emerald',
}: StatCardProps) {
  const { currency } = useUIStore()
  const [displayValue, setDisplayValue] = useState(0)

  // Count-up animation
  useEffect(() => {
    const duration = 1000
    const steps = 30
    const increment = value / steps
    let current = 0
    let step = 0

    const timer = setInterval(() => {
      step++
      current = Math.min(increment * step, value)
      setDisplayValue(current)

      if (step >= steps) {
        clearInterval(timer)
        setDisplayValue(value)
      }
    }, duration / steps)

    return () => clearInterval(timer)
  }, [value])

  // Calculate trend if previousValue provided
  const calculatedTrend = previousValue !== undefined && previousValue > 0
    ? ((value - previousValue) / previousValue) * 100
    : trendValue

  const trendDirection = trend || (calculatedTrend !== undefined
    ? calculatedTrend > 0 ? 'up' : calculatedTrend < 0 ? 'down' : 'neutral'
    : undefined)

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.3 }}
      className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-slate-500 mb-1">{title}</p>
          <p className="text-2xl font-bold text-slate-900">
            {isCurrency
              ? formatCurrency(displayValue, currency)
              : displayValue.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}
          </p>
          {trendDirection && calculatedTrend !== undefined && (
            <div className="flex items-center gap-1 mt-2">
              {trendDirection === 'up' ? (
                <TrendingUp className="h-4 w-4 text-emerald-500" />
              ) : trendDirection === 'down' ? (
                <TrendingDown className="h-4 w-4 text-red-500" />
              ) : null}
              <span
                className={cn(
                  'text-sm font-medium',
                  trendDirection === 'up' && 'text-emerald-600',
                  trendDirection === 'down' && 'text-red-600',
                  trendDirection === 'neutral' && 'text-slate-500'
                )}
              >
                {Math.abs(calculatedTrend).toFixed(1)}%
              </span>
              <span className="text-xs text-slate-400">vs hier</span>
            </div>
          )}
        </div>
        <div className={cn('p-3 rounded-xl', colorClasses[color])}>
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </motion.div>
  )
}

export default StatCard
