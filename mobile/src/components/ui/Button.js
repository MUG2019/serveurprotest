/**
 * Composant Button - Boutons modernes et accessibles
 */

import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  View,
} from 'react-native';
import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { borderRadius, spacing } from '../../theme/spacing';

const Button = ({
  children,
  title,
  onPress,
  variant = 'primary', // primary, secondary, outline, ghost, danger
  size = 'md', // sm, md, lg
  icon,
  iconPosition = 'left',
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  textStyle,
  ...props
}) => {
  const isDisabled = disabled || loading;

  const getVariantStyles = () => {
    switch (variant) {
      case 'secondary':
        return {
          container: styles.secondaryContainer,
          text: styles.secondaryText,
          icon: colors.textPrimary,
        };
      case 'outline':
        return {
          container: styles.outlineContainer,
          text: styles.outlineText,
          icon: colors.accent,
        };
      case 'ghost':
        return {
          container: styles.ghostContainer,
          text: styles.ghostText,
          icon: colors.textSecondary,
        };
      case 'danger':
        return {
          container: styles.dangerContainer,
          text: styles.dangerText,
          icon: colors.textWhite,
        };
      default: // primary
        return {
          container: styles.primaryContainer,
          text: styles.primaryText,
          icon: colors.textWhite,
        };
    }
  };

  const getSizeStyles = () => {
    switch (size) {
      case 'sm':
        return {
          container: styles.sizeSmall,
          text: typography.buttonSmall,
          icon: 16,
        };
      case 'lg':
        return {
          container: styles.sizeLarge,
          text: typography.buttonLarge,
          icon: 24,
        };
      default: // md
        return {
          container: styles.sizeMedium,
          text: typography.button,
          icon: 20,
        };
    }
  };

  const variantStyles = getVariantStyles();
  const sizeStyles = getSizeStyles();

  const renderContent = () => {
    if (loading) {
      return (
        <ActivityIndicator
          size="small"
          color={variantStyles.icon}
        />
      );
    }

    const iconElement = icon && (
      <Icon
        name={icon}
        size={sizeStyles.icon}
        color={isDisabled ? colors.disabledText : variantStyles.icon}
        style={iconPosition === 'left' ? styles.iconLeft : styles.iconRight}
      />
    );

    const textContent = (title || children) && (
      <Text
        style={[
          styles.text,
          sizeStyles.text,
          variantStyles.text,
          isDisabled && styles.disabledText,
          textStyle,
        ]}
      >
        {title || children}
      </Text>
    );

    return (
      <View style={styles.contentContainer}>
        {iconPosition === 'left' && iconElement}
        {textContent}
        {iconPosition === 'right' && iconElement}
      </View>
    );
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.7}
      style={[
        styles.container,
        sizeStyles.container,
        variantStyles.container,
        isDisabled && styles.disabled,
        fullWidth && styles.fullWidth,
        style,
      ]}
      {...props}
    >
      {renderContent()}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.lg,
  },
  contentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    textAlign: 'center',
  },
  fullWidth: {
    width: '100%',
  },

  // Tailles
  sizeSmall: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 36,
  },
  sizeMedium: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
  },
  sizeLarge: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    minHeight: 56,
  },

  // Variantes
  primaryContainer: {
    backgroundColor: colors.accent,
  },
  primaryText: {
    color: colors.textWhite,
  },

  secondaryContainer: {
    backgroundColor: colors.backgroundAlt,
  },
  secondaryText: {
    color: colors.textPrimary,
  },

  outlineContainer: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  outlineText: {
    color: colors.accent,
  },

  ghostContainer: {
    backgroundColor: 'transparent',
  },
  ghostText: {
    color: colors.textSecondary,
  },

  dangerContainer: {
    backgroundColor: colors.error,
  },
  dangerText: {
    color: colors.textWhite,
  },

  // États
  disabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.disabledBg,
    opacity: 0.7,
  },
  disabledText: {
    color: colors.disabledText,
  },

  // Icônes
  iconLeft: {
    marginRight: spacing.sm,
  },
  iconRight: {
    marginLeft: spacing.sm,
  },
});

export default Button;
