# Guide de Deploiement - Restaurant Orders

## Vue d'ensemble

Votre solution a plusieurs composants:
1. **License Server** (Backend) - Le serveur central qui gere les licences, sync, et API
2. **Web Admin Portal** (Frontend) - L'interface web pour les proprietaires de restaurants

---

## ETAPE 1: Preparer un VPS (Serveur Cloud)

### 1.1 Choisir un hebergeur

Voici des options populaires et economiques:

| Hebergeur | Prix | Avantages |
|-----------|------|-----------|
| DigitalOcean | $6/mois | Simple, bonne documentation |
| Hetzner | 4€/mois | Excellent rapport qualite/prix |
| Vultr | $6/mois | Performant, datacenters varies |
| Contabo | 5€/mois | Tres economique |

### 1.2 Creer un serveur

1. Creez un compte sur l'hebergeur choisi
2. Creez un "Droplet" ou "VPS" avec:
   - **OS**: Ubuntu 22.04 LTS
   - **RAM**: Minimum 2GB
   - **CPU**: 1 vCPU minimum
   - **Stockage**: 50GB SSD
3. Notez l'**adresse IP** de votre serveur

### 1.3 Acceder au serveur

Sur Mac/Linux, ouvrez Terminal et tapez:

```bash
ssh root@VOTRE_IP_SERVEUR
```

Sur Windows, utilisez PowerShell ou installez PuTTY.

---

## ETAPE 2: Installer les Dependances sur le Serveur

Connectez-vous a votre serveur et executez:

```bash
# Mettre a jour le systeme
apt update && apt upgrade -y

# Installer Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# Verifier l'installation
node -v
npm -v

# Installer PM2 (gestionnaire de processus)
npm install -g pm2

# Installer Nginx (serveur web)
apt install -y nginx

# Installer Certbot (pour HTTPS)
apt install -y certbot python3-certbot-nginx

# Installer Git
apt install -y git
```

---

## ETAPE 3: Configurer un Nom de Domaine

### 3.1 Acheter un domaine

Achetez un domaine (ex: `monrestaurant.com`) sur:
- Namecheap
- GoDaddy
- OVH
- Google Domains

### 3.2 Configurer les DNS

Dans les parametres DNS de votre domaine, ajoutez ces enregistrements:

| Type | Nom | Valeur |
|------|-----|--------|
| A | @ | VOTRE_IP_SERVEUR |
| A | api | VOTRE_IP_SERVEUR |
| A | admin | VOTRE_IP_SERVEUR |

> **Note**: Les changements DNS peuvent prendre jusqu'a 24h pour se propager.

---

## ETAPE 4: Deployer le Backend (License Server)

### 4.1 Copier les fichiers

```bash
# Creer un dossier pour l'application
mkdir -p /var/www/restaurant-orders
cd /var/www/restaurant-orders
```

**Option A: Via Git (recommande)**

Si vous avez un repository Git:
```bash
git clone https://github.com/VOTRE_USERNAME/restaurant-orders.git .
```

**Option B: Via SCP**

Depuis votre machine locale (Mac), executez:
```bash
scp -r /Users/mamadikeita/restaurant-orders/* root@VOTRE_IP:/var/www/restaurant-orders/
```

### 4.2 Configurer le backend

```bash
cd /var/www/restaurant-orders/license-server

# Installer les dependances
npm install

# Creer le fichier .env de production
nano .env
```

Collez ce contenu (modifiez les valeurs):

```env
NODE_ENV=production
PORT=4000

# IMPORTANT: Generez des cles secretes longues et aleatoires
# Vous pouvez utiliser: openssl rand -hex 32
JWT_SECRET=votre_cle_secrete_tres_longue_et_aleatoire_minimum_32_caracteres
PORTAL_JWT_SECRET=une_autre_cle_secrete_differente_de_la_premiere

# Identifiants du super admin initial
ADMIN_USERNAME=superadmin
ADMIN_PASSWORD=MotDePasseSecurise123!
```

Sauvegardez avec `Ctrl+O`, puis `Ctrl+X` pour quitter.

### 4.3 Demarrer le backend

```bash
# Demarrer avec PM2
pm2 start src/index.js --name "license-server"

# Sauvegarder la configuration PM2
pm2 save

# Configurer le demarrage automatique
pm2 startup
```

---

## ETAPE 5: Deployer le Frontend (Web Admin)

### 5.1 Configurer le frontend

```bash
cd /var/www/restaurant-orders/web-admin

# Creer le fichier .env de production
nano .env
```

Collez ce contenu:

```env
VITE_API_URL=https://api.votredomaine.com
```

### 5.2 Construire le frontend

```bash
# Installer les dependances
npm install

# Construire pour la production
npm run build
```

Le dossier `dist/` contient maintenant les fichiers a servir.

---

## ETAPE 6: Configurer Nginx

### 6.1 Configuration pour l'API (backend)

```bash
nano /etc/nginx/sites-available/api.votredomaine.com
```

Collez ce contenu (remplacez `votredomaine.com`):

```nginx
server {
    listen 80;
    server_name api.votredomaine.com;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;

        # Timeout plus long pour les requetes de sync
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    # Taille max des uploads
    client_max_body_size 50M;
}
```

### 6.2 Configuration pour le Web Admin (frontend)

```bash
nano /etc/nginx/sites-available/admin.votredomaine.com
```

Collez ce contenu:

```nginx
server {
    listen 80;
    server_name admin.votredomaine.com;
    root /var/www/restaurant-orders/web-admin/dist;
    index index.html;

    # Gestion du routage React (SPA)
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache pour les assets statiques
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Securite
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
}
```

