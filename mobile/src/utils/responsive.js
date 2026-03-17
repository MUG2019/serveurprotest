/**
 * Utilitaires pour le design responsive
 * Adapte les tailles selon l'écran de l'appareil
 */

import { Dimensions, PixelRatio, Platform } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Dimensions de référence (iPhone 11)
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

// Détecter si c'est un petit écran (très petit téléphone)
export const isSmallScreen = SCREEN_WIDTH < 375;
export const isMediumScreen = SCREEN_WIDTH >= 375 && SCREEN_WIDTH < 414;
export const isLargeScreen = SCREEN_WIDTH >= 414;

// Mode compact pour les entêtes (tous les téléphones, pas les tablettes)
// Utilisé pour réduire l'encombrement des entêtes sur les téléphones
export const isCompactHeader = SCREEN_WIDTH < 500;

// Détecter si c'est une tablette
export const isTablet = SCREEN_WIDTH >= 768;

// Dimensions de l'écran
export const screenWidth = SCREEN_WIDTH;
export const screenHeight = SCREEN_HEIGHT;

/**
 * Calcule une largeur proportionnelle à l'écran
 * @param {number} size - Taille de base
 * @returns {number} Taille adaptée
 */
export const wp = (size) => {
  const scale = SCREEN_WIDTH / BASE_WIDTH;
  const newSize = size * scale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

/**
 * Calcule une hauteur proportionnelle à l'écran
 * @param {number} size - Taille de base
 * @returns {number} Taille adaptée
 */
export const hp = (size) => {
  const scale = SCREEN_HEIGHT / BASE_HEIGHT;
  const newSize = size * scale;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

/**
 * Calcule une taille de police responsive
 * @param {number} size - Taille de police de base
 * @returns {number} Taille de police adaptée
 */
export const fontScale = (size) => {
  const scale = SCREEN_WIDTH / BASE_WIDTH;
  const newSize = size * scale;

  // Limiter la réduction sur les petits écrans
  const minSize = size * 0.8;
  const maxSize = size * 1.2;

  return Math.round(Math.min(Math.max(newSize, minSize), maxSize));
};

/**
 * Retourne une valeur selon la taille de l'écran
 * @param {any} small - Valeur pour petits écrans
 * @param {any} medium - Valeur pour écrans moyens
 * @param {any} large - Valeur pour grands écrans
 * @returns {any} Valeur appropriée
 */
export const responsive = (small, medium, large) => {
  if (isSmallScreen) return small;
  if (isMediumScreen) return medium;
  return large;
};

/**
 * Calcule le nombre de colonnes pour une grille
 * @param {number} itemMinWidth - Largeur minimale d'un élément
 * @returns {number} Nombre de colonnes
 */
export const getGridColumns = (itemMinWidth = 150) => {
  const columns = Math.floor(SCREEN_WIDTH / itemMinWidth);
  return Math.max(2, Math.min(columns, 4));
};

/**
 * Calcule la largeur d'un élément de grille
 * @param {number} columns - Nombre de colonnes
 * @param {number} gap - Espacement entre éléments
 * @param {number} padding - Padding horizontal du conteneur
 * @returns {number} Largeur de l'élément
 */
export const getGridItemWidth = (columns, gap = 8, padding = 16) => {
  const totalGap = gap * (columns - 1);
  const totalPadding = padding * 2;
  return (SCREEN_WIDTH - totalGap - totalPadding) / columns;
};

/**
 * Espacement responsive
 */
export const spacing = {
  xs: responsive(2, 4, 4),
  sm: responsive(4, 8, 8),
  md: responsive(8, 12, 16),
  lg: responsive(12, 16, 20),
  xl: responsive(16, 20, 24),
  xxl: responsive(20, 24, 32),
};

/**
 * Tailles de police responsive
 */
export const fontSize = {
  xs: fontScale(10),
  sm: fontScale(12),
  md: fontScale(14),
  lg: fontScale(16),
  xl: fontScale(18),
  xxl: fontScale(20),
  h1: fontScale(28),
  h2: fontScale(24),
  h3: fontScale(20),
  h4: fontScale(18),
  h5: fontScale(16),
  h6: fontScale(14),
};

/**
 * Bordures responsive
 */
export const borderRadius = {
  sm: responsive(4, 6, 8),
  md: responsive(6, 8, 12),
  lg: responsive(8, 12, 16),
  xl: responsive(12, 16, 20),
  round: 9999,
};

export default {
  wp,
  hp,
  fontScale,
  responsive,
  isSmallScreen,
  isMediumScreen,
  isLargeScreen,
  isCompactHeader,
  isTablet,
  screenWidth,
  screenHeight,
  getGridColumns,
  getGridItemWidth,
  spacing,
  fontSize,
  borderRadius,
};
