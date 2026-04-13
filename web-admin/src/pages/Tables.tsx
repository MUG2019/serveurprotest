/**
 * Tables Page
 * Manage restaurant tables
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Plus, Users, RotateCcw } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import apiClient from '@/api/client'
import { TABLES, ZONES } from '@/api/endpoints'
import { useToast } from '@/components/ui/Toast'
import type { Table, Zone } from '@/types'

const tableSchema = z.object({
  name: z.string().min(1, 'Le nom est requis'),
  capacity: z.number().min(1, 'La capacité doit être au moins 1'),
  zoneId: z.number().optional(),
})

type TableForm = z.infer<typeof tableSchema>

export function Tables() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingTable, setEditingTable] = useState<Table | null>(null)
  const [deletingTable, setDeletingTable] = useState<Table | null>(null)

  const { data: tables, isLoading } = useQuery<Table[]>({
    queryKey: ['tables'],
    queryFn: async () => {
      const response = await apiClient.get(TABLES.LIST)
      return response.data
    },
  })

  const { data: zones } = useQuery<Zone[]>({
    queryKey: ['zones'],
    queryFn: async () => {
      const response = await apiClient.get(ZONES.LIST)
      return response.data
    },
  })

  const zoneOptions = [
    { value: 0, label: 'Aucune zone' },
    ...(zones?.map((z) => ({ value: z.id, label: z.name })) || []),
  ]

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<TableForm>({
    resolver: zodResolver(tableSchema),
  })

  const saveMutation = useMutation({
    mutationFn: async (data: TableForm) => {
      // Transform zoneId to zone_id for backend compatibility
      const payload = {
        name: data.name,
        capacity: data.capacity,
        zone_id: data.zoneId || null,
      }
      if (editingTable) {
        return apiClient.put(TABLES.BY_ID(editingTable.id), payload)
      }
      return apiClient.post(TABLES.LIST, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] })
      toast.success(editingTable ? 'Table modifiée avec succès' : 'Table créée avec succès')
      closeForm()
    },
    onError: () => {
      toast.error('Erreur lors de l\'enregistrement de la table')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.delete(TABLES.BY_ID(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] })
      toast.success('Table supprimée avec succès')
      setDeletingTable(null)
    },
    onError: () => {
      toast.error('Erreur lors de la suppression de la table')
    },
  })

  const resetMutation = useMutation({
    mutationFn: async () => {
      return apiClient.post(TABLES.RESET_ALL)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] })
      toast.success('Toutes les tables ont été réinitialisées')
    },
    onError: () => {
      toast.error('Erreur lors de la réinitialisation des tables')
    },
  })

  const openForm = (table?: Table) => {
    if (table) {
      setEditingTable(table)
      setValue('name', table.name)
      setValue('capacity', table.capacity)
      setValue('zoneId', table.zoneId || 0)
    } else {
      setEditingTable(null)
      reset({ capacity: 4 })
    }
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingTable(null)
    reset()
  }

  const onSubmit = (data: TableForm) => {
    saveMutation.mutate(data)
  }

  // Group tables by zone
  const tablesByZone = tables?.reduce(
    (acc, table) => {
      const zoneId = table.zoneId || 0
      if (!acc[zoneId]) acc[zoneId] = []
      acc[zoneId].push(table)
      return acc
    },
    {} as Record<number, Table[]>
  )

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Gestion des tables"
        description="Gérez les tables de votre restaurant"
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => resetMutation.mutate()}
              isLoading={resetMutation.isPending}
            >
              Réinitialiser
            </Button>
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openForm()}>
              Ajouter
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : tables?.length === 0 ? (
        <EmptyState
          title="Aucune table"
          description="Créez votre première table"
          action={{ label: 'Ajouter une table', onClick: () => openForm() }}
        />
      ) : (
        Object.entries(tablesByZone || {}).map(([zoneId, zoneTables]) => {
          const zone = zones?.find((z) => z.id === Number(zoneId))
          return (
            <div key={zoneId}>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
                {zone?.name || 'Sans zone'}
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                {zoneTables.map((table, index) => (
                  <motion.div
                    key={table.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.03 }}
                  >
                    <Card
                      hoverable
                      className="text-center cursor-pointer"
                      onClick={() => openForm(table)}
                    >
                      <h4 className="font-bold text-lg text-slate-900 mb-1">
                        {table.name}
                      </h4>
                      <div className="flex items-center justify-center gap-1 text-slate-500 mb-2">
                        <Users className="h-4 w-4" />
                        <span className="text-sm">{table.capacity}</span>
                      </div>
                      <StatusBadge status={table.status} type="table" />
                    </Card>
                  </motion.div>
                ))}
              </div>
            </div>
          )
        })
      )}

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editingTable ? 'Modifier la table' : 'Nouvelle table'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nom"
            placeholder="Table 1"
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label="Capacité"
            type="number"
            placeholder="4"
            error={errors.capacity?.message}
            {...register('capacity', { valueAsNumber: true })}
          />
          <Select
            label="Zone"
            options={zoneOptions}
            {...register('zoneId', { valueAsNumber: true })}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeForm}>
              Annuler
            </Button>
            {editingTable && (
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  closeForm()
                  setDeletingTable(editingTable)
                }}
              >
                Supprimer
              </Button>
            )}
            <Button type="submit" isLoading={saveMutation.isPending}>
              {editingTable ? 'Mettre à jour' : 'Créer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingTable}
        onClose={() => setDeletingTable(null)}
        onConfirm={() => deletingTable && deleteMutation.mutate(deletingTable.id)}
        title="Supprimer la table"
        message={`Êtes-vous sûr de vouloir supprimer "${deletingTable?.name}" ?`}
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default Tables
