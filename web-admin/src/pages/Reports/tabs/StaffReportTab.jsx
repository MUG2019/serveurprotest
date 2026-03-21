/**
 * StaffReportTab - Onglet Performance Personnel pour web
 * KPIs, classement avec médailles, barres de progression, détail par employé
 */
import React, { useState } from 'react';
import { Users, UserCheck, ShoppingCart, TrendingUp, Package, ShoppingBag, ChevronRight, X } from 'lucide-react';
import { ReportKPICard } from '../../../components/reports';

const MEDALS = ['🥇', '🥈', '🥉'];

const StaffReportTab = ({ data, loading }) => {
  const [selectedStaff, setSelectedStaff] = useState(null);

  if (!data) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-500">
        Chargement des données...
      </div>
    );
  }

  const { staff, summary } = data;

  // Tri par CA décroissant
  const sortedStaff = [...staff].sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0));
  const maxRevenue = sortedStaff[0]?.total_revenue || 1;

  const getProgressWidth = (value) => {
    return Math.min((value / maxRevenue) * 100, 100);
  };

  const getPlaceBorderColor = (index) => {
    if (index === 0) return 'border-yellow-400 bg-yellow-50';
    if (index === 1) return 'border-gray-300 bg-gray-50';
    if (index === 2) return 'border-amber-600 bg-amber-50';
    return 'border-transparent bg-white';
  };

  return (
    <div className="space-y-6">
      {/* KPIs Section */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Indicateurs Personnel</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <ReportKPICard
            title="Staff Total"
            value={summary.totalStaff}
            icon={Users}
            iconColor="text-purple-600"
            iconBgColor="bg-purple-50"
            format="number"
          />
          <ReportKPICard
            title="Staff Actif"
            value={summary.activeStaff}
            icon={UserCheck}
            iconColor="text-emerald-600"
            iconBgColor="bg-emerald-50"
            format="number"
          />
          <ReportKPICard
            title="Commandes"
            value={summary.totalOrders}
            icon={ShoppingCart}
            iconColor="text-blue-600"
            iconBgColor="bg-blue-50"
            format="number"
          />
          <ReportKPICard
            title="CA Total"
            value={summary.totalRevenue}
            icon={TrendingUp}
            iconColor="text-emerald-600"
            iconBgColor="bg-emerald-50"
            format="currency"
          />
        </div>
      </div>

      {/* Staff Ranking */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-3">Classement Personnel</h3>

        {sortedStaff.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 py-12 flex flex-col items-center justify-center text-gray-400">
            <Users className="w-8 h-8 mb-2" />
            <p className="text-sm">Aucune donnée personnel pour cette période</p>
          </div>
        ) : (
          <div className="space-y-2">
            {sortedStaff.map((member, index) => (
              <div
                key={member.id || index}
                onClick={() => setSelectedStaff(member)}
                className={`
                  flex items-center gap-3 p-3 rounded-lg cursor-pointer
                  border-2 shadow-sm transition-all hover:shadow-md
                  ${getPlaceBorderColor(index)}
                `}
              >
                {/* Rank */}
                <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                  {index < 3 ? (
                    <span className="text-xl">{MEDALS[index]}</span>
                  ) : (
                    <span className="text-sm font-semibold text-gray-500">{index + 1}</span>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate">
                    {member.server_name || member.name || 'Inconnu'}
                  </p>
                  <div className="flex gap-4 text-xs text-gray-500 mb-1">
                    <span className="flex items-center gap-1">
                      <ShoppingCart className="w-3 h-3" />
                      {member.orders_count || 0}
                    </span>
                    <span className="flex items-center gap-1">
                      <Package className="w-3 h-3" />
                      {member.items_sold || 0}
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${getProgressWidth(member.total_revenue || 0)}%` }}
                    />
                  </div>
                </div>

                {/* Revenue */}
                <div className="text-right shrink-0">
                  <p className="text-base font-bold text-emerald-600">
                    {Number(member.total_revenue || 0).toLocaleString('fr-FR')}
                  </p>
                  <p className="text-xs text-gray-400">F</p>
                </div>

                <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Staff Detail Modal */}
      {selectedStaff && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md max-h-[80vh] overflow-hidden">
            {/* Header */}
            <div className="flex justify-between items-center p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Détail Employé</h3>
              <button onClick={() => setSelectedStaff(null)} className="p-1 hover:bg-gray-100 rounded-full">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 overflow-y-auto">
              {/* Staff Avatar/Name */}
              <div className="text-center mb-6">
                <div className="w-16 h-16 rounded-full bg-emerald-500 flex items-center justify-center mx-auto mb-3">
                  <span className="text-2xl font-bold text-white">
                    {(selectedStaff.server_name || selectedStaff.name || 'I')[0].toUpperCase()}
                  </span>
                </div>
                <h4 className="text-xl font-semibold text-gray-900">
                  {selectedStaff.server_name || selectedStaff.name || 'Inconnu'}
                </h4>
                {sortedStaff.indexOf(selectedStaff) < 3 && (
                  <span className="text-3xl">{MEDALS[sortedStaff.indexOf(selectedStaff)]}</span>
                )}
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-3 mb-6">
                <div className="bg-gray-50 rounded-lg p-3 text-center">
                  <ShoppingCart className="w-5 h-5 text-blue-500 mx-auto mb-1" />
                  <p className="text-lg font-bold text-gray-900">{selectedStaff.orders_count || 0}</p>
                  <p className="text-xs text-gray-500">Commandes</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 text-center">
                  <Package className="w-5 h-5 text-purple-500 mx-auto mb-1" />
                  <p className="text-lg font-bold text-gray-900">{selectedStaff.items_sold || 0}</p>
                  <p className="text-xs text-gray-500">Articles</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 text-center">
                  <TrendingUp className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
                  <p className="text-lg font-bold text-gray-900">
                    {Number(selectedStaff.total_revenue || 0).toLocaleString('fr-FR')} F
                  </p>
                  <p className="text-xs text-gray-500">CA Total</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 text-center">
                  <ShoppingBag className="w-5 h-5 text-amber-500 mx-auto mb-1" />
                  <p className="text-lg font-bold text-gray-900">
                    {selectedStaff.orders_count > 0
                      ? Math.round((selectedStaff.total_revenue || 0) / selectedStaff.orders_count).toLocaleString('fr-FR')
                      : 0} F
                  </p>
                  <p className="text-xs text-gray-500">Panier Moyen</p>
                </div>
              </div>

              {/* Performance Bar */}
              <div className="bg-gray-50 rounded-lg p-4">
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">Performance relative</p>
                <div className="h-2 bg-gray-200 rounded-full overflow-hidden mb-2">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${Math.round((selectedStaff.total_revenue || 0) / maxRevenue * 100)}%` }}
                  />
                </div>
                <p className="text-xs text-gray-400 text-center">
                  {Math.round((selectedStaff.total_revenue || 0) / maxRevenue * 100)}% du meilleur CA
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffReportTab;
