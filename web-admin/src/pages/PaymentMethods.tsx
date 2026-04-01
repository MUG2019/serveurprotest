/**
 * Payment Methods Page
 * Manage payment methods
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Plus, Edit2, Trash2, CreditCard, Banknote, Smartphone, ToggleLeft, ToggleRight } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/common/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import apiClient from '@/api/client'
import { PAYMENT_METHODS } from '@/api/endpoints'
import type { PaymentMethod } from '@/types'

const paymentMethodSchema = z.object({
  name: z.string().min(1, 'Le nom est requis'),
  type: z.enum(['cash', 'card', 'mobile_money', 'other']),
})

type PaymentMethodForm = z.infer<typeof paymentMethodSchema>

const typeOptions = [
  { value: 'cash', label: 'Espèces' },
  { value: 'card', label: 'Carte bancaire' },
  { value: 'mobile_money', label: 'Mobile Money' },
  { value: 'other', label: 'Autre' },
]

const typeIcons = {
  cash: Banknote,
  card: CreditCard,
  mobile_money: Smartphone,
  other: CreditCard,
}

export function PaymentMethods() {
  const queryClient = useQueryClient()
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingMethod, setEditingMethod] = useState<PaymentMethod | null>(null)
  const [deletingMethod, setDeletingMethod] = useState<PaymentMethod | null>(null)

  const { data: methods, isLoading } = useQuery<PaymentMethod[]>({
    queryKey: ['payment-methods'],
    queryFn: async () => {
      const response = await apiClient.get(PAYMENT_METHODS.LIST)
      return response.data
    },
  })

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<PaymentMethodForm>({
    resolver: zodResolver(paymentMethodSchema),
  })

  const saveMutation = useMutation({
    mutationFn: async (data: PaymentMethodForm) => {
      if (editingMethod) {
        return apiClient.put(PAYMENT_METHODS.BY_ID(editingMethod.id), data)
      }
      return apiClient.post(PAYMENT_METHODS.LIST, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-methods'] })
      closeForm()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.delete(PAYMENT_METHODS.BY_ID(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-methods'] })
      setDeletingMethod(null)
    },
  })

  const toggleMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.post(PAYMENT_METHODS.TOGGLE_ACTIVE(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-methods'] })
    },
  })

  const openForm = (method?: PaymentMethod) => {
    if (method) {
      setEditingMethod(method)
      setValue('name', method.name)
      setValue('type', method.type)
    } else {
      setEditingMethod(null)
      reset({ type: 'cash' })
    }
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingMethod(null)
    reset()
  }

  const onSubmit = (data: PaymentMethodForm) => {
    saveMutation.mutate(data)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Méthodes de paiement"
        description="Gérez les moyens de paiement acceptés"
        actions={
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openForm()}>
            Ajouter
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : methods?.length === 0 ? (
        <EmptyState
          title="Aucune méthode"
          description="Créez votre première méthode de paiement"
          action={{ label: 'Ajouter', onClick: () => openForm() }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {methods?.map((method, index) => {
            const Icon = typeIcons[method.type] || CreditCard
            return (
              <motion.div
                key={method.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card hoverable className="flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-slate-100 flex-shrink-0">
                    <Icon className="h-6 w-6 text-slate-600" />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-slate-900">{method.name}</p>
                    <Badge variant={method.active ? 'success' : 'default'} size="sm">
                      {method.active ? 'Actif' : 'Inactif'}
                    </Badge>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => toggleMutation.mutate(method.id)}
                      className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                    >
                      {method.active ? (
                        <ToggleRight className="h-5 w-5" />
                      ) : (
                        <ToggleLeft className="h-5 w-5" />
                      )}
                    </button>
                    <button
                      onClick={() => openForm(method)}
                      className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setDeletingMethod(method)}
                      className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </Card>
              </motion.div>
            )
          })}
        </div>
      )}

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editingMethod ? 'Modifier la méthode' : 'Nouvelle méthode'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nom"
            placeholder="Espèces"
            error={errors.name?.message}
            {...register('name')}
          />
          <Select
            label="Type"
            options={typeOptions}
            error={errors.type?.message}
            {...register('type')}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeForm}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saveMutation.isPending}>
              {editingMethod ? 'Mettre à jour' : 'Créer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingMethod}
        onClose={() => setDeletingMethod(null)}
        onConfirm={() => deletingMethod && deleteMutation.mutate(deletingMethod.id)}
        title="Supprimer la méthode"
        message={`Êtes-vous sûr de vouloir supprimer "${deletingMethod?.name}" ?`}
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default PaymentMethods
