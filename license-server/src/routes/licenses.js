/**
 * Routes API pour les licences
 */

const express = require('express');
const router = express.Router();
const licenseService = require('../services/licenseService');
const restaurantService = require('../services/restaurantService');
const { authenticateAdmin, authenticateLicense } = require('../middleware/auth');

// Valider une licence (appelé par l'app desktop)
router.post('/validate', async (req, res) => {
  try {
    const { licenseKey, hardwareId, deviceInfo } = req.body;

    if (!licenseKey) {
      return res.status(400).json({ error: 'Clé de licence requise' });
    }

    const result = licenseService.validateLicense(licenseKey, hardwareId);

    if (!result.valid) {
      return res.status(403).json(result);
    }

    res.json(result);
  } catch (error) {
    console.error('Erreur validation licence:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Activer une licence et récupérer les identifiants admin du restaurant
// Appelé par le serveur restaurant lors de sa première configuration
router.post('/activate', async (req, res) => {
  try {
    const { licenseKey, hardwareId, deviceInfo } = req.body;

    if (!licenseKey) {
      return res.status(400).json({ error: 'Clé de licence requise' });
    }

    // Valider la licence
    const result = licenseService.validateLicense(licenseKey, hardwareId);

    if (!result.valid) {
      return res.status(403).json({
        success: false,
        error: result.error || 'Licence invalide'
      });
    }

    // Récupérer les identifiants admin du restaurant
    const credentials = restaurantService.getAdminCredentialsByLicenseKey(licenseKey);

    if (!credentials) {
      return res.status(404).json({
        success: false,
        error: 'Restaurant non trouvé ou inactif'
      });
    }

    // Vérifier que les identifiants admin ont été définis
    if (!credentials.adminUsername || !credentials.adminPasswordHash) {
      return res.status(400).json({
        success: false,
        error: 'Les identifiants admin n\'ont pas été configurés pour ce restaurant. Contactez votre administrateur.'
      });
    }

    res.json({
      success: true,
      license: result.license,
      restaurant: {
        id: credentials.restaurantId,
        name: credentials.restaurantName,
        ownerName: credentials.ownerName,
        establishmentType: credentials.establishmentType,
        email: credentials.email,
        phone: credentials.phone,
        address: credentials.address,
        country: credentials.country,
        city: credentials.city,
        currency: credentials.currency
      },
      admin: {
        username: credentials.adminUsername,
        passwordHash: credentials.adminPasswordHash,
        fullName: credentials.ownerName || 'Administrateur'
      },
      limits: {
        maxUsers: credentials.maxUsers,
        maxTables: credentials.maxTables,
        plan: credentials.plan
      }
    });
  } catch (error) {
    console.error('Erreur activation licence:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Synchroniser les statistiques et récupérer les mises à jour (appelé par l'app desktop/serveur restaurant)
router.post('/sync', authenticateLicense, async (req, res) => {
  try {
    const { stats, lastSyncTimestamp } = req.body;
    const license = req.license;

    // Enregistrer les statistiques si fournies
    if (stats) {
      restaurantService.recordStats(license.restaurant_id, license.id, stats);
    }

    // Récupérer les informations à jour du restaurant
    const credentials = restaurantService.getAdminCredentialsByLicenseKey(license.license_key);

    // Renvoyer les infos de licence mises à jour + infos restaurant
    const result = licenseService.validateLicense(license.license_key, license.hardware_id);

    res.json({
      success: true,
      license: result.license,
      restaurant: credentials ? {
        id: credentials.restaurantId,
        name: credentials.restaurantName,
        ownerName: credentials.ownerName,
        establishmentType: credentials.establishmentType,
        email: credentials.email,
        phone: credentials.phone,
        address: credentials.address,
        country: credentials.country,
        city: credentials.city,
        currency: credentials.currency
      } : null,
      admin: credentials ? {
        username: credentials.adminUsername,
        passwordHash: credentials.adminPasswordHash,
        fullName: credentials.ownerName || 'Administrateur'
      } : null,
      limits: credentials ? {
        maxUsers: credentials.maxUsers,
        maxTables: credentials.maxTables,
        plan: credentials.plan
      } : null,
      serverTimestamp: Date.now()
    });
  } catch (error) {
    console.error('Erreur sync:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// === Routes Admin ===

// Obtenir toutes les licences
router.get('/', authenticateAdmin, (req, res) => {
  try {
    const { getDatabase } = require('../services/database');
    const db = getDatabase();

    const licenses = db.prepare(`
      SELECT l.*, r.name as restaurant_name, r.is_active as restaurant_active
      FROM licenses l
      JOIN restaurants r ON l.restaurant_id = r.id
      ORDER BY l.created_at DESC
    `).all();

    res.json(licenses);
  } catch (error) {
    console.error('Erreur:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Créer une licence
router.post('/', authenticateAdmin, (req, res) => {
  try {
    const { restaurantId, plan, durationMonths, maxUsers, maxTables, features } = req.body;

    if (!restaurantId) {
      return res.status(400).json({ error: 'Restaurant ID requis' });
    }

    const license = licenseService.createLicense(restaurantId, {
      plan,
      durationMonths,
      maxUsers,
      maxTables,
      features
    });

    res.status(201).json(license);
  } catch (error) {
    console.error('Erreur création licence:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Obtenir une licence
router.get('/:id', authenticateAdmin, (req, res) => {
  try {
    const license = licenseService.getLicenseById(req.params.id);

    if (!license) {
      return res.status(404).json({ error: 'Licence non trouvée' });
    }

    res.json(license);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Suspendre une licence
router.post('/:id/suspend', authenticateAdmin, (req, res) => {
  try {
    const { reason } = req.body;
    licenseService.suspendLicense(req.params.id, reason);
    res.json({ success: true, message: 'Licence suspendue' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Réactiver une licence
router.post('/:id/activate', authenticateAdmin, (req, res) => {
  try {
    licenseService.activateLicense(req.params.id);
    res.json({ success: true, message: 'Licence réactivée' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Révoquer une licence
router.post('/:id/revoke', authenticateAdmin, (req, res) => {
  try {
    licenseService.revokeLicense(req.params.id);
    res.json({ success: true, message: 'Licence révoquée' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Renouveler une licence
router.post('/:id/renew', authenticateAdmin, (req, res) => {
  try {
    const { months } = req.body;
    const result = licenseService.renewLicense(req.params.id, months || 12);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Transférer une licence (changer de hardware)
router.post('/:id/transfer', authenticateAdmin, (req, res) => {
  try {
    const { newHardwareId, reason } = req.body;

    if (!newHardwareId) {
      // Si pas de nouveau hardware ID, on réinitialise simplement
      const { getDatabase } = require('../services/database');
      const db = getDatabase();
      db.prepare('UPDATE licenses SET hardware_id = NULL WHERE id = ?').run(req.params.id);
      return res.json({ success: true, message: 'Licence réinitialisée, prête pour activation' });
    }

    licenseService.transferLicense(req.params.id, newHardwareId, reason);
    res.json({ success: true, message: 'Licence transférée' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

module.exports = router;
