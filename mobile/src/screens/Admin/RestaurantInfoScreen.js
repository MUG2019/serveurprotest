/**
 * Écran de gestion des informations du restaurant
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Input } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { isSmallScreen } from '../../utils/responsive';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { getServerUrl, fetchFromServer } from '../../utils/api';

const RestaurantInfoScreen = ({ navigation }) => {
  const { actions } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [info, setInfo] = useState({
    name: '',
    address: '',
    phone: '',
    email: '',
    website: '',
    opening_hours: '',
    tax_rate: '0',
    currency: 'GNF',
  });

  useEffect(() => {
    loadRestaurantInfo();
  }, []);

  const loadRestaurantInfo = async () => {
    try {
            const response = await fetchFromServer(`/api/restaurant`);
      const data = await response.json();

      if (data.success && data.data) {
        setInfo({
          name: data.data.name || '',
          address: data.data.address || '',
          phone: data.data.phone || '',
          email: data.data.email || '',
          website: data.data.website || '',
          opening_hours: data.data.opening_hours || '',
          tax_rate: (data.data.tax_rate || 0).toString(),
          currency: data.data.currency || 'GNF',
        });
      }
    } catch (error) {
      console.error('Erreur lors du chargement:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les informations',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!info.name.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Le nom du restaurant est requis',
      });
      return;
    }

    setSaving(true);
    try {
            const response = await fetchFromServer(`/api/restaurant`, {
        method: 'PUT',
        body: JSON.stringify({
          ...info,
          tax_rate: parseFloat(info.tax_rate) || 0,
        }),
      });

      const data = await response.json();

      if (data.success) {
        // Rafraichir les infos dans le contexte global (devise, nom, etc.)
        await actions.fetchEstablishmentInfo();

        Toast.show({
          type: 'success',
          text1: 'Enregistré',
          text2: 'Informations mises à jour',
        });
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de sauvegarder',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
        <Icon name="loader" size={48} color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrowLeft" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1}}>
          <Icon name="building" size={isSmallScreen ? 20 : 24} color={colors.primary} />
          <Text style={styles.title}>Informations de l'Établissement</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoidingView}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Informations générales</Text>

            <Text style={styles.label}>Nom du restaurant *</Text>
            <Input
              value={info.name}
              onChangeText={(text) => setInfo({ ...info, name: text })}
              placeholder="Ex: Le Gourmet"
              placeholderTextColor={colors.textLight}
            />

            <Text style={styles.label}>Adresse</Text>
            <Input
              value={info.address}
              onChangeText={(text) => setInfo({ ...info, address: text })}
              placeholder="Ex: 123 Avenue de la République"
              placeholderTextColor={colors.textLight}
              multiline
              numberOfLines={2}
            />

            <Text style={styles.label}>Téléphone</Text>
            <Input
              value={info.phone}
              onChangeText={(text) => setInfo({ ...info, phone: text })}
              placeholder="Ex: +224 620 00 00 00"
              placeholderTextColor={colors.textLight}
              keyboardType="phone-pad"
            />

            <Text style={styles.label}>Email</Text>
            <Input
              value={info.email}
              onChangeText={(text) => setInfo({ ...info, email: text })}
              placeholder="Ex: contact@restaurant.com"
              placeholderTextColor={colors.textLight}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Site web</Text>
            <Input
              value={info.website}
              onChangeText={(text) => setInfo({ ...info, website: text })}
              placeholder="Ex: www.restaurant.com"
              placeholderTextColor={colors.textLight}
              keyboardType="url"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Horaires d'ouverture</Text>
            <Input
              value={info.opening_hours}
              onChangeText={(text) => setInfo({ ...info, opening_hours: text })}
              placeholder="Ex: Lun-Ven: 11h-22h, Sam-Dim: 10h-23h"
              placeholderTextColor={colors.textLight}
              multiline
              numberOfLines={3}
            />
          </Card>

          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>Paramètres financiers</Text>

            <Text style={styles.label}>Taux de TVA (%)</Text>
            <Input
              value={info.tax_rate}
              onChangeText={(text) => setInfo({ ...info, tax_rate: text })}
              placeholder="Ex: 18"
              placeholderTextColor={colors.textLight}
              keyboardType="decimal-pad"
            />

            <Text style={styles.label}>Devise</Text>
            <Input
              value={info.currency}
              onChangeText={(text) => setInfo({ ...info, currency: text })}
              placeholder="Ex: GNF"
              placeholderTextColor={colors.textLight}
            />
          </Card>

          <Button
            title={saving ? 'Enregistrement...' : 'Enregistrer'}
            icon="save"
            onPress={handleSave}
            disabled={saving}
            style={styles.saveButton}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardAvoidingView: {
    flex: 1,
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
    marginTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  backButton: {
    padding: spacing.sm,
    marginRight: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  content: {
    padding: spacing.xl,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.h5,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  saveButton: {
    marginBottom: spacing.xl,
  },
});

export default RestaurantInfoScreen;
