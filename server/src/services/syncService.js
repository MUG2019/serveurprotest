/**
 * Service de synchronisation bidirectionnelle avec le serveur de licences
 * - Push : envoie les changements admin locaux vers le cloud
 * - Pull : récupère les changements admin faits depuis le portail web
 * - Stats : envoie les statistiques agrégées (comportement existant)
 * Fonctionne en mode hors ligne avec synchronisation périodique quand connecté
 */

const https = require('https');
const http = require('http');

// URL du serveur de licences (configurable via variable d'environnement)
const LICENSE_SERVER_URL = process.env.LICENSE_SERVER_URL || 'http://localhost:4000';

// Intervalle de synchronisation (par défaut: 1 minute pour réactivité admin)
const SYNC_INTERVAL = parseInt(process.env.SYNC_INTERVAL) || 60 * 1000;

// Intervalle de retry en cas d'échec (par défaut: 30 secondes)
const RETRY_INTERVAL = parseInt(process.env.SYNC_RETRY_INTERVAL) || 30 * 1000;

class SyncService {
  constructor(db) {
    this.db = db;
    this.syncTimer = null;
    this.isOnline = false;
    this.lastSyncAttempt = null;
    this.consecutiveFailures = 0;
    this.initialSyncDone = false;
  }

  /**
   * Démarre le service de synchronisation périodique
   */
  start() {
    console.log('Service de synchronisation démarré');
    console.log(`   URL serveur licences: ${LICENSE_SERVER_URL}`);
    console.log(`   Intervalle de sync: ${SYNC_INTERVAL / 1000}s`);

    // Première synchronisation au démarrage (délai de 10s pour laisser le serveur démarrer)
    setTimeout(() => this.sync(), 10000);

    // Synchronisation périodique
    this.syncTimer = setInterval(() => this.sync(), SYNC_INTERVAL);
  }

  /**
   * Arrête le service de synchronisation
   */
  stop() {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    console.log('Service de synchronisation arrêté');
  }

  /**
   * Effectue une synchronisation complète (push + pull + stats)
   */
  async sync() {
    const licenseKey = this.db.getConfig('license_key');

    if (!licenseKey) {
      console.log('Sync ignorée: Pas de licence configurée');
      return { success: false, reason: 'no_license' };
    }

    this.lastSyncAttempt = Date.now();

    try {
      console.log('Synchronisation en cours...');

      // Phase 0: Sync initiale complète si jamais faite
      if (!this.initialSyncDone && !this.db.getSyncState('initial_sync_done')) {
        await this.performFullSync(licenseKey);
        this.db.setSyncState('initial_sync_done', '1');
        this.initialSyncDone = true;
        console.log('   Sync initiale complète effectuée');
      }

      // Phase 1: Push - envoyer les changements locaux vers le cloud
      await this.pushLocalChanges(licenseKey);

      // Phase 2: Pull - récupérer les changements cloud (portail web)
      await this.pullCloudChanges(licenseKey);

      // Phase 3: Sync stats/licence (comportement existant)
      await this.syncLicenseAndStats(licenseKey);

      // Marquer la synchronisation réussie
      this.db.setConfig('last_sync_success', String(Date.now()));
      this.isOnline = true;
      this.consecutiveFailures = 0;

      console.log('Synchronisation réussie');
      return { success: true };

    } catch (error) {
      this.isOnline = false;
      this.consecutiveFailures++;
      this.db.setConfig('last_sync_error', error.message);
      this.db.setConfig('last_sync_error_time', String(Date.now()));

      console.log(`Synchronisation échouée: ${error.message}`);
      console.log(`   Mode hors ligne actif. Tentatives échouées: ${this.consecutiveFailures}`);

      return { success: false, error: error.message };
    }
  }

  /**
   * Phase 0: Sync initiale - envoie un snapshot complet de toutes les données admin
   */
  async performFullSync(licenseKey) {
    const snapshot = this.db.collectAdminSnapshot();

    await this.callLicenseServer('/api/sync/full', {
      licenseKey,
      snapshot
    }, licenseKey);
  }

