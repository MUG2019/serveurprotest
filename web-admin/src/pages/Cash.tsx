/**
 * Cash Management Page
 * Manage cash register operations
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  Minus,
  History,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { DataTable, type Column } from '@/components/common/DataTable'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { CASH } from '@/api/endpoints'
import type { CashMovement } from '@/types'

const movementSchema = z.object({
  amount: z.number().positive('Le montant doit être positif'),
  description: z.string().optional(),
})

type MovementForm = z.infer<typeof movementSchema>

export function Cash() {
  const { currency } = useUIStore()
  const queryClient = useQueryClient()
  const [movementType, setMovementType] = useState<'deposit' | 'withdrawal' | null>(null)

  // Fetch balance
  const { data: balance } = useQuery({
    queryKey: ['cash-balance'],
    queryFn: async () => {
      const response = await apiClient.get(CASH.BALANCE)
      return response.data
    },
  })

  // Fetch movements
  const { data: movements, isLoading } = useQuery<CashMovement[]>({
    queryKey: ['cash-movements'],
    queryFn: async () => {
      const response = await apiClient.get(CASH.MOVEMENTS)
      return response.data
    },
  })

  // Form
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<MovementForm>({
    resolver: zodResolver(movementSchema),
  })

  // Create movement mutation
  const movementMutation = useMutation({
    mutationFn: async (data: MovementForm) => {
      const endpoint = movementType === 'deposit' ? CASH.DEPOSIT : CASH.WITHDRAWAL
      return apiClient.post(endpoint, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-balance'] })
      queryClient.invalidateQueries({ queryKey: ['cash-movements'] })
      closeForm()
    },
  })

  const openForm = (type: 'deposit' | 'withdrawal') => {
    setMovementType(type)
    reset()
  }

  const closeForm = () => {
    setMovementType(null)
    reset()
  }

  const onSubmit = (data: MovementForm) => {
    movementMutation.mutate(data)
  }

  const columns: Column<CashMovement>[] = [
    {
      key: 'type',
      header: 'Type',
      render: (movement) => {
        const variants: Record<string, 'success' | 'error' | 'info' | 'default'> = {
          deposit: 'success',
          withdrawal: 'error',
          sale: 'info',
          adjustment: 'default',
        }
        const labels: Record<string, string> = {
          deposit: 'Dépôt',
          withdrawal: 'Retrait',
          sale: 'Vente',
          adjustment: 'Ajustement',
        }
        return (
          <Badge variant={variants[movement.type] || 'default'}>
            {labels[movement.type] || movement.type}
          </Badge>
        )
      },
    },
    {
      key: 'amount',
      header: 'Montant',
      render: (movement) => (
        <span
          className={
            movement.type === 'deposit' || movement.type === 'sale'
              ? 'text-emerald-600 font-medium'
              : 'text-red-600 font-medium'
          }
        >
          {movement.type === 'deposit' || movement.type === 'sale' ? '+' : '-'}
          {formatCurrency(Math.abs(movement.amount), currency)}
        </span>
      ),
    },
    {
      key: 'description',
      header: 'Description',
      render: (movement) => movement.description || '-',
    },
    {
      key: 'createdBy',
      header: 'Par',
      render: (movement) => movement.createdBy,
    },
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (movement) => formatDateTime(movement.createdAt),
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Gestion de la caisse"
        description="Suivez et gérez les opérations de caisse"
      />

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Solde actuel"
          value={balance?.currentBalance || 0}
          icon={Wallet}
          isCurrency
          color="emerald"
        />
        <StatCard
          title="Entrées du jour"
          value={balance?.todayDeposits || 0}
          icon={TrendingUp}
          isCurrency
          color="blue"
        />
        <StatCard
          title="Sorties du jour"
          value={balance?.todayWithdrawals || 0}
          icon={TrendingDown}
          isCurrency
          color="amber"
        />
      </div>

      {/* Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Opérations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => openForm('deposit')}
            >
              Dépôt
            </Button>
            <Button
              variant="outline"
              leftIcon={<Minus className="h-4 w-4" />}
              onClick={() => openForm('withdrawal')}
            >
              Retrait
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Movements History */}
      <Card padding="none">
        <div className="p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-slate-500" />
            <h3 className="font-semibold text-slate-900">Historique des mouvements</h3>
          </div>
        </div>
        <DataTable
          columns={columns}
          data={movements || []}
          keyExtractor={(m) => m.id}
          isLoading={isLoading}
          emptyTitle="Aucun mouvement"
          emptyDescription="Aucun mouvement de caisse enregistré"
        />
      </Card>

      {/* Movement Form Modal */}
      <Modal
        isOpen={!!movementType}
        onClose={closeForm}
        title={movementType === 'deposit' ? 'Dépôt en caisse' : 'Retrait de caisse'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Montant"
            type="number"
            placeholder="0"
            error={errors.amount?.message}
            {...register('amount', { valueAsNumber: true })}
          />
          <Input
            label="Description (optionnel)"
            placeholder="Motif du mouvement"
            {...register('description')}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeForm}>
              Annuler
            </Button>
            <Button
              type="submit"
              variant={movementType === 'deposit' ? 'primary' : 'danger'}
              isLoading={movementMutation.isPending}
            >
              {movementType === 'deposit' ? 'Déposer' : 'Retirer'}
            </Button>
          </div>
        </form>
      </Modal>
    </motion.div>
  )
}

export default Cash
