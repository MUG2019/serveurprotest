/**
 * Middleware de validation des données
 * Validation manuelle robuste (sans dépendance externe)
 */

// Utilitaires de validation
const validators = {
  isString: (value) => typeof value === 'string',
  isNumber: (value) => typeof value === 'number' && !isNaN(value),
  isPositiveNumber: (value) => validators.isNumber(value) && value > 0,
  isNonNegativeNumber: (value) => validators.isNumber(value) && value >= 0,
  isInteger: (value) => Number.isInteger(value),
  isBoolean: (value) => typeof value === 'boolean',
  isArray: (value) => Array.isArray(value),
  isObject: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
  isEmail: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
  isUUID: (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
  isPhone: (value) => /^[+]?[\d\s\-()]{6,20}$/.test(value),
  minLength: (value, min) => validators.isString(value) && value.length >= min,
  maxLength: (value, max) => validators.isString(value) && value.length <= max,
  inEnum: (value, allowed) => allowed.includes(value),
};

// Sanitizers
const sanitizers = {
  trim: (value) => validators.isString(value) ? value.trim() : value,
  toLowerCase: (value) => validators.isString(value) ? value.toLowerCase() : value,
  toUpperCase: (value) => validators.isString(value) ? value.toUpperCase() : value,
  toNumber: (value) => {
    const num = Number(value);
    return isNaN(num) ? null : num;
  },
  toInteger: (value) => {
    const num = parseInt(value, 10);
    return isNaN(num) ? null : num;
  },
  toBoolean: (value) => {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;
    return null;
  },
  escapeHtml: (value) => {
    if (!validators.isString(value)) return value;
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },
  // Supprime les caractères potentiellement dangereux pour SQL
  sanitizeSql: (value) => {
    if (!validators.isString(value)) return value;
    // Supprimer les caractères de contrôle et normaliser les espaces
    return value.replace(/[\x00-\x1f\x7f]/g, '').trim();
  }
};

// Schémas de validation
const schemas = {
  // Authentification
  login: {
    username: {
      required: true,
      type: 'string',
      minLength: 3,
      maxLength: 50,
      sanitize: ['trim', 'sanitizeSql']
    },
    password: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 128
    }
  },

  // Création d'utilisateur
  createUser: {
    username: {
      required: true,
      type: 'string',
      minLength: 3,
      maxLength: 50,
      sanitize: ['trim', 'sanitizeSql'],
      pattern: /^[a-zA-Z0-9_-]+$/,
      patternMessage: 'Le nom d\'utilisateur ne peut contenir que des lettres, chiffres, tirets et underscores'
    },
    password: {
      required: true,
      type: 'string',
      minLength: 8,
      maxLength: 128,
      custom: (value) => {
        const errors = [];
        if (!/[A-Z]/.test(value)) errors.push('doit contenir une majuscule');
        if (!/[a-z]/.test(value)) errors.push('doit contenir une minuscule');
        if (!/[0-9]/.test(value)) errors.push('doit contenir un chiffre');
        return errors.length > 0 ? `Le mot de passe ${errors.join(', ')}` : null;
      }
    },
    full_name: {
      required: true,
      type: 'string',
      minLength: 2,
      maxLength: 100,
      sanitize: ['trim', 'escapeHtml']
    },
    role: {
      required: true,
      type: 'string',
      enum: ['admin', 'manager', 'server', 'kitchen', 'cashier', 'stock_manager']
    },
    email: {
      required: false,
      type: 'string',
      email: true,
      sanitize: ['trim', 'toLowerCase']
    },
    phone: {
      required: false,
      type: 'string',
      phone: true,
      sanitize: ['trim']
    }
  },

  // Mise à jour d'utilisateur
  updateUser: {
    username: {
      required: false,
      type: 'string',
      minLength: 3,
      maxLength: 50,
      sanitize: ['trim', 'sanitizeSql'],
      pattern: /^[a-zA-Z0-9_-]+$/
    },
    password: {
      required: false,
      type: 'string',
      minLength: 8,
      maxLength: 128
    },
    full_name: {
      required: false,
      type: 'string',
      minLength: 2,
      maxLength: 100,
      sanitize: ['trim', 'escapeHtml']
    },
    role: {
      required: false,
      type: 'string',
      enum: ['admin', 'manager', 'server', 'kitchen', 'cashier', 'stock_manager']
    },
    email: {
      required: false,
      type: 'string',
      email: true,
      sanitize: ['trim', 'toLowerCase']
    },
    phone: {
      required: false,
      type: 'string',
      phone: true,
      sanitize: ['trim']
    },
    is_active: {
      required: false,
      type: 'boolean'
    }
  },

  // Changement de mot de passe
  changePassword: {
    currentPassword: {
      required: true,
      type: 'string',
      minLength: 1
    },
    newPassword: {
      required: true,
      type: 'string',
      minLength: 8,
      maxLength: 128,
      custom: (value) => {
        const errors = [];
        if (!/[A-Z]/.test(value)) errors.push('doit contenir une majuscule');
        if (!/[a-z]/.test(value)) errors.push('doit contenir une minuscule');
        if (!/[0-9]/.test(value)) errors.push('doit contenir un chiffre');
        return errors.length > 0 ? `Le nouveau mot de passe ${errors.join(', ')}` : null;
      }
    }
  },

  // Article de menu
  menuItem: {
    name: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 200,
      sanitize: ['trim', 'escapeHtml']
    },
    category: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 100,
      sanitize: ['trim', 'sanitizeSql']
    },
    price: {
      required: true,
      type: 'number',
      min: 0
    },
    description: {
      required: false,
      type: 'string',
      maxLength: 1000,
      sanitize: ['trim', 'escapeHtml']
    },
    available: {
      required: false,
      type: 'boolean'
    }
  },

  // Mouvement de caisse
  cashMovement: {
    type: {
      required: true,
      type: 'string',
      enum: ['deposit', 'withdrawal', 'sale', 'expense', 'opening', 'closing']
    },
    amount: {
      required: true,
      type: 'number',
      min: 0.01
    },
    notes: {
      required: false,
      type: 'string',
      maxLength: 500,
      sanitize: ['trim', 'escapeHtml']
    }
  },

  // Session de facturation
  billSession: {
    table_name: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 50,
      sanitize: ['trim', 'sanitizeSql']
    },
    server_name: {
      required: false,
      type: 'string',
      maxLength: 100,
      sanitize: ['trim', 'escapeHtml']
    },
    customers_count: {
      required: false,
      type: 'number',
      min: 1,
      max: 100
    }
  },

  // Paiement
  payment: {
    amount: {
      required: true,
      type: 'number',
      min: 0.01
    },
    payment_method_id: {
      required: false,
      type: 'string',
      uuid: true
    }
  },

  // Table
  tableName: {
    tableName: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 50,
      sanitize: ['trim', 'sanitizeSql'],
      pattern: /^[a-zA-Z0-9\s_-]+$/,
      patternMessage: 'Nom de table invalide'
    }
  },

  // Catégorie
  category: {
    category: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 100,
      sanitize: ['trim', 'sanitizeSql'],
      pattern: /^[a-zA-ZÀ-ÿ0-9\s_-]+$/,
      patternMessage: 'Nom de catégorie invalide'
    }
  },

  // Période (dates)
  period: {
    start: {
      required: false,
      type: 'number',
      min: 0
    },
    end: {
      required: false,
      type: 'number',
      min: 0
    }
  },

  // Commande
  order: {
    table_name: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 50,
      sanitize: ['trim', 'sanitizeSql']
    },
    items: {
      required: true,
      type: 'array',
      minLength: 1
    },
    total_amount: {
      required: true,
      type: 'number',
      min: 0
    }
  }
};

