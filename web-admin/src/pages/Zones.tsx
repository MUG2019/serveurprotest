/**
 * Zones Page
 * Manage restaurant zones
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Plus, Edit2, Trash2, MapPin } from 'lucide-react'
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
import { ZONES } from '@/api/endpoints'
import type { Zone } from '@/types'

const zoneSchema = z.object({
  name: z.string().min(1, 'Le nom est requis'),
  color: z.string().optional(),
})

type ZoneForm = z.infer<typeof zoneSchema>

const colorOptions = [
  '#059669', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F97316', '#6366F1', '#84CC16',
]

export function Zones() {
  const queryClient = useQueryClient()
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingZone, setEditingZone] = useState<Zone | null>(null)
  const [deletingZone, setDeletingZone] = useState<Zone | null>(null)
  const [selectedColor, setSelectedColor] = useState(colorOptions[0])

  const { data: zones, isLoading } = useQuery<Zone[]>({
    queryKey: ['zones'],
    queryFn: async () => {
      const response = await apiClient.get(ZONES.LIST)
      return response.data
    },
  })

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ZoneForm>({
    resolver: zodResolver(zoneSchema),
  })

  const saveMutation = useMutation({
    mutationFn: async (data: ZoneForm) => {
      const payload = { ...data, color: selectedColor }
      if (editingZone) {
        return apiClient.put(ZONES.BY_ID(editingZone.id), payload)
      }
      return apiClient.post(ZONES.LIST, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['zones'] })
      closeForm()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.delete(ZONES.BY_ID(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['zones'] })
      setDeletingZone(null)
    },
  })

  const openForm = (zone?: Zone) => {
    if (zone) {
      setEditingZone(zone)
      setValue('name', zone.name)
      setSelectedColor(zone.color || colorOptions[0])
    } else {
      setEditingZone(null)
      reset()
      setSelectedColor(colorOptions[0])
    }
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingZone(null)
    reset()
  }

  const onSubmit = (data: ZoneForm) => {
    saveMutation.mutate(data)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Gestion des zones"
        description="Organisez les zones de votre restaurant"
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
      ) : zones?.length === 0 ? (
        <EmptyState
          title="Aucune zone"
          description="Créez votre première zone"
          action={{ label: 'Ajouter une zone', onClick: () => openForm() }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {zones?.map((zone, index) => (
            <motion.div
              key={zone.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card hoverable className="flex items-center gap-4">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${zone.color}20` }}
                >
                  <MapPin className="h-6 w-6" style={{ color: zone.color }} />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-slate-900">{zone.name}</p>
                  <p className="text-sm text-slate-500">
                    {zone.tables?.length || 0} table(s)
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => openForm(zone)}
                    className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setDeletingZone(zone)}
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
        title={editingZone ? 'Modifier la zone' : 'Nouvelle zone'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nom"
            placeholder="Terrasse"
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
              {editingZone ? 'Mettre à jour' : 'Créer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingZone}
        onClose={() => setDeletingZone(null)}
        onConfirm={() => deletingZone && deleteMutation.mutate(deletingZone.id)}
        title="Supprimer la zone"
        message={`Êtes-vous sûr de vouloir supprimer "${deletingZone?.name}" ?`}
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default Zones
