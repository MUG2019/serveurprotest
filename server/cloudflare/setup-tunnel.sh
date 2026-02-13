#!/bin/bash

# =============================================================================
# Script d'installation et configuration de Cloudflare Tunnel
# Pour permettre l'accès distant au serveur Restaurant Orders
# =============================================================================

set -e

# Couleurs pour l'affichage
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
echo "╔═══════════════════════════════════════════════════════════════╗"
echo "║     INSTALLATION CLOUDFLARE TUNNEL - RESTAURANT ORDERS        ║"
echo "╚═══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Vérifier le système d'exploitation
OS=$(uname -s)
ARCH=$(uname -m)

echo -e "${YELLOW}[1/5] Détection du système...${NC}"
echo "  OS: $OS"
echo "  Architecture: $ARCH"

# Installation de cloudflared
echo -e "\n${YELLOW}[2/5] Installation de cloudflared...${NC}"

if command -v cloudflared &> /dev/null; then
    echo -e "${GREEN}  ✓ cloudflared est déjà installé${NC}"
    cloudflared --version
else
    case $OS in
        "Darwin")
            # macOS
            if command -v brew &> /dev/null; then
                echo "  Installation via Homebrew..."
                brew install cloudflared
            else
                echo -e "${RED}  Homebrew non trouvé. Installation manuelle...${NC}"
                if [ "$ARCH" = "arm64" ]; then
                    curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-arm64.tgz | tar xz
                else
                    curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-amd64.tgz | tar xz
                fi
                sudo mv cloudflared /usr/local/bin/
            fi
            ;;
        "Linux")
            # Linux
            if [ "$ARCH" = "x86_64" ]; then
                curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o cloudflared
            elif [ "$ARCH" = "aarch64" ] || [ "$ARCH" = "arm64" ]; then
                curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64 -o cloudflared
            else
                curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm -o cloudflared
            fi
            chmod +x cloudflared
            sudo mv cloudflared /usr/local/bin/
            ;;
        *)
            echo -e "${RED}  Système non supporté. Veuillez installer cloudflared manuellement.${NC}"
            echo "  https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/"
            exit 1
            ;;
    esac
    echo -e "${GREEN}  ✓ cloudflared installé avec succès${NC}"
fi

# Authentification Cloudflare
echo -e "\n${YELLOW}[3/5] Authentification Cloudflare...${NC}"
echo -e "${BLUE}  Un navigateur va s'ouvrir pour vous connecter à Cloudflare.${NC}"
echo -e "${BLUE}  Si vous n'avez pas de compte, créez-en un sur https://dash.cloudflare.com${NC}"
echo ""
read -p "  Appuyez sur Entrée pour continuer..."

cloudflared tunnel login

echo -e "${GREEN}  ✓ Authentification réussie${NC}"

# Création du tunnel
echo -e "\n${YELLOW}[4/5] Création du tunnel...${NC}"
TUNNEL_NAME="restaurant-orders"

# Vérifier si le tunnel existe déjà
if cloudflared tunnel list | grep -q "$TUNNEL_NAME"; then
    echo -e "${YELLOW}  Le tunnel '$TUNNEL_NAME' existe déjà${NC}"
    read -p "  Voulez-vous le supprimer et en créer un nouveau? (o/N): " confirm
    if [ "$confirm" = "o" ] || [ "$confirm" = "O" ]; then
        cloudflared tunnel delete $TUNNEL_NAME
        cloudflared tunnel create $TUNNEL_NAME
    fi
else
    cloudflared tunnel create $TUNNEL_NAME
fi

# Récupérer l'ID du tunnel
TUNNEL_ID=$(cloudflared tunnel list | grep "$TUNNEL_NAME" | awk '{print $1}')
echo -e "${GREEN}  ✓ Tunnel créé avec ID: $TUNNEL_ID${NC}"

# Configuration du tunnel
echo -e "\n${YELLOW}[5/5] Configuration du tunnel...${NC}"

