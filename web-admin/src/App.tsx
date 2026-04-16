/**
 * App Component
 * Main application entry with routing
 */

import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@/lib/queryClient'
import { socketManager } from '@/lib/socket'
import { useAuthStore } from '@/stores/authStore'
import { useRestaurantStore } from '@/stores/restaurantStore'
import { useUIStore } from '@/stores/uiStore'
import { ToastProvider } from '@/components/ui/Toast'
import {
  MainLayout,
  AuthLayout,
  ProtectedRoute,
} from '@/components/layout'

// Pages
import { Login, Dashboard, Sales, Menu, Users, Cash, Settings, Reports } from '@/pages'

// Lazy loaded pages for code splitting
import { lazy, Suspense } from 'react'
import { Spinner } from '@/components/ui/Spinner'

const Categories = lazy(() => import('@/pages/Categories'))
const Tables = lazy(() => import('@/pages/Tables'))
const Zones = lazy(() => import('@/pages/Zones'))
const Expenses = lazy(() => import('@/pages/Expenses'))
const ExpenseCategories = lazy(() => import('@/pages/ExpenseCategories'))
const PaymentMethods = lazy(() => import('@/pages/PaymentMethods'))
const Finance = lazy(() => import('@/pages/Finance'))
const Devices = lazy(() => import('@/pages/Devices'))
const Alerts = lazy(() => import('@/pages/Alerts'))
const AuditLogs = lazy(() => import('@/pages/AuditLogs'))
const Backups = lazy(() => import('@/pages/Backups'))
const StockStats = lazy(() => import('@/pages/StockStats'))
const StockAudit = lazy(() => import('@/pages/StockAudit'))
const StaffPerformance = lazy(() => import('@/pages/StaffPerformance'))
const RestaurantInfo = lazy(() => import('@/pages/RestaurantInfo'))
const Profile = lazy(() => import('@/pages/Profile'))
const ChangePassword = lazy(() => import('@/pages/ChangePassword'))

// Loading fallback
function PageLoader() {
  return (
    <div className="flex items-center justify-center h-64">
      <Spinner size="lg" />
    </div>
  )
}

// Suspense wrapper
function SuspenseWrapper({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>
}

function AppContent() {
  const { isAuthenticated, checkAuth } = useAuthStore()
  const fetchRestaurantInfo = useRestaurantStore((state) => state.fetchRestaurantInfo)

  // Check auth on mount
  useEffect(() => {
    checkAuth()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Connect to socket and fetch restaurant info when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      socketManager.connect()
      // Fetch restaurant info to get currency and other settings
      fetchRestaurantInfo().then((info) => {
        // Sync currency from restaurant to UI store
        if (info?.currency) {
          useUIStore.getState().setCurrency(info.currency)
        }
      })
    } else {
      socketManager.disconnect()
    }

    return () => {
      socketManager.disconnect()
    }
  }, [isAuthenticated]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Routes>
      {/* Auth routes */}
      <Route element={<AuthLayout />}>
        <Route
          path="/login"
          element={
            isAuthenticated ? <Navigate to="/" replace /> : <Login />
          }
        />
      </Route>

      {/* Protected routes */}
      <Route
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/sales" element={<Sales />} />
        <Route path="/cash" element={<Cash />} />
        <Route path="/menu" element={<Menu />} />
        <Route
          path="/categories"
          element={
            <SuspenseWrapper>
              <Categories />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/tables"
          element={
            <SuspenseWrapper>
              <Tables />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/zones"
          element={
            <SuspenseWrapper>
              <Zones />
            </SuspenseWrapper>
          }
        />
        <Route path="/users" element={<Users />} />
        <Route
          path="/expenses"
          element={
            <SuspenseWrapper>
              <Expenses />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/expense-categories"
          element={
            <SuspenseWrapper>
              <ExpenseCategories />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/payment-methods"
          element={
            <SuspenseWrapper>
              <PaymentMethods />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/finance"
          element={
            <SuspenseWrapper>
              <Finance />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/devices"
          element={
            <SuspenseWrapper>
              <Devices />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/alerts"
          element={
            <SuspenseWrapper>
              <Alerts />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/audit-logs"
          element={
            <SuspenseWrapper>
              <AuditLogs />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/backups"
          element={
            <SuspenseWrapper>
              <Backups />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/stock-stats"
          element={
            <SuspenseWrapper>
              <StockStats />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/stock-audit"
          element={
            <SuspenseWrapper>
              <StockAudit />
            </SuspenseWrapper>
          }
        />
        <Route path="/reports" element={<Reports />} />
        <Route
          path="/staff-performance"
          element={
            <SuspenseWrapper>
              <StaffPerformance />
            </SuspenseWrapper>
          }
        />
        <Route path="/settings" element={<Settings />} />
        <Route
          path="/restaurant-info"
          element={
            <SuspenseWrapper>
              <RestaurantInfo />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/profile"
          element={
            <SuspenseWrapper>
              <Profile />
            </SuspenseWrapper>
          }
        />
        <Route
          path="/change-password"
          element={
            <SuspenseWrapper>
              <ChangePassword />
            </SuspenseWrapper>
          }
        />
      </Route>

      {/* Catch all - redirect to dashboard */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter basename="/portal">
          <AppContent />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
