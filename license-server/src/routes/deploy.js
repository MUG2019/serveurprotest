/**
 * Route de déploiement automatique via GitHub Webhook
 * Quand tu fais un push sur GitHub, le serveur se met à jour automatiquement
 */

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { exec } = require('child_process');
const path = require('path');

// Secret pour vérifier que la requête vient bien de GitHub
// À configurer dans GitHub Webhooks et dans .env
const WEBHOOK_SECRET = process.env.GITHUB_WEBHOOK_SECRET || 'votre-secret-webhook';

/**
 * Vérifie la signature GitHub
 */
function verifyGitHubSignature(req) {
  const signature = req.headers['x-hub-signature-256'];
  if (!signature) return false;

  const payload = JSON.stringify(req.body);
  const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET);
  const digest = 'sha256=' + hmac.update(payload).digest('hex');

  return crypto.timingSafeEquals(Buffer.from(signature), Buffer.from(digest));
}

/**
 * Endpoint webhook GitHub
 * POST /api/deploy/webhook
 */
router.post('/webhook', (req, res) => {
  console.log('📦 Webhook GitHub reçu');

  // Vérifier la signature (sécurité)
  if (WEBHOOK_SECRET !== 'votre-secret-webhook' && !verifyGitHubSignature(req)) {
    console.log('❌ Signature GitHub invalide');
    return res.status(401).json({ error: 'Signature invalide' });
  }

  // Vérifier que c'est un push sur la branche main
  const event = req.headers['x-github-event'];
  const branch = req.body.ref;

  if (event !== 'push') {
    console.log(`ℹ️ Event ignoré: ${event}`);
    return res.json({ message: 'Event ignoré', event });
  }

  if (branch !== 'refs/heads/main' && branch !== 'refs/heads/master') {
    console.log(`ℹ️ Branche ignorée: ${branch}`);
    return res.json({ message: 'Branche ignorée', branch });
  }

  console.log('🚀 Déploiement en cours...');

  // Répondre immédiatement à GitHub (évite le timeout)
  res.json({ message: 'Déploiement lancé', status: 'started' });

  // Exécuter le script de déploiement
  const deployScript = path.join(__dirname, '../../scripts/deploy.sh');

  exec(`bash ${deployScript}`, { cwd: path.join(__dirname, '../..') }, (error, stdout, stderr) => {
    if (error) {
      console.error('❌ Erreur de déploiement:', error.message);
      console.error('stderr:', stderr);
      return;
    }
    console.log('✅ Déploiement terminé!');
    console.log(stdout);
  });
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
    lastDeploy: global.lastDeployTime || null
  });
});

module.exports = router;
