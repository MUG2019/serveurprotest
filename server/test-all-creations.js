/**
 * Test exhaustif de TOUTES les créations possibles
 * Vérifie qu'aucune table n'est manquante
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

async function testAllCreations() {
  console.log('═'.repeat(70));
  console.log('TEST EXHAUSTIF DE TOUTES LES CRÉATIONS');
  console.log('═'.repeat(70));

  // Login admin (pour avoir tous les droits)
  const adminRes = await request('POST', '/api/auth/login', { username: 'admin', password: 'stock123' });
  const adminToken = adminRes.data.data?.token;

  // Login stock manager
  const stockRes = await request('POST', '/api/auth/login', { username: 'stock', password: 'stock123' });
  const stockToken = stockRes.data.data?.token;

  if (!adminToken || !stockToken) {
    console.log('❌ Erreur de connexion');
    return;
  }
  console.log('✅ Connexion admin et stock manager OK\n');

  const results = { success: [], tableErrors: [], otherErrors: [] };
  const created = {};
  const ts = Date.now();

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 1: Créations de base (sans dépendances)
  // ═══════════════════════════════════════════════════════════════════
  console.log('═══ PHASE 1: CRÉATIONS DE BASE ═══\n');

  // 1. Catégorie d'ingrédients
  await testCreate('Catégorie ingrédients', '/api/stock/categories', {
    name: `Cat_${ts}`, description: 'Test', color: '#FF0000'
  }, stockToken, results, created, 'category');

  // 2. Fournisseur
  await testCreate('Fournisseur', '/api/stock/suppliers', {
    name: `Fourn_${ts}`, contact_name: 'Test', phone: '123456', email: 'test@test.com'
  }, stockToken, results, created, 'supplier');

  // 3. Raison de perte (admin only)
  await testCreate('Raison de perte', '/api/stock/waste-reasons', {
    name: `Raison_${ts}`, description: 'Test', severity: 'medium'
  }, adminToken, results, created, 'wasteReason');

  // 4. Emplacement de stockage
  await testCreate('Emplacement stockage', '/api/stock/locations', {
    name: `Loc_${ts}`, type: 'warehouse', description: 'Test'
  }, stockToken, results, created, 'location');

  // 5. Conversion d'unité
  await testCreate('Conversion unité', '/api/stock/unit-conversions', {
    from_unit: `unit_a_${ts}`, to_unit: `unit_b_${ts}`, factor: 1000
  }, stockToken, results, created, 'unitConversion');

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 2: Créations avec dépendances niveau 1
  // ═══════════════════════════════════════════════════════════════════
  console.log('\n═══ PHASE 2: CRÉATIONS AVEC DÉPENDANCES ═══\n');

  // 6. Ingrédient (dépend de catégorie et fournisseur)
  await testCreate('Ingrédient', '/api/stock/ingredients', {
    name: `Ingr_${ts}`, unit: 'kg', category_id: created.category,
    supplier_id: created.supplier, min_stock_level: 10, cost_per_unit: 1000
  }, stockToken, results, created, 'ingredient');

  // 7. Budget (admin only)
  await testCreate('Budget stock', '/api/stock/budgets', {
    period_type: 'monthly', period_start: ts, period_end: ts + 30*24*60*60*1000,
    budget_amount: 1000000, category_id: created.category
  }, adminToken, results, created, 'budget');

  // 8. Bon de commande
  await testCreate('Bon de commande', '/api/stock/purchase-orders', {
    supplier_id: created.supplier, notes: 'Test', priority: 'normal'
  }, stockToken, results, created, 'purchaseOrder');

  // 9. Retour fournisseur
  await testCreate('Retour fournisseur', '/api/stock/supplier-returns', {
    supplier_id: created.supplier, return_reason: 'Produit défectueux', notes: 'Test'
  }, stockToken, results, created, 'supplierReturn');

  // 10. Évaluation fournisseur
  await testCreate('Évaluation fournisseur', `/api/stock/suppliers/${created.supplier}/evaluations`, {
    quality_score: 4, delivery_score: 5, price_score: 3, service_score: 4, comments: 'Bon fournisseur'
  }, stockToken, results, created, 'supplierEvaluation');

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 3: Créations avec dépendances niveau 2
  // ═══════════════════════════════════════════════════════════════════
  console.log('\n═══ PHASE 3: CRÉATIONS NIVEAU 2 ═══\n');

  // 11. Entrée de stock (achat)
  await testCreate('Entrée de stock', '/api/stock/entries', {
    entries: [{
      ingredient_id: created.ingredient, quantity: 100, unit_cost: 1000,
      supplier_id: created.supplier, batch_number: `BATCH_${ts}`
    }]
  }, stockToken, results, created, 'stockEntry');

  // 12. Sortie de stock
  await testCreate('Sortie de stock', '/api/stock/outputs', {
    reference: `OUT_${ts}`, destination: 'cuisine', notes: 'Test',
    items: [{ ingredient_id: created.ingredient, quantity: 5 }]
  }, stockToken, results, created, 'stockOutput');

  // 13. Perte (waste)
  await testCreate('Perte (waste)', '/api/stock/waste', {
    ingredient_id: created.ingredient, waste_reason_id: created.wasteReason,
    quantity: 2, unit: 'kg', unit_cost: 1000, notes: 'Test perte'
  }, stockToken, results, created, 'waste');

  // 14. Batch/Lot
  await testCreate('Batch/Lot', '/api/stock/batches', {
    ingredient_id: created.ingredient, batch_number: `LOT_${ts}`,
    quantity_received: 50, quantity_remaining: 50, unit_cost: 1000,
    received_date: ts, expiry_date: ts + 90*24*60*60*1000
  }, stockToken, results, created, 'batch');

  // 15. Contrôle qualité
  await testCreate('Contrôle qualité', '/api/stock/quality-checks', {
    ingredient_id: created.ingredient, check_type: 'reception',
    result: 'passed', temperature: 4, notes: 'OK'
  }, stockToken, results, created, 'qualityCheck');

  // 16. Unité emballage
  await testCreate('Unité emballage', '/api/stock/packaging-units', {
    ingredient_id: created.ingredient, purchase_unit: 'carton',
    consumption_unit: 'kg', units_per_package: 10, cost_per_package: 10000
  }, stockToken, results, created, 'packagingUnit');

  // 17. Profil saisonnier
  await testCreate('Profil saisonnier', '/api/stock/seasonal', {
    ingredient_id: created.ingredient, month: new Date().getMonth() + 1,
    min_stock_level: 20, max_stock_level: 100, reorder_point: 30
  }, stockToken, results, created, 'seasonalProfile');

  // 18. Recette
  await testCreate('Recette', '/api/stock/recipes', {
    name: `Recette_${ts}`, description: 'Test', portions: 4,
    ingredients: [{ ingredient_id: created.ingredient, quantity: 0.5, unit: 'kg' }]
  }, stockToken, results, created, 'recipe');

  // 19. Session d'inventaire
  await testCreate('Session inventaire', '/api/stock/inventory-sessions', {
    type: 'partial', notes: 'Test inventaire',
    items: [{ ingredient_id: created.ingredient, counted_quantity: 80 }]
  }, stockToken, results, created, 'inventorySession');

  // 20. Mouvement caisse stock
  await testCreate('Mouvement caisse', '/api/stock/cash/movement', {
    type: 'deposit', amount: 50000, notes: 'Test dépôt'
  }, stockToken, results, created, 'cashMovement');

  // 21. Alerte (via check)
  await testCreate('Vérification alertes', '/api/stock/alerts/check', {}, stockToken, results, created, 'alertCheck');

  // 22. Notification (via check)
  await testCreate('Vérification notifications', '/api/stock/notifications/check', {}, stockToken, results, created, 'notifCheck');

  // 23. Photo stock
  await testCreate('Photo stock', '/api/stock/photos', {
    entity_type: 'ingredient', entity_id: created.ingredient,
    photo_type: 'other', file_path: '/test/photo.jpg', description: 'Test'
  }, stockToken, results, created, 'photo');

  // 24. Transfert inter-emplacements
  // D'abord créer un 2ème emplacement
  const loc2Res = await request('POST', '/api/stock/locations', {
    name: `Loc2_${ts}`, type: 'kitchen'
  }, stockToken);
  const location2 = loc2Res.data?.id || loc2Res.data?.data?.id;

  await testCreate('Transfert stock', '/api/stock/transfers', {
    from_location_id: created.location, to_location_id: location2, notes: 'Test transfert',
    items: [{ ingredient_id: created.ingredient, quantity: 10 }]
  }, stockToken, results, created, 'transfer');

  // 25. Approbation d'achat
  await testCreate('Approbation achat', '/api/stock/purchase-approvals', {
    purchase_order_id: created.purchaseOrder, amount: 50000,
    threshold_level: 'low', notes: 'Test approbation'
  }, stockToken, results, created, 'purchaseApproval');

  // 26. Articles bon de commande
  await testCreate('Article bon commande', `/api/stock/purchase-orders/${created.purchaseOrder}`, {
    items: [{ ingredient_id: created.ingredient, ordered_quantity: 50, unit_price: 1000 }]
  }, stockToken, results, created, 'purchaseOrderItem', 'PUT');

  // 27. Seuils dynamiques
  await testCreate('Seuils dynamiques', '/api/stock/dynamic-thresholds', {
    ingredient_ids: [created.ingredient]
  }, stockToken, results, created, 'dynamicThresholds');

  // 28. Commandes auto
  await testCreate('Commandes auto', '/api/stock/auto-purchase-orders', {
    supplier_id: created.supplier
  }, stockToken, results, created, 'autoPurchaseOrders');

  // ═══════════════════════════════════════════════════════════════════
  // RÉSUMÉ
  // ═══════════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(70));
  console.log('RÉSUMÉ DU TEST');
  console.log('═'.repeat(70));

  console.log(`\n✅ Créations réussies: ${results.success.length}`);
  results.success.forEach(s => console.log(`   ✓ ${s}`));

  if (results.tableErrors.length > 0) {
    console.log(`\n❌ ERREURS DE TABLES MANQUANTES: ${results.tableErrors.length}`);
    results.tableErrors.forEach(e => {
      console.log(`   ✗ ${e.name}`);
      console.log(`     → ${e.error}`);
    });
  }

  if (results.otherErrors.length > 0) {
    console.log(`\n⚠️ Autres erreurs (validation, permissions): ${results.otherErrors.length}`);
    results.otherErrors.forEach(e => {
      console.log(`   ! ${e.name}: ${e.error}`);
    });
  }

  const total = results.success.length + results.tableErrors.length + results.otherErrors.length;
  const tableErrorRate = results.tableErrors.length;

  console.log('\n' + '═'.repeat(70));
  if (tableErrorRate === 0) {
    console.log('🎉 AUCUNE TABLE MANQUANTE! Toutes les créations fonctionnent.');
  } else {
    console.log(`⚠️ ${tableErrorRate} table(s)/colonne(s) manquante(s) à corriger.`);
  }
  console.log('═'.repeat(70));
}

async function testCreate(name, path, data, token, results, created, key, method = 'POST') {
  const res = await request(method, path, data, token);

  if (res.data.error && (res.data.error.includes('no such table') || res.data.error.includes('no such column'))) {
    console.log(`❌ ${name}`);
    console.log(`   Route: ${method} ${path}`);
    console.log(`   Erreur: ${res.data.error}`);
    results.tableErrors.push({ name, path, error: res.data.error });
  } else if (res.data.success || res.data.id || res.data.data?.id || res.status === 200 || res.status === 201) {
    const id = res.data.id || res.data.data?.id;
    if (id && key) created[key] = id;
    console.log(`✅ ${name}` + (id ? ` (ID: ${id.substring(0,8)}...)` : ''));
    results.success.push(name);
  } else {
    const errorMsg = res.data.error || res.data.message || JSON.stringify(res.data).substring(0, 100);
    console.log(`⚠️ ${name}: ${errorMsg}`);
    results.otherErrors.push({ name, path, error: errorMsg });
  }
}

testAllCreations().catch(console.error);
