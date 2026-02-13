#!/bin/bash

# Script de test du mode Cloud Fallback
# Ce script aide à tester le basculement local <-> cloud

echo "========================================"
echo "  Test Cloud Fallback - Serveur Pro"
echo "========================================"
echo ""

# Couleurs
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Chemins
PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LICENSE_SERVER="$PROJECT_ROOT/license-server"
SERVER="$PROJECT_ROOT/server"
MOBILE="$PROJECT_ROOT/mobile"

echo -e "${YELLOW}1. Vérification des dépendances...${NC}"

# Vérifier si les dépendances sont installées
if [ ! -d "$LICENSE_SERVER/node_modules" ]; then
    echo -e "${RED}   ⚠ License Server: node_modules manquant${NC}"
    echo "   Exécutez: cd $LICENSE_SERVER && npm install"
else
    echo -e "${GREEN}   ✓ License Server: OK${NC}"
fi

if [ ! -d "$SERVER/node_modules" ]; then
    echo -e "${RED}   ⚠ Server: node_modules manquant${NC}"
    echo "   Exécutez: cd $SERVER && npm install"
else
    echo -e "${GREEN}   ✓ Server: OK${NC}"
fi

if [ ! -d "$MOBILE/node_modules" ]; then
    echo -e "${RED}   ⚠ Mobile: node_modules manquant${NC}"
    echo "   Exécutez: cd $MOBILE && npm install"
else
    echo -e "${GREEN}   ✓ Mobile: OK${NC}"
fi

echo ""
echo -e "${YELLOW}2. Instructions de test${NC}"
echo ""
echo "=== ÉTAPE 1: Démarrer le License Server (simule le cloud) ==="
echo ""
echo "   Terminal 1:"
echo "   cd $LICENSE_SERVER"
echo "   npm run dev"
echo ""
echo "   Le serveur démarre sur http://localhost:4000"
echo "   WebSocket cloud sur ws://localhost:4000/cloud-socket"
echo ""

echo "=== ÉTAPE 2: Démarrer le Serveur Local (desktop) ==="
echo ""
echo "   Terminal 2:"
echo "   cd $SERVER"
echo "   npm run dev"
echo ""
echo "   Le serveur démarre sur http://localhost:3000"
echo ""

echo "=== ÉTAPE 3: Configurer l'URL cloud pour test local ==="
echo ""
echo "   Dans le fichier mobile/src/utils/constants.js, modifiez:"
echo ""
echo "   export const DEFAULT_CLOUD_CONFIG = {"
echo "     host: 'localhost:4000',  // Pour test local"
echo "     protocol: 'http',         // http pour test local"
echo "     socketPath: '/cloud-socket',"
echo "   };"
echo ""

echo "=== ÉTAPE 4: Démarrer l'app Mobile ==="
echo ""
echo "   Terminal 3:"
echo "   cd $MOBILE"
echo "   npx expo start"
echo ""
echo "   Puis scanner le QR code avec Expo Go"
echo ""

echo "=== ÉTAPE 5: Tester le basculement ==="
echo ""
echo "   1. Connectez l'app mobile au serveur local"
echo "   2. Vérifiez que le badge affiche '🟢 Local'"
echo "   3. Arrêtez le serveur local (Ctrl+C dans Terminal 2)"
echo "   4. Attendez ~30-90 secondes"
echo "   5. Le badge devrait passer à '🟠 Cloud'"
echo "   6. Testez les fonctionnalités (commandes, etc.)"
echo "   7. Redémarrez le serveur local"
echo "   8. Le badge devrait revenir à '🟢 Local'"
echo ""

echo "========================================"
echo -e "${GREEN}Script terminé${NC}"
echo "========================================"
