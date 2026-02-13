/**
 * Ecran des seuils dynamiques de stock
 * Ajustement automatique des seuils min/max par ingredient
 * API: POST /api/stock/dynamic-thresholds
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

const DynamicThresholdsScreen = ({ navigation }) => {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [thresholds, setThresholds] = useState([]);
  const [results, setResults] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const response = await fetchFromServer('/api/stock/dynamic-thresholds');
      const data = await response.json();

      if (data.success) {
        setThresholds(data.data || []);
      }
    } catch (error) {
      console.error('Erreur chargement seuils:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les seuils dynamiques',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setResults(null);
    loadData();
  }, []);

  const handleApplyThresholds = async () => {
    setShowConfirmModal(false);
    setApplying(true);

    try {
      const response = await fetchFromServer('/api/stock/dynamic-thresholds', {
        method: 'POST',
        body: JSON.stringify({ apply: true }),
      });

      const data = await response.json();

      if (data.success) {
        setResults(data.data || []);
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Les seuils dynamiques ont ete appliques',
        });
        loadData();
      } else {
        throw new Error(data.error || 'Erreur lors de l\'application');
      }
    } catch (error) {
      console.error('Erreur application seuils:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message,
      });
    } finally {
      setApplying(false);
    }
  };

  const renderThresholdItem = ({ item }) => {
    const hasChange = item.suggested_min !== item.current_min || item.suggested_max !== item.current_max;

    return (
      <Card style={styles.itemCard}>
        <View style={styles.cardHeader}>
          <View style={styles.ingredientInfo}>
            <Text style={styles.ingredientName}>{item.name}</Text>
            {item.category && (
              <Text style={styles.categoryName}>{item.category}</Text>
            )}
          </View>
          {hasChange ? (
            <Badge text="Modification" color={colors.warning} />
          ) : (
            <Badge text="OK" color={colors.success} />
          )}
        </View>

        {/* Consommation et delai */}
        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <Icon name="trendingUp" size={14} color={colors.textSecondary} />
            <Text style={styles.metricLabel}>Conso/jour</Text>
            <Text style={styles.metricValue}>
              {(item.daily_consumption || 0).toFixed(1)} {item.unit}
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Icon name="clock" size={14} color={colors.textSecondary} />
            <Text style={styles.metricLabel}>Delai</Text>
            <Text style={styles.metricValue}>
              {item.lead_time_days || 0}j
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Icon name="shield" size={14} color={colors.textSecondary} />
            <Text style={styles.metricLabel}>Securite</Text>
            <Text style={styles.metricValue}>
              x{(item.safety_factor || 1).toFixed(1)}
            </Text>
          </View>
        </View>

        {/* Seuils actuels vs suggeres */}
        <View style={styles.thresholdsSection}>
          <View style={styles.thresholdRow}>
            <Text style={styles.thresholdLabel}>Min actuel</Text>
            <Text style={styles.thresholdValue}>
              {item.current_min} {item.unit}
            </Text>
            <Icon name="arrowRight" size={14} color={colors.textSecondary} />
            <Text style={[
              styles.thresholdValue,
              hasChange && item.suggested_min !== item.current_min && styles.thresholdChanged,
            ]}>
              {item.suggested_min} {item.unit}
            </Text>
            <Text style={styles.thresholdLabel}>suggere</Text>
          </View>
          <View style={styles.thresholdRow}>
            <Text style={styles.thresholdLabel}>Max actuel</Text>
            <Text style={styles.thresholdValue}>
              {item.current_max} {item.unit}
            </Text>
            <Icon name="arrowRight" size={14} color={colors.textSecondary} />
            <Text style={[
              styles.thresholdValue,
              hasChange && item.suggested_max !== item.current_max && styles.thresholdChanged,
            ]}>
              {item.suggested_max} {item.unit}
            </Text>
            <Text style={styles.thresholdLabel}>suggere</Text>
          </View>
        </View>
      </Card>
    );
  };

  const renderResultItem = ({ item }) => (
    <Card style={styles.resultCard}>
      <Text style={styles.ingredientName}>{item.name}</Text>
      <View style={styles.resultRow}>
        <View style={styles.resultCol}>
          <Text style={styles.resultLabel}>Ancien min</Text>
          <Text style={styles.resultOldValue}>{item.old_min} {item.unit}</Text>
        </View>
        <Icon name="arrowRight" size={16} color={colors.primary} />
        <View style={styles.resultCol}>
          <Text style={styles.resultLabel}>Nouveau min</Text>
          <Text style={styles.resultNewValue}>{item.new_min} {item.unit}</Text>
        </View>
      </View>
      <View style={styles.resultRow}>
        <View style={styles.resultCol}>
          <Text style={styles.resultLabel}>Ancien max</Text>
          <Text style={styles.resultOldValue}>{item.old_max} {item.unit}</Text>
        </View>
        <Icon name="arrowRight" size={16} color={colors.primary} />
        <View style={styles.resultCol}>
          <Text style={styles.resultLabel}>Nouveau max</Text>
          <Text style={styles.resultNewValue}>{item.new_max} {item.unit}</Text>
        </View>
      </View>
    </Card>
  );

  const changesCount = thresholds.filter(
    (t) => t.suggested_min !== t.current_min || t.suggested_max !== t.current_max
  ).length;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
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
          <Icon name="sliders" size={20} color={colors.primary} />
          <Text style={styles.title}>Seuils dynamiques</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      {/* Summary */}
      <View style={styles.summaryBar}>
        <Text style={styles.summaryText}>
          {thresholds.length} ingredients analyses
        </Text>
        {changesCount > 0 && (
          <Badge text={`${changesCount} modifications`} color={colors.warning} />
        )}
      </View>

      {/* Results after applying */}
      {results && results.length > 0 && (
        <View style={styles.resultsSection}>
          <View style={styles.resultsSectionHeader}>
            <Icon name="checkCircle" size={18} color={colors.success} />
            <Text style={styles.resultsSectionTitle}>Resultats appliques</Text>
          </View>
          <FlatList
            data={results}
            keyExtractor={(item, index) => `result-${item.id || index}`}
            renderItem={renderResultItem}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.resultsListContent}
          />
        </View>
      )}

      {/* Thresholds list */}
      <FlatList
        data={thresholds}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderThresholdItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Icon name="checkCircle" size={48} color={colors.success} />
            <Text style={styles.emptyText}>Aucun ingredient a analyser</Text>
          </View>
        }
      />

      {/* Apply button */}
      {changesCount > 0 && (
        <View style={styles.bottomAction}>
          <Button
            title={applying ? 'Application en cours...' : 'Appliquer les seuils dynamiques'}
            onPress={() => setShowConfirmModal(true)}
            disabled={applying}
            style={styles.applyButton}
          />
        </View>
      )}

      {/* Confirmation modal */}
      <Modal
        visible={showConfirmModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowConfirmModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Icon name="alertTriangle" size={24} color={colors.warning} />
              <Text style={styles.modalTitle}>Confirmer l'application</Text>
            </View>
            <Text style={styles.modalMessage}>
              Cette action va mettre a jour les seuils de {changesCount} ingredient(s).
              Les anciens seuils seront remplaces par les valeurs suggerees.
            </Text>
            <View style={styles.modalFooter}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => setShowConfirmModal(false)}
                style={{ flex: 1, marginRight: spacing.sm }}
              />
              <Button
                title="Appliquer"
                onPress={handleApplyThresholds}
                style={{ flex: 1 }}
              />
            </View>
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
    ...shadows.sm,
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
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  summaryText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: 100,
  },
  itemCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  categoryName: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  metricValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  thresholdsSection: {
    gap: spacing.xs,
  },
  thresholdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  thresholdLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    width: 65,
  },
  thresholdValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '500',
    flex: 1,
    textAlign: 'center',
  },
  thresholdChanged: {
    color: colors.warning,
    fontWeight: 'bold',
  },
  resultsSection: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  resultsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  resultsSectionTitle: {
    ...typography.body2,
    color: colors.success,
    fontWeight: '600',
  },
  resultsListContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  resultCard: {
    width: 220,
    padding: spacing.md,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  resultCol: {
    flex: 1,
    alignItems: 'center',
  },
  resultLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  resultOldValue: {
    ...typography.body2,
    color: colors.textSecondary,
    textDecorationLine: 'line-through',
  },
  resultNewValue: {
    ...typography.body2,
    color: colors.success,
    fontWeight: 'bold',
  },
  bottomAction: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.md,
  },
  applyButton: {
    width: '100%',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.h5,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    width: '100%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  modalTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  modalMessage: {
    ...typography.body2,
    color: colors.textSecondary,
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  modalFooter: {
    flexDirection: 'row',
  },
});

export default DynamicThresholdsScreen;
