#!/usr/bin/env node

/**
 * Script de Vérification Pré-Production
 * =====================================
 * Vérifie que toutes les conditions sont remplies pour un déploiement en production.
 *
 * Usage:
 *   node scripts/check-production-ready.js
 *
 * Codes de sortie:
 *   0 = Prêt pour la production
 *   1 = Erreurs critiques trouvées
 *   2 = Avertissements seulement
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Couleurs pour le terminal
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m',
  bold: '\x1b[1m'
};

const log = {
  error: (msg) => console.log(`${colors.red}✗ ERREUR:${colors.reset} ${msg}`),
  warn: (msg) => console.log(`${colors.yellow}⚠ ATTENTION:${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
  info: (msg) => console.log(`${colors.blue}ℹ${colors.reset} ${msg}`),
  header: (msg) => console.log(`\n${colors.bold}${msg}${colors.reset}\n${'='.repeat(50)}`)
};

let errors = [];
let warnings = [];

/**
 * Vérifie si un fichier existe
 */
const fileExists = (filePath) => {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
};

/**
 * Vérifie si un fichier contient un pattern
 */
const fileContains = (filePath, pattern) => {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return content.includes(pattern);
  } catch {
    return false;
  }
};

/**
 * Vérifie les fichiers .env
 */
const checkEnvFiles = () => {
  log.header('1. Vérification des fichiers .env');

  // Vérifier que .env n'est pas tracké
  const gitignorePath = path.join(process.cwd(), '.gitignore');
  if (fileExists(gitignorePath)) {
    if (!fileContains(gitignorePath, '.env')) {
      errors.push('.env n\'est pas dans .gitignore');
      log.error('.env n\'est pas dans .gitignore - Les secrets pourraient être exposés!');
    } else {
      log.success('.env est correctement ignoré par git');
    }
  }

  // Vérifier que les .env.example existent
  const envExamples = [
    'server/.env.example',
    'license-server/.env.example'
  ];

  for (const envExample of envExamples) {
    if (fileExists(path.join(process.cwd(), envExample))) {
      log.success(`${envExample} existe`);
    } else {
      warnings.push(`${envExample} manquant`);
      log.warn(`${envExample} manquant`);
    }
  }

  // Vérifier que les vrais .env ne contiennent pas de secrets par défaut
  const envFiles = [
    'server/.env',
    'license-server/.env'
  ];

  const dangerousPatterns = [
    'admin123',
    'password',
    'secret',
    'CHANGE_THIS',
    'your-secret',
    'dev-'
  ];

  for (const envFile of envFiles) {
    const fullPath = path.join(process.cwd(), envFile);
    if (fileExists(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf8');

      for (const pattern of dangerousPatterns) {
        if (content.toLowerCase().includes(pattern.toLowerCase())) {
          errors.push(`${envFile} contient un secret non sécurisé: "${pattern}"`);
          log.error(`${envFile} contient un secret non sécurisé: "${pattern}"`);
        }
      }
    }
  }
};

/**
 * Vérifie les Dockerfiles
 */
const checkDockerfiles = () => {
  log.header('2. Vérification des Dockerfiles');

  const dockerfiles = [
    'server/Dockerfile',
    'license-server/Dockerfile',
    'web-admin/Dockerfile'
  ];

  for (const dockerfile of dockerfiles) {
    const fullPath = path.join(process.cwd(), dockerfile);

    if (!fileExists(fullPath)) {
      errors.push(`${dockerfile} n'existe pas`);
      log.error(`${dockerfile} n'existe pas`);
      continue;
    }

    const content = fs.readFileSync(fullPath, 'utf8');

    // Vérifier l'utilisateur non-root
    if (content.includes('USER ') && !content.includes('USER root')) {
      log.success(`${dockerfile}: Utilisateur non-root configuré`);
    } else {
      errors.push(`${dockerfile}: Pas d'utilisateur non-root`);
      log.error(`${dockerfile}: Pas d'utilisateur non-root - Risque de sécurité!`);
    }

    // Vérifier le healthcheck
    if (content.includes('HEALTHCHECK')) {
      log.success(`${dockerfile}: Health check configuré`);
    } else {
      warnings.push(`${dockerfile}: Pas de health check`);
      log.warn(`${dockerfile}: Pas de health check`);
    }

    // Vérifier le multi-stage build
    if (content.includes('AS builder') || content.includes('AS production')) {
      log.success(`${dockerfile}: Multi-stage build configuré`);
    } else {
      warnings.push(`${dockerfile}: Pas de multi-stage build`);
      log.warn(`${dockerfile}: Pas de multi-stage build - Image plus grande`);
    }
  }
};

/**
 * Vérifie les dépendances
 */
const checkDependencies = () => {
  log.header('3. Vérification des dépendances');

  const packageJsonPaths = [
    'server/package.json',
    'license-server/package.json',
    'web-admin/package.json'
  ];

  const vulnerablePackages = [
    'xlsx', // Remplacé par exceljs
  ];

  const recommendedPackages = {
    'server/package.json': ['helmet', 'express-rate-limit'],
    'license-server/package.json': ['helmet', 'express-rate-limit']
  };

  for (const pkgPath of packageJsonPaths) {
    const fullPath = path.join(process.cwd(), pkgPath);

    if (!fileExists(fullPath)) {
      warnings.push(`${pkgPath} n'existe pas`);
      continue;
    }

    try {
      const pkg = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };

      // Vérifier les packages vulnérables
      for (const vulnPkg of vulnerablePackages) {
        if (deps[vulnPkg]) {
          errors.push(`${pkgPath}: Package vulnérable "${vulnPkg}" trouvé`);
          log.error(`${pkgPath}: Package vulnérable "${vulnPkg}" - Remplacez-le!`);
        }
      }

      // Vérifier les packages recommandés
      if (recommendedPackages[pkgPath]) {
        for (const recPkg of recommendedPackages[pkgPath]) {
          if (!deps[recPkg]) {
            warnings.push(`${pkgPath}: Package recommandé "${recPkg}" manquant`);
            log.warn(`${pkgPath}: Package recommandé "${recPkg}" manquant`);
          } else {
            log.success(`${pkgPath}: ${recPkg} installé`);
          }
        }
      }
    } catch (e) {
      errors.push(`${pkgPath}: Erreur de parsing JSON`);
      log.error(`${pkgPath}: Erreur de parsing JSON`);
    }
  }
};