  /**
   * Phase 1: Push - envoie les changements locaux non-pushés
   */
  async pushLocalChanges(licenseKey) {
    const unpushed = this.db.getUnpushedChanges();

    if (unpushed.length === 0) return;

    console.log(`   Push: ${unpushed.length} changement(s) local(aux) à envoyer`);

    const localVersion = this.db.getNextSyncVersion() - 1;

    const result = await this.callLicenseServer('/api/sync/push', {
      licenseKey,
      localVersion,
      changes: unpushed
    }, licenseKey);

    if (result.success) {
      // Marquer les changements comme poussés
      const ids = unpushed.map(c => c.id);
      this.db.markChangesPushed(ids);
      console.log(`   Push: ${result.applied} changement(s) appliqué(s), ${result.conflicts || 0} conflit(s)`);
    }
  }

  /**
   * Phase 2: Pull - récupère les changements cloud (admin portail)
   */
  async pullCloudChanges(licenseKey) {
    const lastCloudVersion = parseInt(this.db.getSyncState('last_cloud_version') || '0');

    const result = await this.callLicenseServerGet(
      `/api/sync/pull?since_version=${lastCloudVersion}`,
      licenseKey
    );

    if (result.success && result.changes && result.changes.length > 0) {
      console.log(`   Pull: ${result.changes.length} changement(s) cloud à appliquer`);
      this.applyCloudChanges(result.changes);
      this.db.setSyncState('last_cloud_version', String(result.cloudVersion));
      console.log(`   Pull: Changements appliqués avec succès`);
    }
  }

  /**
   * Applique les changements reçus du cloud (portail admin) à la DB locale
   */
  applyCloudChanges(changes) {
    for (const change of changes) {
      try {
        const { entityType, entityId, action, data } = change;

        switch (entityType) {
          case 'menu_item':
            if (action === 'create') this.db.createMenuItem(data);
            else if (action === 'update') this.db.updateMenuItem(entityId, data);
            else if (action === 'delete') this.db.deleteMenuItem(entityId);
            break;

          case 'category':
            if (action === 'create') this.db.createCategory(data);
            else if (action === 'update') this.db.updateCategory(entityId, data);
            else if (action === 'delete') this.db.deleteCategory(entityId);
            break;

          case 'user':
            if (action === 'create') this.db.createUser(data);
            else if (action === 'update') this.db.updateUser(entityId, data);
            else if (action === 'delete') this.db.deleteUser(entityId);
            break;

          case 'zone':
            if (action === 'create') this.db.createZone(data);
            else if (action === 'update') this.db.updateZone(entityId, data);
            else if (action === 'delete') this.db.deleteZone(entityId);
            break;

          case 'table':
            if (action === 'create') this.db.createTable(data);
            else if (action === 'update') this.db.updateTable(entityId, data);
            else if (action === 'delete') this.db.deleteTable(entityId);
            break;

          case 'payment_method':
            if (action === 'create') this.db.createPaymentMethod(data);
            else if (action === 'update') this.db.updatePaymentMethod(entityId, data);
            else if (action === 'delete') this.db.deletePaymentMethod(entityId);
            break;

          case 'expense_category':
            if (action === 'create') this.db.createExpenseCategory(data);
            else if (action === 'update') this.db.updateExpenseCategory(entityId, data);
            else if (action === 'delete') this.db.deleteExpenseCategory(entityId);
            break;

          case 'expense':
            if (action === 'create') this.db.createExpense(data);
            else if (action === 'update') this.db.updateExpense(entityId, data);
            else if (action === 'delete') this.db.deleteExpense(entityId);
            break;

          case 'ingredient':
            if (action === 'create') this.db.createIngredient(data);
            else if (action === 'update') this.db.updateIngredient(entityId, data);
            break;

          case 'modifier_group':
            if (action === 'create') this.db.createModifierGroup(data);
            else if (action === 'update') this.db.updateModifierGroup(entityId, data);
            else if (action === 'delete') this.db.deleteModifierGroup(entityId);
            break;

          case 'modifier':
            if (action === 'create') this.db.createModifier(data);
            else if (action === 'update') this.db.updateModifier(entityId, data);
            else if (action === 'delete') this.db.deleteModifier(entityId);
            break;

          case 'allergen':
            if (action === 'create') this.db.createAllergen(data);
            else if (action === 'update') this.db.updateAllergen(entityId, data);
            else if (action === 'delete') this.db.deleteAllergen(entityId);
            break;

          case 'settings':
            if (action === 'update' && data) this.db.updateRestaurantInfo(data);
            break;

          default:
            console.log(`   Type d'entité inconnu: ${entityType}`);
        }
      } catch (err) {
        console.log(`   Erreur application changement ${change.entityType}/${change.entityId}: ${err.message}`);
      }
    }
  }

