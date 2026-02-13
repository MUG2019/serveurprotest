/**
 * Routes API pour les mises à jour
 */

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { getDatabase } = require('../services/database');
const { authenticateAdmin, authenticateLicense } = require('../middleware/auth');

// Configuration du stockage des fichiers
const UPLOADS_DIR = path.join(__dirname, '../../uploads');

// Créer le dossier uploads s'il n'existe pas
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Configuration multer pour l'upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    // Garder le nom original avec timestamp pour éviter les conflits
    const ext = path.extname(file.originalname);
    const basename = path.basename(file.originalname, ext);
    const timestamp = Date.now();
    cb(null, `${basename}-${timestamp}${ext}`);
  }
});

// Filtrer les types de fichiers acceptés
const fileFilter = (req, file, cb) => {
  const allowedExtensions = ['.dmg', '.exe', '.AppImage', '.deb', '.zip', '.msi', '.apk'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`Type de fichier non autorisé: ${ext}. Extensions acceptées: ${allowedExtensions.join(', ')}`), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 500 * 1024 * 1024 // 500 MB max
  }
});

// Obtenir les dernières versions pour chaque plateforme (page de téléchargement)
router.get('/latest', (req, res) => {
  try {
    const db = getDatabase();
    const protocol = req.protocol;
    const host = req.get('host');

    // Fonction pour construire l'URL complète
    const buildFullUrl = (url) => {
      if (url && url.startsWith('/')) {
        return `${protocol}://${host}${url}`;
      }
      return url;
    };

    // Récupérer la dernière version pour chaque plateforme
    const getLatestForPlatform = (platform) => {
      const version = db.prepare(`
        SELECT * FROM app_versions
        WHERE is_active = 1 AND (platform = ? OR platform = 'all')
        ORDER BY created_at DESC
        LIMIT 1
      `).get(platform);

      if (version) {
        return {
          version: version.version,
          downloadUrl: buildFullUrl(version.download_url),
          releaseNotes: version.release_notes,
          fileSize: version.file_size,
          createdAt: version.created_at
        };
      }
      return null;
    };

    res.json({
      windows: getLatestForPlatform('windows'),
      mac: getLatestForPlatform('mac'),
      linux: getLatestForPlatform('linux'),
      android: getLatestForPlatform('android'),
      all: getLatestForPlatform('all')
    });
  } catch (error) {
    console.error('Erreur get latest versions:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Vérifier les mises à jour (appelé par l'app desktop)
router.get('/check', (req, res) => {
  try {
    const { currentVersion, platform } = req.query;

    if (!currentVersion) {
      return res.status(400).json({ error: 'Version actuelle requise' });
    }

    const db = getDatabase();

    // Obtenir la dernière version pour la plateforme
    const latestVersion = db.prepare(`
      SELECT * FROM app_versions
      WHERE is_active = 1 AND (platform = ? OR platform = 'all')
      ORDER BY created_at DESC
      LIMIT 1
    `).get(platform || 'all');

    if (!latestVersion) {
      return res.json({ updateAvailable: false });
    }

    // Comparer les versions
    const current = parseVersion(currentVersion);
    const latest = parseVersion(latestVersion.version);

    const updateAvailable = compareVersions(latest, current) > 0;

    if (updateAvailable) {
      // Construire l'URL complète si c'est un chemin relatif
      let downloadUrl = latestVersion.download_url;
      if (downloadUrl && downloadUrl.startsWith('/')) {
        const protocol = req.protocol;
        const host = req.get('host');
        downloadUrl = `${protocol}://${host}${downloadUrl}`;
      }

      res.json({
        updateAvailable: true,
        version: latestVersion.version,
        releaseNotes: latestVersion.release_notes,
        downloadUrl: downloadUrl,
        fileSize: latestVersion.file_size,
        isMandatory: latestVersion.is_mandatory === 1,
        minVersion: latestVersion.min_version
      });
    } else {
      res.json({ updateAvailable: false });
    }
  } catch (error) {
    console.error('Erreur check update:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// === Routes Admin ===

// Obtenir toutes les versions
router.get('/versions', authenticateAdmin, (req, res) => {
  try {
    const db = getDatabase();
    const versions = db.prepare(`
      SELECT * FROM app_versions
      ORDER BY created_at DESC
    `).all();
    res.json(versions);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Créer une nouvelle version
router.post('/versions', authenticateAdmin, (req, res) => {
  try {
    const { version, platform, releaseNotes, downloadUrl, isMandatory, minVersion } = req.body;

    if (!version) {
      return res.status(400).json({ error: 'Version requise' });
    }

    const db = getDatabase();
    const id = uuidv4();

    db.prepare(`
      INSERT INTO app_versions (id, version, platform, release_notes, download_url, is_mandatory, min_version, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      version,
      platform || 'all',
      releaseNotes,
      downloadUrl,
      isMandatory ? 1 : 0,
      minVersion,
      Date.now()
    );

    res.status(201).json({ id, version });
  } catch (error) {
    console.error('Erreur création version:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Activer/désactiver une version
router.post('/versions/:id/toggle', authenticateAdmin, (req, res) => {
  try {
    const db = getDatabase();
    const version = db.prepare('SELECT * FROM app_versions WHERE id = ?').get(req.params.id);

    if (!version) {
      return res.status(404).json({ error: 'Version non trouvée' });
    }

    db.prepare('UPDATE app_versions SET is_active = ? WHERE id = ?')
      .run(version.is_active ? 0 : 1, req.params.id);

    res.json({ success: true, isActive: !version.is_active });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Supprimer une version
router.delete('/versions/:id', authenticateAdmin, (req, res) => {
  try {
    const db = getDatabase();

    // Récupérer la version pour supprimer le fichier associé
    const version = db.prepare('SELECT * FROM app_versions WHERE id = ?').get(req.params.id);

    if (version && version.file_path) {
      const filePath = path.join(UPLOADS_DIR, version.file_path);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    db.prepare('DELETE FROM app_versions WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// === Routes d'upload ===

// Uploader un fichier de mise à jour
router.post('/upload', authenticateAdmin, upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Aucun fichier fourni' });
    }

    const { version, platform, releaseNotes, isMandatory } = req.body;

    if (!version) {
      // Supprimer le fichier uploadé si version manquante
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Version requise' });
    }

    const db = getDatabase();
    const id = uuidv4();

    // Construire l'URL de téléchargement
    const downloadUrl = `/api/updates/download/${req.file.filename}`;

    // Enregistrer dans la base de données
    db.prepare(`
      INSERT INTO app_versions (id, version, platform, release_notes, download_url, file_path, file_size, is_mandatory, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      id,
      version,
      platform || 'all',
      releaseNotes || '',
      downloadUrl,
      req.file.filename,
      req.file.size,
      isMandatory === 'true' || isMandatory === true ? 1 : 0,
      Date.now()
    );

    res.status(201).json({
      success: true,
      id,
      version,
      downloadUrl,
      fileName: req.file.filename,
      fileSize: req.file.size
    });
  } catch (error) {
    console.error('Erreur upload:', error);

    // Supprimer le fichier en cas d'erreur
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({ error: error.message || 'Erreur serveur' });
  }
});

// Télécharger un fichier de mise à jour
router.get('/download/:filename', (req, res) => {
  try {
    const { filename } = req.params;

    // Sécurité: empêcher la traversée de répertoire
    const sanitizedFilename = path.basename(filename);
    const filePath = path.join(UPLOADS_DIR, sanitizedFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Fichier non trouvé' });
    }

    // Obtenir les infos du fichier
    const stat = fs.statSync(filePath);

    // Headers pour le téléchargement
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizedFilename}"`);

    // Stream le fichier
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  } catch (error) {
    console.error('Erreur download:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Lister les fichiers uploadés
router.get('/files', authenticateAdmin, (req, res) => {
  try {
    const files = fs.readdirSync(UPLOADS_DIR).map(filename => {
      const filePath = path.join(UPLOADS_DIR, filename);
      const stat = fs.statSync(filePath);
      return {
        filename,
        size: stat.size,
        uploadedAt: stat.mtime
      };
    });

    res.json(files);
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Supprimer un fichier
router.delete('/files/:filename', authenticateAdmin, (req, res) => {
  try {
    const { filename } = req.params;
    const sanitizedFilename = path.basename(filename);
    const filePath = path.join(UPLOADS_DIR, sanitizedFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Fichier non trouvé' });
    }

    fs.unlinkSync(filePath);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Helpers pour comparer les versions
function parseVersion(version) {
  const parts = version.replace(/^v/, '').split('.');
  return {
    major: parseInt(parts[0]) || 0,
    minor: parseInt(parts[1]) || 0,
    patch: parseInt(parts[2]) || 0
  };
}

function compareVersions(v1, v2) {
  if (v1.major !== v2.major) return v1.major - v2.major;
  if (v1.minor !== v2.minor) return v1.minor - v2.minor;
  return v1.patch - v2.patch;
}

module.exports = router;