# Demander le sous-domaine
echo ""
echo -e "${BLUE}  Vous devez avoir un domaine ajouté à Cloudflare.${NC}"
echo -e "${BLUE}  Exemple: si votre domaine est 'monrestaurant.com',${NC}"
echo -e "${BLUE}  vous pouvez utiliser 'api.monrestaurant.com'${NC}"
echo ""
read -p "  Entrez le domaine complet (ex: api.monrestaurant.com): " TUNNEL_HOSTNAME

if [ -z "$TUNNEL_HOSTNAME" ]; then
    echo -e "${RED}  Domaine requis!${NC}"
    exit 1
fi

# Créer le fichier de configuration
CONFIG_DIR="$HOME/.cloudflared"
mkdir -p $CONFIG_DIR

cat > $CONFIG_DIR/config.yml << EOF
# Configuration Cloudflare Tunnel pour Restaurant Orders
tunnel: $TUNNEL_ID
credentials-file: $CONFIG_DIR/$TUNNEL_ID.json

ingress:
  # API et WebSocket du serveur Restaurant Orders
  - hostname: $TUNNEL_HOSTNAME
    service: http://localhost:3000
    originRequest:
      noTLSVerify: true
      connectTimeout: 30s
      tcpKeepAlive: 30s
      keepAliveConnections: 100
      keepAliveTimeout: 90s
      httpHostHeader: $TUNNEL_HOSTNAME

  # Règle par défaut (obligatoire)
  - service: http_status:404
EOF

echo -e "${GREEN}  ✓ Configuration créée: $CONFIG_DIR/config.yml${NC}"

# Configurer le DNS
echo -e "\n${YELLOW}  Configuration du DNS...${NC}"
cloudflared tunnel route dns $TUNNEL_NAME $TUNNEL_HOSTNAME

echo -e "${GREEN}  ✓ DNS configuré: $TUNNEL_HOSTNAME -> tunnel${NC}"

# Créer le script de démarrage
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cat > $SCRIPT_DIR/start-tunnel.sh << EOF
#!/bin/bash
# Démarrer le tunnel Cloudflare pour Restaurant Orders
echo "Démarrage du tunnel Cloudflare..."
echo "URL: https://$TUNNEL_HOSTNAME"
cloudflared tunnel run $TUNNEL_NAME
EOF
chmod +x $SCRIPT_DIR/start-tunnel.sh

# Créer le fichier de configuration pour l'app mobile
cat > $SCRIPT_DIR/remote-config.json << EOF
{
  "tunnel_name": "$TUNNEL_NAME",
  "tunnel_id": "$TUNNEL_ID",
  "hostname": "$TUNNEL_HOSTNAME",
  "url": "https://$TUNNEL_HOSTNAME",
  "protocol": "https",
  "port": "443"
}
EOF

echo ""
echo -e "${GREEN}╔═══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║              INSTALLATION TERMINÉE AVEC SUCCÈS!               ║${NC}"
echo -e "${GREEN}╚═══════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}Configuration:${NC}"
echo -e "  Tunnel ID:  $TUNNEL_ID"
echo -e "  URL:        ${GREEN}https://$TUNNEL_HOSTNAME${NC}"
echo ""
echo -e "${BLUE}Pour démarrer le tunnel:${NC}"
echo -e "  cd $(dirname $SCRIPT_DIR)"
echo -e "  ./cloudflare/start-tunnel.sh"
echo ""
echo -e "${BLUE}Ou manuellement:${NC}"
echo -e "  cloudflared tunnel run $TUNNEL_NAME"
echo ""
echo -e "${YELLOW}IMPORTANT:${NC}"
echo -e "  1. Assurez-vous que le serveur Restaurant Orders est démarré (port 3000)"
echo -e "  2. Dans l'app mobile, utilisez cette URL: https://$TUNNEL_HOSTNAME"
echo -e "  3. Le tunnel doit rester actif pour l'accès distant"
echo ""
echo -e "${BLUE}Pour exécuter en tant que service (démarrage automatique):${NC}"
echo -e "  sudo cloudflared service install"
echo ""
