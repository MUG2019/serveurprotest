/**
 * Ecran gestion des alertes stock
 * Visualiser, resoudre et generer les alertes automatiques
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl,
  StatusBar, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const StockAlertsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState('active'); // active, resolved, all
  const [checking, setChecking] = useState(false);

  useEffect(() => { loadData(); }, [filter]);

  const loadData = async () => {
    try {
      const params = filter !== 'all' ? `?status=${filter}` : '';
      const res = await fetchFromServer(`/api/stock/alerts${params}`);
      const data = await res.json();
      if (data.success) setAlerts(data.data || []);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les alertes' });
    } finally { setLoading(false); setRefreshing(false); }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); loadData(); }, [filter]);

  const handleCheckAlerts = async () => {
    setChecking(true);
    try {
      const res = await fetchFromServer('/api/stock/alerts/check', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: `${data.data?.new_alerts || 0} nouvelle(s) alerte(s) generee(s)` });
        loadData();
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Echec de la verification' });
    } finally { setChecking(false); }
  };

  const handleResolve = (alert) => {
    Alert.alert('Resoudre', `Marquer cette alerte comme resolue ?\n\n${alert.title || alert.message}`, [
      { text: 'Non', style: 'cancel' },
      { text: 'Oui', onPress: async () => {
        try {
          const res = await fetchFromServer(`/api/stock/alerts/${alert.id}/resolve`, { method: 'PATCH' });
          const data = await res.json();
          if (data.success) {
            Toast.show({ type: 'success', text1: 'Succes', text2: 'Alerte resolue' });
            loadData();
          } else throw new Error(data.error);
        } catch (error) {
          Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec' });
        }
      }},
    ]);
  };

  const getTypeConfig = (type) => {
    const configs = {
      low_stock: { icon: 'trendingDown', color: colors.warning, bg: colors.warningBg, label: 'Stock bas' },
      out_of_stock: { icon: 'alertCircle', color: colors.error, bg: colors.errorBg, label: 'Rupture' },
      expiring_soon: { icon: 'clock', color: colors.warning, bg: colors.warningBg, label: 'Expiration proche' },
      expired: { icon: 'xCircle', color: colors.error, bg: colors.errorBg, label: 'Expire' },
      overstock: { icon: 'trendingUp', color: colors.info, bg: colors.primaryBg, label: 'Surstock' },
      budget_exceeded: { icon: 'dollarSign', color: colors.error, bg: colors.errorBg, label: 'Budget depasse' },
      reorder_point: { icon: 'shoppingCart', color: colors.primary, bg: colors.primaryBg, label: 'Point de commande' },
    };
    return configs[type] || { icon: 'alertTriangle', color: colors.textSecondary, bg: colors.background, label: type };
  };

  const getSeverityBadge = (severity) => {
    switch (severity) {
      case 'critical': return <Badge variant="error" size="sm">Critique</Badge>;
      case 'high': return <Badge variant="warning" size="sm">Haute</Badge>;
      case 'medium': return <Badge variant="info" size="sm">Moyenne</Badge>;
      default: return <Badge variant="secondary" size="sm">Basse</Badge>;
    }
  };

  const renderAlertItem = ({ item }) => {
    const config = getTypeConfig(item.type);
    const isResolved = item.status === 'resolved';

    return (
      <Card variant="outlined" style={[styles.alertCard, isResolved && styles.alertCardResolved]}>
        <View style={styles.alertRow}>
          <View style={[styles.iconCircle, { backgroundColor: config.bg }]}>
            <Icon name={config.icon} size={20} color={config.color} />
          </View>
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <View style={styles.alertHeader}>
              <Badge variant={isResolved ? 'secondary' : 'warning'} size="sm">{config.label}</Badge>
              {getSeverityBadge(item.severity)}
            </View>
            <Text style={[styles.alertTitle, isResolved && styles.alertTitleResolved]}>
              {item.title || item.message}
            </Text>
            {item.details && <Text style={styles.alertDetails}>{item.details}</Text>}
            {item.ingredient_name && (
              <View style={styles.ingredientRow}>
                <Icon name="package" size={12} color={colors.textMuted} />
                <Text style={styles.ingredientText}>{item.ingredient_name}</Text>
                {item.current_quantity != null && (
                  <Text style={styles.qtyText}>Qte: {item.current_quantity} {item.unit || ''}</Text>
                )}
              </View>
            )}
            <Text style={styles.alertDate}>
              {new Date(item.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
        </View>
        {!isResolved && (
          <TouchableOpacity style={styles.resolveBtn} onPress={() => handleResolve(item)}>
            <Icon name="check" size={14} color={colors.success} />
            <Text style={styles.resolveBtnText}>Resoudre</Text>
          </TouchableOpacity>
        )}
      </Card>
    );
  };

  const activeCount = alerts.filter(a => a.status !== 'resolved').length;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="alertTriangle" size={isSmallScreen ? 20 : 24} color={colors.warning} />
          <Text style={styles.title}>Alertes</Text>
          {activeCount > 0 && (
            <View style={styles.countBadge}><Text style={styles.countText}>{activeCount}</Text></View>
          )}
        </View>
        <TouchableOpacity onPress={handleCheckAlerts} disabled={checking} style={styles.checkBtn}>
          <Icon name="refresh" size={20} color={checking ? colors.textMuted : colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        {[{ key: 'active', label: 'Actives' }, { key: 'resolved', label: 'Resolues' }, { key: 'all', label: 'Toutes' }].map(f => (
          <TouchableOpacity key={f.key}
            style={[styles.filterBtn, filter === f.key && styles.filterBtnActive]}
            onPress={() => setFilter(f.key)}
          >
            <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList data={alerts} keyExtractor={i => i.id} renderItem={renderAlertItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          loading ? <View style={styles.center}><Icon name="refresh" size={32} color={colors.primary} /></View>
            : <View style={styles.center}>
                <Icon name="check" size={48} color={colors.success} />
                <Text style={styles.emptyText}>Aucune alerte</Text>
                <Text style={styles.emptySubtext}>Tout est en ordre</Text>
              </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, ...shadows.sm,
  },
  backButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm },
  backButtonText: { ...typography.body1, color: colors.primary, marginLeft: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h5, color: colors.textPrimary },
  countBadge: { backgroundColor: colors.error, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { ...typography.caption, color: '#fff', fontWeight: '700' },
  checkBtn: { padding: spacing.sm },
  filterRow: { flexDirection: 'row', padding: spacing.md, gap: spacing.sm },
  filterBtn: {
    flex: 1, paddingVertical: spacing.sm, alignItems: 'center', borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  filterBtnActive: { backgroundColor: colors.warning, borderColor: colors.warning },
  filterText: { ...typography.body2, color: colors.textSecondary, fontWeight: '600' },
  filterTextActive: { color: colors.surface },
  listContent: { padding: spacing.md, paddingBottom: 40 },
  alertCard: { marginBottom: spacing.sm, padding: spacing.md },
  alertCardResolved: { opacity: 0.6 },
  alertRow: { flexDirection: 'row', alignItems: 'flex-start' },
  iconCircle: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  alertHeader: { flexDirection: 'row', gap: spacing.xs, marginBottom: 4 },
  alertTitle: { ...typography.body1, color: colors.textPrimary, fontWeight: '600' },
  alertTitleResolved: { textDecorationLine: 'line-through', color: colors.textSecondary },
  alertDetails: { ...typography.body2, color: colors.textSecondary, marginTop: 2 },
  ingredientRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  ingredientText: { ...typography.caption, color: colors.textSecondary },
  qtyText: { ...typography.caption, color: colors.warning, fontWeight: '600' },
  alertDate: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs },
  resolveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
    marginTop: spacing.sm, paddingVertical: spacing.sm, borderRadius: borderRadius.md,
    backgroundColor: colors.successBg,
  },
  resolveBtnText: { ...typography.body2, color: colors.success, fontWeight: '600' },
  center: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textPrimary, marginTop: spacing.md },
  emptySubtext: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
});

export default StockAlertsScreen;
