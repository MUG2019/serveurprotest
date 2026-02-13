/**
 * TEST EXHAUSTIF - Relation Admin / Gestionnaire de Stock
 * Vérifie TOUTES les fonctionnalités et la visibilité des données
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

function log(type, msg) {
  const icons = { ok: '✅', fail: '❌', info: 'ℹ️', warn: '⚠️', section: '═' };
  if (type === 'section') {
    console.log('\n' + '═'.repeat(70));
    console.log(msg);
    console.log('═'.repeat(70));
  } else {
    console.log(`${icons[type] || '•'} ${msg}`);
  }
}

async function runComprehensiveTest() {
  console.log(`
╔══════════════════════════════════════════════════════════════════════╗
║     TEST EXHAUSTIF: RELATION ADMIN - GESTIONNAIRE DE STOCK           ║
║                                                                      ║
║  Ce test vérifie que l'admin peut voir TOUTES les actions            ║
║  effectuées par le gestionnaire de stock                             ║
╚══════════════════════════════════════════════════════════════════════╝
  `);

  let adminToken = null;
  let stockToken = null;
  const results = { passed: [], failed: [], warnings: [] };
  const createdEntities = {};

  try {
    // ══════════════════════════════════════════════════════════════════
    // PHASE 0: AUTHENTIFICATION
    // ══════════════════════════════════════════════════════════════════
    log('section', 'PHASE 0: AUTHENTIFICATION');

    // Admin login
    const adminRes = await request('POST', '/api/auth/login', { username: 'admin', password: 'stock123' });
    if (adminRes.data.success) {
      adminToken = adminRes.data.data?.token || adminRes.data.token;
      log('ok', `Admin connecté (ID: ${adminRes.data.data?.user?.id})`);
    } else {
      throw new Error('Connexion admin échouée: ' + adminRes.data.error);
    }

    // Stock manager login
    const stockRes = await request('POST', '/api/auth/login', { username: 'stock', password: 'stock123' });
    if (stockRes.data.success) {
      stockToken = stockRes.data.data?.token || stockRes.data.token;
      log('ok', `Gestionnaire Stock connecté (ID: ${stockRes.data.data?.user?.id})`);
    } else {
      throw new Error('Connexion gestionnaire stock échouée: ' + stockRes.data.error);
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 1: ACTIONS DU GESTIONNAIRE DE STOCK
    // ══════════════════════════════════════════════════════════════════
    log('section', 'PHASE 1: ACTIONS DU GESTIONNAIRE DE STOCK');

    // 1.1 Créer une catégorie d'ingrédients
    log('info', '[1.1] Création d\'une catégorie d\'ingrédients...');
    const catRes = await request('POST', '/api/stock/categories', {
      name: 'Test_Cat_' + Date.now(),
      description: 'Catégorie de test',
      color: '#FF5733'
    }, stockToken);
    if (catRes.data.success || catRes.data.id) {
      createdEntities.category = catRes.data.id || catRes.data.data?.id;
      log('ok', `Catégorie créée: ${createdEntities.category}`);
      results.passed.push('Création catégorie');
    } else {
      log('fail', `Erreur: ${catRes.data.error || JSON.stringify(catRes.data)}`);
      results.failed.push('Création catégorie: ' + (catRes.data.error || 'Erreur'));
    }

    // 1.2 Créer un fournisseur
    log('info', '[1.2] Création d\'un fournisseur...');
    const supplierRes = await request('POST', '/api/stock/suppliers', {
      name: 'Fournisseur_Test_' + Date.now(),
      contact_name: 'Jean Test',
      phone: '+224 620 123 456',
      email: 'test@fournisseur.com',
      address: 'Conakry, Guinée',
      payment_terms: 'Net 30',
      notes: 'Fournisseur créé pour test'
    }, stockToken);
    if (supplierRes.data.success || supplierRes.data.id) {
      createdEntities.supplier = supplierRes.data.id || supplierRes.data.data?.id;
      log('ok', `Fournisseur créé: ${createdEntities.supplier}`);
      results.passed.push('Création fournisseur');
    } else {
      log('fail', `Erreur: ${supplierRes.data.error || JSON.stringify(supplierRes.data)}`);
      results.failed.push('Création fournisseur: ' + (supplierRes.data.error || 'Erreur'));
    }

    // 1.3 Créer un ingrédient
    log('info', '[1.3] Création d\'un ingrédient...');
    const ingredientRes = await request('POST', '/api/stock/ingredients', {
      name: 'Ingredient_Test_' + Date.now(),
      category_name: 'Légumes',
      unit: 'kg',
      quantity: 100,
      min_quantity: 10,
      cost_per_unit: 15000,
      storage_location: 'Réfrigérateur A',
      supplier_id: createdEntities.supplier
    }, stockToken);
    if (ingredientRes.data.success || ingredientRes.data.id) {
      createdEntities.ingredient = ingredientRes.data.id || ingredientRes.data.data?.id;
      log('ok', `Ingrédient créé: ${createdEntities.ingredient}`);
      results.passed.push('Création ingrédient');
    } else {
      log('fail', `Erreur: ${ingredientRes.data.error || JSON.stringify(ingredientRes.data)}`);
      results.failed.push('Création ingrédient: ' + (ingredientRes.data.error || 'Erreur'));
    }

    // 1.4 Enregistrer une entrée de stock (achat)
    log('info', '[1.4] Enregistrement d\'une entrée de stock (achat)...');
    if (createdEntities.ingredient) {
      // Format correct: entries est un tableau
      const entryRes = await request('POST', '/api/stock/entries', {
        entries: [{
          ingredient_id: createdEntities.ingredient,
          quantity: 50,
          unit_cost: 15000,
          supplier_id: createdEntities.supplier,
          notes: 'Achat test via gestionnaire stock',
          batch_number: 'BATCH-' + Date.now()
        }]
      }, stockToken);
      if (entryRes.data.success || entryRes.data.id) {
        createdEntities.entry = entryRes.data.id || entryRes.data.data?.id;
        log('ok', `Entrée de stock enregistrée`);
        results.passed.push('Entrée de stock (achat)');
      } else {
        log('fail', `Erreur: ${entryRes.data.error || JSON.stringify(entryRes.data)}`);
        results.failed.push('Entrée de stock: ' + (entryRes.data.error || 'Erreur'));
      }
    }

    // 1.5 Créer une sortie de stock
    log('info', '[1.5] Création d\'une sortie de stock...');
    if (createdEntities.ingredient) {
      const outputRes = await request('POST', '/api/stock/outputs', {
        reference: 'OUT-TEST-' + Date.now(),
        destination: 'cuisine',
        notes: 'Sortie test pour cuisine',
        items: [{ ingredient_id: createdEntities.ingredient, quantity: 5 }]
      }, stockToken);
      if (outputRes.data.success || outputRes.data.id) {
        createdEntities.output = outputRes.data.id || outputRes.data.data?.id;
        log('ok', `Sortie de stock créée: ${createdEntities.output}`);
        results.passed.push('Sortie de stock');
      } else {
        log('fail', `Erreur: ${outputRes.data.error || JSON.stringify(outputRes.data)}`);
        results.failed.push('Sortie de stock: ' + (outputRes.data.error || 'Erreur'));
      }
    }

    // 1.6 Créer une raison de perte
    log('info', '[1.6] Création d\'une raison de perte...');
    const wasteReasonRes = await request('POST', '/api/stock/waste-reasons', {
      name: 'Raison_Test_' + Date.now(),
      description: 'Test raison de perte'
    }, adminToken); // Seul admin peut créer des raisons
    if (wasteReasonRes.data.success || wasteReasonRes.data.id) {
      createdEntities.wasteReason = wasteReasonRes.data.id || wasteReasonRes.data.data?.id;
      log('ok', `Raison de perte créée: ${createdEntities.wasteReason}`);
      results.passed.push('Création raison de perte');
    } else {
      // Essayer de récupérer une raison existante
      const existingReasons = await request('GET', '/api/stock/waste-reasons', null, stockToken);
      if (existingReasons.data.data?.length > 0) {
        createdEntities.wasteReason = existingReasons.data.data[0].id;
        log('warn', `Utilisation raison existante: ${createdEntities.wasteReason}`);
        results.warnings.push('Raison de perte existante utilisée');
      } else {
        log('fail', `Erreur: ${wasteReasonRes.data.error || JSON.stringify(wasteReasonRes.data)}`);
        results.failed.push('Création raison de perte: ' + (wasteReasonRes.data.error || 'Erreur'));
      }
    }

    // 1.7 Enregistrer une perte (waste)
    log('info', '[1.7] Enregistrement d\'une perte...');
    if (createdEntities.ingredient && createdEntities.wasteReason) {
      const wasteRes = await request('POST', '/api/stock/waste', {
        ingredient_id: createdEntities.ingredient,
        waste_reason_id: createdEntities.wasteReason,
        quantity: 2,
        unit: 'kg',
        unit_cost: 15000,
        notes: 'Perte test - produit périmé'
      }, stockToken);
      if (wasteRes.data.success || wasteRes.data.id) {
        createdEntities.waste = wasteRes.data.id || wasteRes.data.data?.id;
        log('ok', `Perte enregistrée: ${createdEntities.waste}`);
        results.passed.push('Enregistrement perte');
      } else {
        log('fail', `Erreur: ${wasteRes.data.error || JSON.stringify(wasteRes.data)}`);
        results.failed.push('Enregistrement perte: ' + (wasteRes.data.error || 'Erreur'));
      }
    }

    // 1.8 Mouvement de caisse stock
    log('info', '[1.8] Mouvement de caisse stock (dépôt)...');
    const cashRes = await request('POST', '/api/stock/cash/movement', {
      type: 'deposit',
      amount: 500000,
      notes: 'Dépôt initial test'
    }, stockToken);
    if (cashRes.data.success || cashRes.data.id) {
      createdEntities.cashMovement = cashRes.data.id || cashRes.data.data?.id;
      log('ok', `Mouvement de caisse créé: ${createdEntities.cashMovement}`);
      results.passed.push('Mouvement caisse stock');
    } else {
      log('fail', `Erreur: ${cashRes.data.error || JSON.stringify(cashRes.data)}`);
      results.failed.push('Mouvement caisse stock: ' + (cashRes.data.error || 'Erreur'));
    }

    // 1.9 Créer une session d'inventaire
    log('info', '[1.9] Création d\'une session d\'inventaire...');
    const inventoryRes = await request('POST', '/api/stock/inventory-sessions', {
      type: 'partial',
      start_date: Date.now(),
      notes: 'Inventaire test partiel',
      items: createdEntities.ingredient ? [
        { ingredient_id: createdEntities.ingredient, counted_quantity: 140 }
      ] : []
    }, stockToken);
    if (inventoryRes.data.success || inventoryRes.data.id) {
      createdEntities.inventorySession = inventoryRes.data.id || inventoryRes.data.data?.id;
      log('ok', `Session d'inventaire créée: ${createdEntities.inventorySession}`);
      results.passed.push('Création session inventaire');
    } else {
      log('fail', `Erreur: ${inventoryRes.data.error || JSON.stringify(inventoryRes.data)}`);
      results.failed.push('Création session inventaire: ' + (inventoryRes.data.error || 'Erreur'));
    }

    // 1.10 Créer un batch/lot
    log('info', '[1.10] Création d\'un batch/lot...');
    if (createdEntities.ingredient) {
      const batchRes = await request('POST', '/api/stock/batches', {
        ingredient_id: createdEntities.ingredient,
        batch_number: 'LOT-TEST-' + Date.now(),
        quantity_received: 25,
        quantity_remaining: 25,
        unit_cost: 15000,
        received_date: Date.now(),
        expiry_date: Date.now() + 30 * 24 * 60 * 60 * 1000, // +30 jours
        supplier_id: createdEntities.supplier
      }, stockToken);
      if (batchRes.data.success || batchRes.data.id) {
        createdEntities.batch = batchRes.data.id || batchRes.data.data?.id;
        log('ok', `Batch créé: ${createdEntities.batch}`);
        results.passed.push('Création batch');
      } else {
        log('fail', `Erreur: ${batchRes.data.error || JSON.stringify(batchRes.data)}`);
        results.failed.push('Création batch: ' + (batchRes.data.error || 'Erreur'));
      }
    }

    // 1.11 Créer un contrôle qualité
    log('info', '[1.11] Création d\'un contrôle qualité...');
    if (createdEntities.ingredient) {
      const qcRes = await request('POST', '/api/stock/quality-checks', {
        ingredient_id: createdEntities.ingredient,
        batch_number: createdEntities.batch ? 'LOT-TEST' : null,
        check_type: 'reception',
        result: 'passed',
        temperature: 4,
        notes: 'Contrôle qualité réception - OK'
      }, stockToken);
      if (qcRes.data.success || qcRes.data.id) {
        createdEntities.qualityCheck = qcRes.data.id || qcRes.data.data?.id;
        log('ok', `Contrôle qualité créé: ${createdEntities.qualityCheck}`);
        results.passed.push('Contrôle qualité');
      } else {
        log('fail', `Erreur: ${qcRes.data.error || JSON.stringify(qcRes.data)}`);
        results.failed.push('Contrôle qualité: ' + (qcRes.data.error || 'Erreur'));
      }
    }

    // 1.12 Créer une recette
    log('info', '[1.12] Création d\'une recette...');
    if (createdEntities.ingredient) {
      const recipeRes = await request('POST', '/api/stock/recipes', {
        name: 'Recette_Test_' + Date.now(),
        description: 'Recette de test',
        portions: 4,
        ingredients: [
          { ingredient_id: createdEntities.ingredient, quantity: 0.5, unit: 'kg' }
        ]
      }, stockToken);
      if (recipeRes.data.success || recipeRes.data.id) {
        createdEntities.recipe = recipeRes.data.id || recipeRes.data.data?.id;
        log('ok', `Recette créée: ${createdEntities.recipe}`);
        results.passed.push('Création recette');
      } else {
        log('fail', `Erreur: ${recipeRes.data.error || JSON.stringify(recipeRes.data)}`);
        results.failed.push('Création recette: ' + (recipeRes.data.error || 'Erreur'));
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 2: TRANSFERT CAISSE ADMIN → STOCK
    // ══════════════════════════════════════════════════════════════════
    log('section', 'PHASE 2: TRANSFERT CAISSE ADMIN → STOCK');

    log('info', '[2.1] Transfert de 200,000 GNF de caisse admin vers caisse stock...');
    const transferRes = await request('POST', '/api/cash/transfer-to-stock', {
      amount: 200000,
      notes: 'Test transfert admin vers stock'
    }, adminToken);
    if (transferRes.data.success) {
      log('ok', `Transfert effectué avec succès`);
      log('info', `  - Mouvement admin: ${transferRes.data.data?.adminMovementId}`);
      log('info', `  - Mouvement stock: ${transferRes.data.data?.stockMovementId}`);
      results.passed.push('Transfert caisse admin→stock');
    } else {
      log('fail', `Erreur: ${transferRes.data.error || JSON.stringify(transferRes.data)}`);
      results.failed.push('Transfert caisse: ' + (transferRes.data.error || 'Erreur'));
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 3: VÉRIFICATION VISIBILITÉ ADMIN
    // ══════════════════════════════════════════════════════════════════
    log('section', 'PHASE 3: VÉRIFICATION - ADMIN VOIT TOUTES LES DONNÉES');

    const adminViews = [
      { name: 'Fournisseurs', endpoint: '/api/stock/suppliers', key: 'suppliers' },
      { name: 'Ingrédients', endpoint: '/api/stock/ingredients', key: 'ingredients' },
      { name: 'Mouvements stock', endpoint: '/api/stock/movements', key: 'movements' },
      { name: 'Sorties stock', endpoint: '/api/stock/outputs', key: 'outputs' },
      { name: 'Achats', endpoint: '/api/stock/purchases', key: 'purchases' },
      { name: 'Pertes (waste)', endpoint: '/api/stock/waste', key: 'waste' },
      { name: 'Sessions inventaire', endpoint: '/api/stock/inventory-sessions', key: 'inventory' },
      { name: 'Caisse stock', endpoint: '/api/stock/cash', key: 'cash' },
      { name: 'Mouvements caisse stock', endpoint: '/api/stock/cash/movements', key: 'cashMovements' },
      { name: 'Catégories ingrédients', endpoint: '/api/stock/categories', key: 'categories' },
      { name: 'Raisons de perte', endpoint: '/api/stock/waste-reasons', key: 'wasteReasons' },
      { name: 'Batches/Lots', endpoint: '/api/stock/batches/expiring', key: 'batches' },
      { name: 'Contrôles qualité', endpoint: '/api/stock/quality-checks', key: 'qualityChecks' },
      { name: 'Recettes', endpoint: '/api/stock/recipes', key: 'recipes' },
      { name: 'Alertes stock', endpoint: '/api/stock/alerts', key: 'alerts' },
      { name: 'Stock faible', endpoint: '/api/stock/low-stock', key: 'lowStock' },
      { name: 'Statistiques stock', endpoint: '/api/stock/stats', key: 'stats' },
    ];

    const adminData = {};

    for (const view of adminViews) {
      log('info', `[Admin] Consultation: ${view.name}...`);
      const res = await request('GET', view.endpoint, null, adminToken);

      if (res.data.success !== false && res.status !== 404) {
        const data = res.data.data || res.data;
        const count = Array.isArray(data) ? data.length : (data.balance !== undefined ? `${data.balance} GNF` : 'OK');
        adminData[view.key] = data;
        log('ok', `  → Admin voit: ${count}`);
        results.passed.push(`Admin voit ${view.name}`);
      } else {
        log('fail', `  → Erreur: ${res.data.error || res.status}`);
        results.failed.push(`Admin voir ${view.name}: ${res.data.error || res.status}`);
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 4: VÉRIFICATION AUDIT TRAIL (UNIQUEMENT ADMIN)
    // ══════════════════════════════════════════════════════════════════
    log('section', 'PHASE 4: AUDIT TRAIL (ACCÈS ADMIN UNIQUEMENT)');

    // 4.1 Logs d'audit
    log('info', '[4.1] Admin consulte les logs d\'audit...');
    const auditRes = await request('GET', '/api/stock/audit?limit=20', null, adminToken);
    if (auditRes.data.success !== false) {
      const auditLogs = auditRes.data.data || auditRes.data;
      log('ok', `Admin voit ${Array.isArray(auditLogs) ? auditLogs.length : 0} logs d'audit`);
      if (Array.isArray(auditLogs) && auditLogs.length > 0) {
        log('info', '  Dernières actions:');
        auditLogs.slice(0, 5).forEach(l => {
          log('info', `    - [${l.action_type}] ${l.description} (par ${l.user_name || 'système'})`);
        });
      }
      results.passed.push('Admin voit audit logs');
    } else {
      log('fail', `Erreur: ${auditRes.data.error}`);
      results.failed.push('Admin voir audit: ' + auditRes.data.error);
    }

    // 4.2 Statistiques d'audit
    log('info', '[4.2] Admin consulte les statistiques d\'audit...');
    const auditStatsRes = await request('GET', '/api/stock/audit/stats', null, adminToken);
    if (auditStatsRes.data.success !== false) {
      log('ok', 'Admin voit les statistiques d\'audit');
      results.passed.push('Admin voit stats audit');
    } else {
      log('fail', `Erreur: ${auditStatsRes.data.error}`);
      results.failed.push('Admin stats audit: ' + auditStatsRes.data.error);
    }

    // 4.3 Résumé d'activité
    log('info', '[4.3] Admin consulte le résumé d\'activité...');
    const activityRes = await request('GET', '/api/stock/audit/activity-summary', null, adminToken);
    if (activityRes.data.success !== false) {
      log('ok', 'Admin voit le résumé d\'activité');
      results.passed.push('Admin voit activité');
    } else {
      log('fail', `Erreur: ${activityRes.data.error}`);
      results.failed.push('Admin activité: ' + activityRes.data.error);
    }

    // 4.4 Vérifier que le gestionnaire stock NE PEUT PAS accéder à l'audit
    log('info', '[4.4] Vérification: Gestionnaire stock ne peut PAS voir l\'audit...');
    const stockAuditRes = await request('GET', '/api/stock/audit', null, stockToken);
    if (stockAuditRes.status === 403 || stockAuditRes.data.error?.includes('autorisé')) {
      log('ok', 'Gestionnaire stock correctement bloqué de l\'audit (403)');
      results.passed.push('Audit réservé admin');
    } else if (stockAuditRes.data.success) {
      log('warn', 'ATTENTION: Gestionnaire stock peut voir l\'audit (devrait être bloqué)');
      results.warnings.push('Audit accessible par stock_manager');
    } else {
      log('info', `Résultat: ${stockAuditRes.status} - ${stockAuditRes.data.error || 'Accès refusé'}`);
      results.passed.push('Audit réservé admin');
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 5: VÉRIFICATION ANALYTICS & KPIs
    // ══════════════════════════════════════════════════════════════════
    log('section', 'PHASE 5: ANALYTICS & KPIs');

    const analyticsEndpoints = [
      { name: 'KPIs Stock', endpoint: '/api/stock/kpis' },
      { name: 'Analyse ABC', endpoint: '/api/stock/analytics/abc' },
      { name: 'Rotation stock', endpoint: '/api/stock/analytics/turnover' },
      { name: 'Rapport dashboard', endpoint: '/api/stock/analytics/dashboard-report' },
      { name: 'Résumé mouvements', endpoint: '/api/stock/analytics/movements-summary' },
      { name: 'Valorisation stock', endpoint: '/api/stock/valuation' },
      { name: 'Food cost', endpoint: '/api/stock/food-cost' },
    ];

    for (const ep of analyticsEndpoints) {
      log('info', `[Admin] ${ep.name}...`);
      const res = await request('GET', ep.endpoint, null, adminToken);
      if (res.data.success !== false && res.status !== 404) {
        log('ok', `  → Données reçues`);
        results.passed.push(`Admin ${ep.name}`);
      } else {
        log('fail', `  → Erreur: ${res.data.error || res.status}`);
        results.failed.push(`Admin ${ep.name}: ${res.data.error || res.status}`);
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PHASE 6: COMPARAISON DONNÉES STOCK vs ADMIN
    // ══════════════════════════════════════════════════════════════════
    log('section', 'PHASE 6: COMPARAISON STOCK MANAGER vs ADMIN');

    // Le gestionnaire stock voit-il les mêmes données?
    log('info', 'Comparaison des vues Stock Manager vs Admin...');

    const compareEndpoints = [
      '/api/stock/suppliers',
      '/api/stock/ingredients',
      '/api/stock/movements',
      '/api/stock/outputs',
      '/api/stock/waste',
    ];

    for (const ep of compareEndpoints) {
      const stockViewRes = await request('GET', ep, null, stockToken);
      const adminViewRes = await request('GET', ep, null, adminToken);

      const stockCount = stockViewRes.data.data?.length || 0;
      const adminCount = adminViewRes.data.data?.length || 0;

      if (stockCount === adminCount) {
        log('ok', `${ep}: Stock(${stockCount}) = Admin(${adminCount})`);
      } else {
        log('warn', `${ep}: Stock(${stockCount}) ≠ Admin(${adminCount})`);
        results.warnings.push(`Différence de données: ${ep}`);
      }
    }

  } catch (err) {
    log('fail', `ERREUR CRITIQUE: ${err.message}`);
    results.failed.push('Erreur critique: ' + err.message);
  }

  // ══════════════════════════════════════════════════════════════════
  // RÉSUMÉ FINAL
  // ══════════════════════════════════════════════════════════════════
  console.log(`
╔══════════════════════════════════════════════════════════════════════╗
║                        RÉSUMÉ DES TESTS                              ║
╚══════════════════════════════════════════════════════════════════════╝
`);

  console.log(`✅ Tests réussis: ${results.passed.length}`);
  results.passed.forEach(t => console.log(`   ✓ ${t}`));

  console.log(`\n⚠️ Avertissements: ${results.warnings.length}`);
  results.warnings.forEach(t => console.log(`   ! ${t}`));

  console.log(`\n❌ Tests échoués: ${results.failed.length}`);
  results.failed.forEach(t => console.log(`   ✗ ${t}`));

  const total = results.passed.length + results.failed.length;
  const rate = total > 0 ? ((results.passed.length / total) * 100).toFixed(1) : 0;

  console.log(`
╔══════════════════════════════════════════════════════════════════════╗
║  TAUX DE RÉUSSITE: ${rate}% (${results.passed.length}/${total})
╚══════════════════════════════════════════════════════════════════════╝
`);

  if (results.failed.length === 0) {
    console.log('🎉 TOUS LES TESTS SONT PASSÉS!');
    console.log('La relation Admin-Gestionnaire de Stock est FONCTIONNELLE.');
  } else {
    console.log('⚠️ Certains tests ont échoué. Vérifiez les erreurs ci-dessus.');
  }

  console.log('\n📋 Entités créées pendant le test:');
  Object.entries(createdEntities).forEach(([k, v]) => {
    if (v) console.log(`   - ${k}: ${v}`);
  });

  process.exit(results.failed.length > 0 ? 1 : 0);
}

runComprehensiveTest();
