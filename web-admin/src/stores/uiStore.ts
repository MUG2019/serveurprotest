/**
 * UI Store
 * Zustand store for UI state (sidebar, modals, etc.)
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface UIState {
  sidebarCollapsed: boolean
  sidebarMobileOpen: boolean
  currency: string
  locale: string
  theme: 'light' | 'dark'
}

interface UIActions {
  toggleSidebar: () => void
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleMobileSidebar: () => void
  closeMobileSidebar: () => void
  setCurrency: (currency: string) => void
  setLocale: (locale: string) => void
  setTheme: (theme: 'light' | 'dark') => void
}

type UIStore = UIState & UIActions

const initialState: UIState = {
  sidebarCollapsed: false,
  sidebarMobileOpen: false,
  currency: 'GNF', // Default currency, will be overridden by restaurant settings
  locale: 'fr-FR',
  theme: 'light',
}

export const useUIStore = create<UIStore>()(
  persist(
    (set) => ({
      ...initialState,

      toggleSidebar: () => {
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }))
      },

      setSidebarCollapsed: (collapsed: boolean) => {
        set({ sidebarCollapsed: collapsed })
      },

      toggleMobileSidebar: () => {
        set((state) => ({ sidebarMobileOpen: !state.sidebarMobileOpen }))
      },

      closeMobileSidebar: () => {
        set({ sidebarMobileOpen: false })
      },

      setCurrency: (currency: string) => {
        set({ currency })
      },

      setLocale: (locale: string) => {
        set({ locale })
      },

      setTheme: (theme: 'light' | 'dark') => {
        set({ theme })
      },
    }),
    {
      name: 'ui-storage',
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        currency: state.currency,
        locale: state.locale,
        theme: state.theme,
      }),
    }
  )
)

export default useUIStore
