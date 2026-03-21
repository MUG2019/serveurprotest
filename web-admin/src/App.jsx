import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import PageLoader from './components/PageLoader';

// Chargement dynamique des pages (code-splitting)
// Aligné avec les écrans admin mobile
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Menu = lazy(() => import('./pages/Menu'));
const Categories = lazy(() => import('./pages/Categories'));
const Users = lazy(() => import('./pages/Users'));
const Zones = lazy(() => import('./pages/Zones'));
const Expenses = lazy(() => import('./pages/Expenses'));
const PaymentMethods = lazy(() => import('./pages/PaymentMethods'));
const Settings = lazy(() => import('./pages/Settings'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const CashManagement = lazy(() => import('./pages/CashManagement'));
const Finance = lazy(() => import('./pages/Finance'));
const SalesHistory = lazy(() => import('./pages/SalesHistory'));
const StaffPerformance = lazy(() => import('./pages/StaffPerformance'));
const Alerts = lazy(() => import('./pages/Alerts'));
const ConnectedDevices = lazy(() => import('./pages/ConnectedDevices'));
const Backups = lazy(() => import('./pages/Backups'));
const StockAudit = lazy(() => import('./pages/StockAudit'));
const CloudStaff = lazy(() => import('./pages/CloudStaff'));
const Reports = lazy(() => import('./pages/Reports/ReportsPage'));

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="menu" element={<Menu />} />
            <Route path="categories" element={<Categories />} />
            <Route path="users" element={<Users />} />
            <Route path="cloud-staff" element={<CloudStaff />} />
            <Route path="zones" element={<Zones />} />
            <Route path="stock" element={<StockAudit />} />
            <Route path="expenses" element={<Expenses />} />
            <Route path="payment-methods" element={<PaymentMethods />} />
            <Route path="cash-management" element={<CashManagement />} />
            <Route path="finance" element={<Finance />} />
            <Route path="reports" element={<Reports />} />
            <Route path="sales-history" element={<SalesHistory />} />
            <Route path="staff-performance" element={<StaffPerformance />} />
            <Route path="alerts" element={<Alerts />} />
            <Route path="connected-devices" element={<ConnectedDevices />} />
            <Route path="backups" element={<Backups />} />
            <Route path="settings" element={<Settings />} />
            <Route path="audit-logs" element={<AuditLogs />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
