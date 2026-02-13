/**
 * Ecran de scan code-barres pour inventaire
 * Saisie manuelle du code-barres, recherche ingredient, comptage
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const BarcodeScanScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [foundIngredient, setFoundIngredient] = useState(null);
  const [countedQuantity, setCountedQuantity] = useState('');
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scannedItems, setScannedItems] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [sessionStarted, setSessionStarted] = useState(false);

  const startSession = async () => {
    try {
      const res = await fetchFromServer('/api/stock/inventory-sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Scan inventaire ${new Date().toLocaleDateString('fr-FR')}`,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSessionId(data.data?.id);
        setSessionStarted(true);
        Toast.show({
          type: 'success',
          text1: 'Session demarree',
          text2: 'Vous pouvez commencer a scanner',
        });
      } else {
        throw new Error(data.error || 'Erreur creation session');
      }
    } catch (error) {
      console.error('Erreur session:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de demarrer la session',
      });
    }
  };

  const searchByBarcode = async () => {
    if (!barcodeInput.trim()) {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Veuillez saisir un code-barres',
      });
      return;
    }

    setSearching(true);
    setFoundIngredient(null);
    setCountedQuantity('');

    try {
      const res = await fetchFromServer('/api/stock/ingredients');
      const data = await res.json();

      if (data.success) {
        const items = data.data || [];
        const found = items.find(
          (item) =>
            item.barcode === barcodeInput.trim() ||
            item.name.toLowerCase().includes(barcodeInput.trim().toLowerCase())
        );

        if (found) {
          setFoundIngredient(found);
          Toast.show({
            type: 'success',
            text1: 'Ingredient trouve',
            text2: found.name,
          });
        } else {
          Toast.show({
            type: 'error',
            text1: 'Non trouve',
            text2: 'Aucun ingredient ne correspond a ce code',
          });
        }
      }
    } catch (error) {
      console.error('Erreur recherche:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de rechercher',
      });
    } finally {
      setSearching(false);
    }
  };

  const recordCount = async () => {
    if (!foundIngredient) return;
    if (!countedQuantity.trim()) {
      Toast.show({
        type: 'info',
        text1: 'Info',
        text2: 'Veuillez saisir la quantite comptee',
      });
      return;
    }

    setSaving(true);
    try {
      if (sessionId) {
        const res = await fetchFromServer(
          `/api/stock/inventory-sessions/${sessionId}/count`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ingredient_id: foundIngredient.id,
              counted_quantity: parseFloat(countedQuantity),
            }),
          }
        );
        const data = await res.json();
        if (!data.success) {
          throw new Error(data.error || 'Erreur enregistrement');
        }
      }

      const newItem = {
        id: Date.now().toString(),
        ingredient_id: foundIngredient.id,
        name: foundIngredient.name,
        unit: foundIngredient.unit,
        current_stock: foundIngredient.current_stock,
        counted_quantity: parseFloat(countedQuantity),
        difference: parseFloat(countedQuantity) - (foundIngredient.current_stock || 0),
        timestamp: new Date().toLocaleTimeString('fr-FR'),
      };

      setScannedItems((prev) => [newItem, ...prev]);
      setFoundIngredient(null);
      setCountedQuantity('');
      setBarcodeInput('');

      Toast.show({
        type: 'success',
        text1: 'Comptage enregistre',
        text2: `${newItem.name}: ${newItem.counted_quantity} ${newItem.unit}`,
      });
    } catch (error) {
      console.error('Erreur enregistrement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible d\'enregistrer le comptage',
      });
    } finally {
      setSaving(false);
    }
  };

  const renderScannedItem = ({ item }) => {
    const isPositive = item.difference >= 0;

    return (
      <View style={styles.scannedItem}>
        <View style={styles.scannedItemLeft}>
          <Text style={styles.scannedItemName}>{item.name}</Text>
          <Text style={styles.scannedItemTime}>{item.timestamp}</Text>
        </View>
        <View style={styles.scannedItemRight}>
          <Text style={styles.scannedItemQty}>
            {item.counted_quantity} {item.unit}
          </Text>
          <Text
            style={[
              styles.scannedItemDiff,
              isPositive ? styles.diffPositive : styles.diffNegative,
            ]}
          >
            {isPositive ? '+' : ''}
            {item.difference.toFixed(1)}
          </Text>
        </View>
      </View>
    );
  };

  if (!sessionStarted) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Icon name="arrowLeft" size={20} color={colors.primary} />
          </TouchableOpacity>
          <View style={styles.titleRow}>
            <Icon name="maximize" size={22} color={colors.primary} />
            <Text style={styles.title}>Scan Inventaire</Text>
          </View>
          <View style={styles.placeholder} />
        </View>

        <View style={styles.startContainer}>
          <Icon name="maximize" size={64} color={colors.primary} />
          <Text style={styles.startTitle}>Scanner les articles</Text>
          <Text style={styles.startSubtitle}>
            Demarrez une session d'inventaire pour scanner et compter vos articles
          </Text>
          <Button
            title="Demarrer une session"
            onPress={startSession}
            style={styles.startButton}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* En-tete */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.primary} />
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="maximize" size={22} color={colors.primary} />
          <Text style={styles.title}>Scan Inventaire</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Zone de saisie code-barres */}
      <View style={styles.scanSection}>
        <Text style={styles.sectionLabel}>Code-barres / Nom ingredient</Text>
        <View style={styles.barcodeRow}>
          <TextInput
            style={styles.barcodeInput}
            value={barcodeInput}
            onChangeText={setBarcodeInput}
            placeholder="Saisir le code-barres ou le nom..."
            placeholderTextColor={colors.textSecondary}
            returnKeyType="search"
            onSubmitEditing={searchByBarcode}
          />
          <TouchableOpacity
            style={styles.scanButton}
            onPress={searchByBarcode}
            disabled={searching}
          >
            <Icon name="search" size={20} color={colors.surface} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.scannerPlaceholder} disabled>
          <Icon name="camera" size={20} color={colors.textSecondary} />
          <Text style={styles.scannerPlaceholderText}>
            Scanner (camera non disponible)
          </Text>
        </TouchableOpacity>
      </View>

      {/* Ingredient trouve */}
      {foundIngredient && (
        <View style={styles.foundSection}>
          <Card style={styles.foundCard}>
            <View style={styles.foundHeader}>
              <Text style={styles.foundName}>{foundIngredient.name}</Text>
              <Badge
                text={foundIngredient.category || 'Non categorise'}
                color={colors.primary}
              />
            </View>
            <View style={styles.foundDetails}>
              <View style={styles.foundDetailRow}>
                <Text style={styles.foundLabel}>Stock actuel:</Text>
                <Text style={styles.foundValue}>
                  {foundIngredient.current_stock} {foundIngredient.unit}
                </Text>
              </View>
              {foundIngredient.min_stock_level > 0 && (
                <View style={styles.foundDetailRow}>
                  <Text style={styles.foundLabel}>Seuil minimum:</Text>
                  <Text style={styles.foundValue}>
                    {foundIngredient.min_stock_level} {foundIngredient.unit}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.countSection}>
              <Text style={styles.countLabel}>Quantite comptee</Text>
              <View style={styles.countRow}>
                <TextInput
                  style={styles.countInput}
                  value={countedQuantity}
                  onChangeText={setCountedQuantity}
                  placeholder="0"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="decimal-pad"
                />
                <Text style={styles.countUnit}>{foundIngredient.unit}</Text>
              </View>
            </View>

            <Button
              title={saving ? 'Enregistrement...' : 'Enregistrer le comptage'}
              onPress={recordCount}
              disabled={saving || !countedQuantity.trim()}
              style={styles.recordButton}
            />
          </Card>
        </View>
      )}

      {/* Historique de la session */}
      <View style={styles.historyHeader}>
        <Text style={styles.historyTitle}>
          Articles scannes ({scannedItems.length})
        </Text>
      </View>

      <FlatList
        data={scannedItems}
        keyExtractor={(item) => item.id}
        renderItem={renderScannedItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="inbox" size={48} color={colors.textSecondary} />
            <Text style={styles.emptyText}>Aucun article scanne</Text>
            <Text style={styles.emptySubtext}>
              Saisissez un code-barres pour commencer
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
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
  placeholder: {
    width: 40,
  },

  // Start session
  startContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
  },
  startTitle: {
    ...typography.h4,
    color: colors.textPrimary,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  startSubtitle: {
    ...typography.body1,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  startButton: {
    paddingHorizontal: spacing.xxl,
  },

  // Scan section
  scanSection: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sectionLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  barcodeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  barcodeInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    ...typography.body1,
    color: colors.textPrimary,
  },
  scanButton: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    width: 48,
  },
  scannerPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    opacity: 0.6,
  },
  scannerPlaceholderText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
  },

  // Found ingredient
  foundSection: {
    padding: spacing.lg,
    paddingBottom: 0,
  },
  foundCard: {
    padding: spacing.md,
  },
  foundHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  foundName: {
    ...typography.h6,
    color: colors.textPrimary,
    flex: 1,
  },
  foundDetails: {
    marginBottom: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  foundDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  foundLabel: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  foundValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  countSection: {
    marginBottom: spacing.md,
  },
  countLabel: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  countInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    ...typography.h6,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  countUnit: {
    ...typography.body1,
    color: colors.textSecondary,
    marginLeft: spacing.sm,
    minWidth: 40,
  },
  recordButton: {
    marginTop: spacing.sm,
  },

  // History
  historyHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  scannedItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  scannedItemLeft: {
    flex: 1,
  },
  scannedItemName: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  scannedItemTime: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  scannedItemRight: {
    alignItems: 'flex-end',
  },
  scannedItemQty: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  scannedItemDiff: {
    ...typography.caption,
    fontWeight: 'bold',
    marginTop: 2,
  },
  diffPositive: {
    color: colors.success,
  },
  diffNegative: {
    color: colors.error,
  },

  // Empty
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
});

export default BarcodeScanScreen;
