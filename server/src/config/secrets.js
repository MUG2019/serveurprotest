/**
 * Configuration centralisée des secrets
 * - En PRODUCTION: tous les secrets sont OBLIGATOIRES
 * - En DÉVELOPPEMENT: fallbacks automatiques pour faciliter le dev local
 */

const crypto = require('crypto');

const isProduction = process.env.NODE_ENV === 'production';

// Générer un secret aléatoire pour le développement
const generateDevSecret = (name) => {
  const secret = crypto.randomBytes(32).toString('hex');
  console.warn(`⚠️  DEV MODE: ${name} généré automatiquement (ne pas utiliser en production)`);
  return secret;
};

/**
 * Valide qu'un secret est correctement configuré
 */
const validateSecret = (name, value, minLength = 32) => {
  if (!value) {
    return { valid: false, error: `${name} n'est pas défini` };
  }

  if (value.length < minLength) {
    return { valid: false, error: `${name} doit avoir au moins ${minLength} caractères (actuel: ${value.length})` };
  }

  // Vérifier que ce n'est pas une valeur par défaut connue
  const forbiddenValues = [
    'CHANGE_THIS',
    'your-secret',
    'secret',
    'password',
    'dev-secret',
    'test-secret'
  ];

  for (const forbidden of forbiddenValues) {
    if (value.toLowerCase().includes(forbidden.toLowerCase())) {
      return { valid: false, error: `${name} contient une valeur par défaut non sécurisée` };
    }
  }

  return { valid: true };
};

/**
 * Récupère un secret avec validation
 * En production: erreur si non configuré
 * En développement: génère un fallback avec avertissement
 */
const getSecret = (name, envVar, options = {}) => {
  const { minLength = 32, required = true } = options;
  const value = process.env[envVar];

  if (isProduction) {
    const validation = validateSecret(name, value, minLength);
    if (!validation.valid) {
      console.error(`\n❌ ERREUR CRITIQUE DE SÉCURITÉ: ${validation.error}`);
      console.error(`   Variable d'environnement: ${envVar}`);
      console.error(`   Générez un secret avec: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"\n`);

      if (required) {
        process.exit(1);
      }
      return null;
    }
    return value;
  }

  // Mode développement
  if (value) {
    return value;
  }

  if (required) {
    return generateDevSecret(name);
  }

  return null;
};

/**
 * Configuration des secrets
 */
const secrets = {
  // JWT pour l'authentification des utilisateurs
  get jwtSecret() {
    return getSecret('JWT_SECRET', 'JWT_SECRET', { minLength: 32 });
  },

  // Secret pour les cookies signés
  get cookieSecret() {
    return getSecret('COOKIE_SECRET', 'COOKIE_SECRET', { minLength: 32 });
  },

  // JWT pour le refresh token
  get refreshSecret() {
    return process.env.REFRESH_SECRET || this.jwtSecret + '_refresh';
  },

  // Durée de validité des tokens
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // Configuration Redis (optionnel en dev)
  redis: {
    get url() {
      return process.env.REDIS_URL || null;
    },
    get host() {
      return process.env.REDIS_HOST || 'localhost';
    },
    get port() {
      return parseInt(process.env.REDIS_PORT) || 6379;
    },
    get password() {
      return process.env.REDIS_PASSWORD || null;
    }
  }
};

/**
 * Valide toute la configuration au démarrage
 */
const validateAllSecrets = () => {
  const errors = [];
  const warnings = [];

  console.log('\n🔐 Vérification de la configuration de sécurité...\n');

  // Vérifier JWT_SECRET
  const jwtValidation = validateSecret('JWT_SECRET', process.env.JWT_SECRET);
  if (!jwtValidation.valid) {
    if (isProduction) {
      errors.push(jwtValidation.error);
    } else {
      warnings.push(`JWT_SECRET: ${jwtValidation.error} (fallback dev utilisé)`);
    }
  }

  // Vérifier COOKIE_SECRET
  const cookieValidation = validateSecret('COOKIE_SECRET', process.env.COOKIE_SECRET);
  if (!cookieValidation.valid) {
    if (isProduction) {
      errors.push(cookieValidation.error);
    } else {
      warnings.push(`COOKIE_SECRET: ${cookieValidation.error} (fallback dev utilisé)`);
    }
  }

  // Vérifier ALLOWED_ORIGINS en production
  if (isProduction && !process.env.ALLOWED_ORIGINS) {
    warnings.push('ALLOWED_ORIGINS non configuré - CORS restrictif activé');
  }

  // Vérifier LICENSE_SERVER_URL
  if (process.env.LICENSE_SERVER_URL?.startsWith('http://') && isProduction) {
    warnings.push('LICENSE_SERVER_URL utilise HTTP - HTTPS recommandé en production');
  }

  // Afficher les résultats
  if (warnings.length > 0) {
    console.log('⚠️  Avertissements:');
    warnings.forEach(w => console.log(`   - ${w}`));
    console.log('');
  }

  if (errors.length > 0) {
    console.error('❌ Erreurs critiques:');
    errors.forEach(e => console.error(`   - ${e}`));
    console.error('');
    console.error('Le serveur ne peut pas démarrer en production avec ces erreurs.');
    console.error('Corrigez la configuration et redémarrez.\n');
    process.exit(1);
  }

  console.log(`✅ Configuration de sécurité validée (${isProduction ? 'PRODUCTION' : 'DÉVELOPPEMENT'})\n`);

  return { errors, warnings };
};

module.exports = {
  secrets,
  validateSecret,
  validateAllSecrets,
  isProduction,
  generateDevSecret
};
