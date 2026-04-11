/**
 * Settings Page
 * Application settings and configuration
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Save } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Switch } from '@/components/ui/Switch'
import { Skeleton } from '@/components/ui/Skeleton'
import apiClient from '@/api/client'
import { SETTINGS } from '@/api/endpoints'

interface SettingsData {
  currency: string
  timezone: string
  taxRate: number
  serviceChargeRate: number
  autoBackup: boolean
  backupFrequency: string
  lowStockThreshold: number
  enableNotifications: boolean
}

const currencyOptions = [
  { value: 'XOF', label: 'XOF - Franc CFA' },
  { value: 'EUR', label: 'EUR - Euro' },
  { value: 'USD', label: 'USD - Dollar US' },
  { value: 'GBP', label: 'GBP - Livre Sterling' },
]

const timezoneOptions = [
  { value: 'Africa/Dakar', label: 'Africa/Dakar (GMT+0)' },
  { value: 'Africa/Abidjan', label: 'Africa/Abidjan (GMT+0)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (GMT+1)' },
  { value: 'America/New_York', label: 'America/New_York (GMT-5)' },
]

const backupFrequencyOptions = [
  { value: 'hourly', label: 'Toutes les heures' },
  { value: 'daily', label: 'Quotidien' },
  { value: 'weekly', label: 'Hebdomadaire' },
]

export function Settings() {
  const queryClient = useQueryClient()

  // Fetch settings
  const { data: settings, isLoading } = useQuery<SettingsData>({
    queryKey: ['settings'],
    queryFn: async () => {
      const response = await apiClient.get(SETTINGS.GET)
      const data = response.data || {}
      // Normalize snake_case from API to camelCase
      return {
        currency: data.currency || 'XOF',
        timezone: data.timezone || 'Africa/Dakar',
        taxRate: data.tax_rate ?? data.taxRate ?? 0,
        serviceChargeRate: data.service_charge_rate ?? data.serviceChargeRate ?? 0,
        autoBackup: data.auto_backup ?? data.autoBackup ?? false,
        backupFrequency: data.backup_frequency || data.backupFrequency || 'daily',
        lowStockThreshold: data.low_stock_threshold ?? data.lowStockThreshold ?? 10,
        enableNotifications: data.enable_notifications ?? data.enableNotifications ?? true,
      }
    },
  })

  // Form
  const {
    register,
    handleSubmit,
    watch,
    setValue,
  } = useForm<SettingsData>({
    values: settings,
  })

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: async (data: SettingsData) => {
      // Convert camelCase to snake_case for API
      const payload = {
        currency: data.currency,
        timezone: data.timezone,
        tax_rate: data.taxRate,
        service_charge_rate: data.serviceChargeRate,
        auto_backup: data.autoBackup,
        backup_frequency: data.backupFrequency,
        low_stock_threshold: data.lowStockThreshold,
        enable_notifications: data.enableNotifications,
      }
      return apiClient.put(SETTINGS.UPDATE, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
  })

  const onSubmit = (data: SettingsData) => {
    updateMutation.mutate(data)
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Paramètres" />
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Paramètres"
        description="Configuration de l'application"
        actions={
          <Button
            leftIcon={<Save className="h-4 w-4" />}
            onClick={handleSubmit(onSubmit)}
            isLoading={updateMutation.isPending}
          >
            Enregistrer
          </Button>
        }
      />

      <form className="space-y-6">
        {/* General Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Paramètres généraux</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Devise"
                options={currencyOptions}
                {...register('currency')}
              />
              <Select
                label="Fuseau horaire"
                options={timezoneOptions}
                {...register('timezone')}
              />
            </div>
          </CardContent>
        </Card>

        {/* Finance Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Paramètres financiers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Taux de taxe (%)"
                type="number"
                step="0.1"
                {...register('taxRate', { valueAsNumber: true })}
              />
              <Input
                label="Frais de service (%)"
                type="number"
                step="0.1"
                {...register('serviceChargeRate', { valueAsNumber: true })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Backup Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Sauvegardes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Switch
              label="Sauvegarde automatique"
              description="Activer les sauvegardes automatiques de la base de données"
              checked={watch('autoBackup')}
              onChange={(e) => setValue('autoBackup', e.target.checked)}
            />
            {watch('autoBackup') && (
              <Select
                label="Fréquence"
                options={backupFrequencyOptions}
                {...register('backupFrequency')}
              />
            )}
          </CardContent>
        </Card>

        {/* Stock Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Stock</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Seuil d'alerte stock bas"
              type="number"
              hint="Une alerte sera générée quand le stock est inférieur à cette valeur"
              {...register('lowStockThreshold', { valueAsNumber: true })}
            />
          </CardContent>
        </Card>

        {/* Notification Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Notifications</CardTitle>
          </CardHeader>
          <CardContent>
            <Switch
              label="Activer les notifications"
              description="Recevoir des notifications pour les événements importants"
              checked={watch('enableNotifications')}
              onChange={(e) => setValue('enableNotifications', e.target.checked)}
            />
          </CardContent>
        </Card>
      </form>
    </motion.div>
  )
}

export default Settings
