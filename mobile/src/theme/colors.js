/**
 * Palette de couleurs minimaliste et professionnelle
 * Design System 2024 - Restaurant App
 *
 * Palette principale: Slate (neutre) + Emerald (accent)
 * Approche: Élégant, lisible, moderne
 */

const palette = {
  // Slate - Couleur principale (neutres professionnels)
  slate: {
    50: '#F8FAFC',
    100: '#F1F5F9',
    200: '#E2E8F0',
    300: '#CBD5E1',
    400: '#94A3B8',
    500: '#64748B',
    600: '#475569',
    700: '#334155',
    800: '#1E293B',
    900: '#0F172A',
    950: '#020617',
  },

  // Emerald - Couleur d'accent (actions, succès)
  emerald: {
    50: '#ECFDF5',
    100: '#D1FAE5',
    200: '#A7F3D0',
    300: '#6EE7B7',
    400: '#34D399',
    500: '#10B981',
    600: '#059669',
    700: '#047857',
    800: '#065F46',
    900: '#064E3B',
  },

  // Couleurs sémantiques
  red: {
    50: '#FEF2F2',
    100: '#FEE2E2',
    500: '#EF4444',
    600: '#DC2626',
  },
  amber: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    500: '#F59E0B',
    600: '#D97706',
  },
  blue: {
    50: '#EFF6FF',
    100: '#DBEAFE',
    500: '#3B82F6',
    600: '#2563EB',
  },
};

export const colors = {
  // === COULEURS PRINCIPALES ===
  // Primary: Slate foncé pour une apparence professionnelle
  primary: palette.slate[800],
  primaryDark: palette.slate[900],
  primaryLight: palette.slate[700],

  // Accent: Emerald pour les actions et éléments interactifs
  accent: palette.emerald[600],
  accentDark: palette.emerald[700],
  accentLight: palette.emerald[500],
  accentBg: palette.emerald[50],

  // === COULEURS DE FOND ===
  background: palette.slate[50],
  backgroundAlt: palette.slate[100],
  surface: '#FFFFFF',
  surfaceHover: palette.slate[50],
  card: '#FFFFFF',

  // === TEXTE ===
  text: palette.slate[900],
  textPrimary: palette.slate[900],
  textSecondary: palette.slate[600],
  textTertiary: palette.slate[500],
  textMuted: palette.slate[400],
  textLight: palette.slate[400],
  textWhite: '#FFFFFF',
  textOnPrimary: '#FFFFFF',
  textOnAccent: '#FFFFFF',

  // === BORDURES ===
  border: palette.slate[200],
  borderLight: palette.slate[100],
  borderDark: palette.slate[300],
  divider: palette.slate[200],

  // === ÉTATS ===
  success: palette.emerald[600],
  successLight: palette.emerald[500],
  successBg: palette.emerald[50],
  successBorder: palette.emerald[200],

  warning: palette.amber[500],
  warningLight: palette.amber[500],
  warningBg: palette.amber[50],
  warningBorder: palette.amber[100],

  error: palette.red[500],
  errorLight: palette.red[500],
  errorBg: palette.red[50],
  errorBorder: palette.red[100],

  info: palette.blue[500],
  infoLight: palette.blue[500],
  infoBg: palette.blue[50],
  infoBorder: palette.blue[100],

  // === ÉTATS DES COMMANDES ===
  orderNew: palette.red[500],
  orderNewBg: palette.red[50],
  orderPreparing: palette.amber[500],
  orderPreparingBg: palette.amber[50],
  orderReady: palette.emerald[500],
  orderReadyBg: palette.emerald[50],
  orderServed: palette.slate[500],
  orderServedBg: palette.slate[100],

  // === ÉTATS DES TABLES ===
  tableFree: palette.emerald[600],
  tableFreeBg: palette.emerald[50],
  tableOccupied: palette.amber[500],
  tableOccupiedBg: palette.amber[50],
  tableReserved: palette.blue[500],
  tableReservedBg: palette.blue[50],

  // === STOCK ===
  stockOk: palette.emerald[600],
  stockLow: palette.amber[500],
  stockOut: palette.red[500],

  // === DÉSACTIVÉ ===
  disabled: palette.slate[300],
  disabledBg: palette.slate[100],
  disabledText: palette.slate[400],

  // === OVERLAY ===
  overlay: 'rgba(15, 23, 42, 0.5)',
  overlayLight: 'rgba(15, 23, 42, 0.3)',

  // === OMBRES ===
  shadow: palette.slate[900],

  // Rétrocompatibilité
  statusNew: palette.red[500],
  statusNewBg: palette.red[50],
  statusPreparing: palette.amber[500],
  statusPreparingBg: palette.amber[50],
  statusReady: palette.emerald[500],
  statusReadyBg: palette.emerald[50],
  statusServed: palette.slate[500],
  statusServedBg: palette.slate[100],
  primaryBg: palette.slate[100],
  secondaryLight: palette.slate[400],
};

export default colors;
