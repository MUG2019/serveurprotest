/**
 * Backups Page
 * Manage database backups
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Database, Plus, Download, RotateCcw, Trash2, Clock } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable, type Column } from '@/components/common/DataTable'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDateTime } from '@/lib/utils'
import { useState } from 'react'
import apiClient from '@/api/client'
import { BACKUPS } from '@/api/endpoints'
import type { Backup } from '@/types'

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
}

export function Backups() {
  const queryClient = useQueryClient()
  const [restoringBackup, setRestoringBackup] = useState<Backup | null>(null)
  const [deletingBackup, setDeletingBackup] = useState<Backup | null>(null)

  const { data: backups, isLoading } = useQuery<Backup[]>({
    queryKey: ['backups'],
    queryFn: async () => {
      const response = await apiClient.get(BACKUPS.LIST)
      const data = response.data || []
      // Normalize snake_case from API to camelCase
      return (Array.isArray(data) ? data : []).map((b: any) => ({
        id: b.id,
        filename: b.filename || b.file_name,
        size: b.size || b.file_size || 0,
        type: b.type || b.backup_type || 'manual',
        status: b.status || 'completed',
        createdAt: b.created_at || b.createdAt,
      }))
    },
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      return apiClient.post(BACKUPS.CREATE)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backups'] })
    },
  })

  const restoreMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiClient.post(BACKUPS.RESTORE(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backups'] })
      setRestoringBackup(null)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiClient.delete(BACKUPS.DELETE(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backups'] })
      setDeletingBackup(null)
    },
  })

  const handleDownload = async (backup: Backup) => {
    try {
      const response = await apiClient.get(BACKUPS.DOWNLOAD(backup.id), {
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', backup.filename)
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (error) {
      console.error('Download error:', error)
    }
  }

  const lastBackup = backups?.[0]
  const totalSize = backups?.reduce((acc, b) => acc + b.size, 0) || 0

  const columns: Column<Backup>[] = [
    {
      key: 'filename',
      header: 'Fichier',
      render: (backup) => (
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-slate-400" />
          <span className="font-mono text-sm">{backup.filename}</span>
        </div>
      ),
    },
    {
      key: 'size',
      header: 'Taille',
      render: (backup) => formatFileSize(backup.size),
    },
    {
      key: 'type',
      header: 'Type',
      render: (backup) => (
        <Badge variant={backup.type === 'automatic' ? 'info' : 'default'}>
          {backup.type === 'automatic' ? 'Auto' : 'Manuel'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (backup) => (
        <Badge
          variant={
            backup.status === 'completed'
              ? 'success'
              : backup.status === 'failed'
              ? 'error'
              : 'warning'
          }
        >
          {backup.status === 'completed'
            ? 'Terminé'
            : backup.status === 'failed'
            ? 'Échoué'
            : 'En cours'}
        </Badge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Date',
      sortable: true,
      render: (backup) => formatDateTime(backup.createdAt),
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Sauvegardes"
        description="Gérez les sauvegardes de votre base de données"
        actions={
          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => createMutation.mutate()}
            isLoading={createMutation.isPending}
          >
            Nouvelle sauvegarde
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Nombre de sauvegardes"
          value={backups?.length || 0}
          icon={Database}
          color="blue"
        />
        <StatCard
          title="Dernière sauvegarde"
          value={lastBackup ? 0 : 0}
          icon={Clock}
          color="emerald"
        />
        <Card className="p-5">
          <p className="text-sm text-slate-500 mb-1">Espace total utilisé</p>
          <p className="text-2xl font-bold text-slate-900">{formatFileSize(totalSize)}</p>
        </Card>
      </div>

      {/* Backups List */}
      <DataTable
        columns={columns}
        data={backups || []}
        keyExtractor={(backup) => backup.id}
        isLoading={isLoading}
        emptyTitle="Aucune sauvegarde"
        emptyDescription="Créez votre première sauvegarde"
        rowActions={(backup) => (
          <div className="flex gap-1">
            <button
              onClick={() => handleDownload(backup)}
              className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
              title="Télécharger"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              onClick={() => setRestoringBackup(backup)}
              className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
              title="Restaurer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={() => setDeletingBackup(backup)}
              className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Supprimer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      />

      {/* Restore Confirmation */}
      <ConfirmDialog
        isOpen={!!restoringBackup}
        onClose={() => setRestoringBackup(null)}
        onConfirm={() => restoringBackup && restoreMutation.mutate(restoringBackup.id)}
        title="Restaurer la sauvegarde"
        message="Cette action va remplacer toutes les données actuelles. Êtes-vous sûr ?"
        confirmText="Restaurer"
        variant="warning"
        isLoading={restoreMutation.isPending}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deletingBackup}
        onClose={() => setDeletingBackup(null)}
        onConfirm={() => deletingBackup && deleteMutation.mutate(deletingBackup.id)}
        title="Supprimer la sauvegarde"
        message="Cette sauvegarde sera définitivement supprimée. Continuer ?"
        confirmText="Supprimer"
        isLoading={deleteMutation.isPending}
      />
    </motion.div>
  )
}

export default Backups
