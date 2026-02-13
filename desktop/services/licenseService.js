/**
 * Service de gestion des licences pour l'application desktop
 */

const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const https = require('https');
const http = require('http');

// Configuration
const LICENSE_SERVER_URL = process.env.LICENSE_SERVER_URL || 'http://localhost:4000';
const LICENSE_CACHE_FILE = path.join(app.getPath('userData'), 'license.enc'); // Extension changée
const GRACE_PERIOD_DAYS = 30;
const ENCRYPTION_ALGORITHM = 'aes-256-gcm';

/**
 * Génère une clé de chiffrement basée sur le hardware ID
 * Cette clé est dérivée des caractéristiques de la machine
 */
function getEncryptionKey() {
  const hardwareId = generateHardwareId();
  // Dériver une clé de 32 bytes à partir du hardware ID
  return crypto.createHash('sha256').update(hardwareId + 'license-encryption-salt').digest();
}

/**
 * Chiffre les données de licence avec AES-256-GCM
 */
function encryptLicenseData(data) {
  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(16); // Vecteur d'initialisation
    const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv);

    const jsonData = JSON.stringify(data);
    let encrypted = cipher.update(jsonData, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    // Retourner IV + AuthTag + Encrypted data
    return {
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      data: encrypted
    };
  } catch (error) {
    console.error('Erreur chiffrement licence:', error);
    return null;
  }
}

/**
 * Déchiffre les données de licence
 */
function decryptLicenseData(encryptedObj) {
  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(encryptedObj.iv, 'hex');
    const authTag = Buffer.from(encryptedObj.authTag, 'hex');

    const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedObj.data, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return JSON.parse(decrypted);
  } catch (error) {
    console.error('Erreur déchiffrement licence:', error);
    return null;
  }
}

/**
 * Génère un hardware ID unique basé sur les caractéristiques de la machine
 */
function generateHardwareId() {
  const info = [
    os.hostname(),
    os.platform(),
    os.arch(),
    os.cpus()[0]?.model || '',
    os.totalmem().toString(),
    // MAC address of first network interface
    Object.values(os.networkInterfaces())
      .flat()
      .find(i => !i.internal && i.mac !== '00:00:00:00:00:00')?.mac || ''
  ].join('|');

  return crypto.createHash('sha256').update(info).digest('hex').substring(0, 32);
}

/**
 * Charge la licence depuis le cache local (déchiffré)
 */
function loadCachedLicense() {
  try {
    if (fs.existsSync(LICENSE_CACHE_FILE)) {
      const encryptedStr = fs.readFileSync(LICENSE_CACHE_FILE, 'utf8');
      const encryptedObj = JSON.parse(encryptedStr);

      // Déchiffrer les données
      const decrypted = decryptLicenseData(encryptedObj);

      if (!decrypted) {
        console.warn('Impossible de déchiffrer le cache de licence');
        return null;
      }

      return decrypted;
    }
  } catch (error) {
    console.error('Erreur lecture cache licence:', error);

    // Essayer de lire l'ancien format non chiffré (migration)
    try {
      const oldFile = LICENSE_CACHE_FILE.replace('.enc', '.json');
      if (fs.existsSync(oldFile)) {
        const data = fs.readFileSync(oldFile, 'utf8');
        const licenseData = JSON.parse(data);

        // Migrer vers le nouveau format chiffré
        console.log('Migration du cache de licence vers le format chiffré...');
        saveLicenseCache(licenseData);

        // Supprimer l'ancien fichier
        fs.unlinkSync(oldFile);

        return licenseData;
      }
    } catch (migrationError) {
      console.error('Erreur migration cache licence:', migrationError);
    }
  }
  return null;
}

/**
 * Sauvegarde la licence dans le cache local (chiffré)
 */
function saveLicenseCache(licenseData) {
  try {
    const cacheDir = path.dirname(LICENSE_CACHE_FILE);
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }

    const cacheData = {
      ...licenseData,
      cachedAt: Date.now(),
      hardwareId: generateHardwareId()
    };

    // Chiffrer les données
    const encrypted = encryptLicenseData(cacheData);

    if (!encrypted) {
      console.error('Erreur lors du chiffrement des données de licence');
      return false;
    }

    fs.writeFileSync(LICENSE_CACHE_FILE, JSON.stringify(encrypted));
    return true;
  } catch (error) {
    console.error('Erreur sauvegarde cache licence:', error);
    return false;
  }
}

/**
 * Efface le cache de licence
 */
function clearLicenseCache() {
  try {
    if (fs.existsSync(LICENSE_CACHE_FILE)) {
      fs.unlinkSync(LICENSE_CACHE_FILE);
    }
    return true;
  } catch (error) {
    console.error('Erreur suppression cache licence:', error);
    return false;
  }
}

/**
 * Effectue une requête HTTP vers le serveur de licences
 */
function makeRequest(endpoint, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, LICENSE_SERVER_URL);
    const isHttps = url.protocol === 'https:';
    const httpModule = isHttps ? https : http;

    const reqOptions = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      timeout: 10000
    };

    const req = httpModule.request(reqOptions, (res) => {
      let data = '';

      res.on('data', chunk => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(json);
          } else {
            reject(new Error(json.error || json.message || 'Erreur serveur'));
          }
        } catch (e) {
          reject(new Error('Réponse invalide du serveur'));
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });

    if (options.body) {
      req.write(JSON.stringify(options.body));
    }

    req.end();
  });
}

