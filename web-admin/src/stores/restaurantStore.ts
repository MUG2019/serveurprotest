/**
 * Restaurant Store
 * Zustand store for restaurant information (matching mobile AppContext)
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import apiClient from '@/api/client'
import { SETTINGS } from '@/api/endpoints'

export interface RestaurantInfo {
  id?: string
  name: string
  type: string
  typeLabel: string
  typeIcon: string
  address?: string
  phone?: string
  email?: string
  currency: string
  timezone?: string
  taxRate?: number
  serviceChargeRate?: number
  logo?: string
}

interface RestaurantState {
  info: RestaurantInfo | null
  isLoading: boolean
  error: string | null
  lastFetched: number | null
}

interface RestaurantActions {
  fetchRestaurantInfo: () => Promise<RestaurantInfo | null>
  setRestaurantInfo: (info: RestaurantInfo) => void
  clearRestaurantInfo: () => void
  getCurrency: () => string
}

type RestaurantStore = RestaurantState & RestaurantActions

const ESTABLISHMENT_TYPES: Record<string, { label: string; icon: string }> = {
  restaurant: { label: 'Restaurant', icon: '🍽️' },
  bar: { label: 'Bar', icon: '🍺' },
  nightclub: { label: 'Boîte de nuit', icon: '🎉' },
  shisha_lounge: { label: 'Shisha Lounge', icon: '💨' },
  cafe: { label: 'Café', icon: '☕' },
  fast_food: { label: 'Fast Food', icon: '🍔' },
  hotel_restaurant: { label: "Restaurant d'hôtel", icon: '🏨' },
  other: { label: 'Autre', icon: '🏪' },
}

const initialState: RestaurantState = {
  info: null,
  isLoading: false,
  error: null,
  lastFetched: null,
}

export const useRestaurantStore = create<RestaurantStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      fetchRestaurantInfo: async () => {
        set({ isLoading: true, error: null })

        try {
          // Try /api/restaurant first (matching mobile)
          let response
          try {
            response = await apiClient.get('/restaurant')
          } catch {
            // Fallback to /api/settings/restaurant
            response = await apiClient.get(SETTINGS.RESTAURANT_INFO)
          }

          const data = response.data

          if (data) {
            const establishmentType = data.establishmentType || data.establishment_type || 'restaurant'
            const typeInfo = ESTABLISHMENT_TYPES[establishmentType] || ESTABLISHMENT_TYPES.restaurant

            const info: RestaurantInfo = {
              id: data.id,
              name: data.name || 'Mon Restaurant',
              type: establishmentType,
              typeLabel: data.establishmentTypeLabel || typeInfo.label,
              typeIcon: data.establishmentTypeIcon || typeInfo.icon,
              address: data.address,
              phone: data.phone,
              email: data.email,
              currency: data.currency || 'GNF',
              timezone: data.timezone,
              taxRate: data.taxRate || data.tax_rate,
              serviceChargeRate: data.serviceChargeRate || data.service_charge_rate,
              logo: data.logo,
            }

            set({
              info,
              isLoading: false,
              lastFetched: Date.now(),
            })

            return info
          }

          set({ isLoading: false })
          return null
        } catch (error) {
          console.error('Error fetching restaurant info:', error)
          set({
            isLoading: false,
            error: error instanceof Error ? error.message : 'Failed to fetch restaurant info',
          })

          // Return cached info if available
          return get().info
        }
      },

      setRestaurantInfo: (info: RestaurantInfo) => {
        set({ info, lastFetched: Date.now() })
      },

      clearRestaurantInfo: () => {
        set(initialState)
      },

      getCurrency: () => {
        const { info } = get()
        return info?.currency || 'GNF'
      },
    }),
    {
      name: 'restaurant-storage',
      partialize: (state) => ({
        info: state.info,
        lastFetched: state.lastFetched,
      }),
    }
  )
)

// Selectors
export const selectRestaurantName = (state: RestaurantStore) => state.info?.name || 'Mon Restaurant'
export const selectCurrency = (state: RestaurantStore) => state.info?.currency || 'GNF'
export const selectRestaurantType = (state: RestaurantStore) => ({
  type: state.info?.type || 'restaurant',
  label: state.info?.typeLabel || 'Restaurant',
  icon: state.info?.typeIcon || '🍽️',
})

export default useRestaurantStore
