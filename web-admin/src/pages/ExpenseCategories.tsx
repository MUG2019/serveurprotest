/**
 * Expense Categories Page
 * Manage expense categories
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Plus, Edit2, Trash2, FolderOpen } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/common/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import apiClient from '@/api/client'
import { EXPENSES } from '@/api/endpoints'
import type { ExpenseCategory } from '@/types'

const categorySchema = z.object({
  name: z.string().min(1, 'Le nom est requis'),
  color: z.string().optional(),
})

type CategoryForm = z.infer<typeof categorySchema>

const colorOptions = [
  '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F97316', '#6366F1', '#84CC16',
]

export function ExpenseCategories() {
  const queryClient = useQueryClient()
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<ExpenseCategory | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<ExpenseCategory | null>(null)
  const [selectedColor, setSelectedColor] = useState(colorOptions[0])

  const { data: categories, isLoading } = useQuery<ExpenseCategory[]>({
    queryKey: ['expense-categories'],
    queryFn: async () => {
      const response = await apiClient.get(EXPENSES.CATEGORIES)
      return response.data
    },
  })

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<CategoryForm>({
    resolver: zodResolver(categorySchema),
  })

  const saveMutation = useMutation({
    mutationFn: async (data: CategoryForm) => {
      const payload = { ...data, color: selectedColor }
      if (editingCategory) {
        return apiClient.put(EXPENSES.CATEGORY_BY_ID(editingCategory.id), payload)
      }
      return apiClient.post(EXPENSES.CATEGORIES, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] })
      closeForm()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.delete(EXPENSES.CATEGORY_BY_ID(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] })
      setDeletingCategory(null)
    },
  })

  const openForm = (category?: ExpenseCategory) => {
    if (category) {
      setEditingCategory(category)
      setValue('name', category.name)
      setSelectedColor(category.color || colorOptions[0])
    } else {
      setEditingCategory(null)
      reset()
      setSelectedColor(colorOptions[0])
    }
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingCategory(null)
    reset()
  }

  const onSubmit = (data: CategoryForm) => {
    saveMutation.mutate(data)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Catégories de dépenses"
        description="Organisez vos dépenses par catégorie"
        actions={
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openForm()}>
            Ajouter
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : categories?.length === 0 ? (
        <EmptyState
          title="Aucune catégorie"
          description="Créez votre première catégorie de dépenses"
          action={{ label: 'Ajouter une catégorie', onClick: () => openForm() }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories?.map((category, index) => (
            <motion.div
              key={category.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card hoverable className="flex items-center gap-4">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${category.color}20` }}
                >
                  <FolderOpen className="h-6 w-6" style={{ color: category.color }} />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-slate-900">{category.name}</p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => openForm(category)}
                    className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setDeletingCategory(category)}
                    className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editingCategory ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nom"
            placeholder="Fournitures"
            error={errors.name?.message}
            {...register('name')}
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Couleur
            </label>
            <div className="flex flex-wrap gap-2">
              {colorOptions.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  className={`w-8 h-8 rounded-full transition-transform ${
                    selectedColor === color ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeForm}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saveMutation.isPending}>
              {editingCategory ? 'Mettre à jour' : 'Créer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingCategory}
        onClose={() => setDeletingCategory(null)}
        onConfirm={() => deletingCategory && deleteMutation.mutate(deletingCategory.id)}
        title="Supprimer la catégorie"
        message={`Êtes-vous sûr de vouloir supprimer "${deletingCategory?.name}" ?`}
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default ExpenseCategories
