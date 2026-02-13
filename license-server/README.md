# Restaurant Orders - Serveur de Licences

Serveur central pour la gestion des licences, restaurants et mises a jour.

## Demarrage rapide

```bash
# Installer les dependances
npm install

# Demarrer le serveur
npm start

# Le serveur demarre sur http://localhost:4000
# Dashboard Admin: http://localhost:4000/admin
```

## Identifiants par defaut

- **Username:** admin
- **Password:** admin123

**IMPORTANT:** Changez le mot de passe apres la premiere connexion!

## Architecture

```
license-server/
├── src/
│   ├── server.js           # Point d'entree
│   ├── routes/
│   │   ├── admin.js        # Routes admin (login, users)
│   │   ├── licenses.js     # Routes licences
│   │   ├── restaurants.js  # Routes restaurants
│   │   ├── stats.js        # Routes statistiques
│   │   └── updates.js      # Routes mises a jour
│   ├── services/
│   │   ├── database.js     # Service SQLite
│   │   ├── licenseService.js
│   │   └── restaurantService.js
│   └── middleware/
│       └── auth.js         # Authentification JWT
├── admin-dashboard/
│   └── public/             # Interface admin
└── data/
    └── licenses.db         # Base de donnees
```

## API Endpoints

### Public (App Desktop)

- `POST /api/licenses/validate` - Valider une licence
- `POST /api/licenses/sync` - Synchroniser les stats
- `GET /api/updates/check` - Verifier les mises a jour

### Admin (Dashboard)

- `POST /api/admin/login` - Connexion
- `GET /api/restaurants` - Liste des restaurants
- `POST /api/restaurants/with-license` - Creer restaurant + licence
- `GET /api/licenses` - Liste des licences
- `POST /api/licenses/:id/suspend` - Suspendre
- `POST /api/licenses/:id/renew` - Renouveler
- `GET /api/stats/dashboard` - Statistiques

## Plans de licence

| Plan | Utilisateurs | Tables |
|------|-------------|--------|
| Basic | 5 | 20 |
| Pro | 15 | 50 |
| Enterprise | Illimite | Illimite |

## Deploiement Production

1. Heberger sur un serveur cloud (DigitalOcean, AWS, etc.)
2. Configurer HTTPS avec Let's Encrypt
3. Changer JWT_SECRET dans les variables d'environnement
4. Configurer les backups de la base de donnees

```bash
# Variables d'environnement
PORT=4000
JWT_SECRET=votre-secret-securise
LICENSE_SERVER_URL=https://license.votredomaine.com
```
