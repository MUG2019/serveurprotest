/**
 * Vérification de la structure du serveur restaurant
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

console.log('\n' + '='.repeat(60));
log('🍽️  VÉRIFICATION STRUCTURE SERVEUR RESTAURANT', 'blue');
console.log('='.repeat(60));

// === Fichiers principaux ===
log('\n📁 Fichiers principaux', 'cyan');
check('server.js existe', fileExists('server.js'));
check('package.json existe', fileExists('package.json'));
check('.env.example existe', fileExists('.env.example'));

// === Dossier src ===
log('\n📂 Structure src/', 'cyan');
check('Dossier src existe', dirExists('src'));
check('Dossier routes existe', dirExists('src/routes'));
check('Dossier services existe', dirExists('src/services'));
check('Dossier middleware existe', dirExists('src/middleware'));
check('Dossier config existe', dirExists('src/config'));

// === Routes ===
log('\n🛣️  Routes API', 'cyan');
const routes = ['auth', 'orders', 'menu', 'tables', 'zones', 'users', 'categories', 'stats'];
routes.forEach(route => {
  check(`Route ${route}`, fileExists(`src/routes/${route}.js`));
});

// === Services ===
log('\n⚙️  Services', 'cyan');
check('DatabaseService', fileExists('src/services/databaseService.js'));
check('SocketService', fileExists('src/services/socketService.js'));

// === Middleware ===
log('\n🔒 Middleware', 'cyan');
check('Auth middleware', fileExists('src/middleware/auth.js'));

// === Configuration ===
log('\n⚙️  Configuration', 'cyan');
check('Rate limiters', fileExists('src/config/rateLimiters.js'));
check('Swagger config', fileExists('src/config/swagger.js'));

// === Vérification du package.json ===
log('\n📦 Package.json', 'cyan');
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  check('Nom défini', !!pkg.name);
  check('Version définie', !!pkg.version);
  check('Script start existe', !!pkg.scripts?.start);
  check('Dépendance express', !!pkg.dependencies?.express);
  check('Dépendance socket.io', !!pkg.dependencies?.['socket.io']);
  check('Dépendance better-sqlite3', !!pkg.dependencies?.['better-sqlite3']);
  check('Dépendance bcryptjs', !!pkg.dependencies?.bcryptjs);
  check('Dépendance jsonwebtoken', !!pkg.dependencies?.jsonwebtoken);
} catch (e) {
  check('Package.json valide', false, e.message);
}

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
  log('\n✅ STRUCTURE SERVEUR COMPLÈTE!', 'green');
} else {
  log('\n⚠️  Des éléments sont manquants.', 'yellow');
}

console.log('\n');
process.exit(failed > 0 ? 1 : 0);
