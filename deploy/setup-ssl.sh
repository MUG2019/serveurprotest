#!/bin/bash
set -e

# ===========================================
# Script de configuration SSL
# ===========================================

if [ -z "$1" ]; then
  echo "Usage: ./setup-ssl.sh votredomaine.com [email]"
  exit 1
fi

DOMAIN=$1
EMAIL=${2:-"admin@$DOMAIN"}

echo "Configuration SSL pour: $DOMAIN"
echo "Email: $EMAIL"

cd /var/www/restaurant-orders

# Remplacer le domaine dans la config nginx
sed "s/DOMAIN_PLACEHOLDER/$DOMAIN/g" deploy/nginx/conf.d/default.conf.template > deploy/nginx/conf.d/default.conf

# Arreter les conteneurs
docker compose -f docker-compose.prod.yml down 2>/dev/null || true

# Creer une config nginx temporaire pour le challenge
cat > deploy/nginx/conf.d/temp.conf << EOF
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;
    
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    
    location / {
        return 200 'OK';
        add_header Content-Type text/plain;
    }
}
EOF

# Demarrer nginx temporairement
docker compose -f docker-compose.prod.yml up -d nginx

# Obtenir le certificat SSL
docker compose -f docker-compose.prod.yml run --rm certbot certonly \
  --webroot \
  --webroot-path=/var/www/certbot \
  --email $EMAIL \
  --agree-tos \
  --no-eff-email \
  -d $DOMAIN \
  -d www.$DOMAIN

# Supprimer la config temporaire
rm deploy/nginx/conf.d/temp.conf

# Redemarrer avec la config finale
docker compose -f docker-compose.prod.yml down
docker compose -f docker-compose.prod.yml up -d

echo ""
echo "======================================"
echo "  SSL configure avec succes!"
echo "======================================"
echo ""
echo "Votre site est accessible sur:"
echo "  - https://$DOMAIN"
echo ""