/**
 * Valide une valeur selon les règles définies
 */
function validateField(value, rules, fieldName) {
  const errors = [];

  // Appliquer les sanitizers
  if (rules.sanitize && value !== undefined && value !== null) {
    for (const sanitizer of rules.sanitize) {
      if (sanitizers[sanitizer]) {
        value = sanitizers[sanitizer](value);
      }
    }
  }

  // Vérifier si requis
  if (rules.required && (value === undefined || value === null || value === '')) {
    errors.push(`${fieldName} est requis`);
    return { value, errors };
  }

  // Si la valeur est vide et non requise, pas de validation supplémentaire
  if (value === undefined || value === null || value === '') {
    return { value, errors };
  }

  // Validation de type
  if (rules.type) {
    switch (rules.type) {
      case 'string':
        if (!validators.isString(value)) {
          errors.push(`${fieldName} doit être une chaîne de caractères`);
        }
        break;
      case 'number':
        if (!validators.isNumber(value)) {
          // Tenter de convertir
          const num = sanitizers.toNumber(value);
          if (num === null) {
            errors.push(`${fieldName} doit être un nombre`);
          } else {
            value = num;
          }
        }
        break;
      case 'boolean':
        if (!validators.isBoolean(value)) {
          const bool = sanitizers.toBoolean(value);
          if (bool === null) {
            errors.push(`${fieldName} doit être un booléen`);
          } else {
            value = bool;
          }
        }
        break;
      case 'array':
        if (!validators.isArray(value)) {
          errors.push(`${fieldName} doit être un tableau`);
        }
        break;
      case 'object':
        if (!validators.isObject(value)) {
          errors.push(`${fieldName} doit être un objet`);
        }
        break;
    }
  }

  // Si erreur de type, pas de validation supplémentaire
  if (errors.length > 0) {
    return { value, errors };
  }

  // Validations spécifiques aux strings
  if (validators.isString(value)) {
    if (rules.minLength !== undefined && value.length < rules.minLength) {
      errors.push(`${fieldName} doit contenir au moins ${rules.minLength} caractères`);
    }
    if (rules.maxLength !== undefined && value.length > rules.maxLength) {
      errors.push(`${fieldName} ne peut pas dépasser ${rules.maxLength} caractères`);
    }
    if (rules.pattern && !rules.pattern.test(value)) {
      errors.push(rules.patternMessage || `${fieldName} a un format invalide`);
    }
    if (rules.email && !validators.isEmail(value)) {
      errors.push(`${fieldName} doit être une adresse email valide`);
    }
    if (rules.phone && !validators.isPhone(value)) {
      errors.push(`${fieldName} doit être un numéro de téléphone valide`);
    }
    if (rules.uuid && !validators.isUUID(value)) {
      errors.push(`${fieldName} doit être un UUID valide`);
    }
  }

  // Validations spécifiques aux nombres
  if (validators.isNumber(value)) {
    if (rules.min !== undefined && value < rules.min) {
      errors.push(`${fieldName} doit être supérieur ou égal à ${rules.min}`);
    }
    if (rules.max !== undefined && value > rules.max) {
      errors.push(`${fieldName} doit être inférieur ou égal à ${rules.max}`);
    }
  }

  // Validations spécifiques aux tableaux
  if (validators.isArray(value)) {
    if (rules.minLength !== undefined && value.length < rules.minLength) {
      errors.push(`${fieldName} doit contenir au moins ${rules.minLength} élément(s)`);
    }
  }

  // Validation enum
  if (rules.enum && !validators.inEnum(value, rules.enum)) {
    errors.push(`${fieldName} doit être l'une des valeurs suivantes: ${rules.enum.join(', ')}`);
  }

  // Validation personnalisée
  if (rules.custom && typeof rules.custom === 'function') {
    const customError = rules.custom(value);
    if (customError) {
      errors.push(customError);
    }
  }

  return { value, errors };
}

