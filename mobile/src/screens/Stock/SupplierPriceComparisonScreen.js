/**
 * Ecran de comparaison des prix fournisseurs
 * Permet de comparer les prix historiques des ingredients par fournisseur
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
  Modal,
  ScrollView,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useFormatPrice } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const SupplierPriceComparisonScreen = ({ navigation }) => {
  const formatPrice = useFormatPrice();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [comparisons, setComparisons] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedIngredient, setSelectedIngredient] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const res = await fetchFromServer('/api/stock/price-comparison');
      const data = await res.json();
      if (data.success) {
        setComparisons(data.data || []);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({ type: 'error', text1: 'Erreur de chargement' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  const openDetail = async (item) => {
    try {
      const res = await fetchFromServer(`/api/stock/price-comparison/${item.id}`);
      const data = await res.json();
      if (data.success) {
        setSelectedIngredient({ ...item, ...data.data });
        setShowDetailModal(true);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur' });
    }
  };

  const filteredComparisons = comparisons.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
  };

  const renderComparisonItem = ({ item }) => {
    const bestSupplier = item.best_supplier;
    const supplierCount = item.suppliers?.length || 0;

    return (
      <Card style={styles.card}>
        <TouchableOpacity onPress={() => openDetail(item)}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.ingredientName}>{item.name}</Text>
              <Text style={styles.ingredientUnit}>{item.unit}</Text>
            </View>
            <View style={styles.priceInfo}>
              <Text style={styles.currentPrice}>{formatPrice(item.cost_per_unit || 0)}</Text>
              <Text style={styles.priceLabel}>Prix actuel</Text>
            </View>
          </View>

          <View style={styles.suppliersInfo}>
            <Icon name="users" size={14} color={colors.textLight} />
            <Text style={styles.supplierCount}>{supplierCount} fournisseur(s)</Text>
          </View>

          {bestSupplier && (
            <View style={styles.bestSupplierBox}>
              <Icon name="award" size={16} color={colors.success} />
              <View style={{ flex: 1, marginLeft: spacing.sm }}>
                <Text style={styles.bestSupplierName}>{bestSupplier.supplier_name}</Text>
                <Text style={styles.bestSupplierStats}>
                  Moy: {formatPrice(bestSupplier.avg_price)} | Min: {formatPrice(bestSupplier.min_price)} | {bestSupplier.purchase_count} achats
                </Text>
              </View>
            </View>
          )}

          <View style={styles.viewMore}>
            <Text style={styles.viewMoreText}>Voir détails</Text>
            <Icon name="chevron-right" size={16} color={colors.primary} />
          </View>
        </TouchableOpacity>
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-left" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Comparaison Prix</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.searchContainer}>
        <Icon name="search" size={20} color={colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="Rechercher un ingrédient..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholderTextColor={colors.textLight}
        />
      </View>

      <View style={styles.statsBar}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{comparisons.length}</Text>
          <Text style={styles.statLabel}>Ingrédients</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>
            {new Set(comparisons.flatMap(c => c.suppliers?.map(s => s.supplier_name) || [])).size}
          </Text>
          <Text style={styles.statLabel}>Fournisseurs</Text>
        </View>
      </View>

      <FlatList
        data={filteredComparisons}
        renderItem={renderComparisonItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="bar-chart-2" size={48} color={colors.textLight} />
            <Text style={styles.emptyText}>Aucune donnée de comparaison</Text>
            <Text style={styles.emptySubtext}>Les comparaisons apparaissent après plusieurs achats</Text>
          </View>
        }
      />

      {/* Detail Modal */}
      <Modal visible={showDetailModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{selectedIngredient?.name}</Text>
              <TouchableOpacity onPress={() => setShowDetailModal(false)}>
                <Icon name="x" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {selectedIngredient?.suppliers?.map((supplier, index) => (
                <View key={index} style={[styles.supplierCard, index === 0 && styles.bestSupplierCard]}>
                  <View style={styles.supplierHeader}>
                    {index === 0 && (
                      <View style={styles.bestBadge}>
                        <Icon name="award" size={12} color={colors.white} />
                        <Text style={styles.bestBadgeText}>Meilleur prix</Text>
                      </View>
                    )}
                    <Text style={styles.supplierName}>{supplier.supplier_name}</Text>
                    <Text style={styles.purchaseCount}>{supplier.purchase_count} achats</Text>
                  </View>

                  <View style={styles.priceGrid}>
                    <View style={styles.priceCell}>
                      <Text style={styles.priceCellLabel}>Prix moyen</Text>
                      <Text style={[styles.priceCellValue, index === 0 && { color: colors.success }]}>
                        {formatPrice(supplier.avg_price)}
                      </Text>
                    </View>
                    <View style={styles.priceCell}>
                      <Text style={styles.priceCellLabel}>Prix min</Text>
                      <Text style={styles.priceCellValue}>{formatPrice(supplier.min_price)}</Text>
                    </View>
                    <View style={styles.priceCell}>
                      <Text style={styles.priceCellLabel}>Prix max</Text>
                      <Text style={styles.priceCellValue}>{formatPrice(supplier.max_price)}</Text>
                    </View>
                    <View style={styles.priceCell}>
                      <Text style={styles.priceCellLabel}>Dernier prix</Text>
                      <Text style={styles.priceCellValue}>{formatPrice(supplier.last_price)}</Text>
                    </View>
                  </View>

                  {supplier.prices && supplier.prices.length > 0 && (
                    <View style={styles.historySection}>
                      <Text style={styles.historyTitle}>Historique récent</Text>
                      {supplier.prices.slice(0, 5).map((p, i) => (
                        <View key={i} style={styles.historyRow}>
                          <Text style={styles.historyDate}>{formatDate(p.date)}</Text>
                          <Text style={styles.historyPrice}>{formatPrice(p.price)}</Text>
                          <Text style={styles.historyQty}>{p.quantity} {selectedIngredient?.unit}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ))}

              {(!selectedIngredient?.suppliers || selectedIngredient.suppliers.length === 0) && (
                <View style={styles.noSuppliers}>
                  <Text style={styles.noSuppliersText}>Aucun historique de prix disponible</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  backBtn: { padding: spacing.xs },
  title: { ...typography.h2, color: colors.text },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, marginHorizontal: spacing.md, marginBottom: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.md },
  searchInput: { flex: 1, paddingVertical: spacing.sm, marginLeft: spacing.sm, ...typography.body, color: colors.text },
  statsBar: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: spacing.sm, marginHorizontal: spacing.md, marginBottom: spacing.sm, backgroundColor: colors.surface, borderRadius: borderRadius.md },
  statItem: { alignItems: 'center' },
  statValue: { ...typography.h3, color: colors.primary },
  statLabel: { ...typography.caption, color: colors.textLight },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
  card: { marginBottom: spacing.md, padding: spacing.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  ingredientName: { ...typography.h4, color: colors.text },
  ingredientUnit: { ...typography.caption, color: colors.textLight },
  priceInfo: { alignItems: 'flex-end' },
  currentPrice: { ...typography.h4, color: colors.primary },
  priceLabel: { ...typography.caption, color: colors.textLight },
  suppliersInfo: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  supplierCount: { ...typography.caption, color: colors.textLight, marginLeft: spacing.xs },
  bestSupplierBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.success + '15', padding: spacing.sm, borderRadius: borderRadius.sm, marginTop: spacing.sm },
  bestSupplierName: { ...typography.labelBold, color: colors.success },
  bestSupplierStats: { ...typography.caption, color: colors.textLight },
  viewMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: spacing.sm },
  viewMoreText: { ...typography.label, color: colors.primary, marginRight: spacing.xs },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xl * 2 },
  emptyText: { ...typography.body, color: colors.textLight, marginTop: spacing.md },
  emptySubtext: { ...typography.caption, color: colors.textLight, marginTop: spacing.xs },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.lg, borderTopRightRadius: borderRadius.lg, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  modalTitle: { ...typography.h3, color: colors.text },
  modalBody: { padding: spacing.md },
  supplierCard: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md },
  bestSupplierCard: { borderWidth: 2, borderColor: colors.success },
  supplierHeader: { marginBottom: spacing.sm },
  bestBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.success, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: borderRadius.sm, alignSelf: 'flex-start', marginBottom: spacing.xs },
  bestBadgeText: { ...typography.caption, color: colors.white, marginLeft: spacing.xs },
  supplierName: { ...typography.h4, color: colors.text },
  purchaseCount: { ...typography.caption, color: colors.textLight },
  priceGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  priceCell: { width: '50%', paddingVertical: spacing.xs },
  priceCellLabel: { ...typography.caption, color: colors.textLight },
  priceCellValue: { ...typography.bodyBold, color: colors.text },
  historySection: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  historyTitle: { ...typography.labelBold, color: colors.textLight, marginBottom: spacing.xs },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  historyDate: { ...typography.caption, color: colors.textLight, width: '30%' },
  historyPrice: { ...typography.body, color: colors.text, width: '35%' },
  historyQty: { ...typography.caption, color: colors.textLight, width: '35%', textAlign: 'right' },
  noSuppliers: { alignItems: 'center', paddingVertical: spacing.xl },
  noSuppliersText: { ...typography.body, color: colors.textLight },
});

export default SupplierPriceComparisonScreen;
