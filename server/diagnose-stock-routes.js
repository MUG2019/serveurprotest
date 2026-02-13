/**
 * Diagnostic des routes de stock - Identification des tables manquantes
 */

const http = require('http');

const BASE_URL = 'http://localhost:3000';

function request(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (token) options.headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

async function diagnose() {
  console.log('='.repeat(70));
  console.log('DIAGNOSTIC DES ROUTES DE STOCK');
  console.log('='.repeat(70));

  // Login
  const loginRes = await request('POST', '/api/auth/login', { username: 'stock', password: 'stock123' });
  if (!loginRes.data.success) {
    console.log('❌ Erreur de connexion');
    return;
  }
  const token = loginRes.data.data.token;
  console.log('✅ Connecté en tant que gestionnaire de stock\n');

  const results = { working: [], failing: [] };

  // Liste de toutes les routes GET à tester
  const getRoutes = [
    { path: '/api/stock/ingredients', name: 'Liste ingrédients' },
    { path: '/api/stock/categories', name: 'Catégories ingrédients' },
    { path: '/api/stock/suppliers', name: 'Fournisseurs' },
    { path: '/api/stock/movements', name: 'Mouvements stock' },
    { path: '/api/stock/purchases', name: 'Achats' },
    { path: '/api/stock/outputs', name: 'Sorties' },
    { path: '/api/stock/waste', name: 'Pertes' },
    { path: '/api/stock/waste-reasons', name: 'Raisons de perte' },
    { path: '/api/stock/cash', name: 'Caisse stock' },
    { path: '/api/stock/cash/movements', name: 'Mouvements caisse' },
    { path: '/api/stock/inventory-sessions', name: 'Sessions inventaire' },
    { path: '/api/stock/batches/expiring', name: 'Lots expirants' },
    { path: '/api/stock/batches/expired', name: 'Lots expirés' },
    { path: '/api/stock/alerts', name: 'Alertes stock' },
    { path: '/api/stock/low-stock', name: 'Stock faible' },
    { path: '/api/stock/recipes', name: 'Recettes' },
    { path: '/api/stock/quality-checks', name: 'Contrôles qualité' },
    { path: '/api/stock/purchase-orders', name: 'Bons de commande' },
    { path: '/api/stock/purchase-approvals', name: 'Approbations achat' },
    { path: '/api/stock/packaging-units', name: 'Unités emballage' },
    { path: '/api/stock/unit-conversions', name: 'Conversions unités' },
    { path: '/api/stock/locations', name: 'Emplacements' },
    { path: '/api/stock/transfers', name: 'Transferts' },
    { path: '/api/stock/supplier-returns', name: 'Retours fournisseurs' },
    { path: '/api/stock/notifications', name: 'Notifications' },
    { path: '/api/stock/budgets', name: 'Budgets' },
    { path: '/api/stock/kpis', name: 'KPIs' },
    { path: '/api/stock/valuation', name: 'Valorisation' },
    { path: '/api/stock/food-cost', name: 'Food cost' },
    { path: '/api/stock/analytics/abc', name: 'Analyse ABC' },
    { path: '/api/stock/analytics/turnover', name: 'Rotation stock' },
    { path: '/api/stock/analytics/dashboard-report', name: 'Rapport dashboard' },
    { path: '/api/stock/reorder-suggestions', name: 'Suggestions réappro' },
    { path: '/api/stock/stats', name: 'Statistiques' },
  ];

  console.log('=== TEST DES ROUTES GET ===\n');

  for (const route of getRoutes) {
    const res = await request('GET', route.path, null, token);

    if (res.data.success === false && res.data.error) {
      if (res.data.error.includes('no such table') || res.data.error.includes('no such column')) {
        console.log(`❌ ${route.name}`);
        console.log(`   Route: ${route.path}`);
        console.log(`   Erreur: ${res.data.error}`);
        results.failing.push({ ...route, error: res.data.error });
      } else if (res.data.error.includes('Non autorisé')) {
        console.log(`🔒 ${route.name} (accès restreint)`);
        results.working.push(route);
      } else {
        console.log(`⚠️ ${route.name}: ${res.data.error}`);
        results.failing.push({ ...route, error: res.data.error });
      }
    } else {
      const count = Array.isArray(res.data.data) ? res.data.data.length : (res.data.data ? 'OK' : '?');
      console.log(`✅ ${route.name} (${count})`);
      results.working.push(route);
    }
  }

  // Test des routes POST (création)
  console.log('\n=== TEST DES ROUTES POST (CRÉATION) ===\n');

  const postTests = [
    {
      name: 'Créer catégorie',
      path: '/api/stock/categories',
      data: { name: 'Test_Diag_' + Date.now(), description: 'Test' }
    },
    {
      name: 'Créer fournisseur',
      path: '/api/stock/suppliers',
      data: { name: 'Fournisseur_Diag_' + Date.now(), phone: '123' }
    },
    {
      name: 'Créer ingrédient',
      path: '/api/stock/ingredients',
      data: { name: 'Ingredient_Diag_' + Date.now(), unit: 'kg', category_name: 'Test' }
    },
    {
      name: 'Créer raison de perte',
      path: '/api/stock/waste-reasons',
      data: { name: 'Raison_Diag_' + Date.now(), description: 'Test' }
    },
    {
      name: 'Créer session inventaire',
      path: '/api/stock/inventory-sessions',
      data: { type: 'full', notes: 'Test diagnostic' }
    },
    {
      name: 'Créer bon de commande',
      path: '/api/stock/purchase-orders',
      data: { notes: 'Test diagnostic' }
    },
    {
      name: 'Créer emplacement',
      path: '/api/stock/locations',
      data: { name: 'Location_Diag_' + Date.now(), type: 'warehouse' }
    },
    {
      name: 'Créer conversion unité',
      path: '/api/stock/unit-conversions',
      data: { from_unit: 'diag_a', to_unit: 'diag_b', factor: 1000 }
    },
    {
      name: 'Créer budget',
      path: '/api/stock/budgets',
      data: { period_type: 'monthly', period_start: Date.now(), period_end: Date.now() + 30*24*60*60*1000, budget_amount: 100000 }
    },
    {
      name: 'Créer profil saisonnier',
      path: '/api/stock/seasonal',
      data: { ingredient_id: 'test', month: 1, min_stock_level: 10 }
    },
    {
      name: 'Mouvement caisse stock',
      path: '/api/stock/cash/movement',
      data: { type: 'deposit', amount: 1000, notes: 'Test diagnostic' }
    },
    {
      name: 'Créer unité emballage',
      path: '/api/stock/packaging-units',
      data: { ingredient_id: 'test', purchase_unit: 'carton', consumption_unit: 'kg', units_per_package: 10 }
    },
    {
      name: 'Créer retour fournisseur',
      path: '/api/stock/supplier-returns',
      data: { supplier_id: 'test', return_reason: 'Test diagnostic' }
    },
    {
      name: 'Créer transfert stock',
      path: '/api/stock/transfers',
      data: { from_location_id: 'test', to_location_id: 'test2', notes: 'Test' }
    },
  ];

  for (const test of postTests) {
    const res = await request('POST', test.path, test.data, token);

    if (res.data.success === false && res.data.error) {
      if (res.data.error.includes('no such table') || res.data.error.includes('no such column')) {
        console.log(`❌ ${test.name}`);
        console.log(`   Route: POST ${test.path}`);
        console.log(`   Erreur: ${res.data.error}`);
        results.failing.push({ ...test, error: res.data.error, method: 'POST' });
      } else if (res.data.error.includes('UNIQUE') || res.data.error.includes('already exists')) {
        console.log(`✅ ${test.name} (table existe, contrainte UNIQUE)`);
        results.working.push(test);
      } else if (res.data.error.includes('NOT NULL') || res.data.error.includes('FOREIGN KEY')) {
        console.log(`⚠️ ${test.name} (table existe, erreur de validation)`);
        console.log(`   Détail: ${res.data.error}`);
        results.working.push(test);
      } else if (res.data.error.includes('Non autorisé')) {
        console.log(`🔒 ${test.name} (accès admin requis)`);
        results.working.push(test);
      } else {
        console.log(`⚠️ ${test.name}: ${res.data.error}`);
        results.failing.push({ ...test, error: res.data.error, method: 'POST' });
      }
    } else {
      console.log(`✅ ${test.name} (créé avec succès)`);
      results.working.push(test);
    }
  }

  // Résumé
  console.log('\n' + '='.repeat(70));
  console.log('RÉSUMÉ DU DIAGNOSTIC');
  console.log('='.repeat(70));

  console.log(`\n✅ Routes fonctionnelles: ${results.working.length}`);
  console.log(`❌ Routes en erreur: ${results.failing.length}`);

  if (results.failing.length > 0) {
    console.log('\n=== TABLES/COLONNES MANQUANTES ===\n');

    const tableErrors = {};
    for (const fail of results.failing) {
      const match = fail.error.match(/no such (table|column): (\S+)/);
      if (match) {
        const key = `${match[1]}: ${match[2]}`;
        if (!tableErrors[key]) {
          tableErrors[key] = [];
        }
        tableErrors[key].push(fail.name);
      }
    }

    for (const [error, routes] of Object.entries(tableErrors)) {
      console.log(`❌ ${error}`);
      routes.forEach(r => console.log(`   - Affecte: ${r}`));
    }

    console.log('\n=== AUTRES ERREURS ===\n');
    for (const fail of results.failing) {
      if (!fail.error.includes('no such table') && !fail.error.includes('no such column')) {
        console.log(`⚠️ ${fail.name}: ${fail.error}`);
      }
    }
  }

  console.log('\n' + '='.repeat(70));
}

diagnose().catch(console.error);
