/**
 * Vérification de la structure de l'application Desktop
 */

const fs = require('fs');
const path = require('path');

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

let passed = 0;
let failed = 0;

function check(name, condition, details = '') {
  if (condition) {
    console.log(`  ${colors.green}✓${colors.reset} ${name}`);
    passed++;
  } else {
    console.log(`  ${colors.red}✗${colors.reset} ${name}${details ? ` - ${details}` : ''}`);
    failed++;
  }
}

function fileExists(filePath) {
  return fs.existsSync(path.join(__dirname, '..', filePath));
}

function fileContains(filePath, searchString) {
  try {
    const content = fs.readFileSync(path.join(__dirname, '..', filePath), 'utf8');
    return content.includes(searchString);
  } catch (e) {
    return false;
  }
}

function checkPackageJson() {
  const pkgPath = path.join(__dirname, '..', 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return pkg;
}

console.log('\n' + '='.repeat(60));
log('🖥️  VÉRIFICATION STRUCTURE DESKTOP APP', 'blue');
console.log('='.repeat(60));

// === Fichiers principaux ===
log('\n📁 Fichiers principaux', 'cyan');
check('main.js existe', fileExists('main.js'));
check('preload.js existe', fileExists('preload.js'));
check('package.json existe', fileExists('package.json'));

// === Services ===
log('\n⚙️  Services', 'cyan');
check('services/licenseService.js existe', fileExists('services/licenseService.js'));
check('services/autoUpdater.js existe', fileExists('services/autoUpdater.js'));

// === Renderer ===
log('\n🎨 Renderer', 'cyan');
check('renderer/index.html existe', fileExists('renderer/index.html'));
check('renderer/renderer.js existe', fileExists('renderer/renderer.js'));
check('renderer/styles.css existe', fileExists('renderer/styles.css'));

// === Assets ===
log('\n🖼️  Assets', 'cyan');
check('Dossier assets existe', fileExists('assets'));

// === Vérification du package.json ===
log('\n📦 Package.json', 'cyan');
try {
  const pkg = checkPackageJson();
  check('Nom défini', !!pkg.name);
  check('Version définie', !!pkg.version);
  check('Point d\'entrée main.js', pkg.main === 'main.js');
  check('Script start existe', !!pkg.scripts?.start);
  check('Script build existe', !!pkg.scripts?.build);
  check('Dépendance electron', !!pkg.devDependencies?.electron || !!pkg.dependencies?.electron);
  check('Dépendance electron-builder', !!pkg.devDependencies?.['electron-builder']);
  check('Dépendance better-sqlite3', !!pkg.dependencies?.['better-sqlite3']);
  check('Configuration build', !!pkg.build);
} catch (e) {
  check('Package.json valide', false, e.message);
}

// === Vérification du main.js ===
log('\n🔧 Main.js - Fonctionnalités', 'cyan');
check('Import autoUpdater', fileContains('main.js', "require('./services/autoUpdater')"));
check('Import licenseService', fileContains('main.js', "require('./services/licenseService')"));
check('Handler validate-license', fileContains('main.js', "'validate-license'"));
check('Handler check-for-updates', fileContains('main.js', "'check-for-updates'"));
check('Handler download-update', fileContains('main.js', "'download-update'"));
check('Handler install-update', fileContains('main.js', "'install-update'"));
check('Création BrowserWindow', fileContains('main.js', 'new BrowserWindow'));
check('Création Tray', fileContains('main.js', 'new Tray'));

// === Vérification du preload.js ===
log('\n🔌 Preload.js - APIs exposées', 'cyan');
check('contextBridge utilisé', fileContains('preload.js', 'contextBridge'));
check('API validateLicense', fileContains('preload.js', 'validateLicense'));
check('API checkForUpdates', fileContains('preload.js', 'checkForUpdates'));
check('API downloadUpdate', fileContains('preload.js', 'downloadUpdate'));
check('API installUpdate', fileContains('preload.js', 'installUpdate'));
check('Event onUpdateAvailable', fileContains('preload.js', 'onUpdateAvailable'));
check('Event onUpdateDownloadProgress', fileContains('preload.js', 'onUpdateDownloadProgress'));

// === Vérification du renderer ===
log('\n🖼️  Renderer - UI Components', 'cyan');
check('Écran de licence', fileContains('renderer/index.html', 'licenseScreen'));
check('Application principale', fileContains('renderer/index.html', 'mainApp'));
check('Modal de mise à jour', fileContains('renderer/index.html', 'updateModal'));
check('Barre de progression', fileContains('renderer/index.html', 'progressBar'));
check('Formulaire de licence', fileContains('renderer/index.html', 'licenseForm'));

// === Vérification du licenseService ===
log('\n🔑 LicenseService - Fonctionnalités', 'cyan');
check('Génération hardware ID', fileContains('services/licenseService.js', 'generateHardwareId'));
check('Validation en ligne', fileContains('services/licenseService.js', 'validateLicenseOnline'));
check('Cache chiffré', fileContains('services/licenseService.js', 'encryptLicenseData'));
check('Période de grâce', fileContains('services/licenseService.js', 'GRACE_PERIOD'));
check('Check updates', fileContains('services/licenseService.js', 'checkForUpdates'));

// === Vérification de l'autoUpdater ===
log('\n📥 AutoUpdater - Fonctionnalités', 'cyan');
check('Téléchargement avec progression', fileContains('services/autoUpdater.js', 'downloadProgress'));
check('Installation Windows', fileContains('services/autoUpdater.js', 'installWindows'));
check('Installation Mac', fileContains('services/autoUpdater.js', 'installMac'));
check('Installation Linux', fileContains('services/autoUpdater.js', 'installLinux'));
check('Prompt mise à jour', fileContains('services/autoUpdater.js', 'promptForUpdate'));

// === Résumé ===
console.log('\n' + '='.repeat(60));
log('📋 RÉSUMÉ', 'blue');
console.log('='.repeat(60));

const total = passed + failed;
const percentage = Math.round((passed / total) * 100);

console.log(`\n  Total: ${total} vérifications`);
log(`  ✓ Réussies: ${passed}`, 'green');

if (failed > 0) {
  log(`  ✗ Échouées: ${failed}`, 'red');
}

console.log(`\n  Score: ${percentage}%`);

if (percentage === 100) {
  log('\n✅ STRUCTURE DESKTOP COMPLÈTE!', 'green');
} else {
  log('\n⚠️  Des éléments sont manquants.', 'yellow');
}

console.log('\n');
process.exit(failed > 0 ? 1 : 0);
