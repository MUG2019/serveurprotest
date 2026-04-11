/**
 * Devices Page
 * View connected devices
 */

import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Smartphone, Monitor, ChefHat, User, Wifi } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable, type Column } from '@/components/common/DataTable'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Card } from '@/components/ui/Card'
import { StatCard } from '@/components/common/StatCard'
import { formatDateTime } from '@/lib/utils'
import apiClient from '@/api/client'
import { DEVICES } from '@/api/endpoints'
import type { Device } from '@/types'

const deviceIcons = {
  admin: Monitor,
  server: User,
  kitchen: ChefHat,
  cashier: Smartphone,
}

const deviceLabels = {
  admin: 'Administration',
  server: 'Serveur',
  kitchen: 'Cuisine',
  cashier: 'Caisse',
}

export function Devices() {
  const { data: devices, isLoading } = useQuery<Device[]>({
    queryKey: ['devices'],
    queryFn: async () => {
      const response = await apiClient.get(DEVICES.LIST)
      const data = response.data || []
      // Normalize snake_case from API to camelCase
      return (Array.isArray(data) ? data : []).map((d: any) => ({
        id: d.id,
        deviceId: d.device_id || d.deviceId,
        deviceName: d.device_name || d.deviceName,
        deviceType: d.device_type || d.deviceType,
        isOnline: d.is_online === 1 || d.is_online === true || d.isOnline,
        lastSeen: d.last_seen_at || d.last_seen || d.lastSeen || d.connected_at,
        ipAddress: d.ip_address || d.ipAddress,
      }))
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  })

  const onlineCount = devices?.filter((d) => d.isOnline).length || 0
  const totalCount = devices?.length || 0

  const columns: Column<Device>[] = [
    {
      key: 'deviceName',
      header: 'Appareil',
      render: (device) => {
        const Icon = deviceIcons[device.deviceType] || Smartphone
        return (
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-slate-100">
              <Icon className="h-5 w-5 text-slate-600" />
            </div>
            <div>
              <p className="font-medium text-slate-900">{device.deviceName}</p>
              <p className="text-xs text-slate-500 font-mono">
                {device.deviceId.slice(0, 12)}...
              </p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'deviceType',
      header: 'Type',
      render: (device) => deviceLabels[device.deviceType] || device.deviceType,
    },
    {
      key: 'isOnline',
      header: 'Statut',
      render: (device) => (
        <StatusBadge
          status={device.isOnline ? 'online' : 'offline'}
          showDot
        />
      ),
    },
    {
      key: 'lastSeen',
      header: 'Dernière activité',
      sortable: true,
      render: (device) => formatDateTime(device.lastSeen),
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Appareils connectés"
        description="Visualisez les appareils connectés à votre système"
      />

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCard
          title="Appareils en ligne"
          value={onlineCount}
          icon={Wifi}
          color="emerald"
        />
        <StatCard
          title="Total appareils"
          value={totalCount}
          icon={Smartphone}
          color="slate"
        />
      </div>

      {/* Devices List */}
      <Card padding="none">
        <div className="p-4 border-b border-slate-200">
          <h3 className="font-semibold text-slate-900">Liste des appareils</h3>
        </div>
        <DataTable
          columns={columns}
          data={devices || []}
          keyExtractor={(device) => device.deviceId}
          isLoading={isLoading}
          emptyTitle="Aucun appareil"
          emptyDescription="Aucun appareil n'est enregistré"
        />
      </Card>
    </motion.div>
  )
}

export default Devices
