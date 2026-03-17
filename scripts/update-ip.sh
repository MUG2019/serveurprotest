#!/bin/bash
# Script pour mettre à jour automatiquement l'adresse IP du serveur dans l'app mobile

# Obtenir l'adresse IP actuelle
IP=$(ifconfig | grep "inet " | grep -v 127.0.0.1 | awk '{print $2}' | head -1)
PORT=4000

if [ -z "$IP" ]; then
    echo "❌ Impossible de détecter l'adresse IP"
    exit 1
fi

echo "📡 Adresse IP détectée: $IP:$PORT"

# Mettre à jour le fichier constants.js dans l'app mobile
CONSTANTS_FILE="/Users/mamadikeita/serveurPro/mobile/src/utils/constants.js"

if [ -f "$CONSTANTS_FILE" ]; then
    # Remplacer l'adresse IP dans DEFAULT_CLOUD_CONFIG
    sed -i '' "s/host: '[0-9.]*:[0-9]*'/host: '$IP:$PORT'/g" "$CONSTANTS_FILE"
    sed -i '' "s/host: ''/host: '$IP:$PORT'/g" "$CONSTANTS_FILE"
    echo "✅ Adresse mise à jour dans constants.js: $IP:$PORT"
else
    echo "❌ Fichier constants.js non trouvé"
    exit 1
fi

echo ""
echo "🚀 Redémarrez l'application mobile pour appliquer les changements"