/**
 * Vérifie la configuration Docker Compose
 */
const checkDockerCompose = () => {
  log.header('4. Vérification de Docker Compose');

  const composeFiles = [
    'docker-compose.yml',
    'docker-compose.prod.yml'
  ];

  for (const composeFile of composeFiles) {
    const fullPath = path.join(process.cwd(), composeFile);

    if (!fileExists(fullPath)) {
      if (composeFile === 'docker-compose.prod.yml') {
        warnings.push(`${composeFile} n'existe pas`);
        log.warn(`${composeFile} n'existe pas`);
      }
      continue;
    }

    const content = fs.readFileSync(fullPath, 'utf8');

    // Vérifier les secrets requis
    if (content.includes(':?')) {
      log.success(`${composeFile}: Secrets obligatoires configurés`);
    }

    // Vérifier les limites de ressources
    if (content.includes('resources:') && content.includes('limits:')) {
      log.success(`${composeFile}: Limites de ressources configurées`);
    } else {
      warnings.push(`${composeFile}: Pas de limites de ressources`);
      log.warn(`${composeFile}: Pas de limites de ressources`);
    }

    // Vérifier no-new-privileges
    if (content.includes('no-new-privileges')) {
      log.success(`${composeFile}: no-new-privileges activé`);
    } else {
      warnings.push(`${composeFile}: no-new-privileges non activé`);
      log.warn(`${composeFile}: no-new-privileges non activé`);
    }

    // Vérifier les ports exposés
    if (composeFile === 'docker-compose.prod.yml') {
      if (content.includes('ports:') && content.includes('3000:3000')) {
        warnings.push(`${composeFile}: Port 3000 exposé directement`);
        log.warn(`${composeFile}: Port 3000 exposé directement - Devrait être derrière Nginx`);
      }
    }
  }
};

/**
 * Vérifie la configuration HTTPS/SSL
 */
