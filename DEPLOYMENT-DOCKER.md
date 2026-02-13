# Guide de Deploiement avec Docker
## GitHub + DigitalOcean

Ce guide utilise Docker pour un deploiement simple et fiable.

---

## Architecture

```
┌─────────────────┐     ┌─────────────┐     ┌─────────────────────────────┐
│   Votre Mac     │────▶│   GitHub    │────▶│      DigitalOcean          │
│   git push      │     │   Actions   │     │  ┌─────────────────────┐   │
└─────────────────┘     └─────────────┘     │  │      Docker         │   │
                                            │  │  ┌───────────────┐  │   │
                                            │  │  │  Nginx + SSL  │  │   │
                                            │  │  ├───────────────┤  │   │
                                            │  │  │  Web Admin    │  │   │
                                            │  │  ├───────────────┤  │   │
                                            │  │  │  API Backend  │  │   │
                                            │  │  └───────────────┘  │   │
                                            │  └─────────────────────┘   │
                                            └─────────────────────────────┘
```

---

## ETAPE 1: Creer le Droplet DigitalOcean

### 1.1 Creer un compte
1. Allez sur https://www.digitalocean.com
2. Creez un compte (vous aurez $200 de credits gratuits)

### 1.2 Creer un Droplet
1. Cliquez sur **Create** > **Droplets**
2. Choisissez:
   - **Region**: Frankfurt ou Amsterdam (plus proche de l'Afrique)
   - **Image**: Ubuntu 22.04 (LTS)
   - **Size**: Basic > Regular > $6/mo (1GB RAM)
   - **Authentication**: SSH Key (recommande) ou Password
3. Cliquez **Create Droplet**
4. **Notez l'adresse IP** affichee

---

## ETAPE 2: Configurer le Domaine DNS

Dans votre registrar (Namecheap, GoDaddy, OVH...):

| Type | Nom | Valeur | TTL |
|------|-----|--------|-----|
| A | @ | VOTRE_IP | 300 |
| A | www | VOTRE_IP | 300 |

> Attendez 5-30 minutes pour la propagation DNS

---

## ETAPE 3: Preparer le Repository GitHub

### 3.1 Creer le repo (si pas encore fait)
```bash
cd /Users/mamadikeita/restaurant-orders

# Initialiser Git
git init

# Premier commit
git add .
git commit -m "Initial commit"

# Creer le repo sur GitHub, puis:
git remote add origin https://github.com/VOTRE_USERNAME/restaurant-orders.git
git branch -M main
git push -u origin main
```

### 3.2 Configurer les Secrets GitHub

1. Allez sur votre repo GitHub
2. **Settings** > **Secrets and variables** > **Actions**
3. Cliquez **New repository secret** et ajoutez:

| Nom | Valeur |
|-----|--------|
| `SERVER_HOST` | Votre IP DigitalOcean |
| `SERVER_USER` | `root` |
| `SSH_PRIVATE_KEY` | Votre cle SSH privee (voir ci-dessous) |

#### Generer une cle SSH pour GitHub Actions:
```bash
# Sur votre Mac
ssh-keygen -t ed25519 -C "github-actions" -f ~/.ssh/github_deploy

# Afficher la cle privee (a copier dans GitHub Secrets)
cat ~/.ssh/github_deploy

# Afficher la cle publique (a copier sur le serveur)
cat ~/.ssh/github_deploy.pub
```

---

## ETAPE 4: Installer sur le Serveur

### 4.1 Se connecter au serveur
```bash
ssh root@VOTRE_IP
```

### 4.2 Ajouter la cle SSH de GitHub Actions
```bash
# Coller la cle publique
echo "VOTRE_CLE_PUBLIQUE_ICI" >> ~/.ssh/authorized_keys
```

### 4.3 Cloner et configurer
```bash
# Cloner le repo
git clone https://github.com/VOTRE_USERNAME/restaurant-orders.git /var/www/restaurant-orders
cd /var/www/restaurant-orders

# Creer le fichier .env
cat > .env << EOF
DOMAIN=votredomaine.com
API_URL=https://votredomaine.com/api

# Generez avec: openssl rand -hex 32
JWT_SECRET=$(openssl rand -hex 32)
PORTAL_JWT_SECRET=$(openssl rand -hex 32)

# Super Admin
ADMIN_USERNAME=superadmin
ADMIN_PASSWORD=VotreMotDePasse123!
EOF

# Verifier le contenu
cat .env
```

### 4.4 Lancer l'installation
```bash
chmod +x deploy/*.sh
./deploy/install-server.sh
```

### 4.5 Configurer SSL
```bash
./deploy/setup-ssl.sh votredomaine.com votre@email.com
```

---

## ETAPE 5: Verification

Visitez:
- `https://votredomaine.com` - Portail admin
- `https://votredomaine.com/api/health` - API health check

Connectez-vous avec vos identifiants super admin.

---

## Deploiement Automatique

Desormais, a chaque `git push`:

```bash
# Sur votre Mac
git add .
git commit -m "Nouvelle fonctionnalite"
git push

# GitHub Actions deploie automatiquement!
```

---

## Commandes Utiles

### Voir les logs
```bash
./deploy/logs.sh api      # Logs backend
./deploy/logs.sh admin    # Logs frontend
./deploy/logs.sh nginx    # Logs nginx
./deploy/logs.sh all      # Tous les logs
```

### Mise a jour manuelle
```bash
./deploy/update.sh
```

### Sauvegarde
```bash
./deploy/backup.sh
```

### Redemarrer les conteneurs
```bash
cd /var/www/restaurant-orders
docker compose -f docker-compose.prod.yml restart
```

### Voir le statut
```bash
docker compose -f docker-compose.prod.yml ps
```

---

## Structure des Fichiers Docker

```
restaurant-orders/
├── .github/
│   └── workflows/
│       └── deploy.yml          # CI/CD automatique
├── deploy/
│   ├── install-server.sh       # Installation initiale
│   ├── setup-ssl.sh            # Configuration SSL
│   ├── update.sh               # Mise a jour
│   ├── backup.sh               # Sauvegarde
│   ├── logs.sh                 # Voir les logs
│   └── nginx/
│       ├── nginx.prod.conf
│       └── conf.d/
├── license-server/
│   ├── Dockerfile
│   └── .dockerignore
├── web-admin/
│   ├── Dockerfile
│   ├── .dockerignore
│   └── nginx.conf
├── docker-compose.yml          # Dev local
├── docker-compose.prod.yml     # Production
├── .env.example
└── .gitignore
```

---

## Depannage

### Les conteneurs ne demarrent pas
```bash
docker compose -f docker-compose.prod.yml logs
```

### Erreur de certificat SSL
```bash
# Renouveler
docker compose -f docker-compose.prod.yml run --rm certbot renew
docker compose -f docker-compose.prod.yml restart nginx
```

### Reconstruire les images
```bash
docker compose -f docker-compose.prod.yml up -d --build --force-recreate
```

### Nettoyer Docker
```bash
docker system prune -a
```

---

## Couts Estimes

| Service | Cout mensuel |
|---------|--------------|
| DigitalOcean Droplet | $6 |
| Domaine | ~$10/an |
| **Total** | **~$7/mois** |
