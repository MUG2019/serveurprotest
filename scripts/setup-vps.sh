#!/bin/bash
#
# Script d'installation du VPS pour ServeurPro
# Compatible avec Ubuntu 22.04 LTS
#
# Usage: curl -fsSL https://raw.githubusercontent.com/VOTRE_USER/serveurPro/main/scripts/setup-vps.sh | sudo bash
#
# Ou télécharger et exécuter:
#   wget https://raw.githubusercontent.com/VOTRE_USER/serveurPro/main/scripts/setup-vps.sh
#   chmod +x setup-vps.sh
#   sudo ./setup-vps.sh
#

set -e

# Couleurs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# Vérifier si root
if [ "$EUID" -ne 0 ]; then
    log_error "Ce script doit être exécuté en tant que root (sudo)"
    exit 1
fi

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "   🚀 Installation ServeurPro - Configuration VPS"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Variables de configuration
read -p "Entrez votre nom de domaine (ex: restaurant.example.com): " DOMAIN
read -p "Entrez votre email (pour Let's Encrypt): " EMAIL
read -p "Entrez le nom d'utilisateur à créer: " USERNAME

# ============================================================
# 1. Mise à jour du système
# ============================================================

log_info "Mise à jour du système..."
apt update && apt upgrade -y
log_success "Système mis à jour"

# ============================================================
# 2. Installation des dépendances
# ============================================================

log_info "Installation des dépendances..."
apt install -y \
    apt-transport-https \
    ca-certificates \
    curl \
    gnupg \
    lsb-release \
    git \
    ufw \
    fail2ban \
    htop \
    nano \
    unzip \
    nginx \
    certbot \
    python3-certbot-nginx

log_success "Dépendances installées"

# ============================================================
# 3. Installation de Docker
# ============================================================

log_info "Installation de Docker..."

# Supprimer anciennes versions
apt remove -y docker docker-engine docker.io containerd runc 2>/dev/null || true

# Ajouter le repo Docker
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null

apt update
apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Démarrer Docker
systemctl enable docker
systemctl start docker

log_success "Docker installé"

# ============================================================
# 4. Création de l'utilisateur
# ============================================================

log_info "Création de l'utilisateur $USERNAME..."

if id "$USERNAME" &>/dev/null; then
    log_warn "L'utilisateur $USERNAME existe déjà"
else
    adduser --disabled-password --gecos "" "$USERNAME"
    usermod -aG sudo "$USERNAME"
    usermod -aG docker "$USERNAME"
    log_success "Utilisateur $USERNAME créé"
fi

# Créer le répertoire de l'application
APP_DIR="/home/$USERNAME/serveurPro"
mkdir -p "$APP_DIR"
chown -R "$USERNAME:$USERNAME" "$APP_DIR"

# ============================================================
# 5. Configuration du pare-feu
# ============================================================

log_info "Configuration du pare-feu..."

ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow http
ufw allow https
ufw --force enable

log_success "Pare-feu configuré"

# ============================================================
# 6. Configuration de Fail2Ban
# ============================================================

log_info "Configuration de Fail2Ban..."

cat > /etc/fail2ban/jail.local << EOF
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 5

[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log
maxretry = 3
bantime = 86400
EOF

systemctl enable fail2ban
systemctl restart fail2ban

log_success "Fail2Ban configuré"

# ============================================================
# 7. Configuration de Nginx
# ============================================================

log_info "Configuration de Nginx..."

cat > /etc/nginx/sites-available/serveurpro << EOF
# Redirection HTTP vers HTTPS
server {
    listen 80;
    server_name $DOMAIN;
    return 301 https://\$server_name\$request_uri;
}

# Configuration HTTPS principale
server {
    listen 443 ssl http2;
    server_name $DOMAIN;

    # Les certificats seront ajoutés par Certbot
    # ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;

    # Sécurité SSL
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    # Headers de sécurité
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Logs
    access_log /var/log/nginx/serveurpro_access.log;
    error_log /var/log/nginx/serveurpro_error.log;

    # License Server (portail admin)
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

    # API License Server
    location /api {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # WebSocket pour temps réel
    location /socket.io {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_read_timeout 86400;
    }
}
EOF

# Activer le site
ln -sf /etc/nginx/sites-available/serveurpro /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default

# Tester la configuration
nginx -t

systemctl restart nginx

log_success "Nginx configuré"

# ============================================================
# 8. Certificat SSL avec Let's Encrypt
# ============================================================

log_info "Configuration du certificat SSL..."

# D'abord, configurer Nginx sans SSL pour obtenir le certificat
cat > /etc/nginx/sites-available/serveurpro << EOF
server {
    listen 80;
    server_name $DOMAIN;

    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF

nginx -t && systemctl reload nginx

# Obtenir le certificat
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --email "$EMAIL" --redirect

log_success "Certificat SSL installé"

# ============================================================
# 9. Création du script de déploiement
# ============================================================

log_info "Création du script de déploiement..."

cat > "$APP_DIR/deploy.sh" << 'DEPLOY_SCRIPT'
#!/bin/bash
set -e

cd "$(dirname "$0")"

echo "🔄 Mise à jour du code..."
git pull origin main

echo "🔨 Construction des images..."
docker compose -f docker-compose.prod.yml build

echo "🚀 Déploiement..."
docker compose -f docker-compose.prod.yml up -d

echo "🧹 Nettoyage des anciennes images..."
docker image prune -f

echo "✅ Déploiement terminé!"
docker compose -f docker-compose.prod.yml ps
DEPLOY_SCRIPT

chmod +x "$APP_DIR/deploy.sh"
chown "$USERNAME:$USERNAME" "$APP_DIR/deploy.sh"

log_success "Script de déploiement créé"

# ============================================================
# 10. Configuration du renouvellement automatique SSL
# ============================================================

log_info "Configuration du renouvellement SSL automatique..."

# Cron pour renouveler le certificat
(crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --post-hook 'systemctl reload nginx'") | crontab -

log_success "Renouvellement SSL configuré"

# ============================================================
# Résumé
# ============================================================

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "   ✅ Installation terminée!"
echo "═══════════════════════════════════════════════════════════════"
echo ""
echo "Prochaines étapes:"
echo ""
echo "1. Connectez-vous en tant que $USERNAME:"
echo "   su - $USERNAME"
echo ""
echo "2. Clonez votre repository:"
echo "   cd ~/serveurPro"
echo "   git clone https://github.com/VOTRE_USER/serveurPro.git ."
echo ""
echo "3. Configurez les variables d'environnement:"
echo "   cp .env.example .env"
echo "   nano .env"
echo ""
echo "4. Lancez le déploiement:"
echo "   ./deploy.sh"
echo ""
echo "═══════════════════════════════════════════════════════════════"
echo ""
