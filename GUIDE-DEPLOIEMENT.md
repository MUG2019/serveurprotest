# Guide de Déploiement - Serveur Pro

Ce guide explique comment déployer l'écosystème Serveur Pro en production.

## Architecture

```
                    ┌─────────────────────────┐
                    │   LICENSE SERVER        │
                    │   (Cloud - VPS)         │
                    │   https://api.xxx.com   │
                    └───────────┬─────────────┘
                                │
            ┌───────────────────┼───────────────────┐
            │                   │                   │
    ┌───────▼───────┐   ┌───────▼───────┐   ┌──────▼────────┐
    │  Restaurant 1 │   │  Restaurant 2 │   │  Restaurant N │
    │  (Desktop +   │   │  (Desktop +   │   │  (Desktop +   │
    │   Mobiles)    │   │   Mobiles)    │   │   Mobiles)    │
    └───────────────┘   └───────────────┘   └───────────────┘
```

---

## Partie 1: Déployer le License Server (Cloud)

### Option A: VPS (Recommandé - DigitalOcean, OVH, Contabo, etc.)

#### 1. Louer un VPS
- **Minimum**: 1 vCPU, 1GB RAM, 25GB SSD
- **Recommandé**: 2 vCPU, 2GB RAM, 50GB SSD
- **OS**: Ubuntu 22.04 LTS
- **Coût**: ~5-10€/mois

