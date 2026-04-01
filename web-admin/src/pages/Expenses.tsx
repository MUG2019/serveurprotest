/**
 * Expenses Page
 * Manage expenses
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Plus, Edit2, Trash2, Calendar } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable, type Column } from '@/components/common/DataTable'
import { StatCard } from '@/components/common/StatCard'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { EXPENSES } from '@/api/endpoints'
import type { Expense, ExpenseCategory } from '@/types'

const expenseSchema = z.object({
  amount: z.number().positive('Le montant doit être positif'),
  description: z.string().min(1, 'La description est requise'),
  categoryId: z.number().min(1, 'La catégorie est requise'),
  date: z.string().min(1, 'La date est requise'),
})

type ExpenseForm = z.infer<typeof expenseSchema>

export function Expenses() {
  const { currency } = useUIStore()
  const queryClient = useQueryClient()
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null)

  const { data: expenses, isLoading } = useQuery<Expense[]>({
    queryKey: ['expenses'],
    queryFn: async () => {
      const response = await apiClient.get(EXPENSES.LIST)
      return response.data
    },
  })

  const { data: categories } = useQuery<ExpenseCategory[]>({
    queryKey: ['expense-categories'],
    queryFn: async () => {
      const response = await apiClient.get(EXPENSES.CATEGORIES)
      return response.data
    },
  })

  const { data: stats } = useQuery({
    queryKey: ['expense-stats'],
    queryFn: async () => {
      const response = await apiClient.get(EXPENSES.STATS)
      return response.data
    },
  })

  const categoryOptions =
    categories?.map((c) => ({ value: c.id, label: c.name })) || []

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ExpenseForm>({
    resolver: zodResolver(expenseSchema),
  })

  const saveMutation = useMutation({
    mutationFn: async (data: ExpenseForm) => {
      if (editingExpense) {
        return apiClient.put(EXPENSES.BY_ID(editingExpense.id), data)
      }
      return apiClient.post(EXPENSES.LIST, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['expense-stats'] })
      closeForm()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.delete(EXPENSES.BY_ID(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['expense-stats'] })
      setDeletingExpense(null)
    },
  })

  const openForm = (expense?: Expense) => {
    if (expense) {
      setEditingExpense(expense)
      setValue('amount', expense.amount)
      setValue('description', expense.description)
      setValue('categoryId', expense.categoryId)
      setValue('date', expense.date.split('T')[0])
    } else {
      setEditingExpense(null)
      reset({ date: new Date().toISOString().split('T')[0] })
    }
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingExpense(null)
    reset()
  }

  const onSubmit = (data: ExpenseForm) => {
    saveMutation.mutate(data)
  }

  const columns: Column<Expense>[] = [
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (expense) => formatDate(expense.date),
    },
    {
      key: 'description',
      header: 'Description',
    },
    {
      key: 'category',
      header: 'Catégorie',
      render: (expense) => (
        <Badge
          style={{ backgroundColor: `${expense.category?.color}20`, color: expense.category?.color }}
        >
          {expense.category?.name || 'Non catégorisé'}
        </Badge>
      ),
    },
    {
      key: 'amount',
      header: 'Montant',
      render: (expense) => (
        <span className="font-medium text-red-600">
          -{formatCurrency(expense.amount, currency)}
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
        title="Gestion des dépenses"
        description="Enregistrez et suivez vos dépenses"
        actions={
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openForm()}>
            Ajouter
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Dépenses du jour"
          value={stats?.today || 0}
          icon={Calendar}
          isCurrency
          color="red"
        />
        <StatCard
          title="Dépenses du mois"
          value={stats?.month || 0}
          icon={Calendar}
          isCurrency
          color="amber"
        />
        <StatCard
          title="Total annuel"
          value={stats?.year || 0}
          icon={Calendar}
          isCurrency
          color="slate"
        />
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={expenses || []}
        keyExtractor={(expense) => expense.id}
        isLoading={isLoading}
        emptyTitle="Aucune dépense"
        emptyDescription="Aucune dépense enregistrée"
        emptyAction={{ label: 'Ajouter une dépense', onClick: () => openForm() }}
        rowActions={(expense) => (
          <div className="flex gap-1">
            <button
              onClick={() => openForm(expense)}
              className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            >
              <Edit2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => setDeletingExpense(expense)}
              className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      />

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editingExpense ? 'Modifier la dépense' : 'Nouvelle dépense'}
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
            label="Description"
            placeholder="Description de la dépense"
            error={errors.description?.message}
            {...register('description')}
          />
          <Select
            label="Catégorie"
            options={categoryOptions}
            error={errors.categoryId?.message}
            {...register('categoryId', { valueAsNumber: true })}
          />
          <Input
            label="Date"
            type="date"
            error={errors.date?.message}
            {...register('date')}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeForm}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saveMutation.isPending}>
              {editingExpense ? 'Mettre à jour' : 'Créer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingExpense}
        onClose={() => setDeletingExpense(null)}
        onConfirm={() => deletingExpense && deleteMutation.mutate(deletingExpense.id)}
        title="Supprimer la dépense"
        message="Êtes-vous sûr de vouloir supprimer cette dépense ?"
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default Expenses
