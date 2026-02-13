# Dockerfile pour le License Server (Backend API)
FROM node:20-alpine

# Installer les dependances pour better-sqlite3
RUN apk add --no-cache python3 make g++

# Creer le dossier de l'application
WORKDIR /app

# Copier les fichiers de dependances
COPY package*.json ./

# Installer les dependances
RUN npm ci --only=production

# Copier le code source
COPY . .

# Creer le dossier data pour SQLite
RUN mkdir -p /app/data

# Exposer le port
EXPOSE 4000

# Variables d'environnement par defaut
ENV NODE_ENV=production
ENV PORT=4000

# Healthcheck
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:4000/health || exit 1

# Demarrer le serveur
CMD ["node", "src/server.js"]
