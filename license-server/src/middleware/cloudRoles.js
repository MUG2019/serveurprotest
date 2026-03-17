/**
 * Middleware de vérification des rôles pour le mode Cloud
 * Permet de restreindre l'accès aux routes en fonction du rôle de l'utilisateur
 */

const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'cloud-jwt-secret-change-in-production';

// Définition des rôles et leurs permissions
const ROLE_HIERARCHY = {
  admin: ['admin', 'manager', 'caisse', 'cashier', 'serveur', 'server', 'cuisine', 'kitchen', 'stock', 'stock_manager'],
  manager: ['manager', 'caisse', 'cashier', 'serveur', 'server', 'cuisine', 'kitchen', 'stock', 'stock_manager'],
  stock_manager: ['stock', 'stock_manager'],
  caisse: ['caisse', 'cashier'],
  cashier: ['caisse', 'cashier'],
  serveur: ['serveur', 'server'],
  server: ['serveur', 'server'],
  cuisine: ['cuisine', 'kitchen'],
  kitchen: ['cuisine', 'kitchen'],
  stock: ['stock', 'stock_manager']
};

// Permissions par fonctionnalité
const PERMISSIONS = {
  // Dashboard admin
  'dashboard:view': ['admin', 'manager'],
  'dashboard:stats': ['admin', 'manager'],

  // Commandes
  'orders:view': ['admin', 'manager', 'serveur', 'server', 'cuisine', 'kitchen', 'caisse', 'cashier'],
  'orders:create': ['admin', 'manager', 'serveur', 'server'],
  'orders:update': ['admin', 'manager', 'serveur', 'server', 'cuisine', 'kitchen'],
  'orders:delete': ['admin', 'manager'],
  'orders:status:preparing': ['admin', 'manager', 'cuisine', 'kitchen'],
  'orders:status:ready': ['admin', 'manager', 'cuisine', 'kitchen'],
  'orders:status:served': ['admin', 'manager', 'serveur', 'server'],
  'orders:force_status': ['admin', 'manager'],

  // Tables
  'tables:view': ['admin', 'manager', 'serveur', 'server', 'caisse', 'cashier'],
  'tables:update': ['admin', 'manager', 'serveur', 'server'],
  'tables:manage': ['admin', 'manager'],

  // Menu
  'menu:view': ['admin', 'manager', 'serveur', 'server', 'cuisine', 'kitchen', 'caisse', 'cashier'],
  'menu:create': ['admin', 'manager'],
  'menu:update': ['admin', 'manager'],
  'menu:delete': ['admin', 'manager'],
  'menu:availability': ['admin', 'manager', 'cuisine', 'kitchen'],

  // Stock
  'stock:view': ['admin', 'manager', 'stock', 'stock_manager', 'cuisine', 'kitchen'],
  'stock:create': ['admin', 'manager', 'stock', 'stock_manager'],
  'stock:update': ['admin', 'manager', 'stock', 'stock_manager'],
  'stock:delete': ['admin', 'manager'],
  'stock:movement': ['admin', 'manager', 'stock', 'stock_manager'],
  'stock:purchase': ['admin', 'manager', 'stock', 'stock_manager'],
  'stock:waste': ['admin', 'manager', 'stock', 'stock_manager'],

  // Paiements
  'payments:view': ['admin', 'manager', 'caisse', 'cashier', 'serveur', 'server'],
  'payments:create': ['admin', 'manager', 'caisse', 'cashier', 'serveur', 'server'],
  'payments:refund': ['admin', 'manager'],

  // Sessions de facturation
  'bill_sessions:view': ['admin', 'manager', 'serveur', 'server', 'caisse', 'cashier'],
  'bill_sessions:create': ['admin', 'manager', 'serveur', 'server'],
  'bill_sessions:close': ['admin', 'manager', 'serveur', 'server', 'caisse', 'cashier'],
  'bill_sessions:reopen': ['admin', 'manager'],

  // Caisse
  'cash:view': ['admin', 'manager', 'caisse', 'cashier'],
  'cash:movement': ['admin', 'manager', 'caisse', 'cashier'],
  'cash:close_day': ['admin', 'manager'],

  // Staff
  'staff:view': ['admin', 'manager'],
  'staff:create': ['admin'],
  'staff:update': ['admin'],
  'staff:delete': ['admin'],

  // Alertes
  'alerts:view': ['admin', 'manager', 'cuisine', 'kitchen', 'serveur', 'server'],
  'alerts:acknowledge': ['admin', 'manager', 'cuisine', 'kitchen', 'serveur', 'server'],

  // Shifts
  'shifts:view': ['admin', 'manager'],
  'shifts:manage': ['admin', 'manager'],
  'shifts:self': ['admin', 'manager', 'serveur', 'server', 'cuisine', 'kitchen', 'caisse', 'cashier', 'stock', 'stock_manager']
};

