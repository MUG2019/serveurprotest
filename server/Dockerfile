# Dockerfile pour le Restaurant Server (Serveur Local)
# Multi-stage build pour optimiser la taille et la sécurité

# ============================================
# Stage 1: Build des dépendances natives
# ============================================
FROM node:20-alpine AS builder

# Installer les dépendances pour better-sqlite3 (compilation native)
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Copier les fichiers de dépendances
COPY package*.json ./

# Installer toutes les dépendances (incluant devDependencies pour le build)
RUN npm ci

# Copier le code source
COPY . .

# ============================================
# Stage 2: Image de production
# ============================================
FROM node:20-alpine AS production

# Installer uniquement les dépendances runtime nécessaires
# wget pour healthcheck, dumb-init pour gestion des signaux
RUN apk add --no-cache wget dumb-init

# Créer un utilisateur non-root pour la sécurité
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 -G nodejs

WORKDIR /app

# Copier package.json pour référence
COPY --from=builder /app/package*.json ./

# Copier node_modules depuis le builder (avec better-sqlite3 compilé)
COPY --from=builder /app/node_modules ./node_modules

# Copier le code source
COPY --from=builder /app/server.js ./
COPY --from=builder /app/src ./src
COPY --from=builder /app/scripts ./scripts

# Créer les dossiers nécessaires avec les bonnes permissions
RUN mkdir -p /app/data /app/logs /app/backups && \
    chown -R nodejs:nodejs /app

# Passer à l'utilisateur non-root
USER nodejs

# Variables d'environnement par défaut
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

# Exposer le port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Utiliser dumb-init pour gérer correctement les signaux (SIGTERM, etc.)
ENTRYPOINT ["dumb-init", "--"]

# Démarrer le serveur
CMD ["node", "server.js"]
