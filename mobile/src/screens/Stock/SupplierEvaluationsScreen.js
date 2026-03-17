/**
 * Ecran evaluations et scorecard fournisseurs
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl,
  StatusBar, Modal, ScrollView, TextInput,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const SupplierEvaluationsScreen = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const supplierId = route?.params?.supplierId;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplier, setSelectedSupplier] = useState(supplierId || null);
  const [scorecard, setScorecard] = useState(null);
  const [evaluations, setEvaluations] = useState([]);
  const [showEvalModal, setShowEvalModal] = useState(false);

  // Form
  const [quality, setQuality] = useState('');
  const [delivery, setDelivery] = useState('');
  const [price, setPrice] = useState('');
  const [service, setService] = useState('');
  const [comments, setComments] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => { loadSuppliers(); }, []);
  useEffect(() => { if (selectedSupplier) loadSupplierData(); }, [selectedSupplier]);

  const loadSuppliers = async () => {
    try {
      const res = await fetchFromServer('/api/stock/suppliers');
      const data = await res.json();
      if (data.success) {
        setSuppliers(data.data || []);
        if (!selectedSupplier && data.data?.length > 0) setSelectedSupplier(data.data[0].id);
      }
    } catch (error) { /* ignore */ }
    finally { if (!selectedSupplier) setLoading(false); }
  };

  const loadSupplierData = async () => {
    try {
      const [scRes, evRes] = await Promise.all([
        fetchFromServer(`/api/stock/suppliers/${selectedSupplier}/scorecard`),
        fetchFromServer(`/api/stock/suppliers/${selectedSupplier}/evaluations`),
      ]);
      const scData = await scRes.json();
      const evData = await evRes.json();
      if (scData.success) setScorecard(scData.data);
      if (evData.success) setEvaluations(evData.data || []);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger les donnees' });
    } finally { setLoading(false); setRefreshing(false); }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); loadSupplierData(); }, [selectedSupplier]);

  const handleCreateEval = async () => {
    if (!quality || !delivery || !price || !service) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Remplissez tous les scores (1-5)' }); return;
    }
    setCreating(true);
    try {
      const res = await fetchFromServer(`/api/stock/suppliers/${selectedSupplier}/evaluations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quality_score: parseInt(quality), delivery_score: parseInt(delivery),
          price_score: parseInt(price), service_score: parseInt(service), comments,
        }),
      });
      const data = await res.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Evaluation ajoutee' });
        setShowEvalModal(false); resetForm(); loadSupplierData();
      } else throw new Error(data.error);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec' });
    } finally { setCreating(false); }
  };

  const resetForm = () => { setQuality(''); setDelivery(''); setPrice(''); setService(''); setComments(''); };

  const getScoreColor = (score) => {
    if (score >= 4) return colors.success;
    if (score >= 3) return colors.warning;
    return colors.error;
  };

  const renderScoreBar = (label, score, max = 5) => (
    <View style={styles.scoreBarContainer}>
      <Text style={styles.scoreBarLabel}>{label}</Text>
      <View style={styles.scoreBarTrack}>
        <View style={[styles.scoreBarFill, { width: `${(score / max) * 100}%`, backgroundColor: getScoreColor(score) }]} />
      </View>
      <Text style={[styles.scoreBarValue, { color: getScoreColor(score) }]}>{(score || 0).toFixed(1)}</Text>
    </View>
  );

  const renderScorecard = () => {
    if (!scorecard) return null;
    return (
      <Card style={styles.scorecardCard}>
        <View style={styles.overallScore}>
          <Text style={[styles.overallValue, { color: getScoreColor(scorecard.overall_score) }]}>
            {(scorecard.overall_score || 0).toFixed(1)}
          </Text>
          <Text style={styles.overallLabel}>/ 5</Text>
        </View>
        <Text style={styles.evalCount}>{scorecard.total_evaluations || 0} evaluation(s)</Text>
        {renderScoreBar('Qualite', scorecard.quality_score)}
        {renderScoreBar('Livraison', scorecard.delivery_score)}
        {renderScoreBar('Prix', scorecard.price_score)}
        {renderScoreBar('Service', scorecard.service_score)}
        {scorecard.on_time_delivery_rate != null && (
          <View style={styles.onTimeRow}>
            <Text style={styles.onTimeLabel}>Livraisons a temps:</Text>
            <Text style={styles.onTimeValue}>{(scorecard.on_time_delivery_rate * 100).toFixed(0)}%</Text>
          </View>
        )}
      </Card>
    );
  };

  const renderEvalItem = ({ item }) => (
    <Card variant="outlined" style={styles.evalCard}>
      <View style={styles.evalHeader}>
        <Text style={styles.evalDate}>
          {new Date(item.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
        </Text>
        <Text style={[styles.evalOverall, { color: getScoreColor(item.overall_score) }]}>
          {(item.overall_score || 0).toFixed(1)}/5
        </Text>
      </View>
      <View style={styles.evalScores}>
        <View style={styles.miniScore}><Text style={styles.miniLabel}>Q</Text><Text style={styles.miniValue}>{item.quality_score}</Text></View>
        <View style={styles.miniScore}><Text style={styles.miniLabel}>L</Text><Text style={styles.miniValue}>{item.delivery_score}</Text></View>
        <View style={styles.miniScore}><Text style={styles.miniLabel}>P</Text><Text style={styles.miniValue}>{item.price_score}</Text></View>
        <View style={styles.miniScore}><Text style={styles.miniLabel}>S</Text><Text style={styles.miniValue}>{item.service_score}</Text></View>
      </View>
      {item.comments ? <Text style={styles.evalComments}>{item.comments}</Text> : null}
    </Card>
  );

  const renderScoreInput = (label, value, setter) => (
    <View style={styles.scoreInputRow}>
      <Text style={styles.scoreInputLabel}>{label}</Text>
      <View style={styles.scoreButtons}>
        {[1, 2, 3, 4, 5].map(n => (
          <TouchableOpacity key={n}
            style={[styles.scoreButton, parseInt(value) === n && { backgroundColor: getScoreColor(n), borderColor: getScoreColor(n) }]}
            onPress={() => setter(n.toString())}
          >
            <Text style={[styles.scoreButtonText, parseInt(value) === n && { color: '#fff' }]}>{n}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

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
        <Text style={styles.title}>Evaluations</Text>
        <View style={styles.placeholder} />
      </View>

      {/* Supplier tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.supplierScroll} contentContainerStyle={styles.supplierContainer}>
        {suppliers.map(s => (
          <TouchableOpacity key={s.id}
            style={[styles.supplierTab, selectedSupplier === s.id && styles.supplierTabActive]}
            onPress={() => { setSelectedSupplier(s.id); setLoading(true); }}
          >
            <Text style={[styles.supplierTabText, selectedSupplier === s.id && styles.supplierTabTextActive]}>{s.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <FlatList
        data={evaluations}
        keyExtractor={i => i.id}
        renderItem={renderEvalItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListHeaderComponent={renderScorecard}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Aucune evaluation</Text>
          </View>
        }
      />

      <TouchableOpacity style={styles.fab} onPress={() => setShowEvalModal(true)} activeOpacity={0.8}>
        <Icon name="add" size={24} color={colors.surface} />
      </TouchableOpacity>

      <Modal visible={showEvalModal} animationType="slide" statusBarTranslucent={true}>
        <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => { setShowEvalModal(false); resetForm(); }}>
              <Icon name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Nouvelle evaluation</Text>
            <TouchableOpacity onPress={handleCreateEval} disabled={creating}>
              <Text style={[styles.saveText, creating && { opacity: 0.5 }]}>{creating ? '...' : 'Envoyer'}</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody}>
            {renderScoreInput('Qualite', quality, setQuality)}
            {renderScoreInput('Livraison', delivery, setDelivery)}
            {renderScoreInput('Prix', price, setPrice)}
            {renderScoreInput('Service', service, setService)}
            <Text style={styles.fieldLabel}>Commentaires</Text>
            <TextInput style={[styles.textInput, { height: 100, textAlignVertical: 'top' }]}
              value={comments} onChangeText={setComments} placeholder="Commentaires optionnels..."
              placeholderTextColor={colors.textMuted} multiline
            />
          </ScrollView>
        </View>
      </Modal>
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
  title: { ...typography.h5, color: colors.textPrimary },
  placeholder: { width: 80 },
  supplierScroll: { maxHeight: 50 },
  supplierContainer: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  supplierTab: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
  },
  supplierTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  supplierTabText: { ...typography.body2, color: colors.textSecondary, fontWeight: '600' },
  supplierTabTextActive: { color: colors.surface },
  listContent: { padding: spacing.md, paddingBottom: 100 },
  scorecardCard: { padding: spacing.lg, marginBottom: spacing.md },
  overallScore: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
  overallValue: { fontSize: 48, fontWeight: 'bold' },
  overallLabel: { ...typography.h6, color: colors.textSecondary, marginLeft: spacing.xs },
  evalCount: { ...typography.body2, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md },
  scoreBarContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  scoreBarLabel: { ...typography.body2, color: colors.textSecondary, width: 80 },
  scoreBarTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.border, marginHorizontal: spacing.sm },
  scoreBarFill: { height: 8, borderRadius: 4 },
  scoreBarValue: { ...typography.body2, fontWeight: '700', width: 30, textAlign: 'right' },
  onTimeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  onTimeLabel: { ...typography.body2, color: colors.textSecondary },
  onTimeValue: { ...typography.body2, color: colors.success, fontWeight: '700' },
  evalCard: { padding: spacing.md, marginBottom: spacing.sm },
  evalHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm },
  evalDate: { ...typography.caption, color: colors.textSecondary },
  evalOverall: { ...typography.body1, fontWeight: '700' },
  evalScores: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm },
  miniScore: { alignItems: 'center' },
  miniLabel: { ...typography.caption, color: colors.textMuted },
  miniValue: { ...typography.body2, color: colors.textPrimary, fontWeight: '600' },
  evalComments: { ...typography.body2, color: colors.textSecondary, fontStyle: 'italic' },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.xxl },
  emptyText: { ...typography.body1, color: colors.textSecondary },
  fab: {
    position: 'absolute', bottom: spacing.xl, right: spacing.xl,
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center', ...shadows.lg,
  },
  modalContainer: { flex: 1, backgroundColor: colors.background },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  modalTitle: { ...typography.h6, color: colors.textPrimary },
  saveText: { ...typography.body1, color: colors.primary, fontWeight: '700' },
  modalBody: { flex: 1, padding: spacing.lg },
  scoreInputRow: { marginBottom: spacing.lg },
  scoreInputLabel: { ...typography.body1, color: colors.textPrimary, fontWeight: '600', marginBottom: spacing.sm },
  scoreButtons: { flexDirection: 'row', gap: spacing.sm },
  scoreButton: {
    flex: 1, paddingVertical: spacing.md, alignItems: 'center',
    borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  scoreButtonText: { ...typography.body1, color: colors.textSecondary, fontWeight: '700' },
  fieldLabel: { ...typography.body1, color: colors.textPrimary, fontWeight: '600', marginTop: spacing.md, marginBottom: spacing.sm },
  textInput: {
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    ...typography.body1, color: colors.textPrimary,
  },
});

export default SupplierEvaluationsScreen;
