/**
 * Composant de carte d'article de menu
 * Design moderne et professionnel avec images
 * Style similaire aux grandes apps de restauration
 */

import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet, Image, Dimensions } from 'react-native';
import colors from '../theme/colors';
import typography from '../theme/typography';
import { spacing, borderRadius, shadows } from '../theme/spacing';
import { formatPrice } from '../utils/helpers';
import { isSmallScreen, screenWidth } from '../utils/responsive';
import { Icon } from './ui';

const { width } = Dimensions.get('window');

// Image placeholder par défaut
const DEFAULT_FOOD_PLACEHOLDER = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&h=300&fit=crop';

const MenuItem = ({ item, onPress }) => {
  const isOutOfStock = item.stock_quantity !== null && item.stock_quantity === 0;
  const isLowStock = item.stock_quantity !== null && item.stock_quantity > 0 && item.stock_quantity <= 5;
  const isUnavailable = !item.available || isOutOfStock;

  // Déterminer la source de l'image
  const getImageSource = () => {
    if (item.image_url) {
      return { uri: item.image_url };
    }
    return null;
  };

  const imageSource = getImageSource();

  return (
    <TouchableOpacity
      style={[styles.container, isUnavailable && styles.unavailable]}
      onPress={() => onPress(item)}
      activeOpacity={0.85}
      disabled={isUnavailable}
    >
      {/* Image du plat */}
      <View style={styles.imageWrapper}>
        {imageSource ? (
          <Image source={imageSource} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={styles.placeholderImage}>
            <Icon name="utensils" size={isSmallScreen ? 24 : 32} color={colors.textMuted} />
          </View>
        )}

        {/* Overlay gradient pour meilleure lisibilité */}
        <View style={styles.imageOverlay} />

        {/* Badge de rupture de stock */}
        {isOutOfStock && (
          <View style={styles.ruptureBadge}>
            <Icon name="xCircle" size={12} color={colors.textWhite} />
            <Text style={styles.badgeText}>EPUISE</Text>
          </View>
        )}

        {/* Badge de stock bas */}
        {isLowStock && (
          <View style={styles.lowStockBadge}>
            <Icon name="alertTriangle" size={10} color={colors.textWhite} />
            <Text style={styles.badgeText}>{item.stock_quantity}</Text>
          </View>
        )}

        {/* Badge non disponible */}
        {!item.available && !isOutOfStock && (
          <View style={styles.ruptureBadge}>
            <Icon name="pause" size={12} color={colors.textWhite} />
            <Text style={styles.badgeText}>INDISPO</Text>
          </View>
        )}

        {/* Prix sur l'image */}
        <View style={styles.priceTag}>
          <Text style={styles.priceText}>{formatPrice(item.price)}</Text>
        </View>
      </View>

      {/* Contenu textuel */}
      <View style={styles.content}>
        <Text style={styles.name} numberOfLines={2}>{item.name}</Text>

        {item.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {item.description}
          </Text>
        ) : (
          <Text style={styles.descriptionPlaceholder} numberOfLines={1}>
            {item.category}
          </Text>
        )}

        {/* Footer avec info stock */}
        <View style={styles.footer}>
          <View style={styles.addButton}>
            <Icon name="plus" size={14} color={colors.textWhite} />
          </View>
          {item.stock_quantity !== null && item.stock_quantity > 5 && (
            <View style={styles.stockIndicator}>
              <View style={styles.stockDot} />
              <Text style={styles.stockText}>En stock</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: isSmallScreen ? borderRadius.lg : borderRadius.xl,
    overflow: 'hidden',
    marginBottom: isSmallScreen ? spacing.sm : spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.lg,
  },
  unavailable: {
    opacity: 0.55,
  },
  imageWrapper: {
    width: '100%',
    height: isSmallScreen ? 100 : 140,
    position: 'relative',
    backgroundColor: colors.backgroundDark,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  imageOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '40%',
    backgroundColor: 'transparent',
  },
  ruptureBadge: {
    position: 'absolute',
    top: isSmallScreen ? 6 : 10,
    left: isSmallScreen ? 6 : 10,
    backgroundColor: colors.error,
    paddingHorizontal: isSmallScreen ? 6 : 10,
    paddingVertical: isSmallScreen ? 3 : 5,
    borderRadius: borderRadius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    ...shadows.md,
  },
  lowStockBadge: {
    position: 'absolute',
    top: isSmallScreen ? 6 : 10,
    left: isSmallScreen ? 6 : 10,
    backgroundColor: colors.warning,
    paddingHorizontal: isSmallScreen ? 6 : 10,
    paddingVertical: isSmallScreen ? 3 : 5,
    borderRadius: borderRadius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    ...shadows.md,
  },
  badgeText: {
    color: colors.textWhite,
    fontSize: isSmallScreen ? 9 : 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  priceTag: {
    position: 'absolute',
    bottom: isSmallScreen ? 6 : 10,
    right: isSmallScreen ? 6 : 10,
    backgroundColor: colors.accent,
    paddingHorizontal: isSmallScreen ? 8 : 12,
    paddingVertical: isSmallScreen ? 4 : 6,
    borderRadius: borderRadius.md,
    ...shadows.md,
  },
  priceText: {
    color: colors.textWhite,
    fontSize: isSmallScreen ? 11 : 14,
    fontWeight: '800',
  },
  content: {
    padding: isSmallScreen ? spacing.sm : spacing.md,
  },
  name: {
    fontSize: isSmallScreen ? 13 : 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: isSmallScreen ? 2 : 4,
    lineHeight: isSmallScreen ? 18 : 22,
  },
  description: {
    fontSize: isSmallScreen ? 11 : 13,
    color: colors.textSecondary,
    marginBottom: isSmallScreen ? 6 : 10,
    lineHeight: isSmallScreen ? 15 : 18,
  },
  descriptionPlaceholder: {
    fontSize: isSmallScreen ? 10 : 12,
    color: colors.textMuted,
    marginBottom: isSmallScreen ? 6 : 10,
    fontStyle: 'italic',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addButton: {
    width: isSmallScreen ? 28 : 36,
    height: isSmallScreen ? 28 : 36,
    borderRadius: isSmallScreen ? 14 : 18,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.sm,
  },
  stockIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stockDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  stockText: {
    fontSize: isSmallScreen ? 9 : 11,
    color: colors.success,
    fontWeight: '600',
  },
});

export default MenuItem;
