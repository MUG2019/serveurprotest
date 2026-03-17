#!/bin/bash
#
# Script d'installation rapide pour leserveurpro.com
# Usage: curl -fsSL https://raw.githubusercontent.com/mamadikeita/serveurPro/main/scripts/quick-install.sh | bash
#

set -e

# Configuration
DOMAIN="leserveurpro.com"
IP="76.13.33.209"
USERNAME="serveurpro"
APP_DIR="/home/$USERNAME/serveurPro"

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}   🚀 Installation ServeurPro - $DOMAIN${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo ""

# Demander l'email pour Let's Encrypt
read -p "Entrez votre email (pour le certificat SSL): " EMAIL

echo ""
echo -e "${YELLOW}[1/8]${NC} Mise à jour du système..."
apt update && apt upgrade -y

echo -e "${YELLOW}[2/8]${NC} Installation des dépendances..."
apt install -y curl git ufw fail2ban nginx certbot python3-certbot-nginx

echo -e "${YELLOW}[3/8]${NC} Installation de Docker..."
curl -fsSL https://get.docker.com | sh
systemctl enable docker
systemctl start docker

echo -e "${YELLOW}[4/8]${NC} Création de l'utilisateur $USERNAME..."
if ! id "$USERNAME" &>/dev/null; then
    adduser --disabled-password --gecos "" "$USERNAME"
    usermod -aG sudo,docker "$USERNAME"
fi

echo -e "${YELLOW}[5/8]${NC} Configuration du pare-feu..."
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow http
ufw allow https
ufw --force enable

echo -e "${YELLOW}[6/8]${NC} Configuration de Fail2Ban..."
cat > /etc/fail2ban/jail.local << EOF
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 5

[sshd]
enabled = true
port = ssh
maxretry = 3
bantime = 86400
EOF
systemctl enable fail2ban
systemctl restart fail2ban

echo -e "${YELLOW}[7/8]${NC} Clonage du projet..."
mkdir -p "$APP_DIR"
cd "$APP_DIR"
git clone https://github.com/mamadikeita/serveurPro.git . || git pull origin main
cp .env.production .env
chown -R "$USERNAME:$USERNAME" "$APP_DIR"

echo -e "${YELLOW}[8/8]${NC} Configuration de Nginx et SSL..."

# Configuration Nginx temporaire (HTTP)
cat > /etc/nginx/sites-available/serveurpro << EOF
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;

    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 86400;
    }

    location /socket.io {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_read_timeout 86400;
    }
}
EOF

ln -sf /etc/nginx/sites-available/serveurpro /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# Démarrer l'application d'abord
echo ""
echo -e "${YELLOW}Démarrage de l'application...${NC}"
cd "$APP_DIR"
docker compose -f docker-compose.prod.yml up -d

# Attendre que l'app démarre
echo "Attente du démarrage de l'application (30 secondes)..."
sleep 30

# Obtenir le certificat SSL
echo ""
echo -e "${YELLOW}Configuration du certificat SSL...${NC}"
certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" --non-interactive --agree-tos --email "$EMAIL" --redirect || {
    echo -e "${YELLOW}⚠️  SSL non configuré. Vous pouvez le faire plus tard avec:${NC}"
    echo "   sudo certbot --nginx -d $DOMAIN"
}

# Cron pour renouvellement SSL
(crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --post-hook 'systemctl reload nginx'") | crontab -

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}   ✅ Installation terminée!${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "🌐 Votre application est accessible sur:"
echo -e "   ${BLUE}https://$DOMAIN${NC}"
echo ""
echo -e "🔐 Identifiants admin:"
echo -e "   Username: ${YELLOW}admin${NC}"
echo -e "   Password: ${YELLOW}ServeurPro2024!Secure${NC}"
echo ""
echo -e "📱 Configurez votre app mobile avec:"
echo -e "   URL Cloud: ${BLUE}https://$DOMAIN${NC}"
echo ""
echo -e "📂 Répertoire de l'application:"
echo -e "   ${BLUE}$APP_DIR${NC}"
echo ""
echo -e "🔄 Pour mettre à jour manuellement:"
echo -e "   cd $APP_DIR && git pull && docker compose -f docker-compose.prod.yml up -d"
echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
