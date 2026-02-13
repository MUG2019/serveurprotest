# Restaurant Orders Server - Application Desktop

Application desktop pour executer le serveur de gestion des commandes restaurant.

## Installation

### Prerequis
- Node.js 18+ installe sur votre machine
- npm ou yarn

### Etapes d'installation

1. **Installer les dependances**
   ```bash
   cd desktop
   npm install
   ```

2. **Reconstruire les modules natifs pour Electron**
   ```bash
   npm run rebuild
   ```
   ou
   ```bash
   npx electron-rebuild
   ```

## Lancement en mode developpement

```bash
npm start
```

ou

```bash
npm run dev
```

## Creation du package (build)

### Pour toutes les plateformes
```bash
npm run build
```

### Pour Windows uniquement
```bash
npm run build:win
```

### Pour macOS uniquement
```bash
npm run build:mac
```

### Pour Linux uniquement
```bash
npm run build:linux
```

Les fichiers instalables seront generes dans le dossier `dist/`.

## Structure du projet

```
desktop/
├── main.js           # Processus principal Electron
├── preload.js        # Bridge securise renderer/main
├── package.json      # Configuration du projet
├── renderer/         # Interface utilisateur
│   ├── index.html
│   ├── styles.css
│   └── renderer.js
├── assets/           # Icones et ressources
│   └── icon.svg
└── dist/             # Fichiers builds (genere)
```

## Fonctionnalites

- **Demarrage automatique du serveur** - Le serveur Node.js demarre automatiquement avec l'application
- **Interface graphique** - Voir l'etat du serveur, les adresses IP, les logs
- **Icone systeme** - L'application peut etre reduite dans la barre systeme
- **QR Code** - Pour configurer facilement les tablettes
- **Multi-plateforme** - Windows, macOS, Linux

## Utilisation

1. Lancez l'application desktop
2. Le serveur demarre automatiquement
3. Notez l'adresse IP affichee (ex: http://192.168.1.100:3000)
4. Sur les tablettes, configurez cette adresse dans l'application mobile
5. Toutes les tablettes peuvent maintenant communiquer via le serveur

## Troubleshooting

### Le serveur ne demarre pas
- Verifiez que le port 3000 n'est pas deja utilise
- Verifiez les logs dans l'application

### Les tablettes ne se connectent pas
- Assurez-vous qu'elles sont sur le meme reseau WiFi
- Verifiez que le pare-feu autorise les connexions sur le port 3000
- Essayez les differentes adresses IP listees

### Erreur de module natif (better-sqlite3)
```bash
npm run rebuild
```