/**
 * Middleware d'authentification cloud basique
 * Vérifie et décode le token JWT
 */
const cloudAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Token requis',
      code: 'AUTH_TOKEN_REQUIRED'
    });
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    req.restaurantId = decoded.restaurantId || decoded.tenantId;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expiré',
        code: 'AUTH_TOKEN_EXPIRED'
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Token invalide',
      code: 'AUTH_TOKEN_INVALID'
    });
  }
};

/**
 * Vérifie si un rôle a une permission spécifique
 */
function hasPermission(role, permission) {
  const allowedRoles = PERMISSIONS[permission];
  if (!allowedRoles) {
    console.warn(`[CloudRoles] Permission inconnue: ${permission}`);
    return false;
  }
  return allowedRoles.includes(role);
}

/**
 * Vérifie si un rôle inclut un autre rôle (hiérarchie)
 */
function roleIncludes(userRole, requiredRole) {
  const allowedRoles = ROLE_HIERARCHY[userRole];
  if (!allowedRoles) return userRole === requiredRole;
  return allowedRoles.includes(requiredRole);
}

/**
 * Middleware factory pour vérifier un rôle minimum
 * @param {string|string[]} requiredRoles - Rôle(s) requis
 */
const requireRole = (requiredRoles) => {
  const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Non authentifié',
        code: 'AUTH_REQUIRED'
      });
    }

    const userRole = req.user.role;

    // Vérifier si l'utilisateur a un des rôles requis
    const hasRequiredRole = roles.some(role => roleIncludes(userRole, role));

    if (!hasRequiredRole) {
      console.log(`[CloudRoles] Accès refusé: ${userRole} n'a pas les rôles requis: ${roles.join(', ')}`);
      return res.status(403).json({
        success: false,
        message: 'Accès non autorisé pour ce rôle',
        code: 'ROLE_FORBIDDEN',
        requiredRoles: roles,
        userRole: userRole
      });
    }

    next();
  };
};

/**
 * Middleware factory pour vérifier une permission spécifique
 * @param {string} permission - Permission requise
 */
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Non authentifié',
        code: 'AUTH_REQUIRED'
      });
    }

    const userRole = req.user.role;

    if (!hasPermission(userRole, permission)) {
      console.log(`[CloudRoles] Permission refusée: ${userRole} n'a pas la permission: ${permission}`);
      return res.status(403).json({
        success: false,
        message: 'Permission non accordée',
        code: 'PERMISSION_DENIED',
        requiredPermission: permission,
        userRole: userRole
      });
    }

    next();
  };
};

/**
 * Middleware pour vérifier que l'utilisateur est admin du restaurant
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Non authentifié',
      code: 'AUTH_REQUIRED'
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Réservé aux administrateurs',
      code: 'ADMIN_REQUIRED'
    });
  }

  next();
};

/**
 * Middleware pour vérifier que l'utilisateur est admin ou manager
 */
const requireManager = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Non authentifié',
      code: 'AUTH_REQUIRED'
    });
  }

  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Réservé aux administrateurs et managers',
      code: 'MANAGER_REQUIRED'
    });
  }

  next();
};

/**
 * Middleware combiné: auth + role check
 */
const authWithRole = (requiredRoles) => {
  return [cloudAuth, requireRole(requiredRoles)];
};

/**
 * Middleware combiné: auth + permission check
 */
const authWithPermission = (permission) => {
  return [cloudAuth, requirePermission(permission)];
};

module.exports = {
  cloudAuth,
  requireRole,
  requirePermission,
  requireAdmin,
  requireManager,
  authWithRole,
  authWithPermission,
  hasPermission,
  roleIncludes,
  ROLE_HIERARCHY,
  PERMISSIONS
};
