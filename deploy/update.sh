#!/bin/bash
set -e

# ===========================================
# Script de mise a jour
# ===========================================

echo "Mise a jour de Restaurant Orders..."

cd /var/www/restaurant-orders

# Recuperer les dernieres modifications
git pull origin main

# Reconstruire et redemarrer les conteneurs
docker compose -f docker-compose.prod.yml up -d --build

echo ""
echo "Mise a jour terminee!"
docker compose -f docker-compose.prod.yml ps
