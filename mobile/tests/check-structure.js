/**
 * Vérification de la structure de l'application Mobile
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

function dirExists(dirPath) {
  const fullPath = path.join(__dirname, '..', dirPath);
  return fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory();
}

function fileContains(filePath, searchString) {
  try {
    const content = fs.readFileSync(path.join(__dirname, '..', filePath), 'utf8');
    return content.includes(searchString);
  } catch (e) {
    return false;
  }
}

console.log('\n' + '='.repeat(60));
log('📱 VÉRIFICATION STRUCTURE APP MOBILE', 'blue');
console.log('='.repeat(60));

// === Fichiers principaux ===
log('\n📁 Fichiers principaux', 'cyan');
check('App.js existe', fileExists('App.js'));
check('package.json existe', fileExists('package.json'));
check('app.json existe', fileExists('app.json'));
check('babel.config.js existe', fileExists('babel.config.js'));

// === Structure src ===
log('\n📂 Structure src/', 'cyan');
check('Dossier src existe', dirExists('src'));
check('Dossier screens existe', dirExists('src/screens'));
check('Dossier components existe', dirExists('src/components'));
check('Dossier services existe', dirExists('src/services'));
check('Dossier context existe', dirExists('src/context'));
check('Dossier utils existe', dirExists('src/utils'));

// === Navigation ===
log('\n🧭 Navigation', 'cyan');
check('AppNavigator', fileExists('src/navigation/AppNavigator.js'));

// === Screens ===
log('\n📺 Screens', 'cyan');
check('LoginScreen', fileExists('src/screens/LoginScreen.js'));
check('Admin screens', dirExists('src/screens/Admin'));
check('Server screens', dirExists('src/screens/Server'));
check('Kitchen screens', dirExists('src/screens/Kitchen'));
check('Stock screens', dirExists('src/screens/Stock'));
check('AdminDashboardScreen', fileExists('src/screens/Admin/AdminDashboardScreen.js'));
check('MenuScreen', fileExists('src/screens/Server/MenuScreen.js'));
check('KitchenDashboardScreen', fileExists('src/screens/Kitchen/KitchenDashboardScreen.js'));

// === Components ===
log('\n🧩 Components', 'cyan');
check('MenuItem', fileExists('src/components/MenuItem.js'));
check('TableCard', fileExists('src/components/TableCard.js'));
check('OrderCard', fileExists('src/components/OrderCard.js'));
check('ConnectionIndicator', fileExists('src/components/ConnectionIndicator.js'));
check('UI Components', dirExists('src/components/ui'));
check('UI Header', fileExists('src/components/ui/Header.js'));
check('UI Button', fileExists('src/components/ui/Button.js'));

// === Services ===
log('\n⚙️  Services', 'cyan');
check('SocketService', fileExists('src/services/SocketService.js'));
check('DatabaseService (offline)', fileExists('src/services/DatabaseService.js'));
check('NotificationService', fileExists('src/services/NotificationService.js'));
check('PrintService', fileExists('src/services/PrintService.js'));
check('API Utils', fileExists('src/utils/api.js'));

// === Context (State Management) ===
log('\n🔄 Context (State Management)', 'cyan');
check('AppContext', fileExists('src/context/AppContext.js'));
check('OrdersContext', fileExists('src/context/OrdersContext.js'));
check('TablesContext', fileExists('src/context/TablesContext.js'));

// === Utils ===
log('\n🛠️  Utils', 'cyan');
check('syncUtils', fileExists('src/utils/syncUtils.js'));

// === Package.json ===
log('\n📦 Package.json', 'cyan');
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  check('Nom défini', !!pkg.name);
  check('Version définie', !!pkg.version);
  check('Dépendance expo', !!pkg.dependencies?.expo);
  check('Dépendance react-native', !!pkg.dependencies?.['react-native']);
  check('Dépendance socket.io-client', !!pkg.dependencies?.['socket.io-client']);
  check('Dépendance @react-navigation/native', !!pkg.dependencies?.['@react-navigation/native']);
  check('Dépendance expo-sqlite', !!pkg.dependencies?.['expo-sqlite']);
  check('Dépendance @react-native-async-storage', !!pkg.dependencies?.['@react-native-async-storage/async-storage']);
} catch (e) {
  check('Package.json valide', false, e.message);
}

// === Theme ===
log('\n🎨 Theme', 'cyan');
check('Theme colors', fileExists('src/theme/colors.js'));
check('Theme typography', fileExists('src/theme/typography.js'));
check('Theme spacing', fileExists('src/theme/spacing.js'));

// === App.js ===
log('\n📱 App.js - Configuration', 'cyan');
check('AppNavigator importé', fileContains('App.js', 'AppNavigator'));
check('Context Providers', fileContains('App.js', 'Provider'));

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
  log('\n✅ STRUCTURE MOBILE COMPLÈTE!', 'green');
} else if (percentage >= 80) {
  log('\n⚠️  Structure presque complète, quelques éléments manquent.', 'yellow');
} else {
  log('\n❌ Structure incomplète, vérifiez les éléments manquants.', 'red');
}

console.log('\n');
process.exit(failed > 0 ? 1 : 0);
