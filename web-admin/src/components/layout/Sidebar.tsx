/**
 * Sidebar Component
 * Main navigation sidebar with collapsible state
 */

import { NavLink, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard,
  ShoppingCart,
  Wallet,
  UtensilsCrossed,
  Grid3X3,
  Users,
  Receipt,
  CreditCard,
  Smartphone,
  Bell,
  FileText,
  Database,
  Package,
  ClipboardList,
  BarChart3,
  Settings,
  Building2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  FolderOpen,
  X,
  Award,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'

interface NavItem {
  path: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: number
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const navigation: NavGroup[] = [
  {
    title: 'Tableau de bord',
    items: [
      { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Ventes',
    items: [
      { path: '/sales', label: 'Historique Ventes', icon: ShoppingCart },
      { path: '/cash', label: 'Gestion Caisse', icon: Wallet },
    ],
  },
  {
    title: 'Menu',
    items: [
      { path: '/menu', label: 'Articles Menu', icon: UtensilsCrossed },
      { path: '/categories', label: 'Catégories', icon: Grid3X3 },
    ],
  },
  {
    title: 'Restaurant',
    items: [
      { path: '/tables', label: 'Tables', icon: Grid3X3 },
      { path: '/zones', label: 'Zones', icon: MapPin },
      { path: '/users', label: 'Utilisateurs', icon: Users },
    ],
  },
  {
    title: 'Finance',
    items: [
      { path: '/expenses', label: 'Dépenses', icon: Receipt },
      { path: '/expense-categories', label: 'Catég. Dépenses', icon: FolderOpen },
      { path: '/payment-methods', label: 'Méthodes Paiement', icon: CreditCard },
      { path: '/finance', label: 'Finance', icon: BarChart3 },
    ],
  },
  {
    title: 'Stock',
    items: [
      { path: '/stock-stats', label: 'Stats Stock', icon: Package },
      { path: '/stock-audit', label: 'Audit Stock', icon: ClipboardList },
    ],
  },
  {
    title: 'Système',
    items: [
      { path: '/devices', label: 'Appareils', icon: Smartphone },
      { path: '/alerts', label: 'Alertes', icon: Bell },
      { path: '/audit-logs', label: 'Journaux', icon: FileText },
      { path: '/backups', label: 'Sauvegardes', icon: Database },
    ],
  },
  {
    title: 'Rapports',
    items: [
      { path: '/reports', label: 'Rapports', icon: BarChart3 },
      { path: '/staff-performance', label: 'Performance Équipe', icon: Award },
    ],
  },
  {
    title: 'Paramètres',
    items: [
      { path: '/settings', label: 'Paramètres', icon: Settings },
      { path: '/restaurant-info', label: 'Info Restaurant', icon: Building2 },
    ],
  },
]

export function Sidebar() {
  const location = useLocation()
  const { sidebarCollapsed, sidebarMobileOpen, toggleSidebar, closeMobileSidebar } = useUIStore()

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-slate-700">
        <AnimatePresence mode="wait">
          {!sidebarCollapsed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center">
                <UtensilsCrossed className="h-5 w-5 text-white" />
              </div>
              <span className="font-bold text-white text-lg">ServeurPro</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collapse button (desktop) */}
        <button
          onClick={toggleSidebar}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-5 w-5" />
          ) : (
            <ChevronLeft className="h-5 w-5" />
          )}
        </button>

        {/* Close button (mobile) */}
        <button
          onClick={closeMobileSidebar}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
        {navigation.map((group) => (
          <div key={group.title}>
            {!sidebarCollapsed && (
              <h3 className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {group.title}
              </h3>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon
                const isActive = location.pathname === item.path

                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      onClick={closeMobileSidebar}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors relative',
                        isActive
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                      )}
                    >
                      <Icon className="h-5 w-5 flex-shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="text-sm font-medium truncate">
                          {item.label}
                        </span>
                      )}
                      {item.badge && !sidebarCollapsed && (
                        <span className="ml-auto px-2 py-0.5 text-xs font-medium bg-red-500 text-white rounded-full">
                          {item.badge}
                        </span>
                      )}
                      {isActive && (
                        <motion.div
                          layoutId="activeNav"
                          className="absolute inset-0 bg-emerald-600 rounded-lg -z-10"
                          transition={{ duration: 0.2 }}
                        />
                      )}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarCollapsed ? 80 : 256 }}
        transition={{ duration: 0.2 }}
        className="hidden lg:flex flex-col fixed left-0 top-0 h-screen bg-slate-800 z-30"
      >
        {sidebarContent}
      </motion.aside>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {sidebarMobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeMobileSidebar}
              className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: -256 }}
              animate={{ x: 0 }}
              exit={{ x: -256 }}
              transition={{ duration: 0.2 }}
              className="fixed left-0 top-0 h-screen w-64 bg-slate-800 z-50 lg:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}

export default Sidebar
