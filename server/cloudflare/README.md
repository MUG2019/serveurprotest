# Cloudflare Tunnel - Acces Distant au Serveur

Ce guide explique comment configurer Cloudflare Tunnel pour permettre a l'admin d'acceder au serveur Restaurant Orders depuis n'importe ou dans le monde.

## Prerequis

1. **Un compte Cloudflare** (gratuit): https://dash.cloudflare.com/sign-up
2. **Un nom de domaine** ajoute a Cloudflare (ex: monrestaurant.com)
3. **Le serveur Restaurant Orders** en cours d'execution

## Installation

### Etape 1: Executer le script d'installation

```bash
cd /Users/mamadikeita/restaurant-orders/server
./cloudflare/setup-tunnel.sh
```

Le script va:
1. Installer `cloudflared` (l'outil Cloudflare)
2. Vous authentifier aupres de Cloudflare (un navigateur s'ouvrira)
3. Creer un tunnel nomme `restaurant-orders`
4. Configurer le DNS pour votre domaine
5. Generer les fichiers de configuration

### Etape 2: Demarrer le tunnel

Apres l'installation, demarrez le tunnel avec:

```bash
./cloudflare/start-tunnel.sh
```

Ou manuellement:

```bash
cloudflared tunnel run restaurant-orders
```

## Configuration de l'Application Mobile

### Pour les nouveaux appareils

1. Ouvrez l'application mobile
2. Sur l'ecran de configuration initiale:
   - Selectionnez **"Acces Distant"** (au lieu de "Reseau Local")
   - Entrez votre domaine (ex: `api.monrestaurant.com`)
3. Continuez la configuration normalement

### Pour les appareils deja configures

1. Allez dans **Parametres** > **Serveur**
2. Selectionnez **"Acces Distant"**
3. Entrez votre domaine
4. Appuyez sur **"Sauvegarder"**
5. Redemarrez l'application

## Demarrage Automatique (Optionnel)

Pour que le tunnel demarre automatiquement au demarrage du serveur:

### Sur macOS

```bash
sudo cloudflared service install
```

### Sur Linux

```bash
sudo cloudflared service install
sudo systemctl enable cloudflared
sudo systemctl start cloudflared
```

## Architecture

```
                      Internet
                          |
                   Cloudflare Edge
                          |
                    (HTTPS/WSS)
                          |
                   Cloudflare Tunnel
                          |
                     cloudflared
                          |
                   (HTTP/WS local)
                          |
              Restaurant Orders Server
                   (localhost:3000)
```

## Avantages

- **Securite**: Pas besoin d'ouvrir de ports sur votre routeur
- **HTTPS automatique**: Cloudflare gere les certificats SSL
- **Performance**: Cache et optimisation par Cloudflare
- **Fiabilite**: Reconnexion automatique en cas de coupure

## Depannage

### Le tunnel ne demarre pas

1. Verifiez que vous etes authentifie:
   ```bash
   cloudflared tunnel login
   ```

2. Verifiez que le tunnel existe:
   ```bash
   cloudflared tunnel list
   ```

### L'application mobile ne se connecte pas

1. Verifiez que le tunnel est en cours d'execution
2. Verifiez que le serveur Restaurant Orders est demarre (port 3000)
3. Testez l'URL dans un navigateur: `https://api.monrestaurant.com`

### Erreur de certificat

Cloudflare gere automatiquement les certificats. Si vous avez une erreur:
1. Attendez quelques minutes (la propagation DNS peut prendre du temps)
2. Verifiez que le domaine est bien configure dans Cloudflare

## Fichiers de Configuration

- `~/.cloudflared/config.yml` - Configuration du tunnel
- `~/.cloudflared/<tunnel-id>.json` - Credentials du tunnel
- `./cloudflare/remote-config.json` - Informations pour l'app mobile

## Commandes Utiles

```bash
# Lister les tunnels
cloudflared tunnel list

# Voir les logs en temps reel
cloudflared tunnel run restaurant-orders --loglevel debug

# Supprimer un tunnel
cloudflared tunnel delete restaurant-orders

# Desinstaller le service
sudo cloudflared service uninstall
```

## Support

En cas de probleme, consultez:
- Documentation Cloudflare: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/
- Logs du tunnel: `cloudflared tunnel run restaurant-orders --loglevel debug`
