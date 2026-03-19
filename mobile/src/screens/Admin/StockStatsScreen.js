/**
 * Écran Audit Stock Complet pour Admin
 * Permet un suivi détaillé de toutes les opérations du gestionnaire de stock
 * Achats, Sorties, Mouvements de caisse, Inventaire - tout cliquable avec détails
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  FlatList,
  Modal,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import DateRangePickerModal from '../../components/DateRangePickerModal';
import { isSmallScreen } from '../../utils/responsive';
import SocketService from '../../services/SocketService';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { useCurrency } from '../../context/AppContext';

const StockStatsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  // Data states
  const [stats, setStats] = useState({
    cashBalance: 0,
    totalPurchases: 0,
    totalOutputs: 0,
    totalExpenses: 0,
    totalDeposits: 0,
    totalWaste: 0,
    ingredientsCount: 0,
    lowStockCount: 0,
    purchasesCount: 0,
    outputsCount: 0,
    wasteCount: 0,
  });
  const [cashMovements, setCashMovements] = useState([]);
  const [stockMovements, setStockMovements] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [outputs, setOutputs] = useState([]);
  const [waste, setWaste] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [inventories, setInventories] = useState([]);

  // Filtered data
  const [filteredCashMovements, setFilteredCashMovements] = useState([]);
  const [filteredStockMovements, setFilteredStockMovements] = useState([]);
  const [filteredPurchases, setFilteredPurchases] = useState([]);
  const [filteredOutputs, setFilteredOutputs] = useState([]);
  const [filteredWaste, setFilteredWaste] = useState([]);

  // Search
  const [searchQuery, setSearchQuery] = useState('');

  // Filtres période
  const [period, setPeriod] = useState('month');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [appliedDateRange, setAppliedDateRange] = useState(null);

  // Detail modal
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailType, setDetailType] = useState(null); // 'cash', 'stock', 'purchase', 'output', 'inventory'
  const [selectedItem, setSelectedItem] = useState(null);
  const [ingredientHistory, setIngredientHistory] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [
        cashRes,
        ingredientsRes,
        movementsRes,
        cashMovementsRes,
        purchasesRes,
        outputsRes,
        inventoriesRes,
        wasteRes,
      ] = await Promise.all([
        fetchFromServer(`/api/stock/cash`),
        fetchFromServer(`/api/stock/ingredients`),
        fetchFromServer(`/api/stock/movements?limit=1000`),
        fetchFromServer(`/api/stock/cash/movements`),
        fetchFromServer(`/api/stock/purchases`),
        fetchFromServer(`/api/stock/outputs`),
        fetchFromServer(`/api/stock/inventories`),
        fetchFromServer(`/api/stock/waste`),
      ]);

      const cashData = await cashRes.json();
      const ingredientsData = await ingredientsRes.json();
      const movementsData = await movementsRes.json();
      const cashMovementsData = await cashMovementsRes.json();
      const purchasesData = await purchasesRes.json();
      const outputsData = await outputsRes.json();
      const inventoriesData = await inventoriesRes.json();
      const wasteData = await wasteRes.json();

      const ingredientsList = ingredientsData.data || [];
      const movements = movementsData.data || [];
      const cashMvts = cashMovementsData.data || [];
      const purchasesList = purchasesData.data || [];
      const outputsList = outputsData.data || [];
      const inventoriesList = inventoriesData.data || [];
      const wasteList = wasteData.data || [];

      // Trier par date décroissante
      cashMvts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      movements.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      purchasesList.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      outputsList.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      inventoriesList.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      wasteList.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      ingredientsList.sort((a, b) => a.name.localeCompare(b.name));

      setCashMovements(cashMvts);
      setStockMovements(movements);
      setPurchases(purchasesList);
      setOutputs(outputsList);
      setWaste(wasteList);
      setIngredients(ingredientsList);
      setInventories(inventoriesList);

      const lowStockCount = ingredientsList.filter(i =>
        i.current_stock <= (i.min_stock_level || 0)
      ).length;

      setStats({
        cashBalance: cashData.data?.balance || 0,
        ingredientsCount: ingredientsList.length,
        lowStockCount,
        purchasesCount: purchasesList.length,
        outputsCount: outputsList.length,
        wasteCount: wasteList.length,
      });

    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les données',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Appliquer les filtres de période
  useEffect(() => {
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date();
    endDate.setHours(23, 59, 59, 999);

    if (appliedDateRange) {
      startDate = appliedDateRange.start;
      endDate = appliedDateRange.end;
    } else {
      switch (period) {
        case 'today':
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'week':
          startDate.setDate(now.getDate() - 7);
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'month':
          startDate.setMonth(now.getMonth() - 1);
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'year':
          startDate.setFullYear(now.getFullYear() - 1);
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'all':
          startDate = new Date(2020, 0, 1);
          break;
      }
    }

    // Filtrer les données
    const filterByDate = (items, dateField = 'created_at') => {
      return items.filter(item => {
        const date = new Date(item[dateField]);
        return date >= startDate && date <= endDate;
      });
    };

    const filteredCash = filterByDate(cashMovements);
    const filteredStock = filterByDate(stockMovements);
    const filteredPurch = filterByDate(purchases);
    const filteredOut = filterByDate(outputs);
    const filteredWst = filterByDate(waste);

    setFilteredCashMovements(filteredCash);
    setFilteredStockMovements(filteredStock);
    setFilteredPurchases(filteredPurch);
    setFilteredOutputs(filteredOut);
    setFilteredWaste(filteredWst);

    // Calculer les totaux
    const totalPurchases = filteredPurch.reduce((sum, p) => sum + (p.total_amount || 0), 0);
    const totalOutputs = filteredOut.reduce((sum, o) => sum + (o.total_cost || 0), 0);
    const totalExpenses = filteredCash
      .filter(m => m.type === 'expense')
      .reduce((sum, m) => sum + Math.abs(m.amount), 0);
    const totalDeposits = filteredCash
      .filter(m => m.type === 'deposit' || m.type === 'credit')
      .reduce((sum, m) => sum + Math.abs(m.amount), 0);
    const totalWaste = filteredWst.reduce((sum, w) => sum + (w.total_cost || 0), 0);

    setStats(prev => ({
      ...prev,
      totalPurchases,
      totalOutputs,
      totalExpenses,
      totalDeposits,
      totalWaste,
      wasteCount: filteredWst.length,
    }));

  }, [period, appliedDateRange, cashMovements, stockMovements, purchases, outputs, waste]);

  useEffect(() => {
    loadData();

    // Écouter les événements socket pour mise à jour en temps réel
    const handleStockUpdate = () => {
      console.log('[StockStats] Stock updated, refreshing...');
      loadData();
    };

    SocketService.on('stock_updated', handleStockUpdate);
    SocketService.on('stock_movement', handleStockUpdate);
    SocketService.on('stock_purchase', handleStockUpdate);
    SocketService.on('stock_waste', handleStockUpdate);
    SocketService.on('ingredient_created', handleStockUpdate);
    SocketService.on('ingredient_updated', handleStockUpdate);

    return () => {
      SocketService.off('stock_updated', handleStockUpdate);
      SocketService.off('stock_movement', handleStockUpdate);
      SocketService.off('stock_purchase', handleStockUpdate);
      SocketService.off('stock_waste', handleStockUpdate);
      SocketService.off('ingredient_created', handleStockUpdate);
      SocketService.off('ingredient_updated', handleStockUpdate);
    };
  }, [loadData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // Ouvrir le modal de détail
  const openDetail = async (type, item) => {
    setDetailType(type);
    setSelectedItem(item);
    setShowDetailModal(true);

    // Charger l'historique pour les ingrédients
    if (type === 'inventory') {
      setLoadingDetail(true);
      try {
        const [movementsRes, purchasesRes, outputsRes] = await Promise.all([
          fetchFromServer(`/api/stock/ingredients/${item.id}/movements?limit=50`),
          fetchFromServer(`/api/stock/ingredients/${item.id}/purchases?limit=20`),
          fetchFromServer(`/api/stock/ingredients/${item.id}/outputs?limit=20`),
        ]);
        const movData = await movementsRes.json();
        const purchData = await purchasesRes.json();
        const outData = await outputsRes.json();

        // Combiner et trier
        const history = [
          ...(movData.data || []).map(m => ({ ...m, historyType: 'movement' })),
          ...(purchData.data || []).map(p => ({ ...p, historyType: 'purchase' })),
          ...(outData.data || []).map(o => ({ ...o, historyType: 'output' })),
        ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

        setIngredientHistory(history);
      } catch (error) {
        console.error('Erreur chargement historique:', error);
      } finally {
        setLoadingDetail(false);
      }
    }

    // Charger les détails d'un achat
    if (type === 'purchase' && item.id) {
      setLoadingDetail(true);
      try {
        const res = await fetchFromServer(`/api/stock/purchases/${item.id}`);
        const data = await res.json();
        if (data.success) {
          setSelectedItem(data.data);
        }
      } catch (error) {
        console.error('Erreur chargement achat:', error);
      } finally {
        setLoadingDetail(false);
      }
    }

    // Charger les détails d'une sortie
    if (type === 'output' && item.id) {
      setLoadingDetail(true);
      try {
        const res = await fetchFromServer(`/api/stock/outputs/${item.id}`);
        const data = await res.json();
        if (data.success) {
          setSelectedItem(data.data);
        }
      } catch (error) {
        console.error('Erreur chargement sortie:', error);
      } finally {
        setLoadingDetail(false);
      }
    }
  };

  const closeDetail = () => {
    setShowDetailModal(false);
    setSelectedItem(null);
    setDetailType(null);
    setIngredientHistory([]);
  };

  const handleDateRangeApply = (startDate, endDate) => {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    setAppliedDateRange({ start: startDate, end });
    setPeriod('custom');
    setShowDatePicker(false);
  };

  const clearCustomFilter = () => {
    setAppliedDateRange(null);
    setPeriod('month');
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('fr-FR').format(value || 0) + ' ' + currency;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDateLong = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getPeriodLabel = () => {
    if (appliedDateRange) {
      return `${customStartDate} - ${customEndDate}`;
    }
    switch (period) {
      case 'today': return "Aujourd'hui";
      case 'week': return '7 derniers jours';
      case 'month': return '30 derniers jours';
      case 'year': return '12 derniers mois';
      case 'all': return 'Tout';
      default: return '';
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'validated':
        return <Badge variant="success" size="sm">Validé</Badge>;
      case 'cancelled':
        return <Badge variant="error" size="sm">Annulé</Badge>;
      case 'pending':
        return <Badge variant="warning" size="sm">En attente</Badge>;
      case 'paid':
        return <Badge variant="success" size="sm">Payé</Badge>;
      case 'unpaid':
        return <Badge variant="warning" size="sm">Non payé</Badge>;
      default:
        return <Badge variant="secondary" size="sm">{status}</Badge>;
    }
  };

  // ============ RENDER ITEMS ============

  const renderCashMovementItem = ({ item }) => (
    <TouchableOpacity
      style={styles.transactionCard}
      onPress={() => openDetail('cash', item)}
      activeOpacity={0.7}
    >
      <View style={styles.transactionLeft}>
        <View style={[
          styles.transactionIconContainer,
          { backgroundColor: item.type === 'deposit' ? colors.successBg : colors.errorBg }
        ]}>
          <Icon
            name={item.type === 'deposit' ? 'plus' : 'minus'}
            size={18}
            color={item.type === 'deposit' ? colors.success : colors.error}
          />
        </View>
        <View style={styles.transactionInfo}>
          <Text style={styles.transactionType}>
            {item.type === 'deposit' ? 'Crédit Admin' : 'Dépense'}
          </Text>
          {item.description && (
            <Text style={styles.transactionDesc} numberOfLines={1}>{item.description}</Text>
          )}
          <Text style={styles.transactionDate}>{formatDate(item.created_at)}</Text>
        </View>
      </View>
      <View style={styles.transactionRight}>
        <Text style={[
          styles.transactionAmount,
          { color: item.type === 'deposit' ? colors.success : colors.error }
        ]}>
          {item.type === 'expense' ? '-' : '+'}{formatCurrency(item.amount)}
        </Text>
        <Text style={styles.transactionBalance}>Solde: {formatCurrency(item.balance)}</Text>
        <Icon name="chevronRight" size={16} color={colors.textMuted} />
      </View>
    </TouchableOpacity>
  );

  const renderStockMovementItem = ({ item }) => (
    <TouchableOpacity
      style={styles.transactionCard}
      onPress={() => openDetail('stock', item)}
      activeOpacity={0.7}
    >
      <View style={styles.transactionLeft}>
        <View style={[
          styles.transactionIconContainer,
          { backgroundColor: item.quantity > 0 ? colors.successBg : colors.warningBg }
        ]}>
          <Icon
            name={item.quantity > 0 ? 'download' : 'upload'}
            size={18}
            color={item.quantity > 0 ? colors.success : colors.warning}
          />
        </View>
        <View style={styles.transactionInfo}>
          <Text style={styles.transactionType}>{item.ingredient_name}</Text>
          <Text style={styles.transactionDesc}>
            {item.movement_type === 'purchase' ? 'Achat' :
             item.movement_type === 'usage' ? 'Utilisation' :
             item.movement_type === 'output' ? 'Sortie' :
             item.movement_type === 'adjustment' ? 'Ajustement' :
             item.movement_type === 'waste' ? 'Perte' : item.movement_type}
          </Text>
          <Text style={styles.transactionDate}>{formatDate(item.created_at)}</Text>
        </View>
      </View>
      <View style={styles.transactionRight}>
        <Text style={[
          styles.transactionAmount,
          { color: item.quantity > 0 ? colors.success : colors.warning }
        ]}>
          {item.quantity > 0 ? '+' : ''}{item.quantity} {item.unit}
        </Text>
        <Text style={styles.transactionBalance}>
          Après: {item.quantity_after} {item.unit}
        </Text>
        <Icon name="chevronRight" size={16} color={colors.textMuted} />
      </View>
    </TouchableOpacity>
  );

  const renderPurchaseItem = ({ item }) => (
    <TouchableOpacity
      style={styles.purchaseCard}
      onPress={() => openDetail('purchase', item)}
      activeOpacity={0.7}
    >
      <View style={styles.purchaseHeader}>
        <View style={styles.purchaseInfo}>
          <View style={styles.purchaseRefRow}>
            <Icon name="file" size={16} color={colors.primary} />
            <Text style={styles.purchaseRef}>
              {item.reference || `#${item.id?.substring(0, 8)}`}
            </Text>
          </View>
          <Text style={styles.purchaseDate}>{formatDate(item.created_at)}</Text>
        </View>
        {getStatusBadge(item.payment_status === 'paid' ? 'paid' : 'unpaid')}
      </View>

      <View style={styles.purchaseDetails}>
        {item.supplier_name && (
          <View style={styles.purchaseDetailRow}>
            <Icon name="user" size={14} color={colors.textSecondary} />
            <Text style={styles.purchaseDetailText}>{item.supplier_name}</Text>
          </View>
        )}
        <View style={styles.purchaseDetailRow}>
          <Icon name="package" size={14} color={colors.textSecondary} />
          <Text style={styles.purchaseDetailText}>{item.items_count || 0} article(s)</Text>
        </View>
      </View>

      <View style={styles.purchaseFooter}>
        <Text style={styles.purchaseTotal}>{formatCurrency(item.total_amount)}</Text>
        <Icon name="chevronRight" size={18} color={colors.textMuted} />
      </View>
    </TouchableOpacity>
  );

  const renderOutputItem = ({ item }) => (
    <TouchableOpacity
      style={[styles.purchaseCard, item.status === 'cancelled' && styles.cardCancelled]}
      onPress={() => openDetail('output', item)}
      activeOpacity={0.7}
    >
      <View style={styles.purchaseHeader}>
        <View style={styles.purchaseInfo}>
          <View style={styles.purchaseRefRow}>
            <Icon name="upload" size={16} color={colors.warning} />
            <Text style={styles.purchaseRef}>
              {item.reference || `#${item.id?.substring(0, 8)}`}
            </Text>
          </View>
          <Text style={styles.purchaseDate}>{formatDate(item.created_at)}</Text>
        </View>
        {getStatusBadge(item.status)}
      </View>

      <View style={styles.purchaseDetails}>
        <View style={styles.purchaseDetailRow}>
          <Icon name="mapPin" size={14} color={colors.textSecondary} />
          <Text style={styles.purchaseDetailText}>{item.destination || 'Cuisine'}</Text>
        </View>
        <View style={styles.purchaseDetailRow}>
          <Icon name="package" size={14} color={colors.textSecondary} />
          <Text style={styles.purchaseDetailText}>{item.items_count || 0} article(s)</Text>
        </View>
      </View>

      <View style={styles.purchaseFooter}>
        <Text style={[styles.purchaseTotal, { color: colors.warning }]}>
          {formatCurrency(item.total_cost)}
        </Text>
        <Icon name="chevronRight" size={18} color={colors.textMuted} />
      </View>
    </TouchableOpacity>
  );

  const renderInventoryItem = ({ item }) => {
    const isLow = item.current_stock <= (item.min_stock_level || 0) && item.current_stock > 0;
    const isOut = item.current_stock <= 0;
    const statusColor = isOut ? colors.error : isLow ? colors.warning : colors.success;
    const totalValue = (item.current_stock || 0) * (item.unit_price || 0);

    return (
      <TouchableOpacity
        style={styles.inventoryCard}
        onPress={() => openDetail('inventory', item)}
        activeOpacity={0.7}
      >
        <View style={styles.inventoryLeft}>
          <View style={[styles.stockIndicator, { backgroundColor: statusColor }]} />
          <View style={styles.inventoryInfo}>
            <Text style={styles.inventoryName}>{item.name}</Text>
            <Text style={styles.inventoryCategory}>{item.category || 'Non catégorisé'}</Text>
          </View>
        </View>
        <View style={styles.inventoryRight}>
          <Text style={[styles.inventoryStock, { color: statusColor }]}>
            {item.current_stock || 0} {item.unit}
          </Text>
          {totalValue > 0 && (
            <Text style={styles.inventoryTotalValue}>{formatCurrency(totalValue)}</Text>
          )}
          <Icon name="chevronRight" size={16} color={colors.textMuted} />
        </View>
      </TouchableOpacity>
    );
  };

  // ============ DETAIL MODALS ============

  const renderDetailModal = () => {
    if (!selectedItem) return null;

    return (
      <Modal
        visible={showDetailModal}
        animationType="slide"
        transparent={true}
        onRequestClose={closeDetail}
      >
        <View style={styles.detailModalOverlay}>
          <View style={styles.detailModalContent}>
            {/* Header */}
            <View style={styles.detailModalHeader}>
              <Text style={styles.detailModalTitle}>
                {detailType === 'cash' && 'Détail Mouvement Caisse'}
                {detailType === 'stock' && 'Détail Mouvement Stock'}
                {detailType === 'purchase' && 'Détail Bon d\'Achat'}
                {detailType === 'output' && 'Détail Bon de Sortie'}
                {detailType === 'waste' && 'Détail Perte'}
                {detailType === 'inventory' && 'Détail Ingrédient'}
              </Text>
              <TouchableOpacity
                onPress={closeDetail}
                style={styles.closeButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.detailModalBody}>
              {loadingDetail ? (
                <View style={styles.loadingDetail}>
                  <Icon name="loader" size={32} color={colors.primary} />
                  <Text style={styles.loadingDetailText}>Chargement...</Text>
                </View>
              ) : (
                <>
                  {/* Cash Movement Detail */}
                  {detailType === 'cash' && (
                    <View style={styles.detailSection}>
                      <View style={[
                        styles.detailBanner,
                        { backgroundColor: selectedItem.type === 'deposit' ? colors.successBg : colors.errorBg }
                      ]}>
                        <Icon
                          name={selectedItem.type === 'deposit' ? 'plus' : 'minus'}
                          size={32}
                          color={selectedItem.type === 'deposit' ? colors.success : colors.error}
                        />
                        <Text style={[
                          styles.detailBannerAmount,
                          { color: selectedItem.type === 'deposit' ? colors.success : colors.error }
                        ]}>
                          {selectedItem.type === 'expense' ? '-' : '+'}{formatCurrency(selectedItem.amount)}
                        </Text>
                        <Text style={styles.detailBannerType}>
                          {selectedItem.type === 'deposit' ? 'CRÉDIT' : 'DÉPENSE'}
                        </Text>
                      </View>

                      <View style={styles.detailGrid}>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Date</Text>
                          <Text style={styles.detailValue}>{formatDateLong(selectedItem.created_at)}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Solde après opération</Text>
                          <Text style={styles.detailValue}>{formatCurrency(selectedItem.balance)}</Text>
                        </View>
                        {selectedItem.description && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Description</Text>
                            <Text style={styles.detailValue}>{selectedItem.description}</Text>
                          </View>
                        )}
                        {selectedItem.reference && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Référence</Text>
                            <Text style={styles.detailValue}>{selectedItem.reference}</Text>
                          </View>
                        )}
                        {selectedItem.created_by_name && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Effectué par</Text>
                            <Text style={styles.detailValue}>{selectedItem.created_by_name}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Stock Movement Detail */}
                  {detailType === 'stock' && (
                    <View style={styles.detailSection}>
                      <View style={[
                        styles.detailBanner,
                        { backgroundColor: selectedItem.quantity > 0 ? colors.successBg : colors.warningBg }
                      ]}>
                        <Text style={styles.detailBannerIngredient}>{selectedItem.ingredient_name}</Text>
                        <Text style={[
                          styles.detailBannerAmount,
                          { color: selectedItem.quantity > 0 ? colors.success : colors.warning }
                        ]}>
                          {selectedItem.quantity > 0 ? '+' : ''}{selectedItem.quantity} {selectedItem.unit}
                        </Text>
                      </View>

                      <View style={styles.detailGrid}>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Type de mouvement</Text>
                          <Text style={styles.detailValue}>
                            {selectedItem.movement_type === 'purchase' ? 'Achat' :
                             selectedItem.movement_type === 'usage' ? 'Utilisation' :
                             selectedItem.movement_type === 'output' ? 'Sortie vers cuisine' :
                             selectedItem.movement_type === 'adjustment' ? 'Ajustement inventaire' :
                             selectedItem.movement_type === 'waste' ? 'Perte/Déchet' : selectedItem.movement_type}
                          </Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Date</Text>
                          <Text style={styles.detailValue}>{formatDateLong(selectedItem.created_at)}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Stock avant</Text>
                          <Text style={styles.detailValue}>{selectedItem.quantity_before} {selectedItem.unit}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Stock après</Text>
                          <Text style={styles.detailValue}>{selectedItem.quantity_after} {selectedItem.unit}</Text>
                        </View>
                        {selectedItem.unit_cost > 0 && (
                          <>
                            <View style={styles.detailItem}>
                              <Text style={styles.detailLabel}>Coût unitaire</Text>
                              <Text style={styles.detailValue}>{formatCurrency(selectedItem.unit_cost)}</Text>
                            </View>
                            <View style={styles.detailItem}>
                              <Text style={styles.detailLabel}>Coût total</Text>
                              <Text style={[styles.detailValue, { color: colors.primary, fontWeight: 'bold' }]}>
                                {formatCurrency(Math.abs(selectedItem.quantity) * selectedItem.unit_cost)}
                              </Text>
                            </View>
                          </>
                        )}
                        {selectedItem.notes && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Notes</Text>
                            <Text style={styles.detailValue}>{selectedItem.notes}</Text>
                          </View>
                        )}
                        {selectedItem.created_by_name && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Effectué par</Text>
                            <Text style={styles.detailValue}>{selectedItem.created_by_name}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Purchase Detail */}
                  {detailType === 'purchase' && (
                    <View style={styles.detailSection}>
                      <View style={[styles.detailBanner, { backgroundColor: colors.primaryBg }]}>
                        <Text style={styles.detailBannerRef}>
                          Bon d'achat {selectedItem.reference || `#${selectedItem.id?.substring(0, 8)}`}
                        </Text>
                        <Text style={[styles.detailBannerAmount, { color: colors.primary }]}>
                          {formatCurrency(selectedItem.total_amount)}
                        </Text>
                        {getStatusBadge(selectedItem.payment_status === 'paid' ? 'paid' : 'unpaid')}
                      </View>

                      <View style={styles.detailGrid}>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Date d'achat</Text>
                          <Text style={styles.detailValue}>{formatDateLong(selectedItem.created_at)}</Text>
                        </View>
                        {selectedItem.supplier_name && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Fournisseur</Text>
                            <Text style={styles.detailValue}>{selectedItem.supplier_name}</Text>
                          </View>
                        )}
                        {selectedItem.created_by_name && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Créé par</Text>
                            <Text style={styles.detailValue}>{selectedItem.created_by_name}</Text>
                          </View>
                        )}
                        {selectedItem.paid_at && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Payé le</Text>
                            <Text style={styles.detailValue}>{formatDateLong(selectedItem.paid_at)}</Text>
                          </View>
                        )}
                        {selectedItem.notes && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Notes</Text>
                            <Text style={styles.detailValue}>{selectedItem.notes}</Text>
                          </View>
                        )}
                      </View>

                      {/* Articles achetés */}
                      {selectedItem.items && selectedItem.items.length > 0 && (
                        <View style={styles.itemsSection}>
                          <Text style={styles.itemsSectionTitle}>
                            Articles achetés ({selectedItem.items.length})
                          </Text>
                          {selectedItem.items.map((item, index) => (
                            <View key={item.id || index} style={styles.itemRow}>
                              <View style={styles.itemInfo}>
                                <Text style={styles.itemName}>{item.ingredient_name}</Text>
                                <Text style={styles.itemQty}>
                                  {item.quantity} {item.unit} × {formatCurrency(item.unit_price)}
                                </Text>
                              </View>
                              <Text style={styles.itemTotal}>{formatCurrency(item.total_price)}</Text>
                            </View>
                          ))}
                          <View style={styles.itemsTotalRow}>
                            <Text style={styles.itemsTotalLabel}>TOTAL</Text>
                            <Text style={styles.itemsTotalValue}>
                              {formatCurrency(selectedItem.total_amount)}
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Output Detail */}
                  {detailType === 'output' && (
                    <View style={styles.detailSection}>
                      <View style={[
                        styles.detailBanner,
                        { backgroundColor: selectedItem.status === 'cancelled' ? colors.errorBg : colors.warningBg }
                      ]}>
                        <Text style={styles.detailBannerRef}>
                          Bon de sortie {selectedItem.reference || `#${selectedItem.id?.substring(0, 8)}`}
                        </Text>
                        <Text style={[
                          styles.detailBannerAmount,
                          { color: selectedItem.status === 'cancelled' ? colors.error : colors.warning }
                        ]}>
                          {formatCurrency(selectedItem.total_cost)}
                        </Text>
                        {getStatusBadge(selectedItem.status)}
                      </View>

                      {selectedItem.status === 'cancelled' && (
                        <View style={styles.cancelledAlert}>
                          <Icon name="alertCircle" size={18} color={colors.error} />
                          <Text style={styles.cancelledAlertText}>
                            Cette sortie a été annulée - Le stock a été restauré
                          </Text>
                        </View>
                      )}

                      <View style={styles.detailGrid}>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Date de sortie</Text>
                          <Text style={styles.detailValue}>{formatDateLong(selectedItem.created_at)}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Destination</Text>
                          <Text style={styles.detailValue}>{selectedItem.destination || 'Cuisine'}</Text>
                        </View>
                        {selectedItem.recipient_name && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Destinataire</Text>
                            <Text style={styles.detailValue}>{selectedItem.recipient_name}</Text>
                          </View>
                        )}
                        {selectedItem.created_by_name && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Créé par</Text>
                            <Text style={styles.detailValue}>{selectedItem.created_by_name}</Text>
                          </View>
                        )}
                        {selectedItem.reason && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Motif</Text>
                            <Text style={styles.detailValue}>{selectedItem.reason}</Text>
                          </View>
                        )}
                        {selectedItem.notes && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Notes</Text>
                            <Text style={styles.detailValue}>{selectedItem.notes}</Text>
                          </View>
                        )}
                      </View>

                      {/* Articles sortis */}
                      {selectedItem.items && selectedItem.items.length > 0 && (
                        <View style={styles.itemsSection}>
                          <Text style={styles.itemsSectionTitle}>
                            Articles sortis ({selectedItem.items.length})
                          </Text>
                          {selectedItem.items.map((item, index) => (
                            <View key={item.id || index} style={styles.itemRow}>
                              <View style={styles.itemInfo}>
                                <Text style={styles.itemName}>{item.ingredient_name}</Text>
                                <Text style={styles.itemQty}>
                                  {item.quantity} {item.unit}
                                  {item.unit_cost > 0 && ` × ${formatCurrency(item.unit_cost)}`}
                                </Text>
                              </View>
                              <Text style={[styles.itemTotal, { color: colors.warning }]}>
                                {formatCurrency(item.total_cost)}
                              </Text>
                            </View>
                          ))}
                          <View style={[styles.itemsTotalRow, { borderTopColor: colors.warning }]}>
                            <Text style={styles.itemsTotalLabel}>VALEUR TOTALE</Text>
                            <Text style={[styles.itemsTotalValue, { color: colors.warning }]}>
                              {formatCurrency(selectedItem.total_cost)}
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Waste Detail */}
                  {detailType === 'waste' && (
                    <View style={styles.detailSection}>
                      <View style={[styles.detailBanner, { backgroundColor: colors.errorBg }]}>
                        <Text style={styles.detailBannerIngredient}>{selectedItem.ingredient_name}</Text>
                        <Text style={[styles.detailBannerAmount, { color: colors.error }]}>
                          -{selectedItem.quantity} {selectedItem.unit || 'unité(s)'}
                        </Text>
                        <Badge variant="error" size="sm">{selectedItem.reference || selectedItem.reason || 'Perte'}</Badge>
                      </View>

                      <View style={styles.detailGrid}>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Date d'enregistrement</Text>
                          <Text style={styles.detailValue}>{formatDateLong(selectedItem.created_at)}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Raison</Text>
                          <Text style={styles.detailValue}>{selectedItem.reference || selectedItem.reason || 'Non spécifié'}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Quantité perdue</Text>
                          <Text style={[styles.detailValue, { color: colors.error }]}>
                            {selectedItem.quantity} {selectedItem.unit || 'unité(s)'}
                          </Text>
                        </View>
                        {selectedItem.cost_per_unit > 0 && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Coût unitaire</Text>
                            <Text style={styles.detailValue}>{formatCurrency(selectedItem.cost_per_unit)}</Text>
                          </View>
                        )}
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Valeur de la perte</Text>
                          <Text style={[styles.detailValue, { color: colors.error, fontWeight: 'bold' }]}>
                            -{formatCurrency(selectedItem.total_cost)}
                          </Text>
                        </View>
                        {selectedItem.notes && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Notes</Text>
                            <Text style={styles.detailValue}>{selectedItem.notes}</Text>
                          </View>
                        )}
                        {selectedItem.created_by_name && (
                          <View style={styles.detailItem}>
                            <Text style={styles.detailLabel}>Enregistré par</Text>
                            <Text style={styles.detailValue}>{selectedItem.created_by_name}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Inventory/Ingredient Detail */}
                  {detailType === 'inventory' && (
                    <View style={styles.detailSection}>
                      <View style={[styles.detailBanner, { backgroundColor: colors.accentBg }]}>
                        <Text style={styles.detailBannerIngredient}>{selectedItem.name}</Text>
                        <Text style={styles.detailBannerCategory}>{selectedItem.category || 'Non catégorisé'}</Text>
                        <Text style={[styles.detailBannerAmount, { color: colors.accent }]}>
                          {selectedItem.current_stock || 0} {selectedItem.unit}
                        </Text>
                      </View>

                      <View style={styles.detailGrid}>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Stock actuel</Text>
                          <Text style={[
                            styles.detailValue,
                            { color: selectedItem.current_stock <= (selectedItem.min_stock_level || 0) ? colors.error : colors.success }
                          ]}>
                            {selectedItem.current_stock || 0} {selectedItem.unit}
                          </Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Seuil minimum</Text>
                          <Text style={styles.detailValue}>{selectedItem.min_stock_level || 0} {selectedItem.unit}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Prix unitaire</Text>
                          <Text style={styles.detailValue}>{formatCurrency(selectedItem.unit_price)}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={styles.detailLabel}>Valeur en stock</Text>
                          <Text style={[styles.detailValue, { color: colors.primary, fontWeight: 'bold' }]}>
                            {formatCurrency((selectedItem.current_stock || 0) * (selectedItem.unit_price || 0))}
                          </Text>
                        </View>
                      </View>

                      {/* Historique des mouvements */}
                      <View style={styles.historySection}>
                        <Text style={styles.historySectionTitle}>
                          Historique des mouvements ({ingredientHistory.length})
                        </Text>
                        {ingredientHistory.length === 0 ? (
                          <Text style={styles.noHistoryText}>Aucun mouvement enregistré</Text>
                        ) : (
                          ingredientHistory.slice(0, 20).map((hist, index) => (
                            <View key={hist.id || index} style={styles.historyItem}>
                              <View style={[
                                styles.historyIcon,
                                { backgroundColor: hist.quantity > 0 ? colors.successBg : colors.warningBg }
                              ]}>
                                <Icon
                                  name={hist.quantity > 0 ? 'plus' : 'minus'}
                                  size={12}
                                  color={hist.quantity > 0 ? colors.success : colors.warning}
                                />
                              </View>
                              <View style={styles.historyInfo}>
                                <Text style={styles.historyType}>
                                  {hist.movement_type === 'purchase' ? 'Achat' :
                                   hist.movement_type === 'output' ? 'Sortie' :
                                   hist.movement_type === 'adjustment' ? 'Ajustement' :
                                   hist.movement_type === 'waste' ? 'Perte' : hist.movement_type}
                                </Text>
                                <Text style={styles.historyDate}>{formatDate(hist.created_at)}</Text>
                              </View>
                              <Text style={[
                                styles.historyQty,
                                { color: hist.quantity > 0 ? colors.success : colors.warning }
                              ]}>
                                {hist.quantity > 0 ? '+' : ''}{hist.quantity} {selectedItem.unit}
                              </Text>
                            </View>
                          ))
                        )}
                      </View>
                    </View>
                  )}
                </>
              )}
            </ScrollView>

            <View style={styles.detailModalFooter}>
              <Button
                title="Fermer"
                variant="secondary"
                onPress={closeDetail}
                fullWidth
              />
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // ============ MAIN RENDER ============

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement des données...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="eye" size={isSmallScreen ? 18 : 22} color={colors.primary} />
          <Text style={styles.title}>Audit Stock</Text>
        </View>
        <TouchableOpacity onPress={handleRefresh} style={styles.refreshButton}>
          <Icon name="refreshCw" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabBar}
        contentContainerStyle={styles.tabBarContent}
      >
        {[
          { key: 'overview', label: 'Résumé', icon: 'grid' },
          { key: 'purchases', label: 'Achats', icon: 'file', count: filteredPurchases.length },
          { key: 'outputs', label: 'Sorties', icon: 'upload', count: filteredOutputs.length },
          { key: 'waste', label: 'Pertes', icon: 'trash', count: filteredWaste.length },
          { key: 'cashMovements', label: 'Caisse', icon: 'dollarSign', count: filteredCashMovements.length },
          { key: 'stockMovements', label: 'Mvts Stock', icon: 'activity', count: filteredStockMovements.length },
          { key: 'inventory', label: 'Inventaire', icon: 'package', count: ingredients.length },
        ].map(tab => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Icon
              name={tab.icon}
              size={16}
              color={activeTab === tab.key ? colors.primary : colors.textSecondary}
            />
            <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
              {tab.label}
            </Text>
            {tab.count !== undefined && (
              <View style={[styles.tabBadge, activeTab === tab.key && styles.tabBadgeActive]}>
                <Text style={[styles.tabBadgeText, activeTab === tab.key && styles.tabBadgeTextActive]}>
                  {tab.count}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Period Filter (hidden for inventory) */}
      {activeTab !== 'inventory' && (
        <View style={styles.filterSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            {[
              { key: 'today', label: "Auj." },
              { key: 'week', label: '7j' },
              { key: 'month', label: '30j' },
              { key: 'year', label: '1 an' },
              { key: 'all', label: 'Tout' },
            ].map(p => (
              <TouchableOpacity
                key={p.key}
                style={[styles.filterChip, period === p.key && !appliedDateRange && styles.filterChipActive]}
                onPress={() => {
                  setPeriod(p.key);
                  setAppliedDateRange(null);
                }}
              >
                <Text style={[styles.filterChipText, period === p.key && !appliedDateRange && styles.filterChipTextActive]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.filterChip, appliedDateRange && styles.filterChipActive]}
              onPress={() => setShowDatePicker(true)}
            >
              <Icon name="calendar" size={14} color={appliedDateRange ? '#FFF' : colors.textSecondary} />
              <Text style={[styles.filterChipText, appliedDateRange && styles.filterChipTextActive]}>
                {appliedDateRange ? 'Perso.' : 'Date'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
          {appliedDateRange && (
            <TouchableOpacity style={styles.customDateDisplay} onPress={clearCustomFilter}>
              <Text style={styles.customDateText}>{customStartDate} → {customEndDate}</Text>
              <Icon name="close" size={14} color={colors.error} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Total value + Search for inventory */}
      {activeTab === 'inventory' && (
        <>
          {/* Valeur totale du stock en premier */}
          {ingredients.length > 0 && (
            <View style={styles.inventoryTotalHeader}>
              <View style={styles.inventoryTotalHeaderIcon}>
                <Icon name="package" size={24} color={colors.primary} />
              </View>
              <View style={styles.inventoryTotalHeaderContent}>
                <Text style={styles.inventoryTotalHeaderLabel}>Valeur totale du stock</Text>
                <Text style={styles.inventoryTotalHeaderValue}>
                  {formatCurrency(
                    ingredients.reduce((sum, i) => sum + ((i.current_stock || 0) * (i.unit_price || 0)), 0)
                  )}
                </Text>
                <Text style={styles.inventoryTotalHeaderCount}>
                  {ingredients.length} ingrédient{ingredients.length > 1 ? 's' : ''} • {stats.lowStockCount} en stock bas
                </Text>
              </View>
            </View>
          )}
          <View style={styles.searchSection}>
            <Input
              placeholder="Rechercher un ingrédient..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              leftIcon="search"
            />
          </View>
        </>
      )}

      {/* Content */}
      {activeTab === 'overview' && (
        <ScrollView
          style={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        >
          {/* Solde Caisse */}
          <View style={styles.balanceCard}>
            <Text style={styles.balanceLabel}>Solde Caisse Stock</Text>
            <Text style={styles.balanceValue}>{formatCurrency(stats.cashBalance)}</Text>
          </View>

          <Text style={styles.periodTitle}>Période: {getPeriodLabel()}</Text>

          {/* Stats Grid */}
          <View style={styles.statsGrid}>
            <TouchableOpacity
              style={[styles.statCard, styles.statCardDeposits]}
              onPress={() => setActiveTab('cashMovements')}
            >
              <Icon name="plus" size={24} color={colors.success} />
              <Text style={styles.statValue}>{formatCurrency(stats.totalDeposits)}</Text>
              <Text style={styles.statLabel}>Crédits reçus</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.statCard, styles.statCardExpenses]}
              onPress={() => setActiveTab('cashMovements')}
            >
              <Icon name="minus" size={24} color={colors.error} />
              <Text style={styles.statValue}>{formatCurrency(stats.totalExpenses)}</Text>
              <Text style={styles.statLabel}>Dépenses</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.statCard, styles.statCardPurchases]}
              onPress={() => setActiveTab('purchases')}
            >
              <Icon name="file" size={24} color={colors.primary} />
              <Text style={styles.statValue}>{formatCurrency(stats.totalPurchases)}</Text>
              <Text style={styles.statLabel}>Achats ({filteredPurchases.length})</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.statCard, styles.statCardOutputs]}
              onPress={() => setActiveTab('outputs')}
            >
              <Icon name="upload" size={24} color={colors.warning} />
              <Text style={styles.statValue}>{formatCurrency(stats.totalOutputs)}</Text>
              <Text style={styles.statLabel}>Sorties ({filteredOutputs.length})</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.statCard, styles.statCardWaste]}
              onPress={() => setActiveTab('waste')}
            >
              <Icon name="trash" size={24} color={colors.error} />
              <Text style={styles.statValue}>{formatCurrency(stats.totalWaste)}</Text>
              <Text style={styles.statLabel}>Pertes ({filteredWaste.length})</Text>
            </TouchableOpacity>
          </View>

          {/* Summary */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Résumé financier</Text>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Total crédité:</Text>
              <Text style={[styles.summaryValue, { color: colors.success }]}>
                +{formatCurrency(stats.totalDeposits)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Total dépensé:</Text>
              <Text style={[styles.summaryValue, { color: colors.error }]}>
                -{formatCurrency(stats.totalExpenses)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Valeur achats:</Text>
              <Text style={[styles.summaryValue, { color: colors.primary }]}>
                {formatCurrency(stats.totalPurchases)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Valeur sorties:</Text>
              <Text style={[styles.summaryValue, { color: colors.warning }]}>
                {formatCurrency(stats.totalOutputs)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Valeur pertes:</Text>
              <Text style={[styles.summaryValue, { color: colors.error }]}>
                -{formatCurrency(stats.totalWaste)}
              </Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowTotal]}>
              <Text style={styles.summaryLabelTotal}>Balance:</Text>
              <Text style={[
                styles.summaryValueTotal,
                { color: stats.totalDeposits - stats.totalExpenses >= 0 ? colors.success : colors.error }
              ]}>
                {stats.totalDeposits - stats.totalExpenses >= 0 ? '+' : ''}
                {formatCurrency(stats.totalDeposits - stats.totalExpenses)}
              </Text>
            </View>
          </View>

          {/* Info */}
          <View style={styles.infoNote}>
            <Icon name="info" size={16} color={colors.info} />
            <Text style={styles.infoText}>
              Cliquez sur les cartes ou utilisez les onglets pour voir tous les détails.
              Chaque élément est cliquable pour afficher les informations complètes.
            </Text>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {activeTab === 'purchases' && (
        <View style={styles.listContainer}>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Bons d'achat ({filteredPurchases.length})</Text>
            <Text style={styles.listSubtitle}>{getPeriodLabel()}</Text>
          </View>
          <FlatList
            data={filteredPurchases}
            renderItem={renderPurchaseItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Icon name="file" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>Aucun achat pour cette période</Text>
              </View>
            }
          />
        </View>
      )}

      {activeTab === 'outputs' && (
        <View style={styles.listContainer}>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Bons de sortie ({filteredOutputs.length})</Text>
            <Text style={styles.listSubtitle}>{getPeriodLabel()}</Text>
          </View>
          <FlatList
            data={filteredOutputs}
            renderItem={renderOutputItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Icon name="upload" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>Aucune sortie pour cette période</Text>
              </View>
            }
          />
        </View>
      )}

      {activeTab === 'waste' && (
        <View style={styles.listContainer}>
          {/* Total des pertes en premier */}
          {filteredWaste.length > 0 && (
            <View style={styles.wasteTotalHeader}>
              <View style={styles.wasteTotalHeaderIcon}>
                <Icon name="alertTriangle" size={24} color={colors.error} />
              </View>
              <View style={styles.wasteTotalHeaderContent}>
                <Text style={styles.wasteTotalHeaderLabel}>Total des pertes</Text>
                <Text style={styles.wasteTotalHeaderValue}>
                  -{formatCurrency(stats.totalWaste)}
                </Text>
                <Text style={styles.wasteTotalHeaderCount}>
                  {filteredWaste.length} perte{filteredWaste.length > 1 ? 's' : ''} enregistrée{filteredWaste.length > 1 ? 's' : ''}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Pertes enregistrées ({filteredWaste.length})</Text>
            <Text style={styles.listSubtitle}>{getPeriodLabel()}</Text>
          </View>
          {/* Stats par raison */}
          {filteredWaste.length > 0 && (
            <View style={styles.wasteStatsBar}>
              {(() => {
                const byReason = filteredWaste.reduce((acc, w) => {
                  const reason = w.reference || w.reason || 'Non spécifié';
                  acc[reason] = (acc[reason] || 0) + (w.total_cost || 0);
                  return acc;
                }, {});
                return Object.entries(byReason).map(([reason, total]) => (
                  <View key={reason} style={styles.wasteStatItem}>
                    <Text style={styles.wasteStatReason}>{reason}</Text>
                    <Text style={styles.wasteStatValue}>{formatCurrency(total)}</Text>
                  </View>
                ));
              })()}
            </View>
          )}
          <FlatList
            data={filteredWaste}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.wasteCard}
                onPress={() => openDetail('waste', item)}
                activeOpacity={0.7}
              >
                <View style={styles.wasteHeader}>
                  <View style={styles.wasteInfo}>
                    <View style={styles.wasteRefRow}>
                      <Icon name="trash" size={16} color={colors.error} />
                      <Text style={styles.wasteName}>{item.ingredient_name}</Text>
                    </View>
                    <Text style={styles.wasteDate}>{formatDate(item.created_at)}</Text>
                  </View>
                  <Badge variant="error" size="sm">{item.reference || item.reason || 'Perte'}</Badge>
                </View>
                <View style={styles.wasteDetails}>
                  <View style={styles.wasteDetailRow}>
                    <Icon name="package" size={14} color={colors.textSecondary} />
                    <Text style={styles.wasteDetailText}>
                      {item.quantity} {item.unit || 'unité(s)'}
                    </Text>
                  </View>
                  {item.notes && (
                    <View style={styles.wasteDetailRow}>
                      <Icon name="info" size={14} color={colors.textSecondary} />
                      <Text style={styles.wasteDetailText} numberOfLines={1}>{item.notes}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.wasteFooter}>
                  <Text style={[styles.wasteTotal, { color: colors.error }]}>
                    -{formatCurrency(item.total_cost)}
                  </Text>
                  <Icon name="chevronRight" size={18} color={colors.textMuted} />
                </View>
              </TouchableOpacity>
            )}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Icon name="trash" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>Aucune perte pour cette période</Text>
              </View>
            }
          />
        </View>
      )}

      {activeTab === 'cashMovements' && (
        <View style={styles.listContainer}>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Mouvements Caisse ({filteredCashMovements.length})</Text>
            <Text style={styles.listSubtitle}>{getPeriodLabel()}</Text>
          </View>
          <FlatList
            data={filteredCashMovements}
            renderItem={renderCashMovementItem}
            keyExtractor={(item, index) => item.id?.toString() || index.toString()}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Icon name="dollarSign" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>Aucun mouvement pour cette période</Text>
              </View>
            }
          />
        </View>
      )}

      {activeTab === 'stockMovements' && (
        <View style={styles.listContainer}>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Mouvements Stock ({filteredStockMovements.length})</Text>
            <Text style={styles.listSubtitle}>{getPeriodLabel()}</Text>
          </View>
          <FlatList
            data={filteredStockMovements}
            renderItem={renderStockMovementItem}
            keyExtractor={(item, index) => item.id?.toString() || index.toString()}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Icon name="activity" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>Aucun mouvement pour cette période</Text>
              </View>
            }
          />
        </View>
      )}

      {activeTab === 'inventory' && (
        <View style={styles.listContainer}>
          <View style={styles.inventoryHeader}>
            <Text style={styles.listTitle}>
              Inventaire ({ingredients.filter(i =>
                searchQuery ? i.name.toLowerCase().includes(searchQuery.toLowerCase()) : true
              ).length})
            </Text>
            <View style={styles.inventoryLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
                <Text style={styles.legendText}>OK</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
                <Text style={styles.legendText}>Bas</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.error }]} />
                <Text style={styles.legendText}>Rupture</Text>
              </View>
            </View>
          </View>
          <FlatList
            data={ingredients.filter(i =>
              searchQuery ? i.name.toLowerCase().includes(searchQuery.toLowerCase()) : true
            )}
            renderItem={renderInventoryItem}
            keyExtractor={(item) => item.id?.toString()}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Icon name="package" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>
                  {searchQuery ? 'Aucun ingrédient trouvé' : 'Aucun ingrédient'}
                </Text>
              </View>
            }
          />
        </View>
      )}

      {/* Detail Modal */}
      {renderDetailModal()}

      {/* Date Picker Modal */}
      <DateRangePickerModal
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
        onApply={handleDateRangeApply}
        initialStartDate={appliedDateRange?.start || new Date()}
        initialEndDate={appliedDateRange?.end || new Date()}
        title="Période personnalisée"
      />
    </SafeAreaView>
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
    backgroundColor: colors.background,
  },
  loadingText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    padding: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  refreshButton: {
    padding: spacing.sm,
  },
  tabBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    maxHeight: 50,
  },
  tabBarContent: {
    paddingHorizontal: spacing.sm,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    gap: spacing.xs,
  },
  tabActive: {
    borderBottomColor: colors.primary,
  },
  tabText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.primary,
  },
  tabBadge: {
    backgroundColor: colors.border,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  tabBadgeActive: {
    backgroundColor: colors.primary,
  },
  tabBadgeText: {
    ...typography.small,
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  tabBadgeTextActive: {
    color: '#FFF',
  },
  filterSection: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterScroll: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#FFF',
  },
  customDateDisplay: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  customDateText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  searchSection: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  content: {
    flex: 1,
  },
  balanceCard: {
    margin: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.warning,
    borderRadius: borderRadius.xl,
    alignItems: 'center',
    ...shadows.lg,
  },
  balanceLabel: {
    ...typography.body2,
    color: '#fff',
    opacity: 0.9,
  },
  balanceValue: {
    ...typography.h2,
    color: '#fff',
    fontWeight: 'bold',
  },
  periodTitle: {
    ...typography.body2,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  statCard: {
    width: '47%',
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    ...shadows.sm,
  },
  statCardDeposits: {
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: colors.success + '30',
  },
  statCardExpenses: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  statCardPurchases: {
    backgroundColor: colors.primaryBg,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  statCardOutputs: {
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warning + '30',
  },
  statCardWaste: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  statValue: {
    ...typography.h6,
    color: colors.textPrimary,
    fontWeight: 'bold',
    marginTop: spacing.sm,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  summaryCard: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  summaryTitle: {
    ...typography.h6,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  summaryRowTotal: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  summaryLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  summaryValue: {
    ...typography.body2,
    fontWeight: '600',
  },
  summaryLabelTotal: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  summaryValueTotal: {
    ...typography.body1,
    fontWeight: 'bold',
  },
  infoNote: {
    flexDirection: 'row',
    backgroundColor: colors.infoBg,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.info + '30',
    gap: spacing.sm,
  },
  infoText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  listContainer: {
    flex: 1,
  },
  listHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  listTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  listSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
  },
  transactionCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  transactionLeft: {
    flexDirection: 'row',
    flex: 1,
  },
  transactionIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  transactionInfo: {
    flex: 1,
  },
  transactionType: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  transactionDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  transactionDate: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 4,
  },
  transactionRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  transactionAmount: {
    ...typography.body1,
    fontWeight: 'bold',
  },
  transactionBalance: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  purchaseCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  cardCancelled: {
    opacity: 0.7,
    backgroundColor: colors.errorBg,
  },
  purchaseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  purchaseInfo: {
    flex: 1,
  },
  purchaseRefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  purchaseRef: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  purchaseDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    marginLeft: 20,
  },
  purchaseDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  purchaseDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  purchaseDetailText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  purchaseFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  purchaseTotal: {
    ...typography.body1,
    color: colors.primary,
    fontWeight: 'bold',
  },
  inventoryHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  inventoryLegend: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  inventoryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  inventoryLeft: {
    flexDirection: 'row',
    flex: 1,
  },
  stockIndicator: {
    width: 4,
    borderRadius: 2,
    marginRight: spacing.md,
  },
  inventoryInfo: {
    flex: 1,
  },
  inventoryName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  inventoryCategory: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  inventoryRight: {
    alignItems: 'flex-end',
  },
  inventoryStock: {
    ...typography.body1,
    fontWeight: 'bold',
  },
  inventoryTotalValue: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  inventoryFooter: {
    backgroundColor: colors.primaryBg,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    marginTop: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  inventoryFooterTitle: {
    ...typography.body2,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  inventoryFooterValue: {
    ...typography.h4,
    color: colors.primary,
    fontWeight: 'bold',
  },
  // Total header pour inventaire (avant la liste)
  inventoryTotalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryBg,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  inventoryTotalHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  inventoryTotalHeaderContent: {
    flex: 1,
  },
  inventoryTotalHeaderLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  inventoryTotalHeaderValue: {
    ...typography.h3,
    color: colors.primary,
    fontWeight: '700',
  },
  inventoryTotalHeaderCount: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyText: {
    ...typography.body1,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    ...shadows.xl,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  modalTitle: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  modalButton: {
    flex: 1,
  },
  // Detail Modal styles
  detailModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  detailModalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '90%',
  },
  detailModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailModalTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
  },
  detailModalBody: {
    padding: spacing.lg,
  },
  detailModalFooter: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  loadingDetail: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  loadingDetailText: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  detailSection: {
    marginBottom: spacing.lg,
  },
  detailBanner: {
    alignItems: 'center',
    padding: spacing.xl,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.lg,
  },
  detailBannerAmount: {
    ...typography.h3,
    fontWeight: 'bold',
    marginTop: spacing.sm,
  },
  detailBannerType: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    fontWeight: '600',
  },
  detailBannerIngredient: {
    ...typography.h5,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  detailBannerCategory: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  detailBannerRef: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  detailGrid: {
    gap: spacing.md,
  },
  detailItem: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  detailValue: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  cancelledAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.errorBg,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  cancelledAlertText: {
    ...typography.body2,
    color: colors.error,
    flex: 1,
    fontWeight: '600',
  },
  itemsSection: {
    marginTop: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
  },
  itemsSectionTitle: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  itemQty: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  itemTotal: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '700',
  },
  itemsTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    marginTop: spacing.sm,
    borderTopWidth: 2,
    borderTopColor: colors.primary,
  },
  itemsTotalLabel: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  itemsTotalValue: {
    ...typography.h6,
    color: colors.primary,
    fontWeight: 'bold',
  },
  historySection: {
    marginTop: spacing.lg,
  },
  historySectionTitle: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  noHistoryText: {
    ...typography.body2,
    color: colors.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  historyInfo: {
    flex: 1,
  },
  historyType: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  historyDate: {
    ...typography.caption,
    color: colors.textMuted,
  },
  historyQty: {
    ...typography.body2,
    fontWeight: '700',
  },
  // Waste styles
  wasteStatsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.errorBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.error + '30',
  },
  wasteStatItem: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  wasteStatReason: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  wasteStatValue: {
    ...typography.caption,
    color: colors.error,
    fontWeight: '700',
  },
  wasteCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    borderLeftWidth: 3,
    borderLeftColor: colors.error,
    ...shadows.sm,
  },
  wasteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  wasteInfo: {
    flex: 1,
  },
  wasteRefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  wasteName: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  wasteDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    marginLeft: 20,
  },
  wasteDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  wasteDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  wasteDetailText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  wasteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  wasteTotal: {
    ...typography.body1,
    fontWeight: 'bold',
  },
  wasteTotalFooter: {
    backgroundColor: colors.errorBg,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    marginTop: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  wasteTotalLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  wasteTotalValue: {
    ...typography.h4,
    color: colors.error,
    fontWeight: 'bold',
  },
  // Total header pour pertes (avant la liste)
  wasteTotalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.errorBg,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  wasteTotalHeaderIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.error + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  wasteTotalHeaderContent: {
    flex: 1,
  },
  wasteTotalHeaderLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  wasteTotalHeaderValue: {
    ...typography.h3,
    color: colors.error,
    fontWeight: '700',
  },
  wasteTotalHeaderCount: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: 2,
  },
});

export default StockStatsScreen;
