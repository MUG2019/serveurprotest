#!/bin/bash

# Script de déploiement automatique
# Exécuté par le webhook GitHub

echo "=========================================="
echo "  Déploiement Serveur Pro - $(date)"
echo "=========================================="

# Aller dans le dossier du projet
cd "$(dirname "$0")/.."

# Sauvegarder le timestamp
echo "$(date)" > .last_deploy

# Tirer les dernières modifications
echo "📥 Pull des modifications..."
git fetch origin
git reset --hard origin/main

# Installer les dépendances si package.json a changé
echo "📦 Installation des dépendances..."
npm install --production

# Redémarrer le service avec PM2
echo "🔄 Redémarrage du service..."
if command -v pm2 &> /dev/null; then
    pm2 restart license-server || pm2 start src/server.js --name license-server
    echo "✅ Service redémarré avec PM2"
else
    echo "⚠️ PM2 non installé, redémarrage manuel nécessaire"
fi

echo "=========================================="
echo "  Déploiement terminé!"
echo "=========================================="