const checkSSL = () => {
  log.header('5. Vérification HTTPS/SSL');

  const nginxConf = path.join(process.cwd(), 'deploy/nginx/conf.d/default.conf');

  if (!fileExists(nginxConf)) {
    warnings.push('Configuration Nginx non trouvée');
    log.warn('Configuration Nginx non trouvée');
    return;
  }

  const content = fs.readFileSync(nginxConf, 'utf8');

  // Vérifier HSTS
  if (content.includes('Strict-Transport-Security')) {
    log.success('HSTS configuré');
  } else {
    errors.push('HSTS non configuré');
    log.error('HSTS non configuré - Sécurité HTTPS compromise!');
  }

  // Vérifier TLS
  if (content.includes('ssl_protocols TLSv1.2 TLSv1.3')) {
    log.success('TLS 1.2+ configuré');
  } else {
    warnings.push('TLS peut ne pas être configuré correctement');
    log.warn('TLS peut ne pas être configuré correctement');
  }

  // Vérifier CSP
  if (content.includes('Content-Security-Policy')) {
    log.success('Content-Security-Policy configuré');
  } else {
    warnings.push('CSP non configuré');
    log.warn('Content-Security-Policy non configuré');
  }
};

/**
 * Vérifie la présence de tests
 */
const checkTests = () => {
  log.header('6. Vérification des tests');

  const testDirs = [
    'server/tests',
    'server/__tests__',
    'server/src/__tests__',
    'license-server/tests'
  ];

  let hasTests = false;

  for (const testDir of testDirs) {
    if (fileExists(path.join(process.cwd(), testDir))) {
      hasTests = true;
      const files = fs.readdirSync(path.join(process.cwd(), testDir));
      const testFiles = files.filter(f => f.includes('.test.') || f.includes('.spec.'));
      log.success(`${testDir}: ${testFiles.length} fichier(s) de test trouvé(s)`);
    }
  }

  if (!hasTests) {
    warnings.push('Aucun dossier de tests trouvé');
    log.warn('Aucun dossier de tests trouvé - Couverture de tests recommandée');
  }
};

/**
 * Vérifie la documentation
 */
const checkDocumentation = () => {
  log.header('7. Vérification de la documentation');

  const docs = [
    'README.md',
    'DEPLOYMENT.md',
  ];

  for (const doc of docs) {
    if (fileExists(path.join(process.cwd(), doc))) {
      log.success(`${doc} existe`);
    } else {
      warnings.push(`${doc} manquant`);
      log.warn(`${doc} manquant`);
    }
  }
};

/**
 * Résumé final
 */
const printSummary = () => {
  log.header('RÉSUMÉ');

  console.log(`\n${colors.red}Erreurs critiques: ${errors.length}${colors.reset}`);
  console.log(`${colors.yellow}Avertissements: ${warnings.length}${colors.reset}`);

  if (errors.length > 0) {
    console.log(`\n${colors.red}${colors.bold}❌ NON PRÊT POUR LA PRODUCTION${colors.reset}`);
    console.log('\nErreurs à corriger:');
    errors.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
    return 1;
  }

  if (warnings.length > 0) {
    console.log(`\n${colors.yellow}${colors.bold}⚠ PRÊT AVEC RÉSERVES${colors.reset}`);
    console.log('\nPoints à améliorer:');
    warnings.forEach((w, i) => console.log(`  ${i + 1}. ${w}`));
    return 2;
  }

  console.log(`\n${colors.green}${colors.bold}✅ PRÊT POUR LA PRODUCTION${colors.reset}`);
  return 0;
};

// ============================================
// EXÉCUTION
// ============================================

console.log(`
${colors.bold}╔══════════════════════════════════════════════════╗
║     VÉRIFICATION DE PRÉPARATION À LA PRODUCTION   ║
╚══════════════════════════════════════════════════╝${colors.reset}
`);

console.log(`Dossier de travail: ${process.cwd()}\n`);

// Exécuter toutes les vérifications
checkEnvFiles();
checkDockerfiles();
checkDependencies();
checkDockerCompose();
checkSSL();
checkTests();
checkDocumentation();

// Afficher le résumé et sortir avec le bon code
const exitCode = printSummary();

console.log(`
${colors.blue}Pour plus d'informations sur la sécurisation:${colors.reset}
  - Consultez DEPLOYMENT.md
  - Exécutez: npm audit
  - Vérifiez les secrets avec: node scripts/generate-secrets.js
`);

process.exit(exitCode);
