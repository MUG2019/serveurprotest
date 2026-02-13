/**
 * Composant Icon - Icônes modernes Feather
 * Utilise @expo/vector-icons (inclus avec Expo)
 */

import React from 'react';
import { Text } from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '../../theme/colors';

// Fonction pour detecter si une chaine est un emoji
const isEmoji = (str) => {
  if (!str || typeof str !== 'string') return false;
  // Regex pour detecter les emojis
  const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]/u;
  return emojiRegex.test(str);
};

/**
 * Mapping des noms d'icônes pour l'application
 * Utilise Feather Icons - design épuré et moderne
 */
const iconMap = {
  // Navigation
  home: 'home',
  back: 'arrow-left',
  arrowLeft: 'arrow-left',
  forward: 'arrow-right',
  arrowRight: 'arrow-right',
  up: 'arrow-up',
  down: 'arrow-down',
  menu: 'menu',
  close: 'x',
  x: 'x',
  more: 'more-vertical',
  moreHorizontal: 'more-horizontal',

  // Actions
  add: 'plus',
  plus: 'plus',
  remove: 'minus',
  minus: 'minus',
  edit: 'edit-2',
  delete: 'trash-2',
  trash: 'trash-2',
  trash2: 'trash-2',
  save: 'save',
  search: 'search',
  filter: 'filter',
  refresh: 'refresh-cw',
  refreshCw: 'refresh-cw',
  share: 'share',
  download: 'download',
  upload: 'upload',
  copy: 'copy',
  print: 'printer',
  scan: 'camera',
  loader: 'loader',

  // Utilisateurs
  user: 'user',
  users: 'users',
  logout: 'log-out',
  logOut: 'log-out',
  login: 'log-in',
  logIn: 'log-in',
  settings: 'settings',
  briefcase: 'briefcase',
  building: 'home',

  // Restaurant
  table: 'grid',
  order: 'clipboard',
  clipboard: 'clipboard',
  orders: 'list',
  cart: 'shopping-cart',
  shoppingCart: 'shopping-cart',
  shoppingBag: 'shopping-bag',
  payment: 'credit-card',
  creditCard: 'credit-card',
  cash: 'dollar-sign',
  dollarSign: 'dollar-sign',
  wallet: 'credit-card',
  receipt: 'file-text',
  fileText: 'file-text',
  kitchen: 'coffee',
  utensils: 'coffee',
  plate: 'disc',

  // Stock
  package: 'package',
  box: 'box',
  inventory: 'archive',
  warehouse: 'database',
  truck: 'truck',

  // Temps
  clock: 'clock',
  calendar: 'calendar',
  timer: 'watch',

  // Statuts
  check: 'check',
  checkCircle: 'check-circle',
  alertCircle: 'alert-circle',
  alertTriangle: 'alert-triangle',
  info: 'info',
  help: 'help-circle',
  xCircle: 'x-circle',

  // Lieu
  mapPin: 'map-pin',

  // Communication
  bell: 'bell',
  bellOff: 'bell-off',
  message: 'message-square',
  messageSquare: 'message-square',
  phone: 'phone',
  smartphone: 'smartphone',
  mail: 'mail',
  inbox: 'inbox',

  // Données
  chart: 'bar-chart-2',
  barChart: 'bar-chart',
  barChart2: 'bar-chart-2',
  pieChart: 'pie-chart',
  trendUp: 'trending-up',
  trendingUp: 'trending-up',
  trendDown: 'trending-down',
  trendingDown: 'trending-down',
  activity: 'activity',

  // Interface
  eye: 'eye',
  eyeOff: 'eye-off',
  lock: 'lock',
  unlock: 'unlock',
  star: 'star',
  heart: 'heart',
  bookmark: 'bookmark',
  tag: 'tag',
  folder: 'folder',
  file: 'file',
  fileSpreadsheet: 'file',
  hardDrive: 'hard-drive',
  monitor: 'monitor',

  // Transfert
  send: 'send',
  arrowUpRight: 'arrow-up-right',
  arrowDownLeft: 'arrow-down-left',
  repeat: 'repeat',
  shuffle: 'shuffle',

  // Réseau
  wifi: 'wifi',
  wifiOff: 'wifi-off',
  bluetooth: 'bluetooth',
  server: 'server',
  cloud: 'cloud',
  cloudOff: 'cloud-off',

  // Autres
  map: 'map-pin',
  location: 'navigation',
  layers: 'layers',
  grid: 'grid',
  list: 'list',
  image: 'image',
  link: 'link',
  externalLink: 'external-link',
  zap: 'zap',
  award: 'award',
  gift: 'gift',
  percent: 'percent',
  hash: 'hash',
  at: 'at-sign',
  globe: 'globe',
  sun: 'sun',
  moon: 'moon',
  thermometer: 'thermometer',
  droplet: 'droplet',
  wind: 'wind',
  power: 'power',
  toggle: 'toggle-left',
  toggleOn: 'toggle-right',
  sliders: 'sliders',
  tool: 'tool',
  wrench: 'tool',
  key: 'key',
  shield: 'shield',
  target: 'target',
  crosshair: 'crosshair',
  maximize: 'maximize-2',
  minimize: 'minimize-2',
  move: 'move',
  chevronLeft: 'chevron-left',
  chevronRight: 'chevron-right',
  chevronUp: 'chevron-up',
  chevronDown: 'chevron-down',
  chevronsLeft: 'chevrons-left',
  chevronsRight: 'chevrons-right',
};

const Icon = ({
  name,
  size = 24,
  color = colors.textPrimary,
  style,
  ...props
}) => {
  // Si c'est un emoji, le rendre comme Text
  if (isEmoji(name)) {
    return (
      <Text style={[{ fontSize: size * 0.9, lineHeight: size * 1.1 }, style]}>
        {name}
      </Text>
    );
  }

  // Récupérer le nom Feather correspondant ou utiliser le nom directement
  const featherName = iconMap[name] || name;

  return (
    <Feather
      name={featherName}
      size={size}
      color={color}
      style={style}
      {...props}
    />
  );
};

// Tailles prédéfinies
Icon.sizes = {
  xs: 14,
  sm: 18,
  md: 24,
  lg: 32,
  xl: 40,
};

// Export du mapping pour référence
Icon.names = Object.keys(iconMap);

export default Icon;
