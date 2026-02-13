#!/bin/bash
set -e

# ===========================================
# Script d'installation - Restaurant Orders
# Pour DigitalOcean Ubuntu 22.04
# ===========================================

echo "======================================"
echo "  Installation Restaurant Orders"
echo "======================================"

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Verifier si root
if [ "$EUID" -ne 0 ]; then
  echo -e "${RED}Erreur: Executez ce script en root (sudo)${NC}"
  exit 1
fi

# 1. Mise a jour du systeme
echo -e "${YELLOW}[1/6] Mise a jour du systeme...${NC}"
apt update && apt upgrade -y

# 2. Installer Docker
echo -e "${YELLOW}[2/6] Installation de Docker...${NC}"
if ! command -v docker &> /dev/null; then
  curl -fsSL https://get.docker.com -o get-docker.sh
  sh get-docker.sh
  rm get-docker.sh
  systemctl enable docker
  systemctl start docker
  echo -e "${GREEN}Docker installe!${NC}"
else
  echo -e "${GREEN}Docker deja installe${NC}"
fi

# 3. Installer Docker Compose
echo -e "${YELLOW}[3/6] Installation de Docker Compose...${NC}"
if ! command -v docker-compose &> /dev/null; then
  apt install -y docker-compose-plugin
  echo -e "${GREEN}Docker Compose installe!${NC}"
else
  echo -e "${GREEN}Docker Compose deja installe${NC}"
fi

# 4. Configurer le pare-feu
echo -e "${YELLOW}[4/6] Configuration du pare-feu...${NC}"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
echo -e "${GREEN}Pare-feu configure!${NC}"

# 5. Creer le fichier .env si absent
echo -e "${YELLOW}[5/6] Verification de la configuration...${NC}"
cd /var/www/restaurant-orders

if [ ! -f .env ]; then
  echo -e "${RED}Fichier .env manquant!${NC}"
  echo "Creez le fichier .env avec les variables suivantes:"
  cat .env.example
  echo ""
  echo -e "${YELLOW}Commande: nano /var/www/restaurant-orders/.env${NC}"
  exit 1
fi

# 6. Lancer les conteneurs
echo -e "${YELLOW}[6/6] Demarrage des conteneurs...${NC}"
docker compose -f docker-compose.yml up -d --build

echo ""
echo -e "${GREEN}======================================"
echo "  Installation terminee!"
echo "======================================${NC}"
echo ""
echo "Votre application est accessible sur:"
echo "  - http://$(curl -s ifconfig.me)"
echo ""
echo "Prochaines etapes:"
echo "  1. Configurer votre domaine DNS"
echo "  2. Lancer: ./deploy/setup-ssl.sh votredomaine.com"
echo ""
