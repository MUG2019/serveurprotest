/**
 * Ecran de modification du profil
 * Permet de modifier nom, email, telephone
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { Icon, Button, Card, Input } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const EditProfileScreen = ({ navigation, currentUser }) => {
  const { actions } = useApp();
  const [saving, setSaving] = useState(false);
  const isAdmin = currentUser?.role === 'admin';
  const [formData, setFormData] = useState({
    username: currentUser?.username || '',
    full_name: currentUser?.full_name || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
  });
  const [errors, setErrors] = useState({});

  const validateForm = () => {
    const newErrors = {};

    // Validation du username pour les admins
    if (isAdmin) {
      if (!formData.username.trim()) {
        newErrors.username = 'Le nom d\'utilisateur est requis';
      } else if (formData.username.trim().length < 3) {
        newErrors.username = 'Le nom d\'utilisateur doit contenir au moins 3 caracteres';
      } else if (!/^[a-zA-Z0-9_]+$/.test(formData.username.trim())) {
        newErrors.username = 'Uniquement lettres, chiffres et underscore';
      }
    }

    if (!formData.full_name.trim()) {
      newErrors.full_name = 'Le nom complet est requis';
    } else if (formData.full_name.trim().length < 2) {
      newErrors.full_name = 'Le nom doit contenir au moins 2 caracteres';
    }

    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Email invalide';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm()) {
      return;
    }

    setSaving(true);
    try {
      const updateData = {
        full_name: formData.full_name.trim(),
        email: formData.email.trim() || null,
        phone: formData.phone.trim() || null,
      };

      // Inclure le username si admin et modifie
      if (isAdmin && formData.username.trim() !== currentUser?.username) {
        updateData.username = formData.username.trim();
      }

      const response = await fetchFromServer('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(updateData),
      });

      const data = await response.json();

      if (data.success) {
        // Mettre a jour l'utilisateur dans le contexte
        await actions.setUser(data.data);

        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Profil mis a jour',
        });
        navigation.goBack();
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de mettre a jour le profil',
      });
    } finally {
      setSaving(false);
    }
  };

  const hasChanges = () => {
    return (
      formData.username !== (currentUser?.username || '') ||
      formData.full_name !== (currentUser?.full_name || '') ||
      formData.email !== (currentUser?.email || '') ||
      formData.phone !== (currentUser?.phone || '')
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Icon name="arrowLeft" size={20} color={colors.accent} />
          <Text style={styles.backText}>Retour</Text>
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <Icon name="edit" size={20} color={colors.primary} />
          <Text style={styles.title}>Modifier le profil</Text>
        </View>
        <View style={{ width: 80 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Card style={styles.formCard}>
            <View style={styles.infoSection}>
              <Icon name="info" size={16} color={colors.accent} />
              <Text style={styles.infoText}>
                {isAdmin
                  ? 'En tant qu\'administrateur, vous pouvez modifier votre nom d\'utilisateur et vos informations personnelles.'
                  : 'Vous pouvez modifier vos informations personnelles ci-dessous. Le nom d\'utilisateur et le role ne peuvent pas etre modifies.'}
              </Text>
            </View>

            {/* Username - editable pour admin, read-only pour autres */}
            {isAdmin ? (
              <Input
                label="Nom d'utilisateur *"
                value={formData.username}
                onChangeText={(text) => {
                  setFormData({ ...formData, username: text.toLowerCase().replace(/[^a-z0-9_]/g, '') });
                  if (errors.username) setErrors({ ...errors, username: null });
                }}
                placeholder="Ex: admin_principal"
                leftIcon="at"
                error={errors.username}
                autoCapitalize="none"
              />
            ) : (
              <View style={styles.readOnlyField}>
                <Text style={styles.readOnlyLabel}>Nom d'utilisateur</Text>
                <View style={styles.readOnlyValue}>
                  <Icon name="user" size={16} color={colors.textMuted} />
                  <Text style={styles.readOnlyText}>@{currentUser?.username}</Text>
                  <Icon name="lock" size={14} color={colors.textMuted} />
                </View>
              </View>
            )}

            {/* Full Name */}
            <Input
              label="Nom complet *"
              value={formData.full_name}
              onChangeText={(text) => {
                setFormData({ ...formData, full_name: text });
                if (errors.full_name) setErrors({ ...errors, full_name: null });
              }}
              placeholder="Ex: Jean Dupont"
              leftIcon="user"
              error={errors.full_name}
            />

            {/* Email */}
            <Input
              label="Email"
              value={formData.email}
              onChangeText={(text) => {
                setFormData({ ...formData, email: text });
                if (errors.email) setErrors({ ...errors, email: null });
              }}
              placeholder="email@exemple.com"
              keyboardType="email-address"
              autoCapitalize="none"
              leftIcon="mail"
              error={errors.email}
            />

            {/* Phone */}
            <Input
              label="Telephone"
              value={formData.phone}
              onChangeText={(text) => setFormData({ ...formData, phone: text })}
              placeholder="+224 XX XX XX XX"
              keyboardType="phone-pad"
              leftIcon="phone"
            />

            {/* Buttons */}
            <View style={styles.buttonRow}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => navigation.goBack()}
                style={styles.cancelButton}
              />
              <Button
                title={saving ? 'Enregistrement...' : 'Enregistrer'}
                onPress={handleSave}
                loading={saving}
                disabled={saving || !hasChanges()}
                icon="check"
                style={styles.saveButton}
              />
            </View>
          </Card>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: isSmallScreen ? spacing.sm : spacing.lg,
    paddingVertical: isSmallScreen ? spacing.sm : spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  backText: {
    ...typography.body2,
    color: colors.accent,
    fontWeight: '600',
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
  keyboardView: {
    flex: 1,
  },
  content: {
    padding: isSmallScreen ? spacing.sm : spacing.lg,
  },
  formCard: {
    padding: spacing.lg,
  },
  infoSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.accentBg,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
  },
  infoText: {
    flex: 1,
    ...typography.caption,
    color: colors.accent,
    lineHeight: 18,
  },
  readOnlyField: {
    marginBottom: spacing.md,
  },
  readOnlyLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  readOnlyValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  readOnlyText: {
    flex: 1,
    ...typography.body2,
    color: colors.textMuted,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  cancelButton: {
    flex: 1,
  },
  saveButton: {
    flex: 1,
  },
});

export default EditProfileScreen;
