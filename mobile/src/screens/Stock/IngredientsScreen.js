/**
 * Ecran de gestion des ingredients
 * Liste, ajout, modification et suppression des ingredients
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Alert,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import SocketService from '../../services/SocketService';
import { Icon, Button, Card, Badge, Input } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { isSmallScreen } from '../../utils/responsive';
import { getServerUrl, fetchFromServer } from '../../utils/api';
import { exportToCSV, EXPORT_COLUMNS } from '../../utils/export';

const UNITS = ['kg', 'g', 'L', 'ml', 'unite', 'piece', 'boite', 'sachet', 'bouteille'];

const CATEGORIES_CONFIG = [
  { name: 'Viandes', icon: 'coffee', color: '#E53935', bgColor: '#FFEBEE' },
  { name: 'Poissons', icon: 'anchor', color: '#1E88E5', bgColor: '#E3F2FD' },
  { name: 'Legumes', icon: 'sun', color: '#43A047', bgColor: '#E8F5E9' },
  { name: 'Fruits', icon: 'heart', color: '#FB8C00', bgColor: '#FFF3E0' },
  { name: 'Epices', icon: 'zap', color: '#8E24AA', bgColor: '#F3E5F5' },
  { name: 'Boissons', icon: 'droplet', color: '#00ACC1', bgColor: '#E0F7FA' },
  { name: 'Produits laitiers', icon: 'box', color: '#FFB300', bgColor: '#FFF8E1' },
  { name: 'Cereales', icon: 'layers', color: '#6D4C41', bgColor: '#EFEBE9' },
  { name: 'Huiles', icon: 'droplet', color: '#FDD835', bgColor: '#FFFDE7' },
  { name: 'Autres', icon: 'moreHorizontal', color: '#757575', bgColor: '#F5F5F5' },
];

const CATEGORIES = CATEGORIES_CONFIG.map(c => c.name);

const IngredientsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ingredients, setIngredients] = useState([]);
  const [filteredIngredients, setFilteredIngredients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tous');

  // Modal states
  const [modalVisible, setModalVisible] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState(null);
  const [showPriceHistory, setShowPriceHistory] = useState(false);
  const [priceHistoryData, setPriceHistoryData] = useState([]);
  const [priceHistoryIngredient, setPriceHistoryIngredient] = useState(null);
  const [loadingPriceHistory, setLoadingPriceHistory] = useState(false);

  // Purchase/Output history
  const [showPurchaseHistory, setShowPurchaseHistory] = useState(false);
  const [purchaseHistoryData, setPurchaseHistoryData] = useState([]);
  const [showOutputHistory, setShowOutputHistory] = useState(false);
  const [outputHistoryData, setOutputHistoryData] = useState([]);
  const [historyIngredient, setHistoryIngredient] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    category: 'Autres',
    unit: 'kg',
    min_stock_level: '10',
    unit_price: '0',
  });

  useEffect(() => {
    loadIngredients();
    setupListeners();

    return () => {
      SocketService.off('stock_updated', handleStockUpdated);
      SocketService.off('stock_movement', handleStockUpdated);
      SocketService.off('ingredient_created', handleStockUpdated);
      SocketService.off('ingredient_updated', handleStockUpdated);
    };
  }, []);

  useEffect(() => {
    filterIngredients();
  }, [searchQuery, selectedCategory, ingredients]);

  const setupListeners = () => {
    SocketService.on('stock_updated', handleStockUpdated);
    SocketService.on('stock_movement', handleStockUpdated);
    SocketService.on('ingredient_created', handleStockUpdated);
    SocketService.on('ingredient_updated', handleStockUpdated);
  };

  const handleStockUpdated = () => {
    loadIngredients();
  };

  const loadIngredients = async () => {
    try {
            const response = await fetchFromServer(`/api/stock/ingredients`);
      const data = await response.json();

      if (data.success) {
        setIngredients(data.data || []);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur chargement ingredients:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les ingredients',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const filterIngredients = () => {
    let filtered = [...ingredients];

    if (searchQuery) {
      filtered = filtered.filter(ing =>
        ing.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    if (selectedCategory !== 'Tous') {
      filtered = filtered.filter(ing => ing.category === selectedCategory);
    }

    setFilteredIngredients(filtered);
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadIngredients();
  }, []);

  const openAddModal = () => {
    setEditingIngredient(null);
    setFormData({
      name: '',
      category: 'Autres',
      unit: 'kg',
      min_stock_level: '10',
      unit_price: '0',
    });
    setModalVisible(true);
  };

  const openEditModal = (ingredient) => {
    setEditingIngredient(ingredient);
    setFormData({
      name: ingredient.name,
      category: ingredient.category || 'Autres',
      unit: ingredient.unit || 'kg',
      min_stock_level: String(ingredient.min_stock_level || 10),
      unit_price: String(ingredient.unit_price || 0),
    });
    setModalVisible(true);
  };

  const openPriceHistory = async (ingredient) => {
    setPriceHistoryIngredient(ingredient);
    setLoadingPriceHistory(true);
    setShowPriceHistory(true);
    try {
      const res = await fetchFromServer(`/api/stock/ingredients/${ingredient.id}/price-history`);
      const data = await res.json();
      if (data.success) {
        setPriceHistoryData(data.data || []);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger l\'historique' });
    } finally {
      setLoadingPriceHistory(false);
    }
  };

  const formatPriceDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric'
    });
  };

  const openPurchaseHistory = async (ingredient) => {
    setHistoryIngredient(ingredient);
    setLoadingHistory(true);
    setShowPurchaseHistory(true);
    try {
      const res = await fetchFromServer(`/api/stock/ingredients/${ingredient.id}/purchases`);
      const data = await res.json();
      if (data.success) {
        setPurchaseHistoryData(data.data || []);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger l\'historique' });
    } finally {
      setLoadingHistory(false);
    }
  };

  const openOutputHistory = async (ingredient) => {
    setHistoryIngredient(ingredient);
    setLoadingHistory(true);
    setShowOutputHistory(true);
    try {
      const res = await fetchFromServer(`/api/stock/ingredients/${ingredient.id}/outputs`);
      const data = await res.json();
      if (data.success) {
        setOutputHistoryData(data.data || []);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger l\'historique' });
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom est obligatoire',
      });
      return;
    }

    try {
      const payload = {
        name: formData.name.trim(),
        category: formData.category,
        unit: formData.unit,
        min_stock_level: parseFloat(formData.min_stock_level) || 10,
        unit_price: parseFloat(formData.unit_price) || 0,
      };

      let response;
      if (editingIngredient) {
        response = await fetchFromServer(`/api/stock/ingredients/${editingIngredient.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        response = await fetchFromServer(`/api/stock/ingredients`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: editingIngredient ? 'Ingredient modifie' : 'Ingredient ajoute',
        });
        setModalVisible(false);
        loadIngredients();
        SocketService.emit('stock_change', { type: 'ingredient_updated' });
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur sauvegarde:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de sauvegarder',
      });
    }
  };

  const handleDelete = (ingredient) => {
    Alert.alert(
      'Confirmer la suppression',
      `Voulez-vous vraiment supprimer "${ingredient.name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
                            const response = await fetchFromServer(`/api/stock/ingredients/${ingredient.id}`, {
                method: 'DELETE',
              });
              const data = await response.json();

              if (data.success) {
                Toast.show({
                  type: 'success',
                  text1: 'Succes',
                  text2: 'Ingredient supprime',
                });
                loadIngredients();
                SocketService.emit('stock_change', { type: 'ingredient_deleted' });
              } else {
                throw new Error(data.error);
              }
            } catch (error) {
              console.error('Erreur suppression:', error);
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message || 'Impossible de supprimer',
              });
            }
          },
        },
      ]
    );
  };

  const getStockStatus = (ingredient) => {
    if (ingredient.current_stock === 0) {
      return { label: 'RUPTURE', variant: 'error' };
    }
    if (ingredient.current_stock <= ingredient.min_stock_level) {
      return { label: 'BAS', variant: 'warning' };
    }
    return { label: 'OK', variant: 'success' };
  };

  const renderIngredient = ({ item }) => {
    const status = getStockStatus(item);

    return (
      <Card
        variant="outlined"
        style={styles.ingredientCard}
        onPress={() => openEditModal(item)}
      >
        <TouchableOpacity
          onLongPress={() => handleDelete(item)}
          activeOpacity={1}
        >
          <View style={styles.ingredientHeader}>
            <Text style={styles.ingredientName}>{item.name}</Text>
            <Badge label={status.label} variant={status.variant} size="sm" />
          </View>

          <View style={styles.ingredientDetails}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Categorie:</Text>
              <Text style={styles.detailValue}>{item.category || 'Non defini'}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Stock actuel:</Text>
              <Text style={[
                styles.detailValue,
                item.current_stock <= item.min_stock_level && styles.detailValueWarning
              ]}>
                {item.current_stock} {item.unit}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Seuil min:</Text>
              <Text style={styles.detailValue}>{item.min_stock_level} {item.unit}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Prix unitaire:</Text>
              <Text style={styles.detailValue}>{(item.unit_price || 0).toLocaleString()} {currency}</Text>
            </View>
          </View>

          <View style={styles.ingredientActions}>
            <TouchableOpacity
              style={styles.actionLink}
              onPress={() => openPriceHistory(item)}
            >
              <Icon name="trendingUp" size={14} color={colors.info} />
              <Text style={styles.actionLinkText}>Prix</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionLink}
              onPress={() => openPurchaseHistory(item)}
            >
              <Icon name="download" size={14} color={colors.success} />
              <Text style={[styles.actionLinkText, { color: colors.success }]}>Achats</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionLink}
              onPress={() => openOutputHistory(item)}
            >
              <Icon name="upload" size={14} color={colors.warning} />
              <Text style={[styles.actionLinkText, { color: colors.warning }]}>Sorties</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionLink, styles.deleteLink]}
              onPress={() => handleDelete(item)}
            >
              <Icon name="trash" size={14} color={colors.error} />
              <Text style={[styles.actionLinkText, { color: colors.error }]}>Suppr.</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Card>
    );
  };

  const getCategoryCount = (categoryName) => {
    if (categoryName === 'Tous') return ingredients.length;
    return ingredients.filter(ing => ing.category === categoryName).length;
  };

  const renderCategoryFilter = () => (
    <View style={styles.categorySection}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoryFilter}
        contentContainerStyle={styles.categoryFilterContent}
      >
        {/* Bouton "Tous" */}
        <TouchableOpacity
          style={[
            styles.categoryChip,
            selectedCategory === 'Tous' && styles.categoryChipAllActive
          ]}
          onPress={() => setSelectedCategory('Tous')}
          activeOpacity={0.7}
        >
          <View style={[
            styles.categoryIconContainer,
            { backgroundColor: selectedCategory === 'Tous' ? colors.primary : colors.background }
          ]}>
            <Icon
              name="grid"
              size={16}
              color={selectedCategory === 'Tous' ? '#FFF' : colors.textSecondary}
            />
          </View>
          <View style={styles.categoryTextContainer}>
            <Text style={[
              styles.categoryChipText,
              selectedCategory === 'Tous' && styles.categoryChipTextActive
            ]}>
              Tous
            </Text>
            <Text style={[
              styles.categoryCount,
              selectedCategory === 'Tous' && styles.categoryCountActive
            ]}>
              {getCategoryCount('Tous')}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Catégories avec icônes */}
        {CATEGORIES_CONFIG.map((cat) => {
          const isSelected = selectedCategory === cat.name;
          const count = getCategoryCount(cat.name);

          return (
            <TouchableOpacity
              key={cat.name}
              style={[
                styles.categoryChip,
                isSelected && { backgroundColor: cat.bgColor, borderColor: cat.color }
              ]}
              onPress={() => setSelectedCategory(cat.name)}
              activeOpacity={0.7}
            >
              <View style={[
                styles.categoryIconContainer,
                { backgroundColor: isSelected ? cat.color : cat.bgColor }
              ]}>
                <Icon
                  name={cat.icon}
                  size={16}
                  color={isSelected ? '#FFF' : cat.color}
                />
              </View>
              <View style={styles.categoryTextContainer}>
                <Text style={[
                  styles.categoryChipText,
                  isSelected && { color: cat.color, fontWeight: '700' }
                ]} numberOfLines={1}>
                  {cat.name}
                </Text>
                {count > 0 && (
                  <View style={[
                    styles.categoryBadge,
                    { backgroundColor: isSelected ? cat.color : colors.textMuted }
                  ]}>
                    <Text style={styles.categoryBadgeText}>{count}</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Icon name="package" size={24} color={colors.textPrimary} style={styles.titleIcon} />
          <Text style={styles.title}>Ingredients</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.exportButton}
            onPress={() => exportToCSV(filteredIngredients, EXPORT_COLUMNS.ingredients, 'ingredients')}
          >
            <Icon name="download" size={18} color={colors.primary} />
          </TouchableOpacity>
          <Button
            icon="add"
            title={isSmallScreen ? '' : 'Ajouter'}
            size="sm"
            onPress={openAddModal}
          />
        </View>
      </View>

      {/* Barre de recherche */}
      <View style={styles.searchContainer}>
        <Input
          placeholder="Rechercher un ingredient..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          leftIcon="search"
          style={styles.searchInput}
        />
      </View>

      {/* Filtre par categorie */}
      {renderCategoryFilter()}

      {/* Liste des ingredients */}
      <FlatList
        data={filteredIngredients}
        keyExtractor={(item) => item.id}
        renderItem={renderIngredient}
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="package" size={64} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun ingredient trouve</Text>
            <Text style={styles.emptySubtext}>
              {searchQuery || selectedCategory !== 'Tous'
                ? 'Essayez de modifier vos filtres'
                : 'Ajoutez votre premier ingredient'}
            </Text>
          </View>
        }
      />

      {/* Modal Ajout/Modification */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingIngredient ? 'Modifier l\'ingredient' : 'Nouvel ingredient'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCloseButton}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* Nom */}
              <Input
                label="Nom *"
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="Ex: Tomate"
              />

              {/* Categorie */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Categorie</Text>
                <View style={styles.categoryGrid}>
                  {CATEGORIES_CONFIG.map((cat) => {
                    const isSelected = formData.category === cat.name;
                    return (
                      <TouchableOpacity
                        key={cat.name}
                        style={[
                          styles.categoryOption,
                          isSelected && { backgroundColor: cat.bgColor, borderColor: cat.color }
                        ]}
                        onPress={() => setFormData({ ...formData, category: cat.name })}
                        activeOpacity={0.7}
                      >
                        <View style={[
                          styles.categoryOptionIcon,
                          { backgroundColor: isSelected ? cat.color : cat.bgColor }
                        ]}>
                          <Icon
                            name={cat.icon}
                            size={18}
                            color={isSelected ? '#FFF' : cat.color}
                          />
                        </View>
                        <Text style={[
                          styles.categoryOptionText,
                          isSelected && { color: cat.color, fontWeight: '700' }
                        ]} numberOfLines={1}>
                          {cat.name}
                        </Text>
                        {isSelected && (
                          <View style={[styles.categoryCheckmark, { backgroundColor: cat.color }]}>
                            <Icon name="check" size={10} color="#FFF" />
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Unite */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Unite de mesure</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.optionScroll}
                >
                  {UNITS.map((unit) => (
                    <TouchableOpacity
                      key={unit}
                      style={[
                        styles.optionChip,
                        formData.unit === unit && styles.optionChipActive
                      ]}
                      onPress={() => setFormData({ ...formData, unit: unit })}
                    >
                      <Text style={[
                        styles.optionChipText,
                        formData.unit === unit && styles.optionChipTextActive
                      ]}>
                        {unit}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* Seuil minimum */}
              <Input
                label="Seuil minimum d'alerte"
                value={formData.min_stock_level}
                onChangeText={(text) => setFormData({ ...formData, min_stock_level: text })}
                placeholder="10"
                keyboardType="numeric"
              />

              {/* Prix unitaire */}
              <Input
                label={`Prix unitaire (${currency})`}
                value={formData.unit_price}
                onChangeText={(text) => setFormData({ ...formData, unit_price: text })}
                placeholder="0"
                keyboardType="numeric"
              />

              {/* Espace supplementaire pour le clavier */}
              <View style={{ height: 100 }} />
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title="Annuler"
                variant="secondary"
                onPress={() => setModalVisible(false)}
                style={styles.footerButton}
              />
              <Button
                title={editingIngredient ? 'Modifier' : 'Ajouter'}
                icon={editingIngredient ? 'check' : 'add'}
                onPress={handleSave}
                style={styles.footerButton}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Historique des prix */}
      <Modal
        visible={showPriceHistory}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowPriceHistory(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.priceHistoryModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Historique des prix
              </Text>
              <TouchableOpacity onPress={() => setShowPriceHistory(false)} style={styles.modalCloseButton}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {priceHistoryIngredient && (
              <View style={styles.priceHistoryHeader}>
                <Text style={styles.priceHistoryName}>{priceHistoryIngredient.name}</Text>
                <Text style={styles.priceHistoryCurrent}>
                  Prix actuel: {(priceHistoryIngredient.unit_price || 0).toLocaleString()} {currency}/{priceHistoryIngredient.unit}
                </Text>
              </View>
            )}

            {loadingPriceHistory ? (
              <View style={styles.priceHistoryLoading}>
                <Icon name="refresh" size={32} color={colors.primary} />
                <Text style={styles.loadingText}>Chargement...</Text>
              </View>
            ) : (
              <FlatList
                data={priceHistoryData}
                keyExtractor={(item, index) => item.id || String(index)}
                renderItem={({ item }) => (
                  <View style={styles.priceHistoryItem}>
                    <View style={styles.priceHistoryDate}>
                      <Text style={styles.priceHistoryDateText}>{formatPriceDate(item.created_at || item.date)}</Text>
                    </View>
                    <View style={styles.priceHistoryPrice}>
                      <Text style={styles.priceHistoryPriceText}>
                        {(item.unit_price || item.price || 0).toLocaleString()} {currency}
                      </Text>
                      {item.change_percent !== undefined && item.change_percent !== 0 && (
                        <Badge
                          variant={item.change_percent > 0 ? 'error' : 'success'}
                          size="sm"
                        >
                          {item.change_percent > 0 ? '+' : ''}{item.change_percent.toFixed(1)}%
                        </Badge>
                      )}
                    </View>
                    {item.source && (
                      <Text style={styles.priceHistorySource}>{item.source}</Text>
                    )}
                  </View>
                )}
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Icon name="trendingUp" size={48} color={colors.textMuted} />
                    <Text style={styles.emptyText}>Aucun historique</Text>
                    <Text style={styles.emptySubtext}>
                      L'historique des prix apparaitra ici apres les premiers achats
                    </Text>
                  </View>
                }
                contentContainerStyle={{ paddingBottom: spacing.xl }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Modal Historique des achats */}
      <Modal
        visible={showPurchaseHistory}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowPurchaseHistory(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.priceHistoryModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Historique achats</Text>
              <TouchableOpacity onPress={() => setShowPurchaseHistory(false)} style={styles.modalCloseButton}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {historyIngredient && (
              <View style={styles.priceHistoryHeader}>
                <Text style={styles.priceHistoryName}>{historyIngredient.name}</Text>
                <Text style={styles.priceHistoryCurrent}>
                  Stock actuel: {historyIngredient.current_stock} {historyIngredient.unit}
                </Text>
              </View>
            )}

            {loadingHistory ? (
              <View style={styles.priceHistoryLoading}>
                <Icon name="refresh" size={32} color={colors.primary} />
                <Text style={styles.loadingText}>Chargement...</Text>
              </View>
            ) : (
              <FlatList
                data={purchaseHistoryData}
                keyExtractor={(item, index) => item.id || String(index)}
                renderItem={({ item }) => (
                  <View style={styles.historyItem}>
                    <View style={styles.historyIconContainer}>
                      <Icon name="download" size={16} color={colors.success} />
                    </View>
                    <View style={styles.historyInfo}>
                      <Text style={styles.historyQty}>+{item.quantity} {historyIngredient?.unit}</Text>
                      <Text style={styles.historyDate}>{formatPriceDate(item.created_at)}</Text>
                      {item.supplier_name && (
                        <Text style={styles.historySupplier}>{item.supplier_name}</Text>
                      )}
                    </View>
                    <View style={styles.historyPrice}>
                      <Text style={styles.historyPriceText}>
                        {(item.unit_price || 0).toLocaleString()} {currency}/{historyIngredient?.unit}
                      </Text>
                      <Text style={styles.historyTotal}>
                        Total: {((item.quantity || 0) * (item.unit_price || 0)).toLocaleString()} {currency}
                      </Text>
                    </View>
                  </View>
                )}
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Icon name="download" size={48} color={colors.textMuted} />
                    <Text style={styles.emptyText}>Aucun achat</Text>
                    <Text style={styles.emptySubtext}>
                      L'historique des achats apparaitra ici
                    </Text>
                  </View>
                }
                contentContainerStyle={{ paddingBottom: spacing.xl }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Modal Historique des sorties */}
      <Modal
        visible={showOutputHistory}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowOutputHistory(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.priceHistoryModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Historique sorties</Text>
              <TouchableOpacity onPress={() => setShowOutputHistory(false)} style={styles.modalCloseButton}>
                <Icon name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {historyIngredient && (
              <View style={styles.priceHistoryHeader}>
                <Text style={styles.priceHistoryName}>{historyIngredient.name}</Text>
                <Text style={styles.priceHistoryCurrent}>
                  Stock actuel: {historyIngredient.current_stock} {historyIngredient.unit}
                </Text>
              </View>
            )}

            {loadingHistory ? (
              <View style={styles.priceHistoryLoading}>
                <Icon name="refresh" size={32} color={colors.primary} />
                <Text style={styles.loadingText}>Chargement...</Text>
              </View>
            ) : (
              <FlatList
                data={outputHistoryData}
                keyExtractor={(item, index) => item.id || String(index)}
                renderItem={({ item }) => (
                  <View style={styles.historyItem}>
                    <View style={[styles.historyIconContainer, { backgroundColor: colors.warningBg }]}>
                      <Icon name="upload" size={16} color={colors.warning} />
                    </View>
                    <View style={styles.historyInfo}>
                      <Text style={[styles.historyQty, { color: colors.warning }]}>-{item.quantity} {historyIngredient?.unit}</Text>
                      <Text style={styles.historyDate}>{formatPriceDate(item.created_at)}</Text>
                      {item.destination && (
                        <Text style={styles.historySupplier}>{item.destination}</Text>
                      )}
                      {item.reason && (
                        <Text style={styles.historyReason}>{item.reason}</Text>
                      )}
                    </View>
                    {item.recipient_name && (
                      <Text style={styles.historyRecipient}>{item.recipient_name}</Text>
                    )}
                  </View>
                )}
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Icon name="upload" size={48} color={colors.textMuted} />
                    <Text style={styles.emptyText}>Aucune sortie</Text>
                    <Text style={styles.emptySubtext}>
                      L'historique des sorties apparaitra ici
                    </Text>
                  </View>
                }
                contentContainerStyle={{ paddingBottom: spacing.xl }}
              />
            )}
          </View>
        </View>
      </Modal>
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
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleIcon: {
    marginRight: spacing.sm,
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  exportButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg,
  },
  searchContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
  },
  searchInput: {
    marginBottom: 0,
  },
  categorySection: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  categoryFilter: {
    flexGrow: 0,
  },
  categoryFilterContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: spacing.sm,
    minWidth: 90,
    ...shadows.xs,
  },
  categoryChipAllActive: {
    backgroundColor: colors.primaryBg,
    borderColor: colors.primary,
  },
  categoryIconContainer: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  categoryTextContainer: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  categoryChipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    maxWidth: 80,
  },
  categoryChipTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  categoryCount: {
    ...typography.small,
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 1,
  },
  categoryCountActive: {
    color: colors.primary,
  },
  categoryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: borderRadius.full,
    marginTop: 2,
  },
  categoryBadgeText: {
    ...typography.small,
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  listContent: {
    padding: spacing.lg,
  },
  ingredientCard: {
    marginBottom: spacing.md,
  },
  ingredientHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  ingredientName: {
    ...typography.h6,
    color: colors.textPrimary,
    flex: 1,
  },
  ingredientDetails: {
    gap: spacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  detailValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  detailValueWarning: {
    color: colors.warning,
  },
  ingredientActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  actionLinkText: {
    ...typography.caption,
    color: colors.info,
    fontWeight: '600',
  },
  deleteLink: {},
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  emptySubtext: {
    ...typography.body2,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '90%',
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
    color: colors.textPrimary,
  },
  modalCloseButton: {
    padding: spacing.xs,
  },
  modalBody: {
    padding: spacing.lg,
  },
  formGroup: {
    marginBottom: spacing.lg,
  },
  formLabel: {
    ...typography.body2,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  optionScroll: {
    flexDirection: 'row',
  },
  optionChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  optionChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionChipText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  optionChipTextActive: {
    color: colors.textWhite,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  categoryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '48%',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    position: 'relative',
  },
  categoryOptionIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  categoryOptionText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    flex: 1,
  },
  categoryCheckmark: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  modalFooter: {
    flexDirection: 'row',
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  footerButton: {
    flex: 1,
  },
  // Price history modal
  priceHistoryModal: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '80%',
    minHeight: '50%',
  },
  priceHistoryHeader: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  priceHistoryName: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  priceHistoryCurrent: {
    ...typography.body2,
    color: colors.primary,
    marginTop: spacing.xs,
  },
  priceHistoryLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  priceHistoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  priceHistoryDate: {
    flex: 1,
  },
  priceHistoryDateText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  priceHistoryPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  priceHistoryPriceText: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  priceHistorySource: {
    ...typography.caption,
    color: colors.textMuted,
    marginLeft: spacing.sm,
  },
  // History item styles (purchases/outputs)
  historyItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  historyInfo: {
    flex: 1,
  },
  historyQty: {
    ...typography.body1,
    color: colors.success,
    fontWeight: '700',
  },
  historyDate: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  historySupplier: {
    ...typography.caption,
    color: colors.textPrimary,
    marginTop: 2,
  },
  historyReason: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
    marginTop: 2,
  },
  historyPrice: {
    alignItems: 'flex-end',
  },
  historyPriceText: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  historyTotal: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  historyRecipient: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});

export default IngredientsScreen;