  /**
   * Phase 3: Sync licence et statistiques (comportement existant)
   */
  async syncLicenseAndStats(licenseKey) {
    const stats = this.collectLocalStats();

    const result = await this.callLicenseServer('/api/licenses/sync', {
      licenseKey,
      stats,
      lastSyncTimestamp: this.db.getConfig('last_sync_timestamp')
    }, licenseKey);

    if (!result.success) {
      throw new Error(result.error || 'Sync licence échouée');
    }

    // Appliquer les mises à jour de licence/restaurant
    await this.applyLicenseUpdates(result);

    this.db.setConfig('last_sync_timestamp', String(result.serverTimestamp || Date.now()));
  }

  /**
   * Applique les mises à jour reçues du serveur de licences
   */
  async applyLicenseUpdates(data) {
    // Mettre à jour les informations du restaurant
    if (data.restaurant) {
      const currentInfo = this.db.getRestaurantInfo();
      const newInfo = {
        name: data.restaurant.name,
        address: data.restaurant.address,
        phone: data.restaurant.phone,
        email: data.restaurant.email,
        currency: data.restaurant.currency
      };

      const hasChanges = Object.keys(newInfo).some(key =>
        newInfo[key] !== undefined && newInfo[key] !== currentInfo[key]
      );

      if (hasChanges) {
        this.db.updateRestaurantInfo(newInfo);
        console.log('   Informations établissement mises à jour');
      }

      if (data.restaurant.establishmentType) {
        const currentType = this.db.getConfig('establishment_type');
        if (currentType !== data.restaurant.establishmentType) {
          this.db.setConfig('establishment_type', data.restaurant.establishmentType);
        }
      }
    }

    // Mettre à jour les identifiants admin si changés
    if (data.admin && data.admin.username && data.admin.passwordHash) {
      const existingAdmin = this.db.getUserByUsername(data.admin.username);

      if (existingAdmin) {
        if (existingAdmin.password_hash !== data.admin.passwordHash) {
          this.db.updateUser(existingAdmin.id, {
            password_hash: data.admin.passwordHash,
            full_name: data.admin.fullName || existingAdmin.full_name
          });
        }
      } else {
        const oldAdminUsername = this.db.getConfig('admin_username');
        if (oldAdminUsername && oldAdminUsername !== data.admin.username) {
          const oldAdmin = this.db.getUserByUsername(oldAdminUsername);
          if (oldAdmin) {
            this.db.updateUser(oldAdmin.id, { is_active: 0 });
          }
        }

        this.db.createUser({
          username: data.admin.username,
          password_hash: data.admin.passwordHash,
          full_name: data.admin.fullName || 'Administrateur',
          role: 'admin'
        });
        this.db.setConfig('admin_username', data.admin.username);
      }
    }

    // Mettre à jour les limites de licence
    if (data.limits) {
      if (data.limits.maxUsers != null) this.db.setConfig('max_users', String(data.limits.maxUsers));
      if (data.limits.maxTables != null) this.db.setConfig('max_tables', String(data.limits.maxTables));
      if (data.limits.plan != null) this.db.setConfig('plan', data.limits.plan);
    }

    // Mettre à jour le statut de licence
    if (data.license) {
      const currentStatus = this.db.getConfig('license_status');
      if (data.license.status !== currentStatus) {
        this.db.setConfig('license_status', data.license.status);
        if (data.license.status === 'suspended' || data.license.status === 'revoked') {
          console.log('   ATTENTION: La licence a été ' +
            (data.license.status === 'suspended' ? 'suspendue' : 'révoquée'));
        }
      }
    }
  }

