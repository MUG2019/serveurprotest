#!/usr/bin/env node
/**
 * Script de validation de la configuration de production
 * Vérifie que toutes les variables d'environnement sont correctement configurées
 *
 * Usage: node scripts/validate-production.js
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

const log = {
  error: (msg) => console.log(`${COLORS.red}✗ ${msg}${COLORS.reset}`),
  success: (msg) => console.log(`${COLORS.green}✓ ${msg}${COLORS.reset}`),
  warn: (msg) => console.log(`${COLORS.yellow}⚠ ${msg}${COLORS.reset}`),
  info: (msg) => console.log(`${COLORS.cyan}ℹ ${msg}${COLORS.reset}`),
  title: (msg) => console.log(`\n${COLORS.blue}═══ ${msg} ═══${COLORS.reset}\n`),
};

let errors = 0;
let warnings = 0;

/**
 * Vérifie si une variable d'environnement existe et respecte les critères
 */
function checkEnvVar(name, options = {}) {
  const { required = true, minLength = 0, notDefault = null, isUrl = false } = options;
  const value = process.env[name];

  if (!value) {
    if (required) {
      log.error(`${name} n'est pas défini`);
      errors++;
    } else {
      log.warn(`${name} n'est pas défini (optionnel)`);
      warnings++;
    }
    return false;
  }

  if (minLength > 0 && value.length < minLength) {
    log.error(`${name} doit avoir au moins ${minLength} caractères (actuel: ${value.length})`);
    errors++;
    return false;
  }

  if (notDefault && value === notDefault) {
    log.error(`${name} utilise la valeur par défaut non sécurisée: "${notDefault}"`);
    errors++;
    return false;
  }

  if (isUrl) {
    try {
      new URL(value);
    } catch {
      log.error(`${name} n'est pas une URL valide: "${value}"`);
      errors++;
      return false;
    }
  }

  log.success(`${name} est correctement configuré`);
  return true;
}

/**
 * Vérifie si un fichier existe
 */
function checkFileExists(filePath, description) {
  if (fs.existsSync(filePath)) {
    log.success(`${description} trouvé: ${filePath}`);
    return true;
  } else {
    log.error(`${description} manquant: ${filePath}`);
    errors++;
    return false;
  }
}

/**
 * Génère un secret aléatoire
 */
function generateSecret(length = 64) {
  return crypto.randomBytes(length).toString('hex');
}

// ============================================================
// VALIDATION PRINCIPALE
// ============================================================

console.log('\n🔍 Validation de la configuration de production\n');
console.log('=' .repeat(60));

// Charger les fichiers .env si présents
const envFiles = [
  path.join(__dirname, '../.env'),
  path.join(__dirname, '../server/.env'),
  path.join(__dirname, '../license-server/.env'),
];

envFiles.forEach(envFile => {
  if (fs.existsSync(envFile)) {
    require('dotenv').config({ path: envFile });
    log.info(`Fichier .env chargé: ${envFile}`);
  }
});

// ============================================================
// Vérifications des variables d'environnement
// ============================================================

log.title('Variables d\'environnement - Serveur Local');

checkEnvVar('NODE_ENV', { required: true, notDefault: 'development' });
checkEnvVar('JWT_SECRET', { required: true, minLength: 32 });
checkEnvVar('COOKIE_SECRET', { required: true, minLength: 32 });
checkEnvVar('ALLOWED_ORIGINS', { required: true });

log.title('Variables d\'environnement - License Server');

checkEnvVar('PORTAL_JWT_SECRET', { required: true, minLength: 32 });
checkEnvVar('RESTAURANT_JWT_SECRET', { required: true, minLength: 32 });
checkEnvVar('DEFAULT_ADMIN_PASSWORD', { required: true, minLength: 12, notDefault: 'admin123' });

log.title('Variables d\'environnement - Optionnelles');

checkEnvVar('REDIS_URL', { required: false, isUrl: true });
checkEnvVar('BACKUP_ENABLED', { required: false });
checkEnvVar('GITHUB_WEBHOOK_SECRET', { required: false, minLength: 20 });

// ============================================================
// Vérifications des fichiers
// ============================================================

log.title('Fichiers de configuration');

const rootDir = path.join(__dirname, '..');
checkFileExists(path.join(rootDir, 'docker-compose.prod.yml'), 'Docker Compose Production');
checkFileExists(path.join(rootDir, 'server/Dockerfile'), 'Dockerfile Server');
checkFileExists(path.join(rootDir, 'license-server/Dockerfile'), 'Dockerfile License Server');
checkFileExists(path.join(rootDir, 'web-admin/Dockerfile'), 'Dockerfile Web Admin');

// ============================================================
// Vérification Docker
// ============================================================

log.title('Vérification Docker');

const { execSync } = require('child_process');

try {
  execSync('docker --version', { stdio: 'pipe' });
  log.success('Docker est installé');
} catch {
  log.error('Docker n\'est pas installé ou accessible');
  errors++;
}

try {
  execSync('docker-compose --version', { stdio: 'pipe' });
  log.success('Docker Compose est installé');
} catch {
  try {
    execSync('docker compose version', { stdio: 'pipe' });
    log.success('Docker Compose (plugin) est installé');
  } catch {
    log.error('Docker Compose n\'est pas installé');
    errors++;
  }
}

// ============================================================
// Résumé
// ============================================================

log.title('Résumé');

console.log(`Erreurs: ${errors}`);
console.log(`Avertissements: ${warnings}`);

if (errors > 0) {
  console.log(`\n${COLORS.red}❌ La configuration n'est PAS prête pour la production${COLORS.reset}`);
  console.log('\nCorrections suggérées:');
  console.log('');
  console.log('1. Créez/modifiez vos fichiers .env avec des valeurs sécurisées');
  console.log('2. Utilisez ces secrets générés automatiquement:');
  console.log('');
  console.log(`   JWT_SECRET=${generateSecret()}`);
  console.log(`   COOKIE_SECRET=${generateSecret()}`);
  console.log(`   PORTAL_JWT_SECRET=${generateSecret()}`);
  console.log(`   RESTAURANT_JWT_SECRET=${generateSecret()}`);
  console.log('');
  process.exit(1);
} else {
  console.log(`\n${COLORS.green}✅ La configuration est prête pour la production!${COLORS.reset}\n`);
  process.exit(0);
}