/**
 * Valide un objet complet selon un schéma
 */
function validateObject(data, schema) {
  const errors = [];
  const sanitizedData = {};

  for (const [fieldName, rules] of Object.entries(schema)) {
    const result = validateField(data[fieldName], rules, fieldName);
    if (result.errors.length > 0) {
      errors.push(...result.errors);
    }
    if (result.value !== undefined) {
      sanitizedData[fieldName] = result.value;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    data: sanitizedData
  };
}

/**
 * Middleware de validation
 * @param {string} schemaName - Nom du schéma à utiliser
 * @param {string} source - Source des données ('body', 'params', 'query')
 */
function validate(schemaName, source = 'body') {
  const schema = schemas[schemaName];

  if (!schema) {
    throw new Error(`Schéma de validation inconnu: ${schemaName}`);
  }

  return (req, res, next) => {
    const data = req[source];
    const result = validateObject(data, schema);

    if (!result.valid) {
      return res.status(400).json({
        success: false,
        error: 'Données invalides',
        details: result.errors,
        code: 'VALIDATION_ERROR'
      });
    }

    // Remplacer les données par les données sanitisées
    if (source === 'body') {
      req.body = { ...req.body, ...result.data };
    } else if (source === 'params') {
      req.validatedParams = result.data;
    } else if (source === 'query') {
      req.validatedQuery = result.data;
    }

    next();
  };
}

/**
 * Middleware de validation des paramètres d'URL
 */
function validateParams(rules) {
  return (req, res, next) => {
    const result = validateObject(req.params, rules);

    if (!result.valid) {
      return res.status(400).json({
        success: false,
        error: 'Paramètres invalides',
        details: result.errors,
        code: 'INVALID_PARAMS'
      });
    }

    req.validatedParams = result.data;
    next();
  };
}

/**
 * Middleware de validation des query params
 */
function validateQuery(rules) {
  return (req, res, next) => {
    const result = validateObject(req.query, rules);

    if (!result.valid) {
      return res.status(400).json({
        success: false,
        error: 'Paramètres de requête invalides',
        details: result.errors,
        code: 'INVALID_QUERY'
      });
    }

    req.validatedQuery = result.data;
    next();
  };
}

module.exports = {
  validate,
  validateParams,
  validateQuery,
  validateObject,
  validateField,
  validators,
  sanitizers,
  schemas
};
