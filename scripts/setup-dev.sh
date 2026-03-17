#!/bin/bash

# ============================================
# Script de Setup Développement - ServeurPro
# ============================================
# Ce script configure l'environnement de développement local
# Usage: ./scripts/setup-dev.sh
# ============================================

set -e

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo ""
echo -e "${BLUE}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║         SETUP DÉVELOPPEMENT - SERVEUR PRO                  ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Vérifier Node.js
echo -e "${YELLOW}Vérification de Node.js...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js n'est pas installé. Installez Node.js 20+ et réessayez.${NC}"
    exit 1
fi
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo -e "${RED}❌ Node.js version $NODE_VERSION détectée. Version 18+ requise.${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Node.js $(node -v) détecté${NC}"

# Créer les fichiers .env s'ils n'existent pas
echo ""
echo -e "${YELLOW}Configuration des fichiers .env...${NC}"

# Fichier .env à la racine
if [ ! -f ".env" ]; then
    echo -e "${BLUE}  Création de .env à la racine...${NC}"
    cat > .env << 'EOF'
# Configuration développement local
NODE_ENV=development
DOMAIN=localhost

# Secrets (générés automatiquement pour le dev)
JWT_SECRET=dev-jwt-secret-minimum-32-characters-long-for-development
PORTAL_JWT_SECRET=dev-portal-jwt-secret-minimum-32-characters-long-dev
RESTAURANT_JWT_SECRET=dev-restaurant-jwt-secret-32-characters-minimum
ADMIN_USERNAME=admin
ADMIN_PASSWORD=Admin123!

# URLs
API_URL=http://localhost:4000
LICENSE_SERVER_URL=http://localhost:4000
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173,http://localhost:8080

# Optionnel
REDIS_URL=
LOG_LEVEL=debug
BACKUP_ENABLED=true
EOF
    echo -e "${GREEN}  ✓ .env créé${NC}"
else
    echo -e "${GREEN}  ✓ .env existe déjà${NC}"
fi

# Fichier .env pour server
if [ ! -f "server/.env" ]; then
    echo -e "${BLUE}  Création de server/.env...${NC}"
    cat > server/.env << 'EOF'
NODE_ENV=development
PORT=3000
HOST=0.0.0.0
DB_PATH=./database.sqlite
JWT_SECRET=dev-restaurant-jwt-secret-32-characters-minimum
COOKIE_SECRET=dev-cookie-secret-minimum-32-characters-long
JWT_EXPIRES_IN=24h
JWT_REFRESH_EXPIRES_IN=7d
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:8080
LICENSE_SERVER_URL=http://localhost:4000
ENABLE_API_DOCS=true
LOG_LEVEL=debug
BACKUP_ENABLED=true
EOF
    echo -e "${GREEN}  ✓ server/.env créé${NC}"
else
    echo -e "${GREEN}  ✓ server/.env existe déjà${NC}"
fi

# Fichier .env pour license-server
if [ ! -f "license-server/.env" ]; then
    echo -e "${BLUE}  Création de license-server/.env...${NC}"
    cat > license-server/.env << 'EOF'
NODE_ENV=development
PORT=4000
DB_PATH=./data/licenses.db
JWT_SECRET=dev-jwt-secret-minimum-32-characters-long-for-development
PORTAL_JWT_SECRET=dev-portal-jwt-secret-minimum-32-characters-long-dev
ADMIN_USERNAME=admin
DEFAULT_ADMIN_PASSWORD=Admin123!
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173,http://localhost:8080
LOG_LEVEL=debug
EOF
    echo -e "${GREEN}  ✓ license-server/.env créé${NC}"
else
    echo -e "${GREEN}  ✓ license-server/.env existe déjà${NC}"
fi

# Installation des dépendances
echo ""
echo -e "${YELLOW}Installation des dépendances...${NC}"

echo -e "${BLUE}  Installation server/...${NC}"
cd server && npm install && cd ..
echo -e "${GREEN}  ✓ server/ installé${NC}"

echo -e "${BLUE}  Installation license-server/...${NC}"
cd license-server && npm install && cd ..
echo -e "${GREEN}  ✓ license-server/ installé${NC}"

echo -e "${BLUE}  Installation web-admin/...${NC}"
cd web-admin && npm install && cd ..
echo -e "${GREEN}  ✓ web-admin/ installé${NC}"

# Créer les dossiers nécessaires
echo ""
echo -e "${YELLOW}Création des dossiers...${NC}"
mkdir -p server/backups
mkdir -p license-server/data
echo -e "${GREEN}✓ Dossiers créés${NC}"

# Résumé
echo ""
echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                    SETUP TERMINÉ !                         ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}Pour démarrer le développement:${NC}"
echo ""
echo "  Option 1 - Sans Docker (3 terminaux):"
echo "    Terminal 1: cd license-server && npm run dev"
echo "    Terminal 2: cd server && npm run dev"
echo "    Terminal 3: cd web-admin && npm run dev"
echo ""
echo "  Option 2 - Avec Docker Compose:"
echo "    docker-compose -f docker-compose.dev.yml up"
echo ""
echo -e "${BLUE}URLs de développement:${NC}"
echo "    API License Server:  http://localhost:4000"
echo "    API Restaurant:      http://localhost:3000"
echo "    Web Admin:           http://localhost:5173"
echo "    API Docs:            http://localhost:3000/api-docs"
echo ""
echo -e "${YELLOW}Identifiants de développement:${NC}"
echo "    Username: admin"
echo "    Password: Admin123!"
echo ""
echo -e "${RED}⚠️  Ces identifiants sont pour le développement uniquement!${NC}"
echo -e "${RED}   Pour la production, exécutez: node scripts/generate-secrets.js${NC}"
echo ""