Fournisseurs recommandés:
- [DigitalOcean](https://digitalocean.com) - 6$/mois
- [Contabo](https://contabo.com) - 5€/mois
- [OVH](https://ovh.com) - 5€/mois
- [Hetzner](https://hetzner.com) - 4€/mois

#### 2. Configurer le serveur

```bash
# Connexion SSH
ssh root@VOTRE_IP_VPS

# Mise à jour système
apt update && apt upgrade -y

# Installer Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
apt install -y nodejs

# Installer PM2 (gestionnaire de processus)
npm install -g pm2

# Installer Nginx (reverse proxy)
apt install -y nginx

# Installer Certbot (certificat SSL gratuit)
apt install -y certbot python3-certbot-nginx

# Créer un utilisateur pour l'app
adduser serveurpro
usermod -aG sudo serveurpro
```

#### 3. Déployer le code

```bash
# Se connecter en tant que serveurpro
su - serveurpro

# Créer le dossier
mkdir -p /home/serveurpro/app
cd /home/serveurpro/app

# Copier le code (depuis votre machine locale)
# Option 1: SCP
scp -r /Users/mamadikeita/serveurPro/license-server serveurpro@VOTRE_IP_VPS:/home/serveurpro/app/

# Option 2: Git (si vous avez un repo)
git clone https://github.com/votre-repo/license-server.git

# Installer les dépendances
cd license-server
npm install --production
```

#### 4. Configurer l'environnement

```bash
# Créer le fichier .env de production
nano /home/serveurpro/app/license-server/.env
```

Contenu du `.env`:
```env
# Configuration Production
PORT=4000
NODE_ENV=production

# IMPORTANT: Générer une clé secrète unique
# Exécutez: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
JWT_SECRET=VOTRE_CLE_SECRETE_GENEREE_ICI

# Mot de passe admin initial
DEFAULT_ADMIN_PASSWORD=VotreMotDePasseSecurise123!

# Base de données
DB_PATH=./data/licenses.db
```

#### 5. Configurer PM2

```bash
# Démarrer avec PM2
cd /home/serveurpro/app/license-server
pm2 start src/server.js --name "license-server"

# Sauvegarder la config PM2
pm2 save

# Activer le démarrage auto
pm2 startup
# Copier et exécuter la commande affichée
```

#### 6. Configurer Nginx + SSL

```bash
# Créer la config Nginx
sudo nano /etc/nginx/sites-available/license-server
```

Contenu:
```nginx
server {
    listen 80;
    server_name api.votre-domaine.com;

    location / {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket pour les mobiles
    location /cloud-socket {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400;
    }
}
```

```bash
# Activer le site
sudo ln -s /etc/nginx/sites-available/license-server /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Obtenir le certificat SSL (gratuit avec Let's Encrypt)
sudo certbot --nginx -d api.votre-domaine.com
```

#### 7. Configurer le pare-feu

```bash
sudo ufw allow 22    # SSH
sudo ufw allow 80    # HTTP
sudo ufw allow 443   # HTTPS
sudo ufw enable
```

### Option B: Railway/Render (Plus simple, plus cher)

Si tu préfères éviter la gestion serveur:

**Railway.app:**
1. Créer un compte sur [railway.app](https://railway.app)
2. Connecter ton repo GitHub
3. Déployer le dossier `license-server`
4. Configurer les variables d'environnement
5. Coût: ~5-20$/mois selon usage

**Render.com:**
1. Créer un compte sur [render.com](https://render.com)
2. New > Web Service
3. Connecter le repo
4. Coût: ~7$/mois (plan Starter)

---

## Partie 2: Préparer l'App Desktop (Serveur Local)

### 1. Build de l'application Electron

```bash
cd /Users/mamadikeita/serveurPro/desktop

# Installer les dépendances
npm install

# Build pour Windows
npm run build:win

# Build pour Mac
npm run build:mac

# Les installateurs seront dans le dossier dist/
```

### 2. Ce que chaque restaurant reçoit

- **Fichier d'installation**: `ServeurPro-Setup-1.0.0.exe` (Windows)
- **Clé de licence**: `XXXX-XXXX-XXXX-XXXX`
- **Guide d'installation** (voir ci-dessous)

---

## Partie 3: Préparer l'App Mobile

### Option A: Expo (Recommandé pour commencer)

```bash
cd /Users/mamadikeita/serveurPro/mobile

# Configurer l'URL cloud de production
# Modifier src/utils/constants.js:
# DEFAULT_CLOUD_CONFIG.host = 'api.votre-domaine.com'
# DEFAULT_CLOUD_CONFIG.protocol = 'https'

# Build preview pour test
npx eas build --platform android --profile preview

# Build production
npx eas build --platform android --profile production
npx eas build --platform ios --profile production
```

### Option B: Publication sur les stores

**Google Play Store:**
1. Créer un compte développeur (25$ une fois)
2. Générer un APK signé
3. Soumettre l'app

**Apple App Store:**
1. Créer un compte développeur (99$/an)
2. Soumettre via App Store Connect

### Distribution interne (sans store)

Pour Android, tu peux distribuer l'APK directement:
```bash
# Build APK
cd mobile
npx eas build --platform android --profile preview

# L'APK sera téléchargeable depuis Expo
```

---

## Partie 4: Onboarding d'un Nouveau Restaurant

### Étape 1: Créer le restaurant dans le portail

1. Accéder à `https://api.votre-domaine.com/portal`
2. Se connecter avec les identifiants admin
3. Créer un nouveau restaurant avec:
   - Nom du restaurant
   - Coordonnées du propriétaire
   - Plan choisi (basic/pro/enterprise)
4. Une **clé de licence** est générée automatiquement

### Étape 2: Installation chez le client

**Matériel nécessaire:**
- 1 PC Windows (serveur local)
- 1+ tablettes Android (cuisine, serveurs)
- 1 routeur WiFi local

**Installation Desktop:**
1. Installer `ServeurPro-Setup.exe`
2. Lancer l'application
3. Entrer la clé de licence
4. L'app se configure automatiquement

**Installation Mobile:**
1. Installer l'APK ou télécharger depuis le store
2. Ouvrir l'app
3. Scanner le QR code affiché sur le desktop
   OU entrer manuellement l'IP du serveur local
4. L'appareil est configuré

### Étape 3: Configuration initiale

1. Créer les catégories de menu
2. Ajouter les produits
3. Créer les tables
4. Ajouter les utilisateurs (serveurs, cuisiniers)

---

## Checklist Déploiement

### Avant le lancement

- [ ] VPS commandé et configuré
- [ ] Domaine acheté (ex: api.serveurpro.com)
- [ ] DNS configuré (A record pointant vers IP du VPS)
- [ ] License Server déployé et fonctionnel
- [ ] SSL activé (HTTPS)
- [ ] App Desktop buildée et testée
- [ ] App Mobile buildée et testée
- [ ] URL cloud configurée dans l'app mobile

### Pour chaque restaurant

- [ ] Restaurant créé dans le portail
- [ ] Licence générée
- [ ] Installation desktop effectuée
- [ ] Appareils mobiles configurés
- [ ] Formation utilisateurs
- [ ] Test complet du système

---

## Coûts Estimés

| Élément | Coût |
|---------|------|
| VPS (Cloud) | 5-10€/mois |
| Domaine | 10-15€/an |
| Compte Google Play | 25$ (une fois) |
| Compte Apple Dev | 99$/an |
| **Total démarrage** | ~100-150€ |
| **Total mensuel** | ~5-10€ |

---

## Support et Maintenance

### Logs du serveur
```bash
# Voir les logs en temps réel
pm2 logs license-server

# Redémarrer le serveur
pm2 restart license-server
```

### Sauvegarde de la base de données
```bash
# Backup automatique (ajouter au crontab)
0 2 * * * cp /home/serveurpro/app/license-server/data/licenses.db /home/serveurpro/backups/licenses-$(date +\%Y\%m\%d).db
```

### Mise à jour du code
```bash
cd /home/serveurpro/app/license-server
git pull origin main
npm install --production
pm2 restart license-server
```

---

## Questions Fréquentes

**Q: Que se passe-t-il si le VPS tombe en panne?**
R: Les restaurants continuent de fonctionner en mode local. Seul le mode cloud fallback sera indisponible.

**Q: Combien de restaurants le VPS peut-il gérer?**
R: Un VPS basique (1 vCPU, 1GB RAM) peut gérer 50-100 restaurants sans problème.

**Q: Faut-il un domaine?**
R: Recommandé pour le SSL, mais tu peux utiliser l'IP directe pour les tests.
