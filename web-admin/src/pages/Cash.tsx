/**
 * Cash Management Page
 * Manage cash register operations with stock transfer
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
  Package,
  ArrowRight,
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

const transferSchema = z.object({
  amount: z.number().positive('Le montant doit être positif'),
  reason: z.string().min(1, 'Le motif est requis'),
})

type MovementForm = z.infer<typeof movementSchema>
type TransferForm = z.infer<typeof transferSchema>

export function Cash() {
  const { currency } = useUIStore()
  const queryClient = useQueryClient()
  const [movementType, setMovementType] = useState<'deposit' | 'withdrawal' | null>(null)
  const [showTransferModal, setShowTransferModal] = useState(false)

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

  // Movement form
  const {
    register: registerMovement,
    handleSubmit: handleSubmitMovement,
    reset: resetMovement,
    formState: { errors: movementErrors },
  } = useForm<MovementForm>({
    resolver: zodResolver(movementSchema),
  })

  // Transfer form
  const {
    register: registerTransfer,
    handleSubmit: handleSubmitTransfer,
    reset: resetTransfer,
    formState: { errors: transferErrors },
  } = useForm<TransferForm>({
    resolver: zodResolver(transferSchema),
  })

  // Create movement mutation (POST to /cash/movements with type)
  const movementMutation = useMutation({
    mutationFn: async (data: MovementForm) => {
      return apiClient.post(CASH.MOVEMENTS, {
        ...data,
        type: movementType,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-balance'] })
      queryClient.invalidateQueries({ queryKey: ['cash-movements'] })
      closeMovementForm()
    },
  })

  // Transfer to stock mutation
  const transferMutation = useMutation({
    mutationFn: async (data: TransferForm) => {
      return apiClient.post(CASH.TRANSFER_TO_STOCK, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-balance'] })
      queryClient.invalidateQueries({ queryKey: ['cash-movements'] })
      closeTransferModal()
    },
  })

  const openMovementForm = (type: 'deposit' | 'withdrawal') => {
    setMovementType(type)
    resetMovement()
  }

  const closeMovementForm = () => {
    setMovementType(null)
    resetMovement()
  }

  const openTransferModal = () => {
    setShowTransferModal(true)
    resetTransfer()
  }

  const closeTransferModal = () => {
    setShowTransferModal(false)
    resetTransfer()
  }

  const onSubmitMovement = (data: MovementForm) => {
    movementMutation.mutate(data)
  }

  const onSubmitTransfer = (data: TransferForm) => {
    transferMutation.mutate(data)
  }

  const columns: Column<CashMovement>[] = [
    {
      key: 'type',
      header: 'Type',
      render: (movement) => {
        const variants: Record<string, 'success' | 'error' | 'info' | 'warning' | 'default'> = {
          deposit: 'success',
          withdrawal: 'error',
          sale: 'info',
          adjustment: 'default',
          stock_transfer: 'warning',
        }
        const labels: Record<string, string> = {
          deposit: 'Dépôt',
          withdrawal: 'Retrait',
          sale: 'Vente',
          adjustment: 'Ajustement',
          stock_transfer: 'Transfert Stock',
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
          <div className="flex flex-wrap gap-3">
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => openMovementForm('deposit')}
            >
              Dépôt
            </Button>
            <Button
              variant="outline"
              leftIcon={<Minus className="h-4 w-4" />}
              onClick={() => openMovementForm('withdrawal')}
            >
              Retrait
            </Button>
            <Button
              variant="outline"
              leftIcon={<Package className="h-4 w-4" />}
              onClick={openTransferModal}
              className="border-amber-300 text-amber-700 hover:bg-amber-50"
            >
              <span className="flex items-center gap-2">
                Transférer vers Stock
                <ArrowRight className="h-4 w-4" />
              </span>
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
        onClose={closeMovementForm}
        title={movementType === 'deposit' ? 'Dépôt en caisse' : 'Retrait de caisse'}
      >
        <form onSubmit={handleSubmitMovement(onSubmitMovement)} className="space-y-4">
          <Input
            label="Montant"
            type="number"
            placeholder="0"
            error={movementErrors.amount?.message}
            {...registerMovement('amount', { valueAsNumber: true })}
          />
          <Input
            label="Description (optionnel)"
            placeholder="Motif du mouvement"
            {...registerMovement('description')}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeMovementForm}>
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

      {/* Transfer to Stock Modal */}
      <Modal
        isOpen={showTransferModal}
        onClose={closeTransferModal}
        title="Transférer vers Stock"
      >
        <form onSubmit={handleSubmitTransfer(onSubmitTransfer)} className="space-y-4">
          <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 mb-4">
            <div className="flex items-start gap-3">
              <Package className="h-5 w-5 text-amber-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-amber-800">
                  Transfert de fonds vers le stock
                </p>
                <p className="text-xs text-amber-700 mt-1">
                  Ce montant sera retiré de la caisse et alloué aux achats de stock.
                </p>
              </div>
            </div>
          </div>

          <Input
            label="Montant à transférer"
            type="number"
            placeholder="0"
            error={transferErrors.amount?.message}
            leftIcon={<Wallet className="h-4 w-4" />}
            {...registerTransfer('amount', { valueAsNumber: true })}
          />
          <Input
            label="Motif du transfert"
            placeholder="Ex: Achat ingrédients, Réapprovisionnement..."
            error={transferErrors.reason?.message}
            {...registerTransfer('reason')}
          />

          {balance?.currentBalance && (
            <p className="text-sm text-slate-500">
              Solde disponible: <strong>{formatCurrency(balance.currentBalance, currency)}</strong>
            </p>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeTransferModal}>
              Annuler
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={transferMutation.isPending}
              leftIcon={<ArrowRight className="h-4 w-4" />}
            >
              Transférer
            </Button>
          </div>
        </form>
      </Modal>
    </motion.div>
  )
}

export default Cash
