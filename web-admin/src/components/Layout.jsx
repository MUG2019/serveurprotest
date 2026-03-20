import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, UtensilsCrossed, FolderOpen, Users, MapPin,
  CreditCard, Receipt, Package, Settings, FileText, LogOut, RefreshCw, ChevronDown,
  Banknote, DollarSign, ShoppingCart, Award, AlertTriangle, Smartphone, Database,
  ClipboardCheck, CalendarDays, ShoppingBag, Cloud, ChevronLeft, ChevronRight
} from 'lucide-react';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Tableau de bord' },
  { to: '/menu', icon: UtensilsCrossed, label: 'Menu' },
  { to: '/categories', icon: FolderOpen, label: 'Catégories' },
  { to: '/users', icon: Users, label: 'Utilisateurs' },
  { to: '/cloud-staff', icon: Cloud, label: 'Personnel Cloud' },
  { to: '/zones', icon: MapPin, label: 'Zones & Tables' },
  { to: '/reservations', icon: CalendarDays, label: 'Réservations' },
  { to: '/takeaway', icon: ShoppingBag, label: 'À emporter' },
  { to: '/stock', icon: Package, label: 'Stock' },
  { to: '/stock-audit', icon: ClipboardCheck, label: 'Audit Stock' },
  { to: '/expenses', icon: Receipt, label: 'Dépenses' },
  { to: '/payment-methods', icon: CreditCard, label: 'Paiements' },
  { to: '/cash-management', icon: Banknote, label: 'Caisse' },
  { to: '/finance', icon: DollarSign, label: 'Finance' },
  { to: '/sales-history', icon: ShoppingCart, label: 'Ventes' },
  { to: '/staff-performance', icon: Award, label: 'Performance' },
  { to: '/alerts', icon: AlertTriangle, label: 'Alertes' },
  { to: '/connected-devices', icon: Smartphone, label: 'Appareils' },
  { to: '/backups', icon: Database, label: 'Sauvegardes' },
  { to: '/settings', icon: Settings, label: 'Paramètres' },
  { to: '/audit-logs', icon: FileText, label: 'Audit' },
  { to: '/sync-status', icon: RefreshCw, label: 'Sync' },
];

export default function Layout() {
  const { user, restaurants, selectedRestaurant, selectRestaurant, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem('sidebarCollapsed') === 'true';
  });

  const currentRestaurant = restaurants.find((r) => r.id === selectedRestaurant);

  const toggleSidebar = () => {
    const newState = !sidebarCollapsed;
    setSidebarCollapsed(newState);
    localStorage.setItem('sidebarCollapsed', newState.toString());
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className={`${sidebarCollapsed ? 'w-16' : 'w-64'} bg-white border-r border-gray-200 flex flex-col transition-all duration-300 relative`}>
        {/* Toggle Button */}
        <button
          onClick={toggleSidebar}
          className="absolute -right-3 top-6 bg-indigo-600 text-white rounded-full p-1 shadow-lg hover:bg-indigo-700 transition-colors z-10"
          title={sidebarCollapsed ? 'Ouvrir le menu' : 'Fermer le menu'}
        >
          {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        <div className={`p-4 border-b border-gray-200 ${sidebarCollapsed ? 'px-2' : ''}`}>
          {sidebarCollapsed ? (
            <div className="flex justify-center">
              <LayoutDashboard className="w-6 h-6 text-indigo-600" />
            </div>
          ) : (
            <>
              <h1 className="text-lg font-bold text-indigo-600">Portail Admin</h1>
              {restaurants.length > 1 ? (
                <div className="relative mt-2">
                  <select
                    value={selectedRestaurant || ''}
                    onChange={(e) => selectRestaurant(e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded-md px-2 py-1.5 bg-white appearance-none pr-8"
                  >
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 top-2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              ) : (
                <p className="text-sm text-gray-500 mt-1">{currentRestaurant?.name || 'Aucun restaurant'}</p>
              )}
            </>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto py-2">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={sidebarCollapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center ${sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-2.5 text-sm transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 font-medium border-r-2 border-indigo-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {!sidebarCollapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className={`p-4 border-t border-gray-200 ${sidebarCollapsed ? 'px-2' : ''}`}>
          {!sidebarCollapsed && (
            <div className="text-sm text-gray-500 mb-2">{user?.fullName || user?.username}</div>
          )}
          <button
            onClick={handleLogout}
            title={sidebarCollapsed ? 'Déconnexion' : undefined}
            className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2'} text-sm text-red-600 hover:text-red-700 w-full`}
          >
            <LogOut className="w-4 h-4" />
            {!sidebarCollapsed && <span>Déconnexion</span>}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
