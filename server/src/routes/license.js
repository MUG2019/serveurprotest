/**
 * Routes de gestion de licence
 * Permet d'activer le serveur restaurant avec une clé de licence
 * et de récupérer les identifiants admin depuis le serveur de licences
 */

const express = require('express');
const router = express.Router();
const https = require('https');
const http = require('http');

// URL du serveur de licences (configurable via variable d'environnement)
const LICENSE_SERVER_URL = process.env.LICENSE_SERVER_URL || 'http://localhost:4000';

// Référence au service de synchronisation (sera injecté)
let syncServiceRef = null;

module.exports = function(db, options = {}) {
  // Récupérer le syncService si fourni
  syncServiceRef = options.syncService || null;

  /**
   * Activer le serveur restaurant avec une clé de licence
   * Récupère les identifiants admin depuis le serveur de licences
   * et crée l'utilisateur admin local
   */
  router.post('/activate', async (req, res) => {
    try {
      const { licenseKey, hardwareId } = req.body;

      if (!licenseKey) {
        return res.status(400).json({
          success: false,
          error: 'Clé de licence requise'
        });
      }

      // Vérifier si le serveur est déjà activé
      const existingConfig = db.getConfig('license_key');
      if (existingConfig) {
        return res.status(400).json({
          success: false,
          error: 'Ce serveur est déjà activé. Contactez l\'administrateur pour réinitialiser.'
        });
      }

      // Appeler le serveur de licences pour activer et récupérer les identifiants
      const activationResult = await callLicenseServer('/api/licenses/activate', {
        licenseKey,
        hardwareId: hardwareId || generateHardwareId()
      });

      if (!activationResult.success) {
        return res.status(403).json({
          success: false,
          error: activationResult.error || 'Activation échouée'
        });
      }

      // Supprimer tous les anciens utilisateurs (nouvel établissement = nouveaux utilisateurs)
      const deletedUsers = db.deleteAllUsers();
      if (deletedUsers > 0) {
        console.log(`🗑️ Anciens utilisateurs supprimés: ${deletedUsers}`);
      }

      // Créer le nouvel admin avec les identifiants du serveur de licences
      db.createUser({
        username: activationResult.admin.username,
        password_hash: activationResult.admin.passwordHash,
        full_name: activationResult.admin.fullName || 'Administrateur',
        role: 'admin'
      });
      console.log(`✅ Admin "${activationResult.admin.username}" créé avec succès`)

      // Sauvegarder la configuration de licence
      db.setConfig('license_key', licenseKey);
      db.setConfig('license_status', 'active');
      db.setConfig('restaurant_id', activationResult.restaurant.id);
      db.setConfig('restaurant_name', activationResult.restaurant.name);
      db.setConfig('max_users', String(activationResult.limits.maxUsers));
      db.setConfig('max_tables', String(activationResult.limits.maxTables));
      db.setConfig('plan', activationResult.limits.plan);
      db.setConfig('activated_at', String(Date.now()));

      // Mettre à jour les informations du restaurant avec les données du serveur de licences
      const restaurantInfo = {
        name: activationResult.restaurant.name,
        address: activationResult.restaurant.address,
        phone: activationResult.restaurant.phone,
        email: activationResult.restaurant.email,
        currency: activationResult.restaurant.currency || 'GNF'
      };
      db.updateRestaurantInfo(restaurantInfo);
      console.log(`✅ Informations restaurant synchronisées: ${activationResult.restaurant.name}`);

      res.json({
        success: true,
        message: 'Serveur activé avec succès',
        restaurant: activationResult.restaurant,
        admin: {
          username: activationResult.admin.username
        },
        limits: activationResult.limits
      });

    } catch (error) {
      console.error('Erreur activation licence:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Erreur lors de l\'activation'
      });
    }
  });

  /**
   * Vérifier le statut de la licence
   */
  router.get('/status', (req, res) => {
    try {
      const licenseKey = db.getConfig('license_key');
      const licenseStatus = db.getConfig('license_status');
      const restaurantName = db.getConfig('restaurant_name');
      const plan = db.getConfig('plan');
      const activatedAt = db.getConfig('activated_at');
      const maxUsers = db.getConfig('max_users');
      const maxTables = db.getConfig('max_tables');

      if (!licenseKey) {
        return res.json({
          success: true,
          activated: false,
          message: 'Serveur non activé'
        });
      }

      // Récupérer le statut de synchronisation
      const syncStatus = syncServiceRef ? syncServiceRef.getSyncStatus() : null;

      res.json({
        success: true,
        activated: true,
        licenseStatus,
        restaurantName,
        plan,
        maxUsers: maxUsers ? parseInt(maxUsers) : null,
        maxTables: maxTables ? parseInt(maxTables) : null,
        activatedAt: activatedAt ? parseInt(activatedAt) : null,
        sync: syncStatus
      });

    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  });

  /**
   * Forcer une synchronisation manuelle
   */
  router.post('/sync', async (req, res) => {
    try {
      const licenseKey = db.getConfig('license_key');

      if (!licenseKey) {
        return res.status(400).json({
          success: false,
          error: 'Serveur non activé'
        });
      }

      if (!syncServiceRef) {
        return res.status(500).json({
          success: false,
          error: 'Service de synchronisation non disponible'
        });
      }

      const result = await syncServiceRef.forceSync();

      res.json({
        success: result.success,
        message: result.success ? 'Synchronisation réussie' : 'Synchronisation échouée',
        error: result.error || null,
        syncStatus: syncServiceRef.getSyncStatus()
      });

    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  });

  /**
   * Réinitialiser le serveur (désactiver la licence)
   * Permet d'activer un nouvel établissement
   */
  router.post('/reset', async (req, res) => {
    try {
      const { confirmReset } = req.body;

      if (confirmReset !== 'RESET_SERVER') {
        return res.status(400).json({
          success: false,
          error: 'Confirmation requise. Envoyez { "confirmReset": "RESET_SERVER" }'
        });
      }

      // Arrêter la synchronisation si active
      if (syncServiceRef) {
        syncServiceRef.stop();
      }

      // Supprimer toutes les configurations de licence
      const configsToDelete = [
        'license_key',
        'license_status',
        'restaurant_id',
        'restaurant_name',
        'max_users',
        'max_tables',
        'plan',
        'activated_at',
        'last_sync_success',
        'last_sync_error',
        'admin_username',
        'establishment_type'
      ];

      for (const key of configsToDelete) {
        db.deleteConfig(key);
      }

      // Réinitialiser les informations du restaurant
      db.updateRestaurantInfo({
        name: 'Mon Restaurant',
        address: null,
        phone: null,
        email: null,
        currency: 'GNF'
      });

      // Supprimer tous les utilisateurs de l'ancien établissement
      const deletedUsers = db.deleteAllUsers();
      console.log(`🗑️ ${deletedUsers} utilisateur(s) supprimé(s)`);

      console.log('🔄 Serveur réinitialisé - Prêt pour une nouvelle activation');

      res.json({
        success: true,
        message: 'Serveur réinitialisé. Vous pouvez maintenant activer une nouvelle licence.'
      });

    } catch (error) {
      console.error('Erreur réinitialisation:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Erreur lors de la réinitialisation'
      });
    }
  });

  /**
   * Récupérer les informations du restaurant (synchronisées)
   */
  router.get('/restaurant-info', (req, res) => {
    try {
      const restaurantInfo = db.getRestaurantInfo();
      const syncStatus = syncServiceRef ? syncServiceRef.getSyncStatus() : null;

      res.json({
        success: true,
        restaurant: restaurantInfo,
        sync: {
          isOnline: syncStatus?.isOnline || false,
          lastSync: syncStatus?.lastSyncSuccess || null
        }
      });

    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  });

  return router;
};

/**
 * Appeler le serveur de licences
 */
function callLicenseServer(endpoint, data) {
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
        'Content-Length': Buffer.byteLength(postData)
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
      reject(new Error(`Impossible de contacter le serveur de licences: ${error.message}`));
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout lors de la connexion au serveur de licences'));
    });

    req.write(postData);
    req.end();
  });
}

/**
 * Générer un ID hardware unique pour cette machine
 */
function generateHardwareId() {
  const os = require('os');
  const crypto = require('crypto');

  const info = [
    os.hostname(),
    os.platform(),
    os.arch(),
    os.cpus()[0]?.model || 'unknown',
    os.totalmem()
  ].join('|');

  return crypto.createHash('sha256').update(info).digest('hex').substring(0, 32);
}
