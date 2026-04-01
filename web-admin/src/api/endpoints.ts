/**
 * API Endpoints
 * All API endpoint definitions matching mobile app
 */

// Auth endpoints
export const AUTH = {
  LOGIN: '/auth/cloud/login',
  LOGOUT: '/auth/cloud/logout',
  ME: '/auth/me',
  CHANGE_PASSWORD: '/auth/change-password',
} as const

// Dashboard & Stats
export const STATS = {
  DASHBOARD: '/stats/dashboard',
  FILTERED: '/stats/filtered',
  PAYMENT_STATS: '/stats/payment-stats',
  ORDER_TYPE_STATS: '/stats/order-type-stats',
  DAILY_REVENUE: '/stats/daily-revenue',
  TOP_ITEMS: '/stats/top-items',
} as const

// Orders
export const ORDERS = {
  LIST: '/orders',
  BY_ID: (id: string) => `/orders/${id}`,
  BY_STATUS: (status: string) => `/orders?status=${status}`,
  TODAY: '/orders/today',
  HISTORY: '/orders/history',
} as const

// Menu
export const MENU = {
  ITEMS: '/menu-items',
  BY_ID: (id: number) => `/menu-items/${id}`,
  BY_CATEGORY: (categoryId: number) => `/menu-items?categoryId=${categoryId}`,
  TOGGLE_AVAILABILITY: (id: number) => `/menu-items/${id}/toggle-availability`,
} as const

// Categories
export const CATEGORIES = {
  LIST: '/categories',
  BY_ID: (id: number) => `/categories/${id}`,
} as const

// Tables
export const TABLES = {
  LIST: '/tables',
  BY_ID: (id: number) => `/tables/${id}`,
  STATUS: (id: number) => `/tables/${id}/status`,
  RESET_ALL: '/tables/reset-all',
} as const

// Zones
export const ZONES = {
  LIST: '/zones',
  BY_ID: (id: number) => `/zones/${id}`,
} as const

// Users
export const USERS = {
  LIST: '/users',
  BY_ID: (id: number) => `/users/${id}`,
  TOGGLE_ACTIVE: (id: number) => `/users/${id}/toggle-active`,
} as const

// Cash Management
export const CASH = {
  BALANCE: '/cash/balance',
  MOVEMENTS: '/cash/movements',
  DEPOSIT: '/cash/deposit',
  WITHDRAWAL: '/cash/withdrawal',
  CLOSE_DAY: '/cash/close-day',
} as const

// Expenses
export const EXPENSES = {
  LIST: '/expenses',
  BY_ID: (id: number) => `/expenses/${id}`,
  CATEGORIES: '/expense-categories',
  CATEGORY_BY_ID: (id: number) => `/expense-categories/${id}`,
  STATS: '/expenses/stats',
} as const

// Payment Methods
export const PAYMENT_METHODS = {
  LIST: '/payment-methods',
  BY_ID: (id: number) => `/payment-methods/${id}`,
  TOGGLE_ACTIVE: (id: number) => `/payment-methods/${id}/toggle-active`,
} as const

// Devices
export const DEVICES = {
  LIST: '/devices',
  BY_ID: (id: string) => `/devices/${id}`,
  UPDATE_TYPE: (id: string) => `/devices/${id}/type`,
} as const

// Alerts
export const ALERTS = {
  LIST: '/alerts',
  BY_ID: (id: number) => `/alerts/${id}`,
  MARK_READ: (id: number) => `/alerts/${id}/read`,
  MARK_ALL_READ: '/alerts/read-all',
  UNREAD_COUNT: '/alerts/unread-count',
} as const

// Audit Logs
export const AUDIT_LOGS = {
  LIST: '/audit-logs',
  BY_ID: (id: number) => `/audit-logs/${id}`,
} as const

// Backups
export const BACKUPS = {
  LIST: '/backups',
  CREATE: '/backups/create',
  RESTORE: (id: string) => `/backups/${id}/restore`,
  DELETE: (id: string) => `/backups/${id}`,
  DOWNLOAD: (id: string) => `/backups/${id}/download`,
} as const

// Stock
export const STOCK = {
  STATS: '/stock/stats',
  AUDIT: '/stock/audit',
  INGREDIENTS: '/stock/ingredients',
  SUPPLIERS: '/stock/suppliers',
} as const

// Reports
export const REPORTS = {
  SALES: '/reports/sales',
  FINANCE: '/reports/finance',
  STOCK: '/reports/stock',
  STAFF: '/reports/staff',
  EXPORT_PDF: '/reports/export/pdf',
  EXPORT_EXCEL: '/reports/export/excel',
} as const

// Settings
export const SETTINGS = {
  GET: '/settings',
  UPDATE: '/settings',
  RESTAURANT_INFO: '/settings/restaurant',
} as const

// Bill Sessions
export const BILL_SESSIONS = {
  LIST: '/bill-sessions',
  BY_ID: (id: string) => `/bill-sessions/${id}`,
  BY_TABLE: (tableName: string) => `/bill-sessions/table/${tableName}`,
  CLOSE: (id: string) => `/bill-sessions/${id}/close`,
  PAY: (id: string) => `/bill-sessions/${id}/pay`,
} as const
