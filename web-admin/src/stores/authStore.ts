/**
 * Auth Store
 * Zustand store for authentication state
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import axios from 'axios'
import type { User } from '@/types'
import { AUTH } from '@/api/endpoints'

interface AuthState {
  user: User | null
  token: string | null
  restaurantId: string | null
  licenseKey: string | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
}

interface AuthActions {
  login: (email: string, password: string) => Promise<boolean>
  logout: () => Promise<void>
  setUser: (user: User) => void
  setError: (error: string | null) => void
  clearError: () => void
  checkAuth: () => Promise<boolean>
}

type AuthStore = AuthState & AuthActions

const initialState: AuthState = {
  user: null,
  token: null,
  restaurantId: null,
  licenseKey: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null })

        try {
          // Use axios directly for auth routes (not under /api)
          const response = await axios.post(AUTH.LOGIN, {
            email,
            password,
          })

          const { token, user, restaurantId, licenseKey } = response.data

          // Store in localStorage for API client interceptors
          localStorage.setItem('auth_token', token)
          if (restaurantId) localStorage.setItem('restaurant_id', restaurantId)
          if (licenseKey) localStorage.setItem('license_key', licenseKey)

          set({
            user,
            token,
            restaurantId,
            licenseKey,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          })

          return true
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : 'Identifiants incorrects'

          set({
            isLoading: false,
            error: message,
          })

          return false
        }
      },

      logout: async () => {
        try {
          const token = localStorage.getItem('auth_token')
          if (token) {
            await axios.post(AUTH.LOGOUT, {}, {
              headers: { Authorization: `Bearer ${token}` }
            })
          }
        } catch {
          // Continue with local logout even if API call fails
        }

        // Clear localStorage
        localStorage.removeItem('auth_token')
        localStorage.removeItem('restaurant_id')
        localStorage.removeItem('license_key')

        set(initialState)
      },

      setUser: (user: User) => {
        set({ user })
      },

      setError: (error: string | null) => {
        set({ error })
      },

      clearError: () => {
        set({ error: null })
      },

      checkAuth: async () => {
        const { token } = get()

        // Simply check if token exists locally (like mobile app)
        // No API call to /auth/me since that endpoint doesn't exist
        if (!token) {
          set(initialState)
          return false
        }

        // Token exists, user is authenticated
        set({ isAuthenticated: true })
        return true
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        restaurantId: state.restaurantId,
        licenseKey: state.licenseKey,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)

export default useAuthStore
