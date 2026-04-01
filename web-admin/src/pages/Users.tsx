/**
 * Users Page
 * Manage users with CRUD operations
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Plus, Search, Edit2, Trash2, UserCheck, UserX } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable, type Column } from '@/components/common/DataTable'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDateTime, getInitials } from '@/lib/utils'
import apiClient from '@/api/client'
import { USERS } from '@/api/endpoints'
import type { User } from '@/types'

const userSchema = z.object({
  username: z.string().min(3, 'Min. 3 caractères'),
  name: z.string().min(2, 'Le nom est requis'),
  password: z.string().min(4, 'Min. 4 caractères').optional().or(z.literal('')),
  role: z.enum(['admin', 'manager', 'server', 'kitchen', 'cashier']),
  active: z.boolean().default(true),
})

type UserForm = z.infer<typeof userSchema>

const roleOptions = [
  { value: 'admin', label: 'Administrateur' },
  { value: 'manager', label: 'Manager' },
  { value: 'server', label: 'Serveur' },
  { value: 'kitchen', label: 'Cuisine' },
  { value: 'cashier', label: 'Caissier' },
]

export function Users() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [deletingUser, setDeletingUser] = useState<User | null>(null)

  // Fetch users
  const { data: users, isLoading } = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: async () => {
      const response = await apiClient.get(USERS.LIST)
      return response.data
    },
  })

  // Filter users
  const filteredUsers = users?.filter((user) =>
    user.name.toLowerCase().includes(search.toLowerCase()) ||
    user.username.toLowerCase().includes(search.toLowerCase())
  )

  // Form
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<UserForm>({
    resolver: zodResolver(userSchema),
  })

  // Create/Update mutation
  const saveMutation = useMutation({
    mutationFn: async (data: UserForm) => {
      const payload = { ...data }
      // Remove empty password for updates
      if (editingUser && !payload.password) {
        delete payload.password
      }
      if (editingUser) {
        return apiClient.put(USERS.BY_ID(editingUser.id), payload)
      }
      return apiClient.post(USERS.LIST, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      closeForm()
    },
  })

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.delete(USERS.BY_ID(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setDeletingUser(null)
    },
  })

  // Toggle active mutation
  const toggleMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiClient.post(USERS.TOGGLE_ACTIVE(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const openForm = (user?: User) => {
    if (user) {
      setEditingUser(user)
      setValue('username', user.username)
      setValue('name', user.name)
      setValue('role', user.role)
      setValue('active', user.active)
      setValue('password', '')
    } else {
      setEditingUser(null)
      reset({
        active: true,
        role: 'server',
      })
    }
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingUser(null)
    reset()
  }

  const onSubmit = (data: UserForm) => {
    saveMutation.mutate(data)
  }

  const columns: Column<User>[] = [
    {
      key: 'name',
      header: 'Utilisateur',
      render: (user) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center">
            <span className="text-xs font-medium text-white">
              {getInitials(user.name)}
            </span>
          </div>
          <div>
            <p className="font-medium text-slate-900">{user.name}</p>
            <p className="text-sm text-slate-500">@{user.username}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Rôle',
      render: (user) => (
        <span className="capitalize">
          {roleOptions.find((r) => r.value === user.role)?.label || user.role}
        </span>
      ),
    },
    {
      key: 'active',
      header: 'Statut',
      render: (user) => (
        <StatusBadge status={user.active ? 'active' : 'inactive'} />
      ),
    },
    {
      key: 'createdAt',
      header: 'Créé le',
      sortable: true,
      render: (user) => formatDateTime(user.createdAt),
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Gestion des utilisateurs"
        description="Gérez les comptes utilisateurs"
        actions={
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openForm()}>
            Ajouter
          </Button>
        }
      />

      {/* Search */}
      <Input
        placeholder="Rechercher un utilisateur..."
        leftIcon={<Search className="h-4 w-4" />}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-md"
      />

      {/* Table */}
      <DataTable<User>
        columns={columns}
        data={filteredUsers || []}
        keyExtractor={(user) => user.id}
        isLoading={isLoading}
        emptyTitle="Aucun utilisateur"
        emptyDescription="Aucun utilisateur ne correspond à votre recherche"
        emptyAction={{ label: 'Ajouter un utilisateur', onClick: () => openForm() }}
        rowActions={(user) => (
          <div className="flex gap-1">
            <button
              onClick={() => toggleMutation.mutate(user.id)}
              className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
              title={user.active ? 'Désactiver' : 'Activer'}
            >
              {user.active ? (
                <UserX className="h-4 w-4" />
              ) : (
                <UserCheck className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => openForm(user)}
              className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            >
              <Edit2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => setDeletingUser(user)}
              className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      />

      {/* Form Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editingUser ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nom complet"
            placeholder="Jean Dupont"
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label="Nom d'utilisateur"
            placeholder="jdupont"
            error={errors.username?.message}
            {...register('username')}
          />
          <Input
            label={editingUser ? 'Nouveau mot de passe (laisser vide pour conserver)' : 'Mot de passe'}
            type="password"
            placeholder="••••••••"
            error={errors.password?.message}
            {...register('password')}
          />
          <Select
            label="Rôle"
            options={roleOptions}
            error={errors.role?.message}
            {...register('role')}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={closeForm}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saveMutation.isPending}>
              {editingUser ? 'Mettre à jour' : 'Créer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deletingUser}
        onClose={() => setDeletingUser(null)}
        onConfirm={() => deletingUser && deleteMutation.mutate(deletingUser.id)}
        title="Supprimer l'utilisateur"
        message={`Êtes-vous sûr de vouloir supprimer "${deletingUser?.name}" ?`}
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default Users