  /**
   * Collecte les statistiques locales pour envoi au serveur de licences
   */
  collectLocalStats() {
    try {
      const stats = this.db.getDashboardStats ? this.db.getDashboardStats() : {};
      const userCount = this.db.getAllUsers ? this.db.getAllUsers().length : 0;
      const tableCount = this.db.getAllTables ? this.db.getAllTables().length : 0;
      const menuCount = this.db.getAllMenuItems ? this.db.getAllMenuItems().length : 0;

      return {
        totalOrders: stats.totalOrders || 0,
        totalRevenue: stats.totalRevenue || 0,
        totalUsers: userCount,
        totalTables: tableCount,
        totalMenuItems: menuCount,
        appVersion: process.env.APP_VERSION || '1.0.0'
      };
    } catch (error) {
      console.log('   Erreur collecte stats:', error.message);
      return {};
    }
  }

  /**
   * Vérifie si le système est en ligne
   */
  isSystemOnline() {
    return this.isOnline;
  }

  /**
   * Retourne le statut de synchronisation
   */
  getSyncStatus() {
    return {
      isOnline: this.isOnline,
      lastSyncSuccess: this.db.getConfig('last_sync_success'),
      lastSyncError: this.db.getConfig('last_sync_error'),
      lastSyncErrorTime: this.db.getConfig('last_sync_error_time'),
      consecutiveFailures: this.consecutiveFailures,
      licenseStatus: this.db.getConfig('license_status'),
      pendingChanges: this.db.getUnpushedChanges().length,
      lastCloudVersion: this.db.getSyncState('last_cloud_version') || '0'
    };
  }

  /**
   * Force une synchronisation immédiate
   */
  async forceSync() {
    return await this.sync();
  }

  /**
   * Appeler le serveur de licences (POST)
   */
  callLicenseServer(endpoint, data, licenseKey) {
    return new Promise((resolve, reject) => {
      const url = new URL(endpoint, LICENSE_SERVER_URL);
      const isHttps = url.protocol === 'https:';
      const httpModule = isHttps ? https : http;

      const postData = JSON.stringify(data);

      const options = {
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          'X-License-Key': licenseKey || data.licenseKey,
          'X-Hardware-Id': this.db.getConfig('hardware_id') || ''
        },
        timeout: 30000
      };

      const req = httpModule.request(options, (res) => {
        let body = '';

        res.on('data', (chunk) => {
          body += chunk;
        });

        res.on('end', () => {
          try {
            const result = JSON.parse(body);
            resolve(result);
          } catch (e) {
            reject(new Error('Réponse invalide du serveur de licences'));
          }
        });
      });

      req.on('error', (error) => {
        reject(new Error(`Connexion impossible: ${error.message}`));
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Timeout de connexion'));
      });

      req.write(postData);
      req.end();
    });
  }

  /**
   * Appeler le serveur de licences (GET)
   */
  callLicenseServerGet(endpoint, licenseKey) {
    return new Promise((resolve, reject) => {
      const url = new URL(endpoint, LICENSE_SERVER_URL);
      const isHttps = url.protocol === 'https:';
      const httpModule = isHttps ? https : http;

      const options = {
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + url.search,
        method: 'GET',
        headers: {
          'X-License-Key': licenseKey,
          'X-Hardware-Id': this.db.getConfig('hardware_id') || ''
        },
        timeout: 30000
      };

      const req = httpModule.request(options, (res) => {
        let body = '';

        res.on('data', (chunk) => {
          body += chunk;
        });

        res.on('end', () => {
          try {
            const result = JSON.parse(body);
            resolve(result);
          } catch (e) {
            reject(new Error('Réponse invalide du serveur de licences'));
          }
        });
      });

      req.on('error', (error) => {
        reject(new Error(`Connexion impossible: ${error.message}`));
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Timeout de connexion'));
      });

      req.end();
    });
  }
}

module.exports = SyncService;
