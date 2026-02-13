/**
 * Ecran valorisation du stock (FIFO / CMP)
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const StockValuationScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState(null);
  const [method, setMethod] = useState('weighted_average'); // weighted_average, fifo

  useEffect(() => { loadData(); }, [method]);

  const loadData = async () => {
    try {
      const res = await fetchFromServer(`/api/stock/valuation?method=${method}`);
      const json = await res.json();
      if (json.success) setData(json.data);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger la valorisation' });
    } finally { setLoading(false); setRefreshing(false); }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); loadData(); }, [method]);
  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;

  const renderItem = ({ item }) => (
    <Card variant="outlined" style={styles.itemCard}>
      <View style={styles.itemRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.itemSub}>{item.quantity} {item.unit} x {formatCurrency(item.unit_cost)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.itemTotal}>{formatCurrency(item.total_value)}</Text>
          <Badge variant={item.valuation_method === 'fifo' ? 'info' : 'secondary'} size="sm">
            {item.valuation_method === 'fifo' ? 'FIFO' : 'CMP'}
          </Badge>
        </View>
      </View>
    </Card>
  );

  const totalValue = data?.items?.reduce((sum, i) => sum + (i.total_value || 0), 0) || data?.total_value || 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Valorisation</Text>
        <View style={styles.placeholder} />
      </View>

      <Card style={styles.totalCard}>
        <Text style={styles.totalLabel}>Valeur totale du stock</Text>
        <Text style={styles.totalValue}>{formatCurrency(totalValue)}</Text>
      </Card>

      <View style={styles.methodRow}>
        <TouchableOpacity style={[styles.methodBtn, method === 'weighted_average' && styles.methodBtnActive]}
          onPress={() => setMethod('weighted_average')}>
          <Text style={[styles.methodText, method === 'weighted_average' && styles.methodTextActive]}>CMP</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.methodBtn, method === 'fifo' && styles.methodBtnActive]}
          onPress={() => setMethod('fifo')}>
          <Text style={[styles.methodText, method === 'fifo' && styles.methodTextActive]}>FIFO</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={data?.items || data || []}
        keyExtractor={(item) => item.id || item.name}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingInner}><Icon name="refresh" size={32} color={colors.primary} /><Text style={styles.loadingText}>Chargement...</Text></View>
          ) : (
            <View style={styles.emptyContainer}><Text style={styles.emptyText}>Aucune donnee</Text></View>
          )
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
  title: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  totalCard: { margin: spacing.md, padding: spacing.lg, alignItems: 'center' },
  totalLabel: { ...typography.body2, color: colors.textSecondary },
  totalValue: { ...typography.h4, color: colors.primary, fontWeight: 'bold', marginTop: spacing.xs },
  methodRow: { flexDirection: 'row', paddingHorizontal: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
  methodBtn: {
    flex: 1, paddingVertical: spacing.sm, alignItems: 'center',
    borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  methodBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  methodText: { ...typography.body1, color: colors.textSecondary, fontWeight: '600' },
  methodTextActive: { color: colors.surface },
  listContent: { padding: spacing.md, paddingBottom: 40 },
  itemCard: { padding: spacing.md, marginBottom: spacing.sm },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemName: { ...typography.body1, color: colors.textPrimary, fontWeight: '600' },
  itemSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  itemTotal: { ...typography.body1, color: colors.primary, fontWeight: 'bold' },
  loadingInner: { alignItems: 'center', paddingVertical: spacing.xxl },
  loadingText: { ...typography.body1, color: colors.textSecondary, marginTop: spacing.md },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textSecondary },
});

export default StockValuationScreen;
