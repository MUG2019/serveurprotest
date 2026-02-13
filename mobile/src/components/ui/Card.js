/**
 * Composant Card - Cartes modernes avec ombres subtiles
 */

import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import colors from '../../theme/colors';
import { borderRadius, spacing, shadows } from '../../theme/spacing';

const Card = ({
  children,
  onPress,
  variant = 'elevated', // elevated, outlined, flat
  padding = 'md', // none, sm, md, lg
  style,
  ...props
}) => {
  const getPaddingValue = () => {
    switch (padding) {
      case 'none': return 0;
      case 'sm': return spacing.sm;
      case 'lg': return spacing.xl;
      default: return spacing.lg;
    }
  };

  const getVariantStyles = () => {
    switch (variant) {
      case 'outlined':
        return styles.outlined;
      case 'flat':
        return styles.flat;
      default:
        return styles.elevated;
    }
  };

  const cardStyle = [
    styles.container,
    getVariantStyles(),
    { padding: getPaddingValue() },
    style,
  ];

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.7}
        style={cardStyle}
        {...props}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return (
    <View style={cardStyle} {...props}>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
  },
  elevated: {
    ...shadows.md,
  },
  outlined: {
    borderWidth: 1,
    borderColor: colors.border,
  },
  flat: {
    backgroundColor: colors.backgroundAlt,
  },
});

export default Card;
