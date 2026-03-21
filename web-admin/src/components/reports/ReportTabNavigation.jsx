/**
 * ReportTabNavigation - Navigation par onglets pour les rapports web
 */
import React from 'react';
import { TrendingUp, Wallet, Users, Package } from 'lucide-react';

const REPORT_TABS = [
  { key: 'sales', label: 'Ventes', icon: TrendingUp, color: 'emerald' },
  { key: 'finance', label: 'Finance', icon: Wallet, color: 'blue' },
  { key: 'staff', label: 'Personnel', icon: Users, color: 'purple' },
  { key: 'stock', label: 'Stock', icon: Package, color: 'amber' },
];

const colorClasses = {
  emerald: {
    active: 'bg-emerald-50 border-emerald-500 text-emerald-700',
    icon: 'text-emerald-600',
  },
  blue: {
    active: 'bg-blue-50 border-blue-500 text-blue-700',
    icon: 'text-blue-600',
  },
  purple: {
    active: 'bg-purple-50 border-purple-500 text-purple-700',
    icon: 'text-purple-600',
  },
  amber: {
    active: 'bg-amber-50 border-amber-500 text-amber-700',
    icon: 'text-amber-600',
  },
};

const ReportTabNavigation = ({ selectedTab, onTabChange }) => {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-2 mb-4">
      <div className="flex gap-2 overflow-x-auto">
        {REPORT_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = selectedTab === tab.key;
          const colors = colorClasses[tab.color];

          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`
                flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm
                border-2 transition-all whitespace-nowrap
                ${isActive
                  ? colors.active
                  : 'bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100'
                }
              `}
            >
              <Icon className={`w-4 h-4 ${isActive ? colors.icon : 'text-gray-400'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ReportTabNavigation;
