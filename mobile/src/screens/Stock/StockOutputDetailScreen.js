/**
 * Ecran detail d'une sortie de stock
 * Affiche toutes les informations d'un bon de sortie
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge, Button } from '../../components/ui';
import { useCurrency } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const StockOutputDetailScreen = ({ navigation, route }) => {
  const { outputId } = route.params;
  const currency = useCurrency();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [output, setOutput] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    loadOutput();
  }, [outputId]);

  const loadOutput = async () => {
    try {
      const response = await fetchFromServer(`/api/stock/outputs/${outputId}`);
      const data = await response.json();

      if (data.success) {
        setOutput(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les details',
      });
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return (amount || 0).toLocaleString() + ' ' + currency;
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'validated':
        return <Badge variant="success">Validee</Badge>;
      case 'cancelled':
        return <Badge variant="error">Annulee</Badge>;
      case 'pending':
        return <Badge variant="warning">En attente</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const handleCancel = () => {
    Alert.alert(
      'Annuler la sortie',
      'Etes-vous sur de vouloir annuler cette sortie ?\n\nLe stock sera automatiquement restaure.',
      [
        { text: 'Non', style: 'cancel' },
        {
          text: 'Oui, annuler',
          style: 'destructive',
          onPress: cancelOutput,
        },
      ]
    );
  };

  const cancelOutput = async () => {
    setCancelling(true);
    try {
      const response = await fetchFromServer(`/api/stock/outputs/${outputId}/cancel`, {
        method: 'PATCH',
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Sortie annulee et stock restaure',
        });
        setOutput(data.data);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur annulation:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible d\'annuler',
      });
    } finally {
      setCancelling(false);
    }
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

  if (!output) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" />
        <Icon name="alertCircle" size={48} color={colors.error} />
        <Text style={styles.loadingText}>Sortie introuvable</Text>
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
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.title}>Detail Sortie</Text>
        </View>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={[styles.contentContainer, { paddingBottom: spacing.lg + insets.bottom }]}>
        {/* Bandeau si annule */}
        {output.status === 'cancelled' && (
          <View style={styles.cancelledBanner}>
            <Icon name="xCircle" size={20} color={colors.error} />
            <Text style={styles.cancelledText}>Cette sortie a ete annulee - Stock restaure</Text>
          </View>
        )}

        {/* Informations generales */}
        <Card variant="elevated" style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Informations generales</Text>
            {getStatusBadge(output.status)}
          </View>

          <View style={styles.infoGrid}>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Reference</Text>
              <Text style={styles.infoValue}>
                {output.reference || `#${output.id.substring(0, 8)}`}
              </Text>
            </View>

            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Date de sortie</Text>
              <Text style={styles.infoValue}>{formatDate(output.created_at)}</Text>
            </View>

            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Destination</Text>
              <View style={styles.destinationBadge}>
                <Icon name="coffee" size={14} color={colors.warning} />
                <Text style={styles.destinationText}>
                  {output.destination || 'Non specifie'}
                </Text>
              </View>
            </View>

            {output.recipient_name && (
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Destinataire</Text>
                <Text style={styles.infoValue}>{output.recipient_name}</Text>
              </View>
            )}

            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Cree par</Text>
              <Text style={styles.infoValue}>
                {output.created_by_name || 'Systeme'}
              </Text>
            </View>

            {output.reason && (
              <View style={[styles.infoItem, { width: '100%' }]}>
                <Text style={styles.infoLabel}>Motif</Text>
                <Text style={styles.infoValue}>{output.reason}</Text>
              </View>
            )}
          </View>

          {output.notes && (
            <View style={styles.notesContainer}>
              <Text style={styles.infoLabel}>Notes</Text>
              <Text style={styles.notesText}>{output.notes}</Text>
            </View>
          )}
        </Card>

        {/* Articles sortis */}
        <Card variant="elevated" style={styles.section}>
          <Text style={styles.sectionTitle}>
            Articles sortis ({output.items?.length || 0})
          </Text>

          {output.items && output.items.length > 0 ? (
            <View style={styles.itemsList}>
              {/* En-tete du tableau */}
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderText, { flex: 2 }]}>Article</Text>
                <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'center' }]}>Qte</Text>
                <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>Cout U.</Text>
                <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>Total</Text>
              </View>

              {/* Lignes */}
              {output.items.map((item, index) => (
                <View key={item.id || index} style={styles.tableRow}>
                  <View style={{ flex: 2 }}>
                    <Text style={styles.itemName}>{item.ingredient_name}</Text>
                  </View>
                  <Text style={[styles.itemQty, { flex: 1, textAlign: 'center' }]}>
                    {item.quantity} {item.unit}
                  </Text>
                  <Text style={[styles.itemCost, { flex: 1, textAlign: 'right' }]}>
                    {formatCurrency(item.unit_cost)}
                  </Text>
                  <Text style={[styles.itemTotal, { flex: 1, textAlign: 'right' }]}>
                    {formatCurrency(item.total_cost)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyItems}>
              <Icon name="package" size={32} color={colors.textMuted} />
              <Text style={styles.emptyText}>Aucun article</Text>
            </View>
          )}
        </Card>

        {/* Total */}
        <Card variant="outlined" style={[styles.section, styles.totalSection]}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Valeur totale de la sortie</Text>
            <Text style={styles.totalValue}>{formatCurrency(output.total_cost)}</Text>
          </View>
        </Card>

        {/* Bouton annulation */}
        {output.status === 'validated' && (
          <Button
            title="Annuler cette sortie"
            icon={cancelling ? undefined : 'xCircle'}
            loading={cancelling}
            disabled={cancelling}
            size="lg"
            fullWidth
            style={styles.cancelButton}
            onPress={handleCancel}
          />
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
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
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
  },
  backButtonText: {
    ...typography.body1,
    color: colors.primary,
    marginLeft: spacing.xs,
  },
  titleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    ...typography.h5,
    color: colors.textPrimary,
  },
  placeholder: {
    width: 60,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
  },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBg,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  cancelledText: {
    ...typography.body2,
    color: colors.error,
    fontWeight: '600',
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.h6,
    color: colors.textPrimary,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  infoItem: {
    width: '50%',
    marginBottom: spacing.md,
  },
  infoLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  infoValue: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  destinationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.warningBg,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    alignSelf: 'flex-start',
  },
  destinationText: {
    ...typography.body2,
    color: colors.warning,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  notesContainer: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  notesText: {
    ...typography.body2,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  itemsList: {
    marginTop: spacing.sm,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: colors.border,
  },
  tableHeaderText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemName: {
    ...typography.body2,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  itemQty: {
    ...typography.body2,
    color: colors.textPrimary,
  },
  itemCost: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  itemTotal: {
    ...typography.body2,
    color: colors.warning,
    fontWeight: '600',
  },
  emptyItems: {
    alignItems: 'center',
    padding: spacing.xl,
  },
  emptyText: {
    ...typography.body2,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  totalSection: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    ...typography.body1,
    color: colors.warning,
    fontWeight: '600',
  },
  totalValue: {
    ...typography.h5,
    color: colors.warning,
    fontWeight: 'bold',
  },
  cancelButton: {
    marginTop: spacing.md,
    backgroundColor: colors.error,
  },
});

export default StockOutputDetailScreen;