### 6.3 Activer les sites

```bash
# Creer les liens symboliques
ln -s /etc/nginx/sites-available/api.votredomaine.com /etc/nginx/sites-enabled/
ln -s /etc/nginx/sites-available/admin.votredomaine.com /etc/nginx/sites-enabled/

# Tester la configuration
nginx -t

# Si le test est OK, redemarrer Nginx
systemctl restart nginx
```

---

## ETAPE 7: Activer HTTPS (Certificat SSL)

```bash
# Obtenir les certificats SSL gratuits avec Let's Encrypt
certbot --nginx -d api.votredomaine.com -d admin.votredomaine.com
```

Suivez les instructions:
1. Entrez votre adresse email
2. Acceptez les conditions d'utilisation
3. Choisissez de rediriger HTTP vers HTTPS (recommande)

Certbot configurera automatiquement HTTPS et le renouvellement automatique.

---

## ETAPE 8: Securiser le Serveur

### 8.1 Configurer le pare-feu

```bash
# Autoriser SSH
ufw allow OpenSSH

# Autoriser Nginx (HTTP et HTTPS)
ufw allow 'Nginx Full'

# Activer le pare-feu
ufw enable

# Verifier le statut
ufw status
```

### 8.2 Creer un utilisateur non-root (recommande)

```bash
# Creer un nouvel utilisateur
adduser deployer

# Lui donner les droits sudo
usermod -aG sudo deployer

# Copier la cle SSH
rsync --archive --chown=deployer:deployer ~/.ssh /home/deployer
```

---

## ETAPE 9: Verification

### 9.1 Tester l'API

Visitez `https://api.votredomaine.com/health`

Vous devriez voir:
```json
{"status":"ok"}
```

### 9.2 Tester le portail admin

Visitez `https://admin.votredomaine.com`

Vous devriez voir la page de connexion.

### 9.3 Premier acces

1. Connectez-vous avec vos identifiants super admin (definis dans `.env`)
2. Creez votre premier etablissement avec ses identifiants
3. Le proprietaire peut maintenant se connecter avec ces identifiants

---

## Commandes Utiles

### Gestion du Backend (PM2)

```bash
# Voir les logs en temps reel
pm2 logs license-server

# Voir les logs des erreurs seulement
pm2 logs license-server --err

# Redemarrer le backend
pm2 restart license-server

# Arreter le backend
pm2 stop license-server

# Voir le statut de tous les processus
pm2 status

# Monitoring en temps reel
pm2 monit
```

### Mise a Jour du Code

```bash
cd /var/www/restaurant-orders

# Recuperer les dernieres modifications
git pull

# Mettre a jour le backend
cd license-server
npm install
pm2 restart license-server

# Mettre a jour le frontend
cd ../web-admin
npm install
npm run build
```

### Gestion de Nginx

```bash
# Tester la configuration
nginx -t

# Redemarrer Nginx
systemctl restart nginx

# Voir les logs d'erreur Nginx
tail -f /var/log/nginx/error.log

# Voir les logs d'acces
tail -f /var/log/nginx/access.log
```

### Base de Donnees

```bash
# La base SQLite est dans:
# /var/www/restaurant-orders/license-server/data/license-server.db

# Faire une sauvegarde
cp /var/www/restaurant-orders/license-server/data/license-server.db ~/backup-$(date +%Y%m%d).db
```

---

## Resume des URLs

| Service | URL |
|---------|-----|
| API Backend | `https://api.votredomaine.com` |
| Web Admin Portal | `https://admin.votredomaine.com` |
| Health Check | `https://api.votredomaine.com/health` |

---

## Depannage

### Le site n'est pas accessible

1. Verifiez que Nginx est en marche: `systemctl status nginx`
2. Verifiez que PM2 est en marche: `pm2 status`
3. Verifiez les logs: `pm2 logs license-server`
4. Verifiez le pare-feu: `ufw status`

### Erreur 502 Bad Gateway

Le backend n'est pas accessible:
```bash
pm2 restart license-server
pm2 logs license-server
```

### Erreur de certificat SSL

```bash
# Renouveler manuellement
certbot renew

# Verifier le renouvellement automatique
certbot renew --dry-run
```

### La base de donnees est corrompue

```bash
# Restaurer depuis une sauvegarde
cp ~/backup-YYYYMMDD.db /var/www/restaurant-orders/license-server/data/license-server.db
pm2 restart license-server
```

---

## Sauvegardes Automatiques

Creez un script de sauvegarde:

```bash
nano /root/backup.sh
```

Contenu:

```bash
#!/bin/bash
BACKUP_DIR="/root/backups"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

# Sauvegarder la base de donnees
cp /var/www/restaurant-orders/license-server/data/license-server.db $BACKUP_DIR/db_$DATE.db

# Garder seulement les 7 derniers jours
find $BACKUP_DIR -name "db_*.db" -mtime +7 -delete

echo "Backup complete: $BACKUP_DIR/db_$DATE.db"
```

Rendre executable et planifier:

```bash
chmod +x /root/backup.sh

# Ajouter au cron (sauvegarde quotidienne a 2h du matin)
crontab -e
# Ajouter cette ligne:
# 0 2 * * * /root/backup.sh
```

---

## Support

Pour toute question ou probleme:
1. Consultez les logs: `pm2 logs license-server`
2. Verifiez la configuration Nginx: `nginx -t`
3. Testez l'API: `curl https://api.votredomaine.com/health`
