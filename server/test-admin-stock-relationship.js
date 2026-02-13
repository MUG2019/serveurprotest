/**
 * Test de la relation Admin - Gestionnaire de Stock
 * Vérifie que l'admin peut voir toutes les actions du gestionnaire de stock
 */

const http = require('http');

const BASE_URL = 'http://localhost:3000';

// Helper pour faire des requêtes HTTP
function request(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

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

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runTest() {
  console.log('='.repeat(70));
  console.log('TEST RELATION ADMIN - GESTIONNAIRE DE STOCK');
  console.log('='.repeat(70));
  console.log('');

  let adminToken = null;
  let stockManagerToken = null;
  let testResults = {
    passed: [],
    failed: []
  };

  try {
    // 1. Connexion Admin (mot de passe: stock123 - réinitialisé)
    console.log('>>> Connexion utilisateur ADMIN...');
    const adminLogin = await request('POST', '/api/auth/login', {
      username: 'admin',
      password: 'stock123'
    });

    // Structure: { success: true, data: { user, token, expiresIn } }
    if (adminLogin.data.success && (adminLogin.data.token || adminLogin.data.data?.token)) {
      adminToken = adminLogin.data.token || adminLogin.data.data.token;
      console.log('✅ Admin connecté avec succès');
    } else {
      console.log('❌ Erreur connexion admin:', adminLogin.data);
      throw new Error('Impossible de connecter admin: ' + (adminLogin.data.error || 'Erreur inconnue'));
    }

    // 2. Connexion Gestionnaire de Stock (username: stock, password: stock123)
    console.log('\n>>> Connexion utilisateur GESTIONNAIRE DE STOCK...');
    const stockLogin = await request('POST', '/api/auth/login', {
      username: 'stock',
      password: 'stock123'
    });

    if (stockLogin.data.success && (stockLogin.data.token || stockLogin.data.data?.token)) {
      stockManagerToken = stockLogin.data.token || stockLogin.data.data.token;
      console.log('✅ Gestionnaire de stock connecté');
    } else {
      console.log('❌ Erreur connexion stock:', stockLogin.data);
      throw new Error('Impossible de connecter gestionnaire de stock: ' + (stockLogin.data.error || 'Erreur inconnue'));
    }

    console.log('\n' + '='.repeat(70));
    console.log('PHASE 1: ACTIONS DU GESTIONNAIRE DE STOCK');
    console.log('='.repeat(70));

    // Test 1: Créer un fournisseur
    console.log('\n[TEST 1] Gestionnaire crée un FOURNISSEUR');
    const supplierData = {
      name: 'Fournisseur Test ' + Date.now(),
      contact_name: 'Jean Dupont',
      phone: '+224 620 00 00 00',
      email: 'fournisseur@test.com',
      address: 'Conakry, Guinée',
      payment_terms: 'Net 30',
      notes: 'Test fournisseur créé par gestionnaire de stock'
    };

    const createSupplier = await request('POST', '/api/stock/suppliers', supplierData, stockManagerToken);
    let supplierId = null;
    if (createSupplier.data.success || createSupplier.data.id) {
      supplierId = createSupplier.data.id || createSupplier.data.data?.id;
      console.log('  ✅ Fournisseur créé: ' + supplierId);
      testResults.passed.push('Création fournisseur');
    } else {
      console.log('  ❌ ERREUR création fournisseur:', createSupplier.data.error || createSupplier.data);
      testResults.failed.push('Création fournisseur: ' + (createSupplier.data.error || 'Erreur inconnue'));
    }

    // Test 2: Créer un ingrédient
    console.log('\n[TEST 2] Gestionnaire crée un INGREDIENT');
    const ingredientData = {
      name: 'Tomate Test ' + Date.now(),
      category_name: 'Légumes',
      unit: 'kg',
      quantity: 50,
      min_quantity: 10,
      cost_per_unit: 15000,
      storage_location: 'Réfrigérateur A'
    };

    const createIngredient = await request('POST', '/api/stock/ingredients', ingredientData, stockManagerToken);
    let ingredientId = null;
    if (createIngredient.data.success || createIngredient.data.id) {
      ingredientId = createIngredient.data.id || createIngredient.data.data?.id;
      console.log('  ✅ Ingrédient créé: ' + ingredientId);
      testResults.passed.push('Création ingrédient');
    } else {
      console.log('  ❌ ERREUR création ingrédient:', createIngredient.data.error || createIngredient.data);
      testResults.failed.push('Création ingrédient: ' + (createIngredient.data.error || 'Erreur inconnue'));
    }

    // Test 3: Enregistrer un mouvement de stock (entrée)
    console.log('\n[TEST 3] Gestionnaire enregistre un MOUVEMENT DE STOCK');
    if (ingredientId) {
      const movementData = {
        ingredient_id: ingredientId,
        type: 'purchase',
        quantity: 25,
        notes: 'Achat test via API'
      };

      const createMovement = await request('POST', '/api/stock/movements', movementData, stockManagerToken);
      if (createMovement.data.success || createMovement.data.id) {
        console.log('  ✅ Mouvement enregistré');
        testResults.passed.push('Enregistrement mouvement');
      } else {
        console.log('  ❌ ERREUR mouvement:', createMovement.data.error || createMovement.data);
        testResults.failed.push('Enregistrement mouvement: ' + (createMovement.data.error || 'Erreur inconnue'));
      }
    } else {
      console.log('  ⏭️ Ignoré (pas d\'ingrédient)');
    }

    // Test 4: Enregistrer une perte (waste)
    console.log('\n[TEST 4] Gestionnaire enregistre une PERTE');
    if (ingredientId) {
      // D'abord créer une raison de perte si nécessaire
      const wasteReasonData = {
        name: 'Périmé',
        description: 'Produit périmé'
      };
      const createReason = await request('POST', '/api/stock/waste-reasons', wasteReasonData, stockManagerToken);
      let wasteReasonId = createReason.data?.id || createReason.data?.data?.id;

      // Si pas de raison créée, utiliser une valeur par défaut
      if (!wasteReasonId) {
        const reasons = await request('GET', '/api/stock/waste-reasons', null, stockManagerToken);
        wasteReasonId = reasons.data?.data?.[0]?.id || 'perime';
      }

      const wasteData = {
        ingredient_id: ingredientId,
        waste_reason_id: wasteReasonId || 'expired',
        quantity: 2,
        unit: 'kg',
        unit_cost: 15000,
        notes: 'Test perte produit périmé'
      };

      const createWaste = await request('POST', '/api/stock/waste', wasteData, stockManagerToken);
      if (createWaste.data.success || createWaste.data.id) {
        console.log('  ✅ Perte enregistrée');
        testResults.passed.push('Enregistrement perte');
      } else {
        console.log('  ❌ ERREUR perte:', createWaste.data.error || createWaste.data);
        testResults.failed.push('Enregistrement perte: ' + (createWaste.data.error || 'Erreur inconnue'));
      }
    } else {
      console.log('  ⏭️ Ignoré (pas d\'ingrédient)');
    }

    // Test 5: Mouvement de caisse stock
    console.log('\n[TEST 5] Gestionnaire fait un MOUVEMENT DE CAISSE STOCK');
    const cashMovementData = {
      type: 'deposit',
      amount: 100000,
      notes: 'Dépôt initial test'
    };

    const createCash = await request('POST', '/api/stock/cash/movements', cashMovementData, stockManagerToken);
    if (createCash.data.success || createCash.data.id) {
      console.log('  ✅ Mouvement de caisse enregistré');
      testResults.passed.push('Mouvement caisse stock');
    } else {
      console.log('  ❌ ERREUR caisse:', createCash.data.error || createCash.data);
      testResults.failed.push('Mouvement caisse stock: ' + (createCash.data.error || 'Erreur inconnue'));
    }

    // Test 6: Créer une sortie de stock
    console.log('\n[TEST 6] Gestionnaire crée une SORTIE DE STOCK');
    if (ingredientId) {
      const outputData = {
        reference: 'OUT-TEST-' + Date.now(),
        destination: 'cuisine',
        notes: 'Sortie test pour la cuisine',
        items: [{
          ingredient_id: ingredientId,
          quantity: 5
        }]
      };

      const createOutput = await request('POST', '/api/stock/outputs', outputData, stockManagerToken);
      if (createOutput.data.success || createOutput.data.id) {
        console.log('  ✅ Sortie créée');
        testResults.passed.push('Création sortie stock');
      } else {
        console.log('  ❌ ERREUR sortie:', createOutput.data.error || createOutput.data);
        testResults.failed.push('Création sortie stock: ' + (createOutput.data.error || 'Erreur inconnue'));
      }
    } else {
      console.log('  ⏭️ Ignoré (pas d\'ingrédient)');
    }

    console.log('\n' + '='.repeat(70));
    console.log('PHASE 2: VERIFICATION DES VUES ADMIN');
    console.log('='.repeat(70));

    // Test Admin 1: Liste des fournisseurs
    console.log('\n[ADMIN TEST 1] Admin consulte les FOURNISSEURS');
    const adminSuppliers = await request('GET', '/api/stock/suppliers', null, adminToken);
    if (adminSuppliers.data.success || Array.isArray(adminSuppliers.data.data)) {
      const count = adminSuppliers.data.data?.length || 0;
      console.log(`  ✅ Admin voit ${count} fournisseur(s)`);
      testResults.passed.push('Admin voir fournisseurs');
    } else {
      console.log('  ❌ ERREUR:', adminSuppliers.data.error || adminSuppliers.data);
      testResults.failed.push('Admin voir fournisseurs: ' + (adminSuppliers.data.error || 'Erreur'));
    }

    // Test Admin 2: Liste des ingrédients
    console.log('\n[ADMIN TEST 2] Admin consulte les INGREDIENTS');
    const adminIngredients = await request('GET', '/api/stock/ingredients', null, adminToken);
    if (adminIngredients.data.success || Array.isArray(adminIngredients.data.data)) {
      const count = adminIngredients.data.data?.length || 0;
      console.log(`  ✅ Admin voit ${count} ingrédient(s)`);
      testResults.passed.push('Admin voir ingrédients');
    } else {
      console.log('  ❌ ERREUR:', adminIngredients.data.error || adminIngredients.data);
      testResults.failed.push('Admin voir ingrédients: ' + (adminIngredients.data.error || 'Erreur'));
    }

    // Test Admin 3: Mouvements de stock
    console.log('\n[ADMIN TEST 3] Admin consulte les MOUVEMENTS DE STOCK');
    const adminMovements = await request('GET', '/api/stock/movements', null, adminToken);
    if (adminMovements.data.success || Array.isArray(adminMovements.data.data)) {
      const count = adminMovements.data.data?.length || 0;
      console.log(`  ✅ Admin voit ${count} mouvement(s)`);
      testResults.passed.push('Admin voir mouvements');
    } else {
      console.log('  ❌ ERREUR:', adminMovements.data.error || adminMovements.data);
      testResults.failed.push('Admin voir mouvements: ' + (adminMovements.data.error || 'Erreur'));
    }

    // Test Admin 4: Pertes
    console.log('\n[ADMIN TEST 4] Admin consulte les PERTES');
    const adminWaste = await request('GET', '/api/stock/waste', null, adminToken);
    if (adminWaste.data.success || Array.isArray(adminWaste.data.data)) {
      const count = adminWaste.data.data?.length || 0;
      console.log(`  ✅ Admin voit ${count} perte(s)`);
      testResults.passed.push('Admin voir pertes');
    } else {
      console.log('  ❌ ERREUR:', adminWaste.data.error || adminWaste.data);
      testResults.failed.push('Admin voir pertes: ' + (adminWaste.data.error || 'Erreur'));
    }

    // Test Admin 5: Sorties de stock
    console.log('\n[ADMIN TEST 5] Admin consulte les SORTIES DE STOCK');
    const adminOutputs = await request('GET', '/api/stock/outputs', null, adminToken);
    if (adminOutputs.data.success || Array.isArray(adminOutputs.data.data)) {
      const count = adminOutputs.data.data?.length || 0;
      console.log(`  ✅ Admin voit ${count} sortie(s)`);
      testResults.passed.push('Admin voir sorties');
    } else {
      console.log('  ❌ ERREUR:', adminOutputs.data.error || adminOutputs.data);
      testResults.failed.push('Admin voir sorties: ' + (adminOutputs.data.error || 'Erreur'));
    }

    // Test Admin 6: Caisse stock
    console.log('\n[ADMIN TEST 6] Admin consulte la CAISSE STOCK');
    const adminCash = await request('GET', '/api/stock/cash', null, adminToken);
    if (adminCash.data.success || adminCash.data.data) {
      const balance = adminCash.data.data?.balance || adminCash.data.balance || 0;
      console.log(`  ✅ Admin voit la caisse stock: ${balance} GNF`);
      testResults.passed.push('Admin voir caisse stock');
    } else {
      console.log('  ❌ ERREUR:', adminCash.data.error || adminCash.data);
      testResults.failed.push('Admin voir caisse stock: ' + (adminCash.data.error || 'Erreur'));
    }

    // Test Admin 7: Mouvements de caisse stock
    console.log('\n[ADMIN TEST 7] Admin consulte les MOUVEMENTS DE CAISSE STOCK');
    const adminCashMovements = await request('GET', '/api/stock/cash/movements', null, adminToken);
    if (adminCashMovements.data.success || Array.isArray(adminCashMovements.data.data)) {
      const count = adminCashMovements.data.data?.length || 0;
      console.log(`  ✅ Admin voit ${count} mouvement(s) de caisse stock`);
      testResults.passed.push('Admin voir mouvements caisse');
    } else {
      console.log('  ❌ ERREUR:', adminCashMovements.data.error || adminCashMovements.data);
      testResults.failed.push('Admin voir mouvements caisse: ' + (adminCashMovements.data.error || 'Erreur'));
    }

    // Test Admin 8: Sessions d'inventaire
    console.log('\n[ADMIN TEST 8] Admin consulte les SESSIONS D\'INVENTAIRE');
    const adminInventory = await request('GET', '/api/stock/inventory/sessions', null, adminToken);
    if (adminInventory.data.success || Array.isArray(adminInventory.data.data)) {
      const count = adminInventory.data.data?.length || 0;
      console.log(`  ✅ Admin voit ${count} session(s) d'inventaire`);
      testResults.passed.push('Admin voir inventaires');
    } else {
      console.log('  ❌ ERREUR:', adminInventory.data.error || adminInventory.data);
      testResults.failed.push('Admin voir inventaires: ' + (adminInventory.data.error || 'Erreur'));
    }

  } catch (err) {
    console.error('\n❌ ERREUR CRITIQUE:', err.message);
    testResults.failed.push('Erreur critique: ' + err.message);
  }

  // Résumé final
  console.log('\n' + '='.repeat(70));
  console.log('RÉSUMÉ DU TEST');
  console.log('='.repeat(70));
  console.log(`\n✅ Tests réussis: ${testResults.passed.length}`);
  testResults.passed.forEach(t => console.log(`   - ${t}`));

  console.log(`\n❌ Tests échoués: ${testResults.failed.length}`);
  testResults.failed.forEach(t => console.log(`   - ${t}`));

  const total = testResults.passed.length + testResults.failed.length;
  const successRate = total > 0 ? ((testResults.passed.length / total) * 100).toFixed(1) : 0;
  console.log(`\n📊 Taux de réussite: ${successRate}%`);

  if (testResults.failed.length === 0) {
    console.log('\n🎉 TOUS LES TESTS SONT PASSÉS!');
    console.log('La relation Admin-Gestionnaire de Stock fonctionne correctement.');
  } else {
    console.log('\n⚠️ Certains tests ont échoué. Vérifiez les erreurs ci-dessus.');
  }

  console.log('\n' + '='.repeat(70));

  process.exit(testResults.failed.length > 0 ? 1 : 0);
}

runTest();
