/**
 * Composant Badge - Badges et chips modernes
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { borderRadius, spacing } from '../../theme/spacing';

const Badge = ({
  children,
  label,
  variant = 'default', // default, success, warning, error, info, outline
  size = 'md', // sm, md, lg
  icon,
  onPress,
  onClose,
  style,
}) => {
  const getVariantStyles = () => {
    switch (variant) {
      case 'success':
        return {
          container: styles.successContainer,
          text: styles.successText,
          icon: colors.success,
        };
      case 'warning':
        return {
          container: styles.warningContainer,
          text: styles.warningText,
          icon: colors.warning,
        };
      case 'error':
        return {
          container: styles.errorContainer,
          text: styles.errorText,
          icon: colors.error,
        };
      case 'info':
        return {
          container: styles.infoContainer,
          text: styles.infoText,
          icon: colors.info,
        };
      case 'outline':
        return {
          container: styles.outlineContainer,
          text: styles.outlineText,
          icon: colors.textSecondary,
        };
      default:
        return {
          container: styles.defaultContainer,
          text: styles.defaultText,
          icon: colors.textSecondary,
        };
    }
  };

  const getSizeStyles = () => {
    switch (size) {
      case 'sm':
        return {
          container: styles.sizeSmall,
          text: styles.textSmall,
          icon: 12,
        };
      case 'lg':
        return {
          container: styles.sizeLarge,
          text: styles.textLarge,
          icon: 18,
        };
      default:
        return {
          container: styles.sizeMedium,
          text: styles.textMedium,
          icon: 14,
        };
    }
  };

  const variantStyles = getVariantStyles();
  const sizeStyles = getSizeStyles();

  const content = (
    <View style={styles.content}>
      {icon && (
        <Icon
          name={icon}
          size={sizeStyles.icon}
          color={variantStyles.icon}
          style={styles.icon}
        />
      )}
      <Text style={[styles.text, sizeStyles.text, variantStyles.text]}>
        {label || children}
      </Text>
      {onClose && (
        <TouchableOpacity
          onPress={onClose}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.closeButton}
        >
          <Icon name="close" size={sizeStyles.icon} color={variantStyles.icon} />
        </TouchableOpacity>
      )}
    </View>
  );

  const containerStyles = [
    styles.container,
    variantStyles.container,
    sizeStyles.container,
    style,
  ];

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={containerStyles}>
        {content}
      </TouchableOpacity>
    );
  }

  return <View style={containerStyles}>{content}</View>;
};

// Badge numérique (pour notifications)
Badge.Count = ({ count, max = 99, variant = 'error', style }) => {
  if (!count || count <= 0) return null;

  const displayCount = count > max ? `${max}+` : count.toString();

  return (
    <View
      style={[
        styles.countBadge,
        variant === 'error' && styles.countError,
        variant === 'success' && styles.countSuccess,
        style,
      ]}
    >
      <Text style={styles.countText}>{displayCount}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignSelf: 'flex-start',
    borderRadius: borderRadius.round,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    ...typography.badge,
  },
  icon: {
    marginRight: spacing.xs,
  },
  closeButton: {
    marginLeft: spacing.xs,
  },

  // Tailles
  sizeSmall: {
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
  sizeMedium: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  sizeLarge: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  textSmall: {
    fontSize: 10,
  },
  textMedium: {
    fontSize: 12,
  },
  textLarge: {
    fontSize: 14,
  },

  // Variantes
  defaultContainer: {
    backgroundColor: colors.backgroundAlt,
  },
  defaultText: {
    color: colors.textSecondary,
  },

  successContainer: {
    backgroundColor: colors.successBg,
  },
  successText: {
    color: colors.success,
  },

  warningContainer: {
    backgroundColor: colors.warningBg,
  },
  warningText: {
    color: colors.warning,
  },

  errorContainer: {
    backgroundColor: colors.errorBg,
  },
  errorText: {
    color: colors.error,
  },

  infoContainer: {
    backgroundColor: colors.infoBg,
  },
  infoText: {
    color: colors.info,
  },

  outlineContainer: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
  },
  outlineText: {
    color: colors.textSecondary,
  },

  // Badge numérique
  countBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  countError: {
    backgroundColor: colors.error,
  },
  countSuccess: {
    backgroundColor: colors.success,
  },
  countText: {
    ...typography.badge,
    color: colors.textWhite,
    fontSize: 11,
  },
});

export default Badge;
