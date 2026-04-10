/**
 * API Client
 * Axios instance with interceptors for authentication
 */

import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

// Create axios instance
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor - Add auth token
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('auth_token')
    const licenseKey = localStorage.getItem('license_key')
    const restaurantId = localStorage.getItem('restaurant_id')

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    if (licenseKey) {
      config.headers['X-License-Key'] = licenseKey
    }

    if (restaurantId) {
      config.headers['X-Restaurant-Id'] = restaurantId
    }

    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor - Handle errors and transform data
apiClient.interceptors.response.use(
  (response) => {
    // Auto-extract data from server response format { success: true, data: [...] }
    // Handle both { data: ... } and { success: true, data: ... } formats
    if (response.data && typeof response.data === 'object') {
      if ('success' in response.data && 'data' in response.data) {
        response.data = response.data.data
      } else if ('data' in response.data && !('success' in response.data)) {
        response.data = response.data.data
      }
    }
    return response
  },
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Don't redirect for auth endpoints (login, etc.)
      const url = error.config?.url || ''
      if (!url.includes('/auth/')) {
        // Clear auth data from localStorage
        localStorage.removeItem('auth_token')
        localStorage.removeItem('user')
        localStorage.removeItem('restaurant_id')
        localStorage.removeItem('license_key')
        // Clear Zustand persisted state
        localStorage.removeItem('auth-storage')
        localStorage.removeItem('restaurant-storage')
        // Use basename /portal for redirect
        window.location.href = '/portal/login'
      }
    }

    return Promise.reject(error)
  }
)

export default apiClient
