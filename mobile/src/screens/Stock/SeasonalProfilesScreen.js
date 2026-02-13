/**
 * Ecran gestion des profils saisonniers
 * Ajustement automatique min/max stock par mois
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl,
  StatusBar, Modal, ScrollView, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Card, Badge } from '../../components/ui';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aou', 'Sep', 'Oct', 'Nov', 'Dec'];

const SeasonalProfilesScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ingredients, setIngredients] = useState([]);
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editMonth, setEditMonth] = useState(null);
  const [editMin, setEditMin] = useState('');
  const [editMax, setEditMax] = useState('');
  const [editReorder, setEditReorder] = useState('');
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => { loadIngredients(); }, []);
  useEffect(() => { if (selectedIngredient) loadProfiles(); }, [selectedIngredient]);

  const loadIngredients = async () => {
    try {
      const res = await fetchFromServer('/api/stock/ingredients');
      const data = await res.json();
      if (data.success) {
        setIngredients(data.data || []);
        if (data.data?.length > 0) setSelectedIngredient(data.data[0].id);
      }
    } catch (error) { /* ignore */ }
    finally { setLoading(false); }
  };

  const loadProfiles = async () => {
    try {
      const res = await fetchFromServer(`/api/stock/seasonal/${selectedIngredient}`);
      const data = await res.json();
      if (data.success) setProfiles(data.data || []);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: 'Impossible de charger' });
    } finally { setRefreshing(false); }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); loadProfiles(); }, [selectedIngredient]);

  const openEdit = (month) => {
    const existing = profiles.find(p => p.month === month);
    setEditMonth(month);
    setEditMin(existing ? String(existing.min_multiplier || 1) : '1');
    setEditMax(existing ? String(existing.max_multiplier || 1) : '1');
    setEditReorder(existing ? String(existing.reorder_multiplier || 1) : '1');
    setShowEditModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetchFromServer('/api/stock/seasonal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ingredient_id: selectedIngredient,
          month: editMonth,
          min_multiplier: parseFloat(editMin) || 1,
          max_multiplier: parseFloat(editMax) || 1,
          reorder_multiplier: parseFloat(editReorder) || 1,
        }),
      });
      const data = await res.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: 'Profil mis a jour' });
        setShowEditModal(false); loadProfiles();
      } else throw new Error(data.error);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec' });
    } finally { setSaving(false); }
  };

  const handleApply = async () => {
    setApplying(true);
    try {
      const res = await fetchFromServer('/api/stock/seasonal/apply', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        Toast.show({ type: 'success', text1: 'Succes', text2: `Ajustements saisonniers appliques (${data.data?.updated || 0} ingredient(s))` });
      } else throw new Error(data.error);
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Erreur', text2: error.message || 'Echec' });
    } finally { setApplying(false); }
  };

  const getMultiplierColor = (val) => {
    if (val > 1.2) return colors.error;
    if (val < 0.8) return colors.success;
    return colors.textPrimary;
  };

  const currentMonth = new Date().getMonth() + 1;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="back" size={24} color={colors.primary} />
          <Text style={styles.backButtonText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Saisonnalite</Text>
        <TouchableOpacity onPress={handleApply} disabled={applying} style={styles.applyBtn}>
          <Text style={[styles.applyText, applying && { opacity: 0.5 }]}>{applying ? '...' : 'Appliquer'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.ingScroll}
        contentContainerStyle={{ paddingHorizontal: spacing.md, gap: spacing.xs }}>
        {ingredients.map(ing => (
          <TouchableOpacity key={ing.id}
            style={[styles.ingChip, selectedIngredient === ing.id && styles.ingChipActive]}
            onPress={() => { setSelectedIngredient(ing.id); }}
          >
            <Text style={[styles.ingChipText, selectedIngredient === ing.id && styles.ingChipTextActive]}>{ing.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.grid}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {MONTHS.map((m, idx) => {
          const month = idx + 1;
          const profile = profiles.find(p => p.month === month);
          const minM = profile?.min_multiplier || 1;
          const maxM = profile?.max_multiplier || 1;
          const isCurrent = month === currentMonth;

          return (
            <TouchableOpacity key={month} onPress={() => openEdit(month)} activeOpacity={0.7}>
              <Card variant="outlined" style={[styles.monthCard, isCurrent && styles.monthCardCurrent]}>
                <Text style={[styles.monthLabel, isCurrent && styles.monthLabelCurrent]}>{m}</Text>
                <View style={styles.multipliers}>
                  <View style={styles.multItem}>
                    <Text style={styles.multLabel}>Min</Text>
                    <Text style={[styles.multValue, { color: getMultiplierColor(minM) }]}>x{minM.toFixed(1)}</Text>
                  </View>
                  <View style={styles.multItem}>
                    <Text style={styles.multLabel}>Max</Text>
                    <Text style={[styles.multValue, { color: getMultiplierColor(maxM) }]}>x{maxM.toFixed(1)}</Text>
                  </View>
                </View>
              </Card>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <Modal visible={showEditModal} transparent animationType="slide">
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setShowEditModal(false)}>
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{editMonth ? MONTHS[editMonth - 1] : ''} - Multiplicateurs</Text>
            <Text style={styles.sheetSubtext}>1.0 = normal, 1.5 = +50%, 0.5 = -50%</Text>
            <Text style={styles.fieldLabel}>Min stock (multiplicateur)</Text>
            <TextInput style={styles.input} value={editMin} onChangeText={setEditMin} keyboardType="numeric" placeholder="1.0" placeholderTextColor={colors.textMuted} />
            <Text style={styles.fieldLabel}>Max stock (multiplicateur)</Text>
            <TextInput style={styles.input} value={editMax} onChangeText={setEditMax} keyboardType="numeric" placeholder="1.0" placeholderTextColor={colors.textMuted} />
            <Text style={styles.fieldLabel}>Reorder (multiplicateur)</Text>
            <TextInput style={styles.input} value={editReorder} onChangeText={setEditReorder} keyboardType="numeric" placeholder="1.0" placeholderTextColor={colors.textMuted} />
            <TouchableOpacity style={styles.submitBtn} onPress={handleSave} disabled={saving}>
              <Text style={styles.submitText}>{saving ? '...' : 'Enregistrer'}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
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
  applyBtn: { padding: spacing.sm },
  applyText: { ...typography.body2, color: colors.primary, fontWeight: '700' },
  ingScroll: { maxHeight: 50 },
  ingChip: {
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.lg,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginVertical: spacing.sm,
  },
  ingChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  ingChipText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  ingChipTextActive: { color: colors.surface },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: spacing.md, gap: spacing.sm },
  monthCard: { width: '30%', minWidth: 100, padding: spacing.md, alignItems: 'center' },
  monthCardCurrent: { borderColor: colors.primary, borderWidth: 2 },
  monthLabel: { ...typography.body1, color: colors.textPrimary, fontWeight: '700', marginBottom: spacing.sm },
  monthLabelCurrent: { color: colors.primary },
  multipliers: { flexDirection: 'row', gap: spacing.md },
  multItem: { alignItems: 'center' },
  multLabel: { ...typography.caption, color: colors.textMuted },
  multValue: { ...typography.body2, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg, paddingBottom: spacing.xxl,
  },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.md },
  sheetTitle: { ...typography.h6, color: colors.textPrimary, textAlign: 'center' },
  sheetSubtext: { ...typography.caption, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md },
  fieldLabel: { ...typography.body2, color: colors.textPrimary, fontWeight: '600', marginTop: spacing.sm, marginBottom: spacing.xs },
  input: {
    padding: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    ...typography.body1, color: colors.textPrimary,
  },
  submitBtn: {
    marginTop: spacing.lg, paddingVertical: spacing.md, borderRadius: borderRadius.md,
    backgroundColor: colors.primary, alignItems: 'center',
  },
  submitText: { ...typography.body1, color: colors.surface, fontWeight: '700' },
});

export default SeasonalProfilesScreen;