/**
 * Valide la licence auprès du serveur
 */
async function validateLicenseOnline(licenseKey) {
  const hardwareId = generateHardwareId();

  try {
    const response = await makeRequest('/api/licenses/validate', {
      method: 'POST',
      body: {
        licenseKey,
        hardwareId,
        deviceInfo: {
          platform: os.platform(),
          hostname: os.hostname(),
          arch: os.arch(),
          appVersion: app.getVersion()
        }
      }
    });

    if (response.valid) {
      // Sauvegarder dans le cache
      saveLicenseCache({
        licenseKey,
        ...response.license,
        validatedAt: Date.now()
      });
    }

    return response;
  } catch (error) {
    console.error('Erreur validation licence online:', error.message);
    throw error;
  }
}

/**
 * Valide la licence (online ou cache)
 */
async function validateLicense(licenseKey) {
  const hardwareId = generateHardwareId();

  // Essayer la validation en ligne
  try {
    return await validateLicenseOnline(licenseKey);
  } catch (error) {
    console.log('Validation online impossible, vérification du cache...');

    // Fallback sur le cache
    const cached = loadCachedLicense();

    if (!cached) {
      return {
        valid: false,
        error: 'NO_CACHE',
        message: 'Impossible de valider la licence. Vérifiez votre connexion internet.'
      };
    }

    // Vérifier que la clé correspond
    if (cached.licenseKey !== licenseKey) {
      return {
        valid: false,
        error: 'KEY_MISMATCH',
        message: 'Clé de licence invalide'
      };
    }

    // Vérifier le hardware ID
    if (cached.hardwareId && cached.hardwareId !== hardwareId) {
      return {
        valid: false,
        error: 'HARDWARE_MISMATCH',
        message: 'Cette licence est liée à un autre ordinateur'
      };
    }

    // Vérifier l'expiration avec grace period
    const now = Date.now();
    const expirationWithGrace = cached.expirationDate + (GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);

    if (now > expirationWithGrace) {
      return {
        valid: false,
        error: 'LICENSE_EXPIRED',
        message: 'Licence expirée. Connectez-vous à internet pour renouveler.'
      };
    }

    // Vérifier depuis combien de temps on n'a pas validé en ligne
    const daysSinceValidation = (now - cached.validatedAt) / (24 * 60 * 60 * 1000);

    if (daysSinceValidation > GRACE_PERIOD_DAYS) {
      return {
        valid: false,
        error: 'VALIDATION_REQUIRED',
        message: `Validation en ligne requise (dernière: il y a ${Math.floor(daysSinceValidation)} jours)`
      };
    }

    // Licence valide depuis le cache
    const isExpired = now > cached.expirationDate;

    return {
      valid: true,
      fromCache: true,
      license: {
        ...cached,
        isInGracePeriod: isExpired,
        daysRemaining: Math.ceil((cached.expirationDate - now) / (24 * 60 * 60 * 1000)),
        offlineDaysRemaining: Math.ceil(GRACE_PERIOD_DAYS - daysSinceValidation)
      }
    };
  }
}

/**
 * Synchronise les statistiques avec le serveur
 */
async function syncStats(stats) {
  const cached = loadCachedLicense();

  if (!cached || !cached.licenseKey) {
    return { success: false, error: 'No license' };
  }

  try {
    const response = await makeRequest('/api/licenses/sync', {
      method: 'POST',
      headers: {
        'X-License-Key': cached.licenseKey,
        'X-Hardware-Id': generateHardwareId()
      },
      body: { stats }
    });

    // Mettre à jour le cache avec les nouvelles infos
    if (response.license) {
      saveLicenseCache({
        ...cached,
        ...response.license,
        validatedAt: Date.now()
      });
    }

    return response;
  } catch (error) {
    console.error('Erreur sync stats:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Vérifie les mises à jour disponibles
 */
async function checkForUpdates() {
  try {
    const currentVersion = app.getVersion();
    const platform = os.platform() === 'darwin' ? 'mac' : os.platform() === 'win32' ? 'windows' : 'linux';

    const response = await makeRequest(`/api/updates/check?currentVersion=${currentVersion}&platform=${platform}`);

    return response;
  } catch (error) {
    console.error('Erreur check updates:', error.message);
    return { updateAvailable: false };
  }
}

/**
 * Obtient les informations de licence actuelles
 */
function getCurrentLicense() {
  return loadCachedLicense();
}

/**
 * Obtient le hardware ID
 */
function getHardwareId() {
  return generateHardwareId();
}

/**
 * Vérifie si une licence est enregistrée
 */
function hasLicense() {
  const cached = loadCachedLicense();
  return cached && cached.licenseKey;
}

module.exports = {
  generateHardwareId,
  validateLicense,
  validateLicenseOnline,
  syncStats,
  checkForUpdates,
  getCurrentLicense,
  getHardwareId,
  hasLicense,
  saveLicenseCache,
  clearLicenseCache,
  loadCachedLicense
};
