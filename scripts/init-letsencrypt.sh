#!/bin/bash

# ============================================
# Script d'initialisation Let's Encrypt
# ============================================
# Ce script configure les certificats SSL avec Let's Encrypt
# Usage: ./scripts/init-letsencrypt.sh
# ============================================

set -e

# Couleurs pour l'affichage
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Charger les variables d'environnement
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

# Vérifier que DOMAIN est défini
if [ -z "$DOMAIN" ]; then
    echo -e "${RED}Erreur: DOMAIN n'est pas défini dans .env${NC}"
    echo "Ajoutez DOMAIN=votre-domaine.com dans le fichier .env"
    exit 1
fi

# Email pour Let's Encrypt (optionnel mais recommandé)
EMAIL="${LETSENCRYPT_EMAIL:-}"

echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║     Initialisation Let's Encrypt pour ServeurPro           ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "Domaine: ${YELLOW}$DOMAIN${NC}"
echo -e "Email: ${YELLOW}${EMAIL:-non défini}${NC}"
echo ""

# Créer les dossiers nécessaires
echo -e "${YELLOW}Création des dossiers...${NC}"
mkdir -p deploy/nginx/conf.d

# Créer une configuration nginx temporaire pour le challenge ACME
echo -e "${YELLOW}Configuration nginx temporaire...${NC}"
cat > deploy/nginx/conf.d/default.conf.tmp << EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN www.$DOMAIN;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 200 'ServeurPro - En attente du certificat SSL';
        add_header Content-Type text/plain;
    }
}
EOF

# Backup de la config actuelle
if [ -f deploy/nginx/conf.d/default.conf ]; then
    cp deploy/nginx/conf.d/default.conf deploy/nginx/conf.d/default.conf.backup
fi

# Utiliser la config temporaire
cp deploy/nginx/conf.d/default.conf.tmp deploy/nginx/conf.d/default.conf

# Démarrer nginx avec la config temporaire
echo -e "${YELLOW}Démarrage de nginx...${NC}"
docker-compose -f docker-compose.prod.yml up -d nginx

# Attendre que nginx démarre
sleep 5

# Vérifier que nginx répond
if ! curl -s http://localhost > /dev/null; then
    echo -e "${RED}Erreur: nginx ne répond pas${NC}"
    docker-compose -f docker-compose.prod.yml logs nginx
    exit 1
fi

echo -e "${GREEN}Nginx démarré avec succès${NC}"

# Obtenir le certificat
echo -e "${YELLOW}Obtention du certificat Let's Encrypt...${NC}"

# Construire la commande certbot
CERTBOT_CMD="certbot certonly --webroot -w /var/www/certbot"
CERTBOT_CMD="$CERTBOT_CMD -d $DOMAIN"

# Ajouter www si ce n'est pas un sous-domaine
if [[ ! "$DOMAIN" == *.*.* ]]; then
    CERTBOT_CMD="$CERTBOT_CMD -d www.$DOMAIN"
fi

# Ajouter l'email ou accepter les ToS
if [ -n "$EMAIL" ]; then
    CERTBOT_CMD="$CERTBOT_CMD --email $EMAIL --agree-tos --no-eff-email"
else
    CERTBOT_CMD="$CERTBOT_CMD --register-unsafely-without-email --agree-tos"
fi

# Mode staging pour les tests (décommenter pour tester)
# CERTBOT_CMD="$CERTBOT_CMD --staging"

# Exécuter certbot
docker-compose -f docker-compose.prod.yml run --rm certbot $CERTBOT_CMD

if [ $? -ne 0 ]; then
    echo -e "${RED}Erreur lors de l'obtention du certificat${NC}"
    echo "Vérifiez que:"
    echo "  - Le domaine $DOMAIN pointe vers ce serveur"
    echo "  - Le port 80 est ouvert dans le firewall"
    exit 1
fi

echo -e "${GREEN}Certificat obtenu avec succès!${NC}"

# Restaurer la configuration nginx complète
echo -e "${YELLOW}Configuration nginx avec SSL...${NC}"
if [ -f deploy/nginx/conf.d/default.conf.backup ]; then
    mv deploy/nginx/conf.d/default.conf.backup deploy/nginx/conf.d/default.conf
fi
rm -f deploy/nginx/conf.d/default.conf.tmp

# Redémarrer nginx avec SSL
echo -e "${YELLOW}Redémarrage de nginx avec SSL...${NC}"
docker-compose -f docker-compose.prod.yml restart nginx

# Vérifier que HTTPS fonctionne
sleep 5
if curl -sk https://$DOMAIN > /dev/null 2>&1; then
    echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║     HTTPS configuré avec succès!                           ║${NC}"
    echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    echo -e "Votre site est maintenant accessible sur:"
    echo -e "  ${YELLOW}https://$DOMAIN${NC}"
    echo ""
    echo "Le renouvellement automatique est configuré via certbot."
else
    echo -e "${YELLOW}HTTPS configuré mais vérification échouée${NC}"
    echo "Vérifiez les logs: docker-compose -f docker-compose.prod.yml logs nginx"
fi

echo ""
echo -e "${GREEN}Démarrage complet du stack...${NC}"
docker-compose -f docker-compose.prod.yml up -d

echo ""
echo -e "${GREEN}Terminé!${NC}"
