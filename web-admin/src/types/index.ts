/**
 * TypeScript Types
 * Shared types for the web-admin application
 */

// ===== Auth Types =====
export interface User {
  id: number
  username: string
  name: string
  role: 'admin' | 'manager' | 'server' | 'kitchen' | 'cashier'
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  restaurantId: string | null
  licenseKey: string | null
}

export interface LoginCredentials {
  username: string
  password: string
}

// ===== Restaurant Types =====
export interface Restaurant {
  id: string
  name: string
  address?: string
  phone?: string
  email?: string
  currency: string
  timezone: string
  logo?: string
  taxRate: number
  serviceChargeRate: number
  createdAt: string
  updatedAt: string
}

// ===== Menu Types =====
export interface Category {
  id: number
  name: string
  color?: string
  icon?: string
  sortOrder: number
  active: boolean
  createdAt: string
}

export interface MenuItem {
  id: number
  name: string
  description?: string
  price: number
  categoryId: number
  category?: Category
  image?: string
  available: boolean
  preparationTime?: number
  ingredients?: Ingredient[]
  createdAt: string
  updatedAt: string
}

// ===== Order Types =====
export type OrderStatus = 'new' | 'preparing' | 'ready' | 'served' | 'cancelled'
export type OrderType = 'dine_in' | 'takeaway' | 'delivery'

export interface OrderItem {
  id: number
  menuItemId: number
  menuItem?: MenuItem
  name: string
  price: number
  quantity: number
  notes?: string
  status: OrderStatus
}

export interface Order {
  id: string
  tableName?: string
  orderType: OrderType
  status: OrderStatus
  items: OrderItem[]
  subtotal: number
  tax: number
  serviceCharge: number
  total: number
  notes?: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

// ===== Table Types =====
export type TableStatus = 'free' | 'occupied' | 'reserved'

export interface Table {
  id: number
  name: string
  capacity: number
  status: TableStatus
  zoneId?: number
  zone?: Zone
  currentSession?: BillSession
}

export interface Zone {
  id: number
  name: string
  color?: string
  tables?: Table[]
}

// ===== Bill Session Types =====
export interface BillSession {
  id: string
  tableName: string
  serverName: string
  customersCount: number
  status: 'open' | 'pending_payment' | 'paid'
  orders: Order[]
  total: number
  paidAmount: number
  createdAt: string
  closedAt?: string
  paidAt?: string
}

// ===== Finance Types =====
export interface CashMovement {
  id: number
  type: 'deposit' | 'withdrawal' | 'sale' | 'adjustment'
  amount: number
  description?: string
  reference?: string
  createdBy: string
  createdAt: string
}

export interface Expense {
  id: number
  categoryId: number
  category?: ExpenseCategory
  amount: number
  description: string
  date: string
  receiptUrl?: string
  createdBy: string
  createdAt: string
}

export interface ExpenseCategory {
  id: number
  name: string
  color?: string
  icon?: string
}

export interface PaymentMethod {
  id: number
  name: string
  type: 'cash' | 'card' | 'mobile_money' | 'other'
  active: boolean
  icon?: string
}

// ===== Stock Types =====
export interface Ingredient {
  id: number
  name: string
  unit: string
  currentStock: number
  minimumStock: number
  costPerUnit: number
  supplierId?: number
  supplier?: Supplier
}

export interface Supplier {
  id: number
  name: string
  contact?: string
  phone?: string
  email?: string
  address?: string
}

export interface StockMovement {
  id: number
  ingredientId: number
  ingredient?: Ingredient
  type: 'purchase' | 'consumption' | 'waste' | 'adjustment'
  quantity: number
  unitCost?: number
  notes?: string
  createdBy: string
  createdAt: string
}

// ===== Device Types =====
export interface Device {
  id: string
  deviceId: string
  deviceName: string
  deviceType: 'admin' | 'server' | 'kitchen' | 'cashier'
  lastSeen: string
  isOnline: boolean
}

// ===== Alert Types =====
export interface Alert {
  id: number
  type: 'stock_low' | 'order_delayed' | 'system' | 'info'
  title: string
  message: string
  read: boolean
  createdAt: string
}

// ===== Audit Log Types =====
export interface AuditLog {
  id: number
  action: string
  entity: string
  entityId: string
  oldValue?: Record<string, unknown>
  newValue?: Record<string, unknown>
  userId: number
  user?: User
  ipAddress?: string
  createdAt: string
}

// ===== Backup Types =====
export interface Backup {
  id: string
  filename: string
  size: number
  type: 'manual' | 'automatic'
  status: 'completed' | 'failed' | 'in_progress'
  createdBy?: string
  createdAt: string
}

// ===== Dashboard Types =====
export interface DashboardStats {
  // Basic stats
  todaySales?: number
  todayOrders?: number
  averageTicket?: number
  occupancyRate?: number
  pendingOrders?: number

  // Filtered stats structure (from /api/stats/filtered)
  sales?: {
    total_sales?: number
    total_orders?: number
    average_order?: number
    served_orders?: number
    served_revenue?: number
    active_orders?: number
    cancelled_orders?: number
  }

  // Period summaries (from /api/stats/dashboard)
  today?: {
    revenue?: number
    orders?: number
    served_orders?: number
    served_revenue?: number
    active_orders?: number
    cancelled_orders?: number
    average_order?: number
  }
  week?: {
    revenue?: number
    orders?: number
    served_orders?: number
    served_revenue?: number
  }
  month?: {
    revenue?: number
    orders?: number
    served_orders?: number
    served_revenue?: number
  }

  // Week/Month sales (alternative format)
  weekSales?: number
  weekOrders?: number
  monthSales?: number
  monthOrders?: number

  // Cash balance
  cash?: {
    balance?: number
  }

  // Tables
  tables?: {
    total?: number
    occupied?: number
    free?: number
  }

  // Devices
  devices?: {
    total?: number
    online?: number
  }

  // Alerts
  alerts?: {
    unread?: number
  }

  // Charts data
  topItems?: { name: string; quantity: number; revenue: number }[]
  hourlyRevenue?: { hour: number; revenue: number }[]
  ordersByType?: { type: OrderType; count: number; revenue?: number }[]
  paymentStats?: { method: string; count: number; amount: number }[]

  // Daily data for charts
  daily?: { date: string; revenue: number; orders: number }[]

  // Expenses
  expenses?: {
    items?: { category: string; amount: number }[]
    total?: number
  }

  // Profit
  profit?: number
}

// ===== Report Types =====
export interface ReportFilters {
  startDate: Date
  endDate: Date
  groupBy?: 'day' | 'week' | 'month'
}

// ===== API Response Types =====
export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

// ===== Form Types =====
export interface SelectOption {
  value: string | number
  label: string
}

// ===== Socket Event Types =====
export interface SocketEvents {
  order_created: Order
  order_updated: Order
  menu_updated: MenuItem
  menu_item_created: MenuItem
  menu_item_deleted: { itemId: number }
  table_updated: Table
  tables_reset: { tables: Table[] }
  zone_created: Zone
  zone_updated: Zone
  zone_deleted: { id: number }
  bill_session_created: BillSession
  bill_session_updated: BillSession
  bill_session_closed: BillSession
  bill_session_paid: BillSession
  stock_updated: { type: string; data: StockMovement }
  device_list_updated: { devices: Device[] }
}
