#!/bin/bash

# ===========================================
# Script de sauvegarde
# ===========================================

BACKUP_DIR="/var/backups/restaurant-orders"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

echo "Sauvegarde de la base de donnees..."

# Copier le volume SQLite
docker cp restaurant-api:/app/data/license-server.db $BACKUP_DIR/db_$DATE.db

# Garder les 7 derniers backups
ls -t $BACKUP_DIR/db_*.db | tail -n +8 | xargs -r rm

echo "Sauvegarde terminee: $BACKUP_DIR/db_$DATE.db"

# Afficher les backups existants
echo ""
echo "Backups disponibles:"
ls -lh $BACKUP_DIR/db_*.db
