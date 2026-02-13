/**
 * Composant LoadMore
 * Bouton de pagination pour charger plus de donnees
 * Fonctionne en mode connecte et hors-ligne
 */

import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';

import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';

const LoadMore = ({
  onLoadMore,
  loading = false,
  hasMore = true,
  loadedCount = 0,
  totalCount = 0,
  style,
  // Nouvelles props
  buttonText = 'Charger plus',
  loadingText = 'Chargement...',
  showProgress = false,
  disabled = false,
}) => {
  if (!hasMore && loadedCount > 0) {
    return (
      <View style={[styles.container, style]}>
        <Text style={styles.endText}>
          {totalCount > 0
            ? `${loadedCount} sur ${totalCount} elements`
            : `${loadedCount} elements`}
        </Text>
      </View>
    );
  }

  if (!hasMore) return null;

  const progress = totalCount > 0 ? (loadedCount / totalCount) * 100 : 0;

  return (
    <View style={[styles.container, style]}>
      {/* Barre de progression optionnelle */}
      {showProgress && totalCount > 0 && (
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
          <Text style={styles.progressText}>{Math.round(progress)}%</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>{loadingText}</Text>
        </View>
      ) : (
        <TouchableOpacity
          style={[styles.button, disabled && styles.buttonDisabled]}
          onPress={onLoadMore}
          activeOpacity={0.7}
          disabled={disabled}
        >
          <Icon name="chevronDown" size={18} color={disabled ? colors.textMuted : colors.primary} />
          <Text style={[styles.buttonText, disabled && styles.buttonTextDisabled]}>{buttonText}</Text>
        </TouchableOpacity>
      )}

      {loadedCount > 0 && (
        <Text style={styles.countText}>
          {totalCount > 0
            ? `${loadedCount} sur ${totalCount}`
            : `${loadedCount} charges`}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.primaryBg,
    borderRadius: borderRadius.md,
  },
  buttonDisabled: {
    backgroundColor: colors.border,
  },
  buttonText: {
    ...typography.body2,
    color: colors.primary,
    fontWeight: '600',
  },
  buttonTextDisabled: {
    color: colors.textMuted,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  countText: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  endText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
    width: '80%',
  },
  progressBar: {
    flex: 1,
    height: 4,
    backgroundColor: colors.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
  },
  progressText: {
    ...typography.caption,
    color: colors.textMuted,
    width: 40,
    textAlign: 'right',
  },
});

export default LoadMore;
