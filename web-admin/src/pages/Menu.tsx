/**
 * Menu Page
 * Manage menu items with CRUD operations
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Search, Edit2, Trash2, ToggleLeft, ToggleRight } from 'lucide-react'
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
import { formatCurrency } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import apiClient from '@/api/client'
import { MENU, CATEGORIES } from '@/api/endpoints'
import type { MenuItem, Category } from '@/types'

const menuItemSchema = z.object({
  name: z.string().min(1, 'Le nom est requis'),
  description: z.string().optional(),
  price: z.number().min(0, 'Le prix doit être positif'),
  categoryId: z.number().min(1, 'La catégorie est requise'),
  available: z.boolean().default(true),
})

type MenuItemForm = z.infer<typeof menuItemSchema>

export function Menu() {
  const { currency } = useUIStore()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null)
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null)

  // Fetch menu items
  const { data: items, isLoading } = useQuery<MenuItem[]>({
    queryKey: ['menu-items'],
    queryFn: async () => {
      const response = await apiClient.get(MENU.ITEMS)
      return response.data
    },
  })

  // Fetch categories
  const { data: categories } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => {
      const response = await apiClient.get(CATEGORIES.LIST)
      return response.data
    },
  })

  const categoryOptions = [
    { value: '', label: 'Toutes les catégories' },
    ...(categories?.map((c) => ({ value: c.id.toString(), label: c.name })) || []),
  ]

  // Filter items
  const filteredItems = items?.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = !categoryFilter || item.categoryId.toString() === categoryFilter
    return matchesSearch && matchesCategory
  })

  // Form
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<MenuItemForm>({
    resolver: zodResolver(menuItemSchema),
  })

  // Create/Update mutation
  const saveMutation = useMutation({
    mutationFn: async (data: MenuItemForm) => {
      if (editingItem) {
        return apiClient.put(MENU.BY_ID(editingItem.id), data)
      }
      return apiClient.post(MENU.ITEMS, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] })
      closeForm()
    },
  })

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.delete(MENU.BY_ID(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] })
      setDeletingItem(null)
    },
  })

  // Toggle availability mutation
  const toggleMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.post(MENU.TOGGLE_AVAILABILITY(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] })
    },
  })

  const openForm = (item?: MenuItem) => {
    if (item) {
      setEditingItem(item)
      setValue('name', item.name)
      setValue('description', item.description || '')
      setValue('price', item.price)
      setValue('categoryId', item.categoryId)
      setValue('available', item.available)
    } else {
      setEditingItem(null)
      reset()
    }
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingItem(null)
    reset()
  }

  const onSubmit = (data: MenuItemForm) => {
    saveMutation.mutate(data)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Gestion du menu"
        description="Gérez les articles de votre menu"
        actions={
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openForm()}>
            Ajouter un article
          </Button>
        }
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
          options={categoryOptions}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="w-full sm:w-48"
        />
      </div>

      {/* Menu Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : filteredItems?.length === 0 ? (
        <EmptyState
          title="Aucun article"
          description="Aucun article ne correspond à vos critères"
          action={{ label: 'Ajouter un article', onClick: () => openForm() }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <AnimatePresence>
            {filteredItems?.map((item, index) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card hoverable className="overflow-hidden">
                  {/* Image placeholder */}
                  <div className="h-32 bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center">
                    <span className="text-4xl">🍽️</span>
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="font-semibold text-slate-900">{item.name}</h3>
                        <p className="text-sm text-slate-500 line-clamp-1">
                          {item.description || 'Pas de description'}
                        </p>
                      </div>
                      <Badge variant={item.available ? 'success' : 'default'}>
                        {item.available ? 'Dispo' : 'Indispo'}
                      </Badge>
                    </div>
                    <p className="text-lg font-bold text-emerald-600 mb-3">
                      {formatCurrency(item.price, currency)}
                    </p>
                    <div className="flex items-center justify-between">
                      <button
                        onClick={() => toggleMutation.mutate(item.id)}
                        className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                      >
                        {item.available ? (
                          <ToggleRight className="h-5 w-5" />
                        ) : (
                          <ToggleLeft className="h-5 w-5" />
                        )}
                      </button>
                      <div className="flex gap-1">
                        <button
                          onClick={() => openForm(item)}
                          className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeletingItem(item)}
                          className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Form Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editingItem ? 'Modifier l\'article' : 'Nouvel article'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nom"
            placeholder="Nom de l'article"
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label="Description"
            placeholder="Description (optionnel)"
            {...register('description')}
          />
          <Input
            label="Prix"
            type="number"
            placeholder="0"
            error={errors.price?.message}
            {...register('price', { valueAsNumber: true })}
          />
          <Select
            label="Catégorie"
            options={categories?.map((c) => ({ value: c.id, label: c.name })) || []}
            error={errors.categoryId?.message}
            {...register('categoryId', { valueAsNumber: true })}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeForm}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saveMutation.isPending}>
              {editingItem ? 'Mettre à jour' : 'Créer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deletingItem}
        onClose={() => setDeletingItem(null)}
        onConfirm={() => deletingItem && deleteMutation.mutate(deletingItem.id)}
        title="Supprimer l'article"
        message={`Êtes-vous sûr de vouloir supprimer "${deletingItem?.name}" ?`}
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default Menu
