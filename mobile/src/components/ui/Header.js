/**
 * Composant Header - En-tête moderne et épuré
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing } from '../../theme/spacing';

const Header = ({
  title,
  subtitle,
  leftIcon,
  rightIcon,
  rightIcon2,
  onLeftPress,
  onRightPress,
  onRight2Press,
  leftComponent,
  rightComponent,
  centerComponent,
  variant = 'default', // default, transparent, primary
  style,
}) => {
  const insets = useSafeAreaInsets();

  const getVariantStyles = () => {
    switch (variant) {
      case 'transparent':
        return {
          container: styles.transparentContainer,
          title: styles.transparentTitle,
          icon: colors.textPrimary,
        };
      case 'primary':
        return {
          container: styles.primaryContainer,
          title: styles.primaryTitle,
          icon: colors.textWhite,
        };
      default:
        return {
          container: styles.defaultContainer,
          title: styles.defaultTitle,
          icon: colors.textPrimary,
        };
    }
  };

  const variantStyles = getVariantStyles();

  return (
    <>
      <StatusBar
        barStyle={variant === 'primary' ? 'light-content' : 'dark-content'}
        backgroundColor={variant === 'primary' ? colors.primary : colors.surface}
      />
      <View
        style={[
          styles.container,
          variantStyles.container,
          { paddingTop: insets.top + spacing.sm },
          style,
        ]}
      >
        <View style={styles.content}>
          {/* Partie gauche */}
          <View style={styles.left}>
            {leftComponent || (leftIcon && (
              <TouchableOpacity
                onPress={onLeftPress}
                style={styles.iconButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon
                  name={leftIcon}
                  size={24}
                  color={variantStyles.icon}
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Partie centrale */}
          <View style={styles.center}>
            {centerComponent || (
              <View style={styles.titleContainer}>
                {title && (
                  <Text
                    style={[styles.title, variantStyles.title]}
                    numberOfLines={1}
                  >
                    {title}
                  </Text>
                )}
                {subtitle && (
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {subtitle}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Partie droite */}
          <View style={styles.right}>
            {rightComponent || (
              <>
                {rightIcon2 && (
                  <TouchableOpacity
                    onPress={onRight2Press}
                    style={styles.iconButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Icon
                      name={rightIcon2}
                      size={24}
                      color={variantStyles.icon}
                    />
                  </TouchableOpacity>
                )}
                {rightIcon && (
                  <TouchableOpacity
                    onPress={onRightPress}
                    style={styles.iconButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Icon
                      name={rightIcon}
                      size={24}
                      color={variantStyles.icon}
                    />
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  left: {
    width: 60,
    flexDirection: 'row',
    alignItems: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
  },
  right: {
    width: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  titleContainer: {
    alignItems: 'center',
  },
  title: {
    ...typography.h5,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  iconButton: {
    padding: spacing.xs,
  },

  // Variantes
  defaultContainer: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  defaultTitle: {
    color: colors.textPrimary,
  },

  transparentContainer: {
    backgroundColor: 'transparent',
  },
  transparentTitle: {
    color: colors.textPrimary,
  },

  primaryContainer: {
    backgroundColor: colors.primary,
  },
  primaryTitle: {
    color: colors.textWhite,
  },
});

export default Header;
