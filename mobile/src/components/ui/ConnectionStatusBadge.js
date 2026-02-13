/**
 * ConnectionStatusBadge - Indicateur visuel du mode de connexion
 * Affiche si l'appareil est connecté en local, cloud ou hors ligne
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius } from '../../theme/spacing';
import { CONNECTION_MODE } from '../../utils/constants';

const ConnectionStatusBadge = ({
  isConnected = false,
  connectionMode = CONNECTION_MODE.LOCAL,
  onPress,
  compact = false,
  style,
}) => {
  // Déterminer l'état et les styles
  let iconName, iconColor, bgColor, text, textColor;

  if (!isConnected) {
    iconName = 'wifiOff';
    iconColor = colors.error;
    bgColor = colors.errorBg || '#FEE2E2';
    text = 'Hors ligne';
    textColor = colors.error;
  } else if (connectionMode === CONNECTION_MODE.CLOUD) {
    iconName = 'cloud';
    iconColor = colors.warning;
    bgColor = colors.warningBg || '#FEF3C7';
    text = 'Cloud';
    textColor = colors.warning;
  } else {
    iconName = 'server';
    iconColor = colors.success;
    bgColor = colors.successBg || '#D1FAE5';
    text = 'Local';
    textColor = colors.success;
  }

  const content = (
    <View style={[
      styles.container,
      { backgroundColor: bgColor },
      compact && styles.compact,
      style
    ]}>
      <Icon
        name={iconName}
        size={compact ? 14 : 16}
        color={iconColor}
      />
      {!compact && (
        <Text style={[styles.text, { color: textColor }]}>
          {text}
        </Text>
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
};

/**
 * Version étendue avec plus de détails
 */
export const ConnectionStatusBadgeExtended = ({
  isConnected = false,
  connectionMode = CONNECTION_MODE.LOCAL,
  serverUrl,
  hasCloudFallback = false,
  onPress,
  style,
}) => {
  let statusText, statusColor, bgColor, iconName;

  if (!isConnected) {
    statusText = 'Hors ligne';
    statusColor = colors.error;
    bgColor = colors.errorBg || '#FEE2E2';
    iconName = 'wifiOff';
  } else if (connectionMode === CONNECTION_MODE.CLOUD) {
    statusText = 'Connecté au cloud';
    statusColor = colors.warning;
    bgColor = colors.warningBg || '#FEF3C7';
    iconName = 'cloud';
  } else {
    statusText = 'Connecté au serveur local';
    statusColor = colors.success;
    bgColor = colors.successBg || '#D1FAE5';
    iconName = 'server';
  }

  const content = (
    <View style={[styles.extendedContainer, { backgroundColor: bgColor }, style]}>
      <View style={styles.extendedHeader}>
        <Icon name={iconName} size={20} color={statusColor} />
        <Text style={[styles.extendedTitle, { color: statusColor }]}>
          {statusText}
        </Text>
      </View>

      {serverUrl && (
        <Text style={styles.extendedUrl} numberOfLines={1}>
          {serverUrl}
        </Text>
      )}

      {!isConnected && hasCloudFallback && (
        <Text style={styles.extendedHint}>
          Tentative de connexion au cloud...
        </Text>
      )}

      {connectionMode === CONNECTION_MODE.CLOUD && (
        <Text style={styles.extendedHint}>
          Le serveur local est indisponible
        </Text>
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.full,
  },
  compact: {
    paddingVertical: 4,
    paddingHorizontal: spacing.xs,
  },
  text: {
    ...typography.caption,
    fontWeight: '600',
  },
  extendedContainer: {
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  extendedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  extendedTitle: {
    ...typography.body2,
    fontWeight: '600',
  },
  extendedUrl: {
    ...typography.caption,
    color: colors.textMuted,
    marginLeft: 28,
  },
  extendedHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginLeft: 28,
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
});

export default ConnectionStatusBadge;
