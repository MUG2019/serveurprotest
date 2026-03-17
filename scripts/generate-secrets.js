#!/usr/bin/env node

/**
 * Script de génération de secrets sécurisés
 * Usage: node scripts/generate-secrets.js
 *
 * Génère tous les secrets nécessaires pour la production
 */

const crypto = require('crypto');

console.log('');
console.log('╔════════════════════════════════════════════════════════════╗');
console.log('║     GÉNÉRATEUR DE SECRETS - SERVEUR PRO                    ║');
console.log('╚════════════════════════════════════════════════════════════╝');
console.log('');

// Générer les secrets
const secrets = {
  JWT_SECRET: crypto.randomBytes(64).toString('hex'),
  PORTAL_JWT_SECRET: crypto.randomBytes(64).toString('hex'),
  RESTAURANT_JWT_SECRET: crypto.randomBytes(64).toString('hex'),
  COOKIE_SECRET: crypto.randomBytes(64).toString('hex'),
  GITHUB_WEBHOOK_SECRET: crypto.randomBytes(32).toString('hex'),
  ADMIN_PASSWORD: generateSecurePassword(20)
};

console.log('📋 Copiez ces valeurs dans vos fichiers .env:');
console.log('');
console.log('─────────────────────────────────────────────────────────────');
console.log('📁 Pour license-server/.env:');
console.log('─────────────────────────────────────────────────────────────');
console.log(`JWT_SECRET=${secrets.JWT_SECRET}`);
console.log(`PORTAL_JWT_SECRET=${secrets.PORTAL_JWT_SECRET}`);
console.log(`DEFAULT_ADMIN_PASSWORD=${secrets.ADMIN_PASSWORD}`);
console.log(`GITHUB_WEBHOOK_SECRET=${secrets.GITHUB_WEBHOOK_SECRET}`);
console.log('');
console.log('─────────────────────────────────────────────────────────────');
console.log('📁 Pour server/.env:');
console.log('─────────────────────────────────────────────────────────────');
console.log(`JWT_SECRET=${secrets.RESTAURANT_JWT_SECRET}`);
console.log(`COOKIE_SECRET=${secrets.COOKIE_SECRET}`);
console.log('');
console.log('─────────────────────────────────────────────────────────────');
console.log('📁 Pour docker-compose (fichier .env racine):');
console.log('─────────────────────────────────────────────────────────────');
console.log(`JWT_SECRET=${secrets.JWT_SECRET}`);
console.log(`PORTAL_JWT_SECRET=${secrets.PORTAL_JWT_SECRET}`);
console.log(`ADMIN_PASSWORD=${secrets.ADMIN_PASSWORD}`);
console.log(`RESTAURANT_JWT_SECRET=${secrets.RESTAURANT_JWT_SECRET}`);
console.log(`GITHUB_WEBHOOK_SECRET=${secrets.GITHUB_WEBHOOK_SECRET}`);
console.log('');
console.log('─────────────────────────────────────────────────────────────');
console.log('');
console.log('⚠️  IMPORTANT:');
console.log('   - Ne committez JAMAIS ces secrets dans git');
console.log('   - Conservez une copie sécurisée (gestionnaire de mots de passe)');
console.log('   - Utilisez des secrets DIFFÉRENTS pour chaque environnement');
console.log('');

/**
 * Génère un mot de passe sécurisé
 */
function generateSecurePassword(length) {
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  let password = '';

  // Assurer au moins un de chaque type
  password += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 26)];
  password += 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)];
  password += '0123456789'[Math.floor(Math.random() * 10)];
  password += '!@#$%^&*'[Math.floor(Math.random() * 8)];

  // Remplir le reste
  const randomBytes = crypto.randomBytes(length - 4);
  for (let i = 0; i < length - 4; i++) {
    password += charset[randomBytes[i] % charset.length];
  }

  // Mélanger
  return password.split('').sort(() => Math.random() - 0.5).join('');
}
