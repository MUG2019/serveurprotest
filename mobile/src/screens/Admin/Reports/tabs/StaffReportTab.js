/**
 * StaffReportTab - Onglet Performance Personnel
 * KPIs, classement avec médailles, barres de progression, détail par employé
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { colors } from '../../../../theme/colors';
import { typography } from '../../../../theme/typography';
import { spacing, borderRadius, shadows } from '../../../../theme/spacing';
import { ReportKPICard } from '../../../../components/reports';
import Icon from '../../../../components/ui/Icon';

const MEDALS = ['🥇', '🥈', '🥉'];

const StaffReportTab = ({ data, loading, currency = 'GNF' }) => {
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [showModal, setShowModal] = useState(false);

  if (!data) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Chargement des données...</Text>
      </View>
    );
  }

  const { staff, summary } = data;

  // Tri par CA décroissant
  const sortedStaff = [...staff].sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0));
  const maxRevenue = sortedStaff[0]?.total_revenue || 1;

  const handleStaffPress = (member) => {
    setSelectedStaff(member);
    setShowModal(true);
  };

  const renderProgressBar = (value, max) => {
    const percentage = Math.min((value / max) * 100, 100);
    return (
      <View style={styles.progressBarContainer}>
        <View style={[styles.progressBar, { width: `${percentage}%` }]} />
      </View>
    );
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* KPIs Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Indicateurs Personnel</Text>
        <View style={styles.kpiGrid}>
          <ReportKPICard
            title="Staff Total"
            value={summary.totalStaff}
            icon="users"
            iconColor="#8B5CF6"
            format="number"
          />
          <ReportKPICard
            title="Staff Actif"
            value={summary.activeStaff}
            icon="user-check"
            iconColor={colors.success}
            format="number"
          />
          <ReportKPICard
            title="Commandes"
            value={summary.totalOrders}
            icon="shopping-cart"
            iconColor={colors.info}
            format="number"
          />
          <ReportKPICard
            title="CA Total"
            value={summary.totalRevenue}
            icon="trending-up"
            iconColor={colors.success}
            format="currency"
            currency={currency}
          />
        </View>
      </View>

      {/* Staff Ranking */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Classement Personnel</Text>

        {sortedStaff.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Icon name="users" size={32} color={colors.textTertiary} />
            <Text style={styles.emptyText}>Aucune donnée personnel pour cette période</Text>
          </View>
        ) : (
          <View style={styles.rankingContainer}>
            {sortedStaff.map((member, index) => (
              <TouchableOpacity
                key={member.id || index}
                style={[
                  styles.staffCard,
                  index < 3 && styles.topStaffCard,
                  index === 0 && styles.firstPlace,
                  index === 1 && styles.secondPlace,
                  index === 2 && styles.thirdPlace,
                ]}
                onPress={() => handleStaffPress(member)}
                activeOpacity={0.7}
              >
                <View style={styles.staffRank}>
                  {index < 3 ? (
                    <Text style={styles.medalText}>{MEDALS[index]}</Text>
                  ) : (
                    <Text style={styles.rankNumber}>{index + 1}</Text>
                  )}
                </View>

                <View style={styles.staffInfo}>
                  <Text style={styles.staffName} numberOfLines={1}>
                    {member.server_name || member.name || 'Inconnu'}
                  </Text>
                  <View style={styles.staffStats}>
                    <View style={styles.statItem}>
                      <Icon name="shopping-cart" size={12} color={colors.textTertiary} />
                      <Text style={styles.statText}>{member.orders_count || 0}</Text>
                    </View>
                    <View style={styles.statItem}>
                      <Icon name="package" size={12} color={colors.textTertiary} />
                      <Text style={styles.statText}>{member.items_sold || 0}</Text>
                    </View>
                  </View>
                  {renderProgressBar(member.total_revenue || 0, maxRevenue)}
                </View>

                <View style={styles.staffRevenue}>
                  <Text style={styles.revenueAmount}>
                    {Number(member.total_revenue || 0).toLocaleString('fr-FR')}
                  </Text>
                  <Text style={styles.revenueCurrency}>{currency}</Text>
                </View>

                <Icon name="chevron-right" size={16} color={colors.textTertiary} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Bottom spacing */}
      <View style={styles.bottomSpacing} />

      {/* Staff Detail Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Détail Employé</Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Icon name="x" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {selectedStaff && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalBody}>
                  {/* Staff Avatar/Name */}
                  <View style={styles.staffDetailHeader}>
                    <View style={styles.avatarCircle}>
                      <Text style={styles.avatarText}>
                        {(selectedStaff.server_name || selectedStaff.name || 'I')[0].toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.staffDetailName}>
                      {selectedStaff.server_name || selectedStaff.name || 'Inconnu'}
                    </Text>
                    {sortedStaff.indexOf(selectedStaff) < 3 && (
                      <Text style={styles.medalLarge}>
                        {MEDALS[sortedStaff.indexOf(selectedStaff)]}
                      </Text>
                    )}
                  </View>

                  {/* Stats Grid */}
                  <View style={styles.detailStatsGrid}>
                    <View style={styles.detailStatCard}>
                      <Icon name="shopping-cart" size={20} color={colors.info} />
                      <Text style={styles.detailStatValue}>{selectedStaff.orders_count || 0}</Text>
                      <Text style={styles.detailStatLabel}>Commandes</Text>
                    </View>
                    <View style={styles.detailStatCard}>
                      <Icon name="package" size={20} color="#8B5CF6" />
                      <Text style={styles.detailStatValue}>{selectedStaff.items_sold || 0}</Text>
                      <Text style={styles.detailStatLabel}>Articles</Text>
                    </View>
                    <View style={styles.detailStatCard}>
                      <Icon name="trending-up" size={20} color={colors.success} />
                      <Text style={styles.detailStatValue}>
                        {Number(selectedStaff.total_revenue || 0).toLocaleString('fr-FR')} {currency}
                      </Text>
                      <Text style={styles.detailStatLabel}>CA Total</Text>
                    </View>
                    <View style={styles.detailStatCard}>
                      <Icon name="shopping-bag" size={20} color={colors.warning} />
                      <Text style={styles.detailStatValue}>
                        {selectedStaff.orders_count > 0
                          ? Math.round((selectedStaff.total_revenue || 0) / selectedStaff.orders_count).toLocaleString('fr-FR')
                          : 0} {currency}
                      </Text>
                      <Text style={styles.detailStatLabel}>Panier Moyen</Text>
                    </View>
                  </View>

                  {/* Performance Bar */}
                  <View style={styles.performanceSection}>
                    <Text style={styles.performanceLabel}>Performance relative</Text>
                    <View style={styles.performanceBarContainer}>
                      <View
                        style={[
                          styles.performanceBar,
                          { width: `${Math.round((selectedStaff.total_revenue || 0) / maxRevenue * 100)}%` }
                        ]}
                      />
                    </View>
                    <Text style={styles.performanceText}>
                      {Math.round((selectedStaff.total_revenue || 0) / maxRevenue * 100)}% du meilleur CA
                    </Text>
                  </View>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  section: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.text,
    marginBottom: spacing.md,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  emptyContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    ...typography.body2,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  rankingContainer: {
    gap: spacing.sm,
  },
  staffCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    ...shadows.sm,
  },
  topStaffCard: {
    borderWidth: 2,
  },
  firstPlace: {
    borderColor: '#FFD700',
    backgroundColor: '#FFFEF0',
  },
  secondPlace: {
    borderColor: '#C0C0C0',
    backgroundColor: '#FAFAFA',
  },
  thirdPlace: {
    borderColor: '#CD7F32',
    backgroundColor: '#FFF8F0',
  },
  staffRank: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.round,
    backgroundColor: colors.backgroundAlt,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  medalText: {
    fontSize: 20,
  },
  rankNumber: {
    ...typography.body1Medium,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  staffInfo: {
    flex: 1,
    marginRight: spacing.md,
  },
  staffName: {
    ...typography.body1Medium,
    color: colors.text,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  staffStats: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  progressBarContainer: {
    height: 4,
    backgroundColor: colors.backgroundAlt,
    borderRadius: borderRadius.round,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: borderRadius.round,
  },
  staffRevenue: {
    alignItems: 'flex-end',
    marginRight: spacing.sm,
  },
  revenueAmount: {
    ...typography.body1Medium,
    color: colors.success,
    fontWeight: '700',
  },
  revenueCurrency: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  bottomSpacing: {
    height: spacing.massive,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.text,
  },
  modalBody: {
    padding: spacing.lg,
  },
  staffDetailHeader: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatarText: {
    ...typography.h3,
    color: colors.textWhite,
    fontWeight: '700',
  },
  staffDetailName: {
    ...typography.h5,
    color: colors.text,
  },
  medalLarge: {
    fontSize: 32,
    marginTop: spacing.sm,
  },
  detailStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  detailStatCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: colors.backgroundAlt,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailStatValue: {
    ...typography.h5,
    color: colors.text,
    fontWeight: '700',
  },
  detailStatLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  performanceSection: {
    backgroundColor: colors.backgroundAlt,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
  },
  performanceLabel: {
    ...typography.captionMedium,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
  },
  performanceBarContainer: {
    height: 8,
    backgroundColor: colors.border,
    borderRadius: borderRadius.round,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  performanceBar: {
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: borderRadius.round,
  },
  performanceText: {
    ...typography.caption,
    color: colors.textTertiary,
    textAlign: 'center',
  },
});

export default StaffReportTab;
