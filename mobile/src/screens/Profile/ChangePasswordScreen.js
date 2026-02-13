/**
 * Ecran de changement de mot de passe
 * Requiert l'ancien mot de passe pour validation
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
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { fetchFromServer } from '../../utils/api';
import { isSmallScreen } from '../../utils/responsive';

const ChangePasswordScreen = ({ navigation }) => {
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  const validateForm = () => {
    const newErrors = {};

    if (!formData.currentPassword) {
      newErrors.currentPassword = 'Le mot de passe actuel est requis';
    }

    if (!formData.newPassword) {
      newErrors.newPassword = 'Le nouveau mot de passe est requis';
    } else if (formData.newPassword.length < 6) {
      newErrors.newPassword = 'Le mot de passe doit contenir au moins 6 caracteres';
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Veuillez confirmer le mot de passe';
    } else if (formData.newPassword !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Les mots de passe ne correspondent pas';
    }

    if (formData.currentPassword && formData.newPassword === formData.currentPassword) {
      newErrors.newPassword = 'Le nouveau mot de passe doit etre different de l\'ancien';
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
      const response = await fetchFromServer('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: formData.currentPassword,
          newPassword: formData.newPassword,
        }),
      });

      const data = await response.json();

      if (data.success) {
        Toast.show({
          type: 'success',
          text1: 'Succes',
          text2: 'Mot de passe modifie avec succes',
        });
        navigation.goBack();
      } else {
        // Gerer les erreurs specifiques
        if (response.status === 401) {
          setErrors({ currentPassword: 'Mot de passe actuel incorrect' });
        } else {
          throw new Error(data.error);
        }
      }
    } catch (error) {
      console.error('Erreur:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible de changer le mot de passe',
      });
    } finally {
      setSaving(false);
    }
  };

  const isFormValid = () => {
    return (
      formData.currentPassword &&
      formData.newPassword &&
      formData.confirmPassword &&
      formData.newPassword.length >= 6 &&
      formData.newPassword === formData.confirmPassword
    );
  };

  const togglePassword = (field) => {
    setShowPasswords({ ...showPasswords, [field]: !showPasswords[field] });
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
          <Icon name="lock" size={20} color={colors.primary} />
          <Text style={styles.title}>Mot de passe</Text>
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
            {/* Security Info */}
            <View style={styles.infoSection}>
              <Icon name="shield" size={16} color={colors.warning} />
              <Text style={styles.infoText}>
                Pour votre securite, entrez votre mot de passe actuel avant de definir un nouveau mot de passe.
              </Text>
            </View>

            {/* Current Password */}
            <Input
              label="Mot de passe actuel *"
              value={formData.currentPassword}
              onChangeText={(text) => {
                setFormData({ ...formData, currentPassword: text });
                if (errors.currentPassword) setErrors({ ...errors, currentPassword: null });
              }}
              placeholder="Entrez votre mot de passe actuel"
              secureTextEntry={!showPasswords.current}
              leftIcon="lock"
              rightIcon={showPasswords.current ? 'eyeOff' : 'eye'}
              onRightIconPress={() => togglePassword('current')}
              error={errors.currentPassword}
            />

            <View style={styles.divider} />

            {/* New Password */}
            <Input
              label="Nouveau mot de passe *"
              value={formData.newPassword}
              onChangeText={(text) => {
                setFormData({ ...formData, newPassword: text });
                if (errors.newPassword) setErrors({ ...errors, newPassword: null });
              }}
              placeholder="Minimum 6 caracteres"
              secureTextEntry={!showPasswords.new}
              leftIcon="key"
              rightIcon={showPasswords.new ? 'eyeOff' : 'eye'}
              onRightIconPress={() => togglePassword('new')}
              error={errors.newPassword}
              helperText={formData.newPassword && formData.newPassword.length < 6 ? `${formData.newPassword.length}/6 caracteres minimum` : null}
            />

            {/* Confirm Password */}
            <Input
              label="Confirmer le nouveau mot de passe *"
              value={formData.confirmPassword}
              onChangeText={(text) => {
                setFormData({ ...formData, confirmPassword: text });
                if (errors.confirmPassword) setErrors({ ...errors, confirmPassword: null });
              }}
              placeholder="Retapez le nouveau mot de passe"
              secureTextEntry={!showPasswords.confirm}
              leftIcon="checkCircle"
              rightIcon={showPasswords.confirm ? 'eyeOff' : 'eye'}
              onRightIconPress={() => togglePassword('confirm')}
              error={errors.confirmPassword}
            />

            {/* Password Match Indicator */}
            {formData.newPassword && formData.confirmPassword && (
              <View style={[
                styles.matchIndicator,
                formData.newPassword === formData.confirmPassword ? styles.matchSuccess : styles.matchError
              ]}>
                <Icon
                  name={formData.newPassword === formData.confirmPassword ? 'check' : 'x'}
                  size={14}
                  color={formData.newPassword === formData.confirmPassword ? colors.success : colors.error}
                />
                <Text style={[
                  styles.matchText,
                  { color: formData.newPassword === formData.confirmPassword ? colors.success : colors.error }
                ]}>
                  {formData.newPassword === formData.confirmPassword
                    ? 'Les mots de passe correspondent'
                    : 'Les mots de passe ne correspondent pas'}
                </Text>
              </View>
            )}

            {/* Buttons */}
            <View style={styles.buttonRow}>
              <Button
                title="Annuler"
                variant="outline"
                onPress={() => navigation.goBack()}
                style={styles.cancelButton}
              />
              <Button
                title={saving ? 'Enregistrement...' : 'Changer'}
                onPress={handleSave}
                loading={saving}
                disabled={saving || !isFormValid()}
                icon="check"
                style={styles.saveButton}
              />
            </View>
          </Card>

          {/* Tips Section */}
          <Card style={styles.tipsCard}>
            <Text style={styles.tipsTitle}>Conseils pour un mot de passe securise</Text>
            <View style={styles.tipRow}>
              <Icon name="check" size={14} color={colors.success} />
              <Text style={styles.tipText}>Au moins 6 caracteres</Text>
            </View>
            <View style={styles.tipRow}>
              <Icon name="check" size={14} color={colors.success} />
              <Text style={styles.tipText}>Melangez lettres, chiffres et symboles</Text>
            </View>
            <View style={styles.tipRow}>
              <Icon name="check" size={14} color={colors.success} />
              <Text style={styles.tipText}>Evitez les informations personnelles</Text>
            </View>
            <View style={styles.tipRow}>
              <Icon name="check" size={14} color={colors.success} />
              <Text style={styles.tipText}>N'utilisez pas le meme mot de passe partout</Text>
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
    marginBottom: spacing.md,
  },
  infoSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.warningBg || '#FFF3E0',
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
  },
  infoText: {
    flex: 1,
    ...typography.caption,
    color: colors.warning,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  matchIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
  },
  matchSuccess: {
    backgroundColor: colors.successBg || '#E8F5E9',
  },
  matchError: {
    backgroundColor: colors.errorBg,
  },
  matchText: {
    ...typography.caption,
    fontWeight: '500',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  cancelButton: {
    flex: 1,
  },
  saveButton: {
    flex: 1,
  },
  tipsCard: {
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  tipsTitle: {
    ...typography.label,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  tipText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});

export default ChangePasswordScreen;
