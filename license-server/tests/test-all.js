/**
 * Test complet du License Server
 * Exécuter avec: node tests/test-all.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:4000';
let authToken = null;
let testResults = [];
let createdLicenseId = null;
let createdRestaurantId = null;

// Couleurs pour le terminal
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

function logTest(name, passed, details = '') {
  const status = passed ? `${colors.green}✓ PASS${colors.reset}` : `${colors.red}✗ FAIL${colors.reset}`;
  console.log(`  ${status} ${name}${details ? ` - ${details}` : ''}`);
  testResults.push({ name, passed, details });
}

// Helper pour les requêtes HTTP
function request(method, endpoint, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, BASE_URL);

    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      },
      timeout: 10000
    };

    if (authToken) {
      options.headers['Authorization'] = `Bearer ${authToken}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

// ==================== TESTS ====================

async function testHealthCheck() {
  log('\n📡 Test Health Check', 'cyan');
  try {
    const res = await request('GET', '/health');
    logTest('GET /health', res.status === 200 && res.data.status === 'ok');
    return true;
  } catch (error) {
    logTest('GET /health', false, error.message);
    return false;
  }
}

async function testAdminLogin() {
  log('\n🔐 Test Admin Authentication', 'cyan');

  // Test login avec mauvais credentials
  try {
    const badRes = await request('POST', '/api/admin/login', {
      username: 'admin',
      password: 'wrongpassword'
    });
    logTest('Login avec mauvais mot de passe rejeté', badRes.status === 401);
  } catch (error) {
    logTest('Login avec mauvais mot de passe rejeté', false, error.message);
  }

  // Test login correct
  try {
    const res = await request('POST', '/api/admin/login', {
      username: 'admin',
      password: 'admin123'
    });

    if (res.status === 200 && res.data.token) {
      authToken = res.data.token;
      logTest('Login admin réussi', true);
      return true;
    } else {
      logTest('Login admin réussi', false, `Status: ${res.status}`);
      return false;
    }
  } catch (error) {
    logTest('Login admin réussi', false, error.message);
    return false;
  }
}

async function testAdminVerify() {
  try {
    const res = await request('GET', '/api/admin/verify');
    logTest('Vérification token admin', res.status === 200 && res.data.admin);
    return res.status === 200;
  } catch (error) {
    logTest('Vérification token admin', false, error.message);
    return false;
  }
}

async function testRestaurantManagement() {
  log('\n🏪 Test Gestion des Restaurants', 'cyan');

  // Créer un restaurant
  try {
    const res = await request('POST', '/api/restaurants', {
      name: 'Restaurant Test',
      ownerName: 'Jean Test',
      address: '123 Rue Test',
      phone: '0123456789',
      email: 'test@restaurant.com'
    });

    if (res.status === 201 && res.data.id) {
      createdRestaurantId = res.data.id;
      logTest('Création restaurant', true);
    } else {
      logTest('Création restaurant', false, JSON.stringify(res.data));
    }
  } catch (error) {
    logTest('Création restaurant', false, error.message);
  }

  // Lister les restaurants
  try {
    const res = await request('GET', '/api/restaurants');
    logTest('Liste des restaurants', res.status === 200 && Array.isArray(res.data));
  } catch (error) {
    logTest('Liste des restaurants', false, error.message);
  }

  // Obtenir un restaurant spécifique
  if (createdRestaurantId) {
    try {
      const res = await request('GET', `/api/restaurants/${createdRestaurantId}`);
      logTest('Obtenir restaurant par ID', res.status === 200 && res.data.name === 'Restaurant Test');
    } catch (error) {
      logTest('Obtenir restaurant par ID', false, error.message);
    }
  }
}

async function testLicenseManagement() {
  log('\n🔑 Test Gestion des Licences', 'cyan');

  // Créer une licence
  if (createdRestaurantId) {
    try {
      const res = await request('POST', '/api/licenses', {
        restaurantId: createdRestaurantId,
        plan: 'pro',
        durationMonths: 12,
        maxUsers: 10,
        maxTables: 20
      });

      if (res.status === 201 && res.data.licenseKey) {
        createdLicenseId = res.data.id;
        logTest('Création licence', true, `Key: ${res.data.licenseKey}`);

        // Sauvegarder la clé pour les tests suivants
        global.testLicenseKey = res.data.licenseKey;
      } else {
        logTest('Création licence', false, JSON.stringify(res.data));
      }
    } catch (error) {
      logTest('Création licence', false, error.message);
    }
  } else {
    logTest('Création licence', false, 'Pas de restaurant créé');
  }

  // Lister les licences
  try {
    const res = await request('GET', '/api/licenses');
    logTest('Liste des licences', res.status === 200 && Array.isArray(res.data));
  } catch (error) {
    logTest('Liste des licences', false, error.message);
  }

  // Valider une licence (simulation app desktop)
  if (global.testLicenseKey) {
    try {
      // Reset auth token pour simuler l'app desktop (pas de token admin)
      const savedToken = authToken;
      authToken = null;

      const res = await request('POST', '/api/licenses/validate', {
        licenseKey: global.testLicenseKey,
        hardwareId: 'TEST-HARDWARE-ID-12345',
        deviceInfo: {
          platform: 'darwin',
          hostname: 'test-machine',
          arch: 'x64',
          appVersion: '1.0.0'
        }
      });

      authToken = savedToken;
      logTest('Validation licence', res.status === 200 && res.data.valid === true);
    } catch (error) {
      logTest('Validation licence', false, error.message);
    }
  }

  // Test validation licence invalide
  try {
    const savedToken = authToken;
    authToken = null;

    const res = await request('POST', '/api/licenses/validate', {
      licenseKey: 'XXXX-XXXX-XXXX-XXXX',
      hardwareId: 'TEST-HARDWARE-ID',
      deviceInfo: {}
    });

    authToken = savedToken;
    logTest('Rejet licence invalide', res.data.valid === false);
  } catch (error) {
    logTest('Rejet licence invalide', false, error.message);
  }
}

async function testUpdateManagement() {
  log('\n📦 Test Gestion des Mises à Jour', 'cyan');

  // Créer une version
  try {
    const res = await request('POST', '/api/updates/versions', {
      version: '1.0.0-test',
      platform: 'all',
      releaseNotes: 'Version de test',
      downloadUrl: 'https://example.com/download/test.dmg',
      isMandatory: false
    });

    logTest('Création version', res.status === 201);
  } catch (error) {
    logTest('Création version', false, error.message);
  }

  // Lister les versions
  try {
    const res = await request('GET', '/api/updates/versions');
    logTest('Liste des versions', res.status === 200 && Array.isArray(res.data));
  } catch (error) {
    logTest('Liste des versions', false, error.message);
  }

  // Vérifier les mises à jour (simulation app desktop)
  try {
    const savedToken = authToken;
    authToken = null;

    const res = await request('GET', '/api/updates/check?currentVersion=0.9.0&platform=mac');

    authToken = savedToken;
    logTest('Check updates (version inférieure)', res.status === 200);
  } catch (error) {
    logTest('Check updates', false, error.message);
  }

  // Obtenir les dernières versions
  try {
    const savedToken = authToken;
    authToken = null;

    const res = await request('GET', '/api/updates/latest');

    authToken = savedToken;
    logTest('GET /api/updates/latest', res.status === 200);
  } catch (error) {
    logTest('GET /api/updates/latest', false, error.message);
  }
}

async function testStatsEndpoints() {
  log('\n📊 Test Statistiques', 'cyan');

  try {
    const res = await request('GET', '/api/stats/global');
    logTest('Stats global', res.status === 200);
  } catch (error) {
    logTest('Stats global', false, error.message);
  }

  try {
    const res = await request('GET', '/api/stats/dashboard');
    logTest('Stats dashboard', res.status === 200);
  } catch (error) {
    logTest('Stats dashboard', false, error.message);
  }
}

async function testPublicPages() {
  log('\n🌐 Test Pages Publiques', 'cyan');

  // Page de téléchargement
  try {
    const res = await request('GET', '/download');
    logTest('Page /download', res.status === 200);
  } catch (error) {
    logTest('Page /download', false, error.message);
  }

  // Admin dashboard
  try {
    const res = await request('GET', '/admin/');
    logTest('Page /admin', res.status === 200);
  } catch (error) {
    logTest('Page /admin', false, error.message);
  }
}

async function testSecurityChecks() {
  log('\n🔒 Test Sécurité', 'cyan');

  // Accès sans token à route protégée
  try {
    const savedToken = authToken;
    authToken = null;

    const res = await request('GET', '/api/restaurants');

    authToken = savedToken;
    logTest('Route protégée sans token rejetée', res.status === 401 || res.status === 403);
  } catch (error) {
    logTest('Route protégée sans token rejetée', true);
  }

  // Token invalide
  try {
    const savedToken = authToken;
    authToken = 'invalid-token-12345';

    const res = await request('GET', '/api/restaurants');

    authToken = savedToken;
    logTest('Token invalide rejeté', res.status === 401 || res.status === 403);
  } catch (error) {
    logTest('Token invalide rejeté', true);
  }
}

async function cleanup() {
  log('\n🧹 Nettoyage', 'cyan');

  // Supprimer la version de test
  try {
    const versions = await request('GET', '/api/updates/versions');
    if (versions.data && Array.isArray(versions.data)) {
      const testVersion = versions.data.find(v => v.version === '1.0.0-test');
      if (testVersion) {
        await request('DELETE', `/api/updates/versions/${testVersion.id}`);
        logTest('Suppression version test', true);
      }
    }
  } catch (error) {
    logTest('Suppression version test', false, error.message);
  }

  // Supprimer la licence de test
  if (createdLicenseId) {
    try {
      await request('DELETE', `/api/licenses/${createdLicenseId}`);
      logTest('Suppression licence test', true);
    } catch (error) {
      logTest('Suppression licence test', false, error.message);
    }
  }

  // Supprimer le restaurant de test
  if (createdRestaurantId) {
    try {
      await request('DELETE', `/api/restaurants/${createdRestaurantId}`);
      logTest('Suppression restaurant test', true);
    } catch (error) {
      logTest('Suppression restaurant test', false, error.message);
    }
  }
}

// ==================== MAIN ====================

async function runAllTests() {
  console.log('\n' + '='.repeat(60));
  log('🧪 TEST COMPLET DU LICENSE SERVER', 'blue');
  console.log('='.repeat(60));

  const serverRunning = await testHealthCheck();

  if (!serverRunning) {
    log('\n❌ Le serveur n\'est pas accessible sur ' + BASE_URL, 'red');
    log('   Démarrez le serveur avec: npm start', 'yellow');
    process.exit(1);
  }

  const loggedIn = await testAdminLogin();

  if (!loggedIn) {
    log('\n❌ Impossible de se connecter en admin', 'red');
    log('   Vérifiez le mot de passe par défaut dans .env', 'yellow');
    process.exit(1);
  }

  await testAdminVerify();
  await testRestaurantManagement();
  await testLicenseManagement();
  await testUpdateManagement();
  await testStatsEndpoints();
  await testPublicPages();
  await testSecurityChecks();
  await cleanup();

  // Résumé
  console.log('\n' + '='.repeat(60));
  log('📋 RÉSUMÉ DES TESTS', 'blue');
  console.log('='.repeat(60));

  const passed = testResults.filter(t => t.passed).length;
  const failed = testResults.filter(t => !t.passed).length;
  const total = testResults.length;

  console.log(`\n  Total: ${total} tests`);
  log(`  ✓ Réussis: ${passed}`, 'green');

  if (failed > 0) {
    log(`  ✗ Échoués: ${failed}`, 'red');
    console.log('\n  Tests échoués:');
    testResults.filter(t => !t.passed).forEach(t => {
      console.log(`    - ${t.name}${t.details ? `: ${t.details}` : ''}`);
    });
  }

  const percentage = Math.round((passed / total) * 100);
  console.log(`\n  Score: ${percentage}%`);

  if (percentage === 100) {
    log('\n✅ TOUS LES TESTS SONT PASSÉS!', 'green');
  } else if (percentage >= 80) {
    log('\n⚠️  La plupart des tests sont passés, mais il y a des problèmes à corriger.', 'yellow');
  } else {
    log('\n❌ Trop de tests ont échoué. Vérifiez la configuration.', 'red');
  }

  console.log('\n');
  process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch(error => {
  log(`\n❌ Erreur fatale: ${error.message}`, 'red');
  process.exit(1);
});
