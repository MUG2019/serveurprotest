/**
 * PageHeader Component
 * Consistent page header with title, description, and actions
 */

import { type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'

export interface PageHeaderProps {
  title: string
  description?: string
  backLink?: string
  actions?: ReactNode
  children?: ReactNode
}

export function PageHeader({
  title,
  description,
  backLink,
  actions,
  children,
}: PageHeaderProps) {
  const navigate = useNavigate()

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {backLink && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(backLink)}
              className="mt-0.5"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
            {description && (
              <p className="mt-1 text-sm text-slate-500">{description}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </motion.div>
  )
}

export default PageHeader
