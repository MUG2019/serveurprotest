/**
 * Test des nouveaux endpoints de profil
 */

const http = require('http');

const SERVER_URL = 'http://localhost:3000';
let authToken = null;

// Helper pour les requêtes HTTP
function request(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, SERVER_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (authToken) {
      options.headers['Authorization'] = `Bearer ${authToken}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Test des endpoints de profil\n');
  let passed = 0;
  let failed = 0;

  // Test 1: Login pour obtenir un token
  console.log('1. Test login...');
  try {
    const loginRes = await request('POST', '/api/auth/login', {
      username: 'admin',
      password: 'admin123',
    });

    if (loginRes.status === 200 && loginRes.data.success) {
      authToken = loginRes.data.data.token;
      console.log('   ✅ Login reussi');
      passed++;
    } else {
      console.log('   ❌ Login echoue:', loginRes.data);
      failed++;
      return;
    }
  } catch (e) {
    console.log('   ❌ Erreur de connexion au serveur:', e.message);
    console.log('   ℹ️  Assurez-vous que le serveur est demarre sur le port 3000');
    return;
  }

  // Test 2: GET /api/auth/me
  console.log('2. Test GET /api/auth/me...');
  try {
    const meRes = await request('GET', '/api/auth/me');
    if (meRes.status === 200 && meRes.data.success) {
      console.log('   ✅ Profil recupere:', meRes.data.data.username);
      passed++;
    } else {
      console.log('   ❌ Echec:', meRes.data);
      failed++;
    }
  } catch (e) {
    console.log('   ❌ Erreur:', e.message);
    failed++;
  }

  // Test 3: PATCH /api/auth/profile - Modifier le nom
  console.log('3. Test PATCH /api/auth/profile...');
  try {
    const updateRes = await request('PATCH', '/api/auth/profile', {
      full_name: 'Admin Test',
      email: 'admin@test.com',
    });
    if (updateRes.status === 200 && updateRes.data.success) {
      console.log('   ✅ Profil mis a jour:', updateRes.data.data.full_name);
      passed++;
    } else {
      console.log('   ❌ Echec:', updateRes.data);
      failed++;
    }
  } catch (e) {
    console.log('   ❌ Erreur:', e.message);
    failed++;
  }

  // Test 4: PATCH /api/auth/profile - Validation email
  console.log('4. Test validation email invalide...');
  try {
    const badEmailRes = await request('PATCH', '/api/auth/profile', {
      email: 'invalid-email',
    });
    if (badEmailRes.status === 400) {
      console.log('   ✅ Email invalide rejete correctement');
      passed++;
    } else {
      console.log('   ❌ Email invalide accepte:', badEmailRes.data);
      failed++;
    }
  } catch (e) {
    console.log('   ❌ Erreur:', e.message);
    failed++;
  }

  // Test 5: POST /api/auth/change-password - Mauvais ancien mot de passe
  console.log('5. Test changement mot de passe - mauvais ancien...');
  try {
    const badPwdRes = await request('POST', '/api/auth/change-password', {
      currentPassword: 'wrongpassword',
      newPassword: 'newpassword123',
    });
    if (badPwdRes.status === 401) {
      console.log('   ✅ Mauvais mot de passe rejete correctement');
      passed++;
    } else {
      console.log('   ❌ Reponse inattendue:', badPwdRes.data);
      failed++;
    }
  } catch (e) {
    console.log('   ❌ Erreur:', e.message);
    failed++;
  }

  // Test 6: POST /api/auth/change-password - Mot de passe trop court
  console.log('6. Test mot de passe trop court...');
  try {
    const shortPwdRes = await request('POST', '/api/auth/change-password', {
      currentPassword: 'admin123',
      newPassword: '123',
    });
    if (shortPwdRes.status === 400) {
      console.log('   ✅ Mot de passe court rejete correctement');
      passed++;
    } else {
      console.log('   ❌ Reponse inattendue:', shortPwdRes.data);
      failed++;
    }
  } catch (e) {
    console.log('   ❌ Erreur:', e.message);
    failed++;
  }

  // Test 7: Sans token - doit echouer
  console.log('7. Test sans authentification...');
  authToken = null;
  try {
    const noAuthRes = await request('GET', '/api/auth/me');
    if (noAuthRes.status === 401) {
      console.log('   ✅ Acces refuse sans token');
      passed++;
    } else {
      console.log('   ❌ Acces autorise sans token:', noAuthRes.data);
      failed++;
    }
  } catch (e) {
    console.log('   ❌ Erreur:', e.message);
    failed++;
  }

  // Resume
  console.log('\n📊 Resultats:');
  console.log(`   ✅ Passes: ${passed}`);
  console.log(`   ❌ Echoues: ${failed}`);
  console.log(`   📈 Score: ${Math.round(passed / (passed + failed) * 100)}%`);
}

runTests().catch(console.error);
