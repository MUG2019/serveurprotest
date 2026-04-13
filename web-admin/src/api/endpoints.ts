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

// Dashboard & Stats (cloudSync routes)
export const STATS = {
  DASHBOARD: '/stats/dashboard',
  FILTERED: '/stats/filtered',
  PAYMENT_STATS: '/stats/payment-stats',
  ORDER_TYPE_STATS: '/stats/order-type-stats',
  DAILY_REVENUE: '/stats/daily',
  TOP_ITEMS: '/stats/top-items',
  STAFF_PERFORMANCE: '/stats/staff-performance',
} as const

// Orders
export const ORDERS = {
  LIST: '/orders',
  BY_ID: (id: string) => `/orders/${id}`,
  BY_STATUS: (status: string) => `/orders?status=${status}`,
  ACTIVE: '/orders/active',
  FILTERED: '/orders/filtered',
} as const

// Menu (aligned with mobile: /api/menu)
export const MENU = {
  ITEMS: '/menu',
  BY_ID: (id: number) => `/menu/${id}`,
  BY_CATEGORY: (categoryId: number) => `/menu?categoryId=${categoryId}`,
  TOGGLE_AVAILABILITY: (id: number) => `/menu/${id}/availability`,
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

// Cash Management (cloudSync routes)
export const CASH = {
  BALANCE: '/cash/balance',
  MOVEMENTS: '/cash/movements',
  TRANSFER_TO_STOCK: '/cash/transfer-to-stock',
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

// Devices (aligned with mobile: /api/cloud-admin/connected-devices)
export const DEVICES = {
  LIST: '/connected-devices',
  BY_ID: (id: string) => `/connected-devices/${id}`,
  UPDATE_TYPE: (id: string) => `/connected-devices/${id}/type`,
} as const

// Alerts (cloudSync routes - mounted at /api/cloud)
export const ALERTS = {
  LIST: '/cloud/alerts',
  BY_ID: (id: number) => `/cloud/alerts/${id}`,
  MARK_READ: (id: number) => `/cloud/alerts/${id}/read`,
  MARK_ALL_READ: '/cloud/alerts/mark-all-read',
  UNREAD_COUNT: '/cloud/alerts/unread',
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

// Stock (cloudSync routes - aligned with mobile, mounted at /api/cloud)
export const STOCK = {
  STATS: '/cloud/stock/stats',
  CASH: '/cloud/stock/cash',
  INGREDIENTS: '/cloud/stock/ingredients',
  SUPPLIERS: '/cloud/stock/suppliers',
  PURCHASES: '/cloud/stock/purchases',
  PURCHASES_STATS: '/cloud/stock/purchases/stats',
  OUTPUTS: '/cloud/stock/outputs',
  OUTPUTS_STATS: '/cloud/stock/outputs/stats',
  ALERTS: '/cloud/stock/alerts',
  AUDIT: '/cloud/stock/audit',
  AUDIT_STATS: '/cloud/stock/audit/stats',
  LOW_STOCK: '/cloud/stock/low-stock',
  MOVEMENTS: '/cloud/stock/movements',
  WASTE: '/cloud/stock/waste',
  WASTE_STATS: '/cloud/stock/waste/stats',
  WASTE_REASONS: '/cloud/stock/waste-reasons',
  NOTIFICATIONS: '/cloud/stock/notifications',
} as const

// Reports (using stats routes)
export const REPORTS = {
  SALES: '/stats/filtered',
  FINANCE: '/stats/finance/report',
  FINANCE_EXCEL: '/stats/finance/export-excel',
  STAFF: '/stats/staff-performance',
} as const

// Settings
export const SETTINGS = {
  GET: '/settings',
  UPDATE: '/settings',
  RESTAURANT_INFO: '/restaurant',  // PUT /restaurant for updates
} as const

// Bill Sessions
export const BILL_SESSIONS = {
  LIST: '/bill-sessions',
  BY_ID: (id: string) => `/bill-sessions/${id}`,
  BY_TABLE: (tableName: string) => `/bill-sessions/table/${tableName}`,
  CLOSE: (id: string) => `/bill-sessions/${id}/close`,
  PAY: (id: string) => `/bill-sessions/${id}/pay`,
} as const
