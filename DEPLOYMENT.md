# 🚀 Guide Complet de Déploiement Production

Ce guide vous accompagne étape par étape pour déployer ServeurPro sur un VPS avec déploiement automatique.

## 📋 Table des matières

1. [Prérequis](#prérequis)
2. [Achat et configuration du VPS](#1-achat-et-configuration-du-vps)
3. [Installation du VPS](#2-installation-du-vps)
4. [Configuration GitHub](#3-configuration-github)
5. [Premier déploiement](#4-premier-déploiement)
6. [Déploiement automatique](#5-déploiement-automatique)
7. [Configuration de l'application mobile](#6-configuration-de-lapplication-mobile)
8. [Maintenance](#7-maintenance)
9. [Résolution de problèmes](#8-résolution-de-problèmes)

---

## Prérequis

- Un nom de domaine (ex: `serveurpro.example.com`)
- Un compte GitHub
- Un compte Docker Hub (gratuit)
- Budget VPS: ~5-15€/mois

---

## 1. Achat et configuration du VPS

### Fournisseurs recommandés

| Fournisseur | Prix/mois | RAM | Recommandation |
|-------------|-----------|-----|----------------|
| [Hetzner](https://hetzner.com) | ~4€ | 4GB | ⭐ Meilleur rapport qualité/prix |
| [Contabo](https://contabo.com) | ~5€ | 4GB | Budget serré |
| [DigitalOcean](https://digitalocean.com) | ~12$ | 2GB | Simplicité |
| [OVH](https://ovh.com) | ~6€ | 4GB | Support français |

### Configuration minimale requise

- **OS**: Ubuntu 22.04 LTS
- **RAM**: 4GB minimum (2GB possible mais serré)
- **CPU**: 2 vCPU
- **Stockage**: 40GB SSD
- **Bande passante**: 1TB/mois minimum

### Après l'achat

1. Notez l'adresse IP de votre VPS
2. Configurez votre nom de domaine pour pointer vers cette IP:
   - Type: `A`
   - Nom: `@` ou `serveurpro`
   - Valeur: `VOTRE_IP_VPS`
   - TTL: 3600

---

## 2. Installation du VPS

### Option A: Installation automatique (recommandé)

```bash
# Connectez-vous à votre VPS
ssh root@VOTRE_IP_VPS

# Téléchargez et exécutez le script d'installation
curl -fsSL https://raw.githubusercontent.com/VOTRE_USER/serveurPro/main/scripts/setup-vps.sh -o setup-vps.sh
chmod +x setup-vps.sh
sudo ./setup-vps.sh
```

Le script vous demandera:
- Votre nom de domaine
- Votre email (pour Let's Encrypt)
- Le nom d'utilisateur à créer

### Option B: Installation manuelle

```bash
# 1. Mettre à jour le système
apt update && apt upgrade -y

# 2. Installer Docker
curl -fsSL https://get.docker.com | sh

# 3. Installer Docker Compose
apt install docker-compose-plugin -y

# 4. Installer Nginx et Certbot
apt install nginx certbot python3-certbot-nginx -y

# 5. Créer un utilisateur
adduser serveurpro
usermod -aG sudo,docker serveurpro

# 6. Configurer le pare-feu
ufw allow ssh
ufw allow http
ufw allow https
ufw enable
```

---

## 3. Configuration GitHub

### 3.1 Créer un compte Docker Hub

1. Allez sur [hub.docker.com](https://hub.docker.com)
2. Créez un compte gratuit
3. Notez votre nom d'utilisateur

### 3.2 Générer une clé SSH pour le VPS

Sur votre ordinateur local:

```bash
# Générer une nouvelle clé SSH
ssh-keygen -t ed25519 -C "github-actions" -f ~/.ssh/github_deploy_key

# Afficher la clé publique (à copier sur le VPS)
cat ~/.ssh/github_deploy_key.pub

# Afficher la clé privée (à copier dans GitHub Secrets)
cat ~/.ssh/github_deploy_key
```

Sur le VPS:
```bash
# Ajouter la clé publique
echo "VOTRE_CLE_PUBLIQUE" >> ~/.ssh/authorized_keys
```

### 3.3 Configurer les secrets GitHub

Allez dans votre repository GitHub → **Settings** → **Secrets and variables** → **Actions**

Ajoutez ces secrets:

| Secret | Description | Exemple |
|--------|-------------|---------|
| `VPS_HOST` | Adresse IP ou domaine du VPS | `123.45.67.89` |
| `VPS_USERNAME` | Utilisateur SSH | `serveurpro` |
| `VPS_SSH_KEY` | Clé privée SSH (contenu complet) | `-----BEGIN OPENSSH...` |
| `VPS_PORT` | Port SSH (optionnel) | `22` |
| `DOCKER_USERNAME` | Nom d'utilisateur Docker Hub | `monuser` |
| `DOCKER_PASSWORD` | Mot de passe Docker Hub | `monmotdepasse` |

#### Secrets optionnels (notifications Telegram)

| Secret | Description |
|--------|-------------|
| `TELEGRAM_BOT_TOKEN` | Token du bot Telegram |
| `TELEGRAM_CHAT_ID` | ID du chat pour les notifications |

---

## 4. Premier déploiement

### 4.1 Cloner le projet sur le VPS

```bash
# Se connecter au VPS
ssh serveurpro@VOTRE_IP_VPS

# Cloner le repository
cd ~
git clone https://github.com/VOTRE_USER/serveurPro.git
cd serveurPro
```

### 4.2 Configurer les variables d'environnement

```bash
# Copier les fichiers d'exemple
cp .env.example .env
cp server/.env.example server/.env
cp license-server/.env.example license-server/.env

# Générer les secrets
node scripts/generate-secrets.js

# Éditer le fichier .env principal
nano .env
```

**Variables importantes à configurer:**

```env
# Domaine
DOMAIN=serveurpro.example.com

# Secrets (générés automatiquement par le script)
JWT_SECRET=votre_secret_64_caracteres
PORTAL_JWT_SECRET=votre_secret_64_caracteres
RESTAURANT_JWT_SECRET=votre_secret_64_caracteres

# CORS - Ajoutez vos domaines
ALLOWED_ORIGINS=https://serveurpro.example.com

# Mode production
NODE_ENV=production
```

### 4.3 Valider la configuration

```bash
# Vérifier que tout est bien configuré
node scripts/validate-production.js
```

### 4.4 Lancer le déploiement

```bash
# Build et démarrage
docker compose -f docker-compose.prod.yml up -d

# Vérifier le statut
docker compose -f docker-compose.prod.yml ps

# Voir les logs
docker compose -f docker-compose.prod.yml logs -f
```

### 4.5 Configurer SSL avec Certbot

```bash
# Obtenir un certificat SSL
sudo certbot --nginx -d serveurpro.example.com
```

---

## 5. Déploiement automatique

Une fois configuré, chaque `git push` sur la branche `main` déclenchera automatiquement:

1. ✅ Tests et validation du code
2. 🏗️ Build des images Docker
3. 📤 Push vers Docker Hub
4. 🚀 Déploiement sur le VPS
5. 🏥 Health check
6. 📱 Notification (si configuré)

### Déclencher manuellement un déploiement

1. Allez sur GitHub → **Actions**
2. Sélectionnez "Deploy to Production"
3. Cliquez sur "Run workflow"

### Workflow de développement

```bash
# 1. Faire vos modifications localement
git add .
git commit -m "feat: nouvelle fonctionnalité"

# 2. Pousser vers GitHub - le déploiement se fait automatiquement!
git push origin main
```

---

## 6. Configuration de l'application mobile

### 6.1 Configurer l'URL du serveur

Dans `mobile/src/utils/constants.js`:

```javascript
export const API_CONFIG = {
  // Mode cloud (serveur distant)
  CLOUD_URL: 'https://serveurpro.example.com',

  // Mode local (pour le développement)
  LOCAL_SERVER_URL: 'http://192.168.1.x:3000',
};
```

### 6.2 Générer l'APK

```bash
cd mobile

# Installer les dépendances
npm install

# Générer l'APK de production
cd android
./gradlew assembleRelease

# L'APK sera dans: android/app/build/outputs/apk/release/
```

---

## 7. Maintenance

### Sauvegardes automatiques

Les sauvegardes sont configurées dans `docker-compose.prod.yml`. Pour une sauvegarde manuelle:

```bash
# Sauvegarder les données
docker compose -f docker-compose.prod.yml exec license-server \
  tar czf /backup/backup-$(date +%Y%m%d).tar.gz /app/data

# Copier en local
scp serveurpro@VOTRE_IP:/home/serveurpro/serveurPro/backups/*.tar.gz ./
```

### Mise à jour manuelle

```bash
ssh serveurpro@VOTRE_IP_VPS
cd ~/serveurPro
./deploy.sh
```

### Voir les logs

```bash
# Tous les services
docker compose -f docker-compose.prod.yml logs -f

# Un service spécifique
docker compose -f docker-compose.prod.yml logs -f license-server
```

### Redémarrer les services

```bash
docker compose -f docker-compose.prod.yml restart
```

---

## 8. Résolution de problèmes

### Le déploiement GitHub Actions échoue

1. Vérifiez les secrets dans GitHub Settings
2. Vérifiez que la clé SSH est correcte
3. Consultez les logs dans l'onglet Actions

### Le serveur ne démarre pas

```bash
# Voir les logs d'erreur
docker compose -f docker-compose.prod.yml logs --tail=100

# Vérifier l'espace disque
df -h

# Vérifier la mémoire
free -h
```

### Erreur SSL/HTTPS

```bash
# Renouveler le certificat
sudo certbot renew

# Vérifier la configuration Nginx
sudo nginx -t
sudo systemctl reload nginx
```

### L'application mobile ne se connecte pas

1. Vérifiez que `CLOUD_URL` est correct dans l'app
2. Vérifiez que le port 443 est ouvert
3. Vérifiez les logs du license-server

### Récupérer le mot de passe admin

```bash
# Le mot de passe est dans ce fichier (première installation uniquement)
cat ~/serveurPro/license-server/.admin-credentials

# Ou réinitialiser via la base de données
docker compose -f docker-compose.prod.yml exec license-server \
  node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

---

## 📞 Support

- **Issues GitHub**: [Créer une issue](https://github.com/VOTRE_USER/serveurPro/issues)
- **Documentation**: Ce fichier DEPLOYMENT.md

---

## ✅ Checklist de déploiement

```
[ ] VPS acheté et configuré
[ ] Nom de domaine pointant vers le VPS
[ ] Script setup-vps.sh exécuté
[ ] Secrets GitHub configurés
[ ] Fichiers .env configurés
[ ] Certificat SSL installé
[ ] Premier déploiement réussi
[ ] Application mobile configurée
[ ] Test de connexion depuis l'app
[ ] Sauvegarde automatique vérifiée
```
