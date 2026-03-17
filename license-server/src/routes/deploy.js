/**
 * Route de déploiement automatique via GitHub Webhook - SECURISEE
 * Quand tu fais un push sur GitHub, le serveur se met à jour automatiquement
 */

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { exec } = require('child_process');
const path = require('path');

// Secret pour vérifier que la requête vient bien de GitHub
// DOIT être configuré dans GitHub Webhooks et dans .env
const WEBHOOK_SECRET = process.env.GITHUB_WEBHOOK_SECRET;

// Rate limiting simple pour les webhooks
const webhookAttempts = new Map();
const MAX_WEBHOOK_ATTEMPTS = 10;
const WEBHOOK_WINDOW = 60 * 1000; // 1 minute

/**
 * Vérifie le rate limiting des webhooks
 */
function checkWebhookRateLimit(ip) {
  const now = Date.now();
  const attempts = webhookAttempts.get(ip) || { count: 0, firstAttempt: now };

  // Réinitialiser si la fenêtre est passée
  if (now - attempts.firstAttempt > WEBHOOK_WINDOW) {
    attempts.count = 0;
    attempts.firstAttempt = now;
  }

  attempts.count++;
  webhookAttempts.set(ip, attempts);

  return attempts.count <= MAX_WEBHOOK_ATTEMPTS;
}

/**
 * Vérifie la signature GitHub avec timing-safe comparison
 */
function verifyGitHubSignature(req) {
  const signature = req.headers['x-hub-signature-256'];

  if (!signature) {
    console.warn('Webhook reçu sans signature');
    return false;
  }

  if (!WEBHOOK_SECRET) {
    console.error('GITHUB_WEBHOOK_SECRET non configuré - webhook refusé');
    return false;
  }

  try {
    const payload = JSON.stringify(req.body);
    const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET);
    const digest = 'sha256=' + hmac.update(payload).digest('hex');

    // Comparaison sécurisée contre les timing attacks
    if (signature.length !== digest.length) {
      return false;
    }

    return crypto.timingSafeEquals(
      Buffer.from(signature, 'utf8'),
      Buffer.from(digest, 'utf8')
    );
  } catch (error) {
    console.error('Erreur lors de la vérification de la signature:', error.message);
    return false;
  }
}

/**
 * Endpoint webhook GitHub
 * POST /api/deploy/webhook
 */
router.post('/webhook', (req, res) => {
  const clientIp = req.ip || req.connection.remoteAddress;
  console.log(`Webhook GitHub reçu depuis ${clientIp}`);

  // Rate limiting
  if (!checkWebhookRateLimit(clientIp)) {
    console.warn(`Rate limit webhook atteint pour ${clientIp}`);
    return res.status(429).json({
      error: 'Trop de requêtes webhook',
      retryAfter: 60
    });
  }

  // TOUJOURS vérifier la signature en production
  if (process.env.NODE_ENV === 'production' || WEBHOOK_SECRET) {
    if (!verifyGitHubSignature(req)) {
      console.warn(`Signature GitHub invalide depuis ${clientIp}`);
      return res.status(401).json({ error: 'Signature invalide' });
    }
  } else {
    console.warn('Mode développement: vérification de signature désactivée');
  }

  // Vérifier que c'est un push sur la branche main
  const event = req.headers['x-github-event'];
  const branch = req.body.ref;

  if (event !== 'push') {
    console.log(`Event ignoré: ${event}`);
    return res.json({ message: 'Event ignoré', event });
  }

  if (branch !== 'refs/heads/main' && branch !== 'refs/heads/master') {
    console.log(`Branche ignorée: ${branch}`);
    return res.json({ message: 'Branche ignorée', branch });
  }

  console.log('Déploiement en cours...');

  // Répondre immédiatement à GitHub (évite le timeout)
  res.json({
    message: 'Déploiement lancé',
    status: 'started',
    timestamp: new Date().toISOString()
  });

  // Exécuter le script de déploiement
  const deployScript = path.join(__dirname, '../../scripts/deploy.sh');
  const deployDir = path.join(__dirname, '../..');

  // Vérifier que le script existe
  const fs = require('fs');
  if (!fs.existsSync(deployScript)) {
    console.error(`Script de déploiement introuvable: ${deployScript}`);
    return;
  }

  // Exécuter avec timeout et limitations
  const deployProcess = exec(
    `bash ${deployScript}`,
    {
      cwd: deployDir,
      timeout: 300000, // 5 minutes max
      maxBuffer: 1024 * 1024 * 10 // 10MB max output
    },
    (error, stdout, stderr) => {
      if (error) {
        console.error('Erreur de déploiement:', error.message);
        console.error('stderr:', stderr);
        global.lastDeployStatus = 'failed';
        global.lastDeployError = error.message;
        return;
      }
      console.log('Déploiement terminé!');
      console.log(stdout);
      global.lastDeployTime = new Date().toISOString();
      global.lastDeployStatus = 'success';
    }
  );

  // Log le PID du processus de déploiement
  console.log(`Processus de déploiement lancé (PID: ${deployProcess.pid})`);
});

/**
 * Status du déploiement
 * GET /api/deploy/status
 */
router.get('/status', (req, res) => {
  res.json({
    status: 'ok',
    version: process.env.npm_package_version || '1.0.0',
    uptime: process.uptime(),
    lastDeploy: global.lastDeployTime || null,
    lastDeployStatus: global.lastDeployStatus || null,
    environment: process.env.NODE_ENV || 'development'
  });
});

module.exports = router;
