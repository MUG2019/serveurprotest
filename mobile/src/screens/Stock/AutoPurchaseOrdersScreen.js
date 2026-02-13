/**
 * Ecran generation automatique de commandes d'achat
 * Affiche ingredients sous seuil, genere les PO auto
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const AutoPurchaseOrdersScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [createdOrders, setCreatedOrders] = useState([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const res = await fetchFromServer('/api/stock/reorder-suggestions');
      const data = await res.json();
      if (data.success) {
        setSuggestions(data.data || []);
        setCreatedOrders([]);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les suggestions' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const formatCurrency = (amount) => (amount || 0).toLocaleString() + ' ' + currency;

  const getStockLevel = (current, min) => {
    if (current <= 0) return { color: colors.error, label: 'Rupture' };
    if (current < min * 0.5) return { color: colors.error, label: 'Critique' };
    if (current < min) return { color: colors.warning, label: 'Bas' };
    return { color: colors.success, label: 'OK' };
  };

  const handleGenerate = async () => {
    if (suggestions.length === 0) {
      Toast.show({ type: 'info', text1: 'Info', text2: 'Aucun ingredient a commander' });
      return;
    }

    setGenerating(true);
    try {
      const res = await fetchFromServer('/api/stock/auto-purchase-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();

      if (data.success) {
        const orders = data.data?.orders || data.data || [];
        setCreatedOrders(orders);
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: `${orders.length} commande(s) generee(s)`,
        });
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec generation' });
    } finally {
      setGenerating(false);
    }
  };

  const renderSuggestionItem = ({ item }) => {
    const level = getStockLevel(item.current_stock, item.min_stock_level);
    const deficit = (item.min_stock_level || 0) - (item.current_stock || 0);

    return (
      <Card variant="outlined" style={styles.suggestionCard}>
        <View style={styles.suggestionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.ingredientName}>{item.name}</Text>
            {item.supplier_name && (
              <Text style={styles.supplierName}>{item.supplier_name}</Text>
            )}
          </View>
          <Badge variant={level.color === colors.error ? 'error' : 'warning'} size="sm">
            {level.label}
          </Badge>
        </View>

        <View style={styles.stockRow}>
          <View style={styles.stockItem}>
            <Text style={styles.stockLabel}>Stock actuel</Text>
            <Text style={[styles.stockValue, { color: level.color }]}>
              {(item.current_stock || 0).toFixed(1)} {item.unit}
            </Text>
          </View>
          <View style={styles.stockItem}>
            <Text style={styles.stockLabel}>Seuil min.</Text>
            <Text style={styles.stockValue}>
              {(item.min_stock_level || 0).toFixed(1)} {item.unit}
            </Text>
          </View>
          <View style={styles.stockItem}>
            <Text style={styles.stockLabel}>A commander</Text>
            <Text style={[styles.stockValue, { color: colors.primary, fontWeight: 'bold' }]}>
              {Math.max(deficit, 0).toFixed(1)} {item.unit}
            </Text>
          </View>
        </View>

        {/* Stock bar */}
        <View style={styles.stockBar}>
          <View
            style={[
              styles.stockBarFill,
              {
                backgroundColor: level.color,
                width: `${Math.min(((item.current_stock || 0) / (item.min_stock_level || 1)) * 100, 100)}%`,
              },
            ]}
          />
        </View>
      </Card>
    );
  };

  const renderCreatedOrders = () => {
    if (createdOrders.length === 0) return null;

    return (
      <View style={styles.createdSection}>
        <Text style={styles.sectionTitle}>Commandes generees</Text>
        {createdOrders.map((order, index) => (
          <TouchableOpacity
            key={order.id || index}
            onPress={() => {
              if (order.id) {
                navigation.navigate('StockPurchaseDetail', { orderId: order.id });
              }
            }}
          >
            <Card variant="outlined" style={styles.createdCard}>
              <View style={styles.createdRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.createdRef}>
                    {order.reference || `CMD-${(order.id || '').substring(0, 8)}`}
                  </Text>
                  <Text style={styles.createdSupplier}>{order.supplier_name || 'Fournisseur'}</Text>
                </View>
                <View style={styles.createdRight}>
                  <Text style={styles.createdAmount}>{formatCurrency(order.total_amount)}</Text>
                  <Text style={styles.createdItems}>{order.items_count || 0} article(s)</Text>
                </View>
                <Icon name="chevronRight" size={16} color={colors.textSecondary} />
              </View>
            </Card>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="refresh" size={32} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="cart" size={24} color={colors.primary} />
          <Text style={styles.title}>Commandes auto</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Summary card */}
      <Card style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: colors.error }]}>{suggestions.length}</Text>
            <Text style={styles.summaryLabel}>Sous le seuil</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: colors.warning }]}>
              {suggestions.filter((s) => (s.current_stock || 0) <= 0).length}
            </Text>
            <Text style={styles.summaryLabel}>En rupture</Text>
          </View>
        </View>
      </Card>

      {/* Generate button */}
      <TouchableOpacity
        style={[styles.generateButton, generating && { opacity: 0.6 }]}
        onPress={handleGenerate}
        disabled={generating || suggestions.length === 0}
        activeOpacity={0.8}
      >
        {generating ? (
          <ActivityIndicator color={colors.surface} size="small" />
        ) : (
          <Icon name="cart" size={20} color={colors.surface} />
        )}
        <Text style={styles.generateText}>
          {generating ? 'Generation en cours...' : 'Generer les commandes auto'}
        </Text>
      </TouchableOpacity>

      {renderCreatedOrders()}

      <Text style={styles.listTitle}>Ingredients a reapprovisionner</Text>

      <FlatList
        data={suggestions}
        keyExtractor={(item) => item.id || item.ingredient_id}
        renderItem={renderSuggestionItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="check" size={48} color={colors.success} />
            <Text style={styles.emptyText}>Tous les stocks sont suffisants</Text>
            <Text style={styles.emptySubtext}>Aucun ingredient sous le seuil minimum</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  loadingText: { ...typography.body1, color: colors.textSecondary, marginTop: spacing.md },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, ...shadows.sm,
  },
  backButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm },
  backButtonText: { ...typography.body1, color: colors.primary, marginLeft: spacing.xs },
  titleContainer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  summaryCard: { margin: spacing.md, padding: spacing.md },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-around' },
  summaryItem: { alignItems: 'center' },
  summaryValue: { ...typography.h4, fontWeight: 'bold' },
  summaryLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  generateButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginHorizontal: spacing.md, marginBottom: spacing.md,
    paddingVertical: spacing.md, backgroundColor: colors.primary,
    borderRadius: borderRadius.md, gap: spacing.sm, ...shadows.md,
  },
  generateText: { ...typography.body1, color: colors.surface, fontWeight: '700' },
  createdSection: { paddingHorizontal: spacing.md },
  sectionTitle: { ...typography.h6, color: colors.textPrimary, marginBottom: spacing.sm },
  createdCard: { padding: spacing.md, marginBottom: spacing.sm },
  createdRow: { flexDirection: 'row', alignItems: 'center' },
  createdRef: { ...typography.body1, color: colors.textPrimary, fontWeight: '600' },
  createdSupplier: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  createdRight: { alignItems: 'flex-end', marginRight: spacing.sm },
  createdAmount: { ...typography.body2, color: colors.primary, fontWeight: 'bold' },
  createdItems: { ...typography.caption, color: colors.textSecondary },
  listTitle: {
    ...typography.h6, color: colors.textPrimary,
    paddingHorizontal: spacing.md, marginTop: spacing.sm, marginBottom: spacing.xs,
  },
  listContent: { padding: spacing.md, paddingBottom: 40 },
  suggestionCard: { marginBottom: spacing.sm, padding: spacing.md },
  suggestionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  ingredientName: { ...typography.body1, color: colors.textPrimary, fontWeight: '700' },
  supplierName: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  stockRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm },
  stockItem: { alignItems: 'center' },
  stockLabel: { ...typography.caption, color: colors.textSecondary },
  stockValue: { ...typography.body2, color: colors.textPrimary, marginTop: 2 },
  stockBar: {
    height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden',
  },
  stockBarFill: { height: '100%', borderRadius: 3 },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textPrimary, marginTop: spacing.md },
  emptySubtext: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
});

export default AutoPurchaseOrdersScreen;
