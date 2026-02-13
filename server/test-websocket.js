#!/usr/bin/env node

/**
 * Script de test WebSocket pour le système restaurant-orders
 * Teste la connexion, les événements temps réel et la synchronisation
 */

const io = require('socket.io-client');
const http = require('http');

const SERVER_URL = 'http://localhost:3000';
let testsPassed = 0;
let testsFailed = 0;
let testsTotal = 0;

// Couleurs pour la console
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

function success(message) {
  testsPassed++;
  log(`✅ ${message}`, 'green');
}

function fail(message) {
  testsFailed++;
  log(`❌ ${message}`, 'red');
}

function info(message) {
  log(`ℹ️  ${message}`, 'cyan');
}

function test(name) {
  testsTotal++;
  log(`\n🧪 Test ${testsTotal}: ${name}`, 'blue');
}

// Helper pour faire des requêtes HTTP
function httpRequest(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, SERVER_URL);
    const options = {
      method,
      headers: data ? { 'Content-Type': 'application/json' } : {}
    };

    const req = http.request(url, options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          resolve(body);
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ==================== TESTS ====================

async function testWebSocketConnection() {
  test('Connexion WebSocket');

  return new Promise((resolve) => {
    const socket = io(SERVER_URL);

    socket.on('connect', () => {
      success('Client connecté au serveur WebSocket');
      success(`Socket ID: ${socket.id}`);
      socket.disconnect();
      resolve(true);
    });

    socket.on('connect_error', (error) => {
      fail(`Erreur de connexion: ${error.message}`);
      resolve(false);
    });

    setTimeout(() => {
      if (!socket.connected) {
        fail('Timeout: connexion WebSocket échouée');
        socket.disconnect();
        resolve(false);
      }
    }, 5000);
  });
}

async function testDeviceRegistration() {
  test('Enregistrement d\'un device');

  return new Promise((resolve) => {
    const socket = io(SERVER_URL);

    socket.on('connect', () => {
      const deviceInfo = {
        deviceId: 'test-kitchen-tablet-1',
        deviceType: 'kitchen',
        deviceName: 'Cuisine Principale'
      };

      socket.emit('register_device', deviceInfo);
      info(`Device envoyé: ${JSON.stringify(deviceInfo)}`);

      // Vérifier via l'API
      setTimeout(async () => {
        const health = await httpRequest('GET', '/health');
        if (health.connectedDevices.total === 1 &&
            health.connectedDevices.byType.kitchen === 1) {
          success('Device kitchen enregistré correctement');
          success(`Devices connectés: ${health.connectedDevices.total}`);
        } else {
          fail('Device non enregistré correctement');
        }
        socket.disconnect();
        resolve();
      }, 1000);
    });
  });
}

async function testMultipleDevicesConnection() {
  test('Connexion de plusieurs devices');

  return new Promise(async (resolve) => {
    const devices = [
      { socket: null, info: { deviceId: 'server-1', deviceType: 'server', deviceName: 'Serveur 1' } },
      { socket: null, info: { deviceId: 'server-2', deviceType: 'server', deviceName: 'Serveur 2' } },
      { socket: null, info: { deviceId: 'kitchen-1', deviceType: 'kitchen', deviceName: 'Cuisine' } },
      { socket: null, info: { deviceId: 'admin-1', deviceType: 'admin', deviceName: 'Admin' } }
    ];

    // Connecter tous les devices
    for (const device of devices) {
      device.socket = io(SERVER_URL);
      await new Promise(res => {
        device.socket.on('connect', () => {
          device.socket.emit('register_device', device.info);
          res();
        });
      });
    }

    await sleep(1000);

    // Vérifier
    const health = await httpRequest('GET', '/health');
    if (health.connectedDevices.total === 4 &&
        health.connectedDevices.byType.server === 2 &&
        health.connectedDevices.byType.kitchen === 1 &&
        health.connectedDevices.byType.admin === 1) {
      success(`4 devices connectés correctement`);
      success(`Serveurs: ${health.connectedDevices.byType.server}, Cuisine: ${health.connectedDevices.byType.kitchen}, Admin: ${health.connectedDevices.byType.admin}`);
    } else {
      fail('Nombre de devices incorrect');
    }

    // Déconnecter
    devices.forEach(d => d.socket.disconnect());
    resolve();
  });
}

async function testOrderCreatedEvent() {
  test('Événement order_created en temps réel');

  return new Promise(async (resolve) => {
    const kitchenSocket = io(SERVER_URL);

    kitchenSocket.on('connect', () => {
      kitchenSocket.emit('register_device', {
        deviceId: 'kitchen-test',
        deviceType: 'kitchen',
        deviceName: 'Cuisine Test'
      });
    });

    // Écouter l'événement
    kitchenSocket.on('order_created', (order) => {
      success('Événement order_created reçu');
      info(`Commande: ${order.id}, Table: ${order.table_number}, Total: ${order.total_amount}€`);
      info(`Items: ${order.items.length} article(s)`);

      if (order.table_number === 5 && order.items.length === 2) {
        success('Données de commande correctes');
      } else {
        fail('Données de commande incorrectes');
      }

      kitchenSocket.disconnect();
      resolve();
    });

    await sleep(1000);

    // Créer une commande via l'API
    info('Création d\'une commande via l\'API REST...');
    await httpRequest('POST', '/api/orders', {
      table_number: 5,
      total_amount: 25.50,
      items: [
        {
          menu_item_id: '8716990b-b33d-48e4-a47a-ac528e78ec2b',
          name: 'Pizza Margherita',
          category: 'Plats',
          quantity: 2,
          unit_price: 12.00,
          total_price: 24.00
        },
        {
          menu_item_id: '5e7f1480-ed64-4666-8896-b5c1c2e29cb8',
          name: 'Coca-Cola',
          category: 'Boissons',
          quantity: 1,
          unit_price: 3.50,
          total_price: 3.50,
          notes: 'Sans glace'
        }
      ],
      general_notes: 'Test WebSocket',
      device_id: 'test-api',
      server_name: 'Test'
    });
  });
}

async function testOrderUpdatedEvent() {
  test('Événement order_updated en temps réel');

  return new Promise(async (resolve) => {
    const serverSocket = io(SERVER_URL);

    serverSocket.on('connect', () => {
      serverSocket.emit('register_device', {
        deviceId: 'server-test',
        deviceType: 'server',
        deviceName: 'Serveur Test'
      });
    });

    // Écouter l'événement
    serverSocket.on('order_updated', (order) => {
      success('Événement order_updated reçu');
      info(`Commande: ${order.id}, Nouveau statut: ${order.status}`);

      if (order.status === 'preparing' && order.preparation_started_at) {
        success('Statut et timestamps mis à jour correctement');
      } else {
        fail('Statut ou timestamps incorrects');
      }

      serverSocket.disconnect();
      resolve();
    });

    await sleep(1000);

    // Récupérer une commande active
    const orders = await httpRequest('GET', '/api/orders/active');
    if (orders.data && orders.data.length > 0) {
      const orderId = orders.data[0].id;
      info(`Mise à jour de la commande ${orderId} à 'preparing'...`);

      await httpRequest('PATCH', `/api/orders/${orderId}/status`, {
        status: 'preparing'
      });
    } else {
      fail('Aucune commande active pour tester');
      serverSocket.disconnect();
      resolve();
    }
  });
}

async function testBroadcastToAllClients() {
  test('Broadcast à tous les clients connectés');

  return new Promise(async (resolve) => {
    const clients = [];
    let receivedCount = 0;
    const expectedCount = 3;

    // Créer 3 clients
    for (let i = 1; i <= 3; i++) {
      const socket = io(SERVER_URL);
      clients.push(socket);

      await new Promise(res => {
        socket.on('connect', () => {
          socket.emit('register_device', {
            deviceId: `client-${i}`,
            deviceType: 'kitchen',
            deviceName: `Client ${i}`
          });
          res();
        });
      });

      socket.on('menu_updated', (item) => {
        receivedCount++;
        info(`Client ${i} a reçu menu_updated: ${item.name}`);

        if (receivedCount === expectedCount) {
          success(`${expectedCount} clients ont reçu l'événement`);
          clients.forEach(c => c.disconnect());
          resolve();
        }
      });
    }

    await sleep(1000);

    // Mettre à jour un article du menu
    info('Mise à jour d\'un article du menu...');
    await httpRequest('PATCH', '/api/menu/8716990b-b33d-48e4-a47a-ac528e78ec2b', {
      price: 12.50,
      description: 'Pizza Margherita - UPDATED'
    });
  });
}

async function testDisconnection() {
  test('Déconnexion et nettoyage');

  return new Promise(async (resolve) => {
    const socket = io(SERVER_URL);

    socket.on('connect', () => {
      socket.emit('register_device', {
        deviceId: 'disconnect-test',
        deviceType: 'admin',
        deviceName: 'Disconnect Test'
      });
    });

    await sleep(1000);

    // Vérifier connexion
    let health = await httpRequest('GET', '/health');
    const beforeCount = health.connectedDevices.total;
    info(`Devices connectés avant: ${beforeCount}`);

    // Déconnecter
    socket.disconnect();
    await sleep(1000);

    // Vérifier déconnexion
    health = await httpRequest('GET', '/health');
    const afterCount = health.connectedDevices.total;
    info(`Devices connectés après: ${afterCount}`);

    if (afterCount === beforeCount - 1) {
      success('Device déconnecté et nettoyé correctement');
    } else {
      fail('Nettoyage après déconnexion échoué');
    }

    resolve();
  });
}

async function testSyncOrder() {
  test('Synchronisation de commande');

  return new Promise(async (resolve) => {
    const socket = io(SERVER_URL);

    socket.on('connect', () => {
      socket.emit('register_device', {
        deviceId: 'sync-test',
        deviceType: 'server',
        deviceName: 'Sync Test'
      });
    });

    socket.on('order_synced', (response) => {
      success('Événement order_synced reçu');
      info(`Commande synchronisée: ${response.order.id}`);

      if (response.success && response.order.synced === 1) {
        success('Commande marquée comme synchronisée');
      } else {
        fail('Synchronisation échouée');
      }

      socket.disconnect();
      resolve();
    });

    await sleep(1000);

    // Envoyer une commande à synchroniser
    const order = {
      id: 'sync-' + Date.now(),
      table_number: 7,
      total_amount: 15.00,
      items: [{
        menu_item_id: '5e7f1480-ed64-4666-8896-b5c1c2e29cb8',
        name: 'Coca-Cola',
        category: 'Boissons',
        quantity: 1,
        unit_price: 3.50,
        total_price: 3.50
      }],
      device_id: 'sync-test',
      server_name: 'Sync',
      status: 'new',
      priority: 0,
      created_at: Date.now(),
      updated_at: Date.now()
    };

    info('Envoi d\'une commande pour synchronisation...');
    socket.emit('sync_order', order);
  });
}

// ==================== EXÉCUTION ====================

async function runAllTests() {
  log('\n' + '='.repeat(60), 'cyan');
  log('🧪 TESTS WEBSOCKET - RESTAURANT ORDERS', 'cyan');
  log('='.repeat(60) + '\n', 'cyan');

  try {
    await testWebSocketConnection();
    await sleep(500);

    await testDeviceRegistration();
    await sleep(500);

    await testMultipleDevicesConnection();
    await sleep(500);

    await testOrderCreatedEvent();
    await sleep(500);

    await testOrderUpdatedEvent();
    await sleep(500);

    await testBroadcastToAllClients();
    await sleep(500);

    await testSyncOrder();
    await sleep(500);

    await testDisconnection();

  } catch (error) {
    fail(`Erreur critique: ${error.message}`);
    console.error(error);
  }

  // Résumé
  log('\n' + '='.repeat(60), 'cyan');
  log('📊 RÉSUMÉ DES TESTS', 'cyan');
  log('='.repeat(60), 'cyan');
  log(`Total: ${testsTotal} tests`, 'blue');
  log(`✅ Réussis: ${testsPassed}`, 'green');
  log(`❌ Échoués: ${testsFailed}`, 'red');
  log(`📈 Taux de réussite: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1)}%`, 'yellow');
  log('='.repeat(60) + '\n', 'cyan');

  process.exit(testsFailed > 0 ? 1 : 0);
}

// Démarrer les tests
runAllTests();
