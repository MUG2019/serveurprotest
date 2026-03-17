# Dockerfile pour le Web Admin Portal (Frontend React)
# Multi-stage build pour optimiser la taille et la sécurité

# ============================================
# Stage 1: Build de l'application React
# ============================================
FROM node:20-alpine AS builder

WORKDIR /app

# Copier les fichiers de dépendances
COPY package*.json ./

# Installer les dépendances
RUN npm ci

# Copier le code source
COPY . .

# Arguments de build (pour l'URL de l'API)
ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=$VITE_API_URL

# Construire l'application
RUN npm run build

# ============================================
# Stage 2: Image de production avec Nginx
# ============================================
FROM nginx:alpine AS production

# Installer wget pour le healthcheck
RUN apk add --no-cache wget

# Créer un utilisateur non-root
RUN addgroup -g 1001 -S nginx-user && \
    adduser -S nginx-user -u 1001 -G nginx-user

# Copier la configuration Nginx optimisée pour la sécurité
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copier les fichiers construits
COPY --from=builder /app/dist /usr/share/nginx/html

# Créer les dossiers nécessaires pour Nginx avec les bonnes permissions
RUN mkdir -p /var/cache/nginx /var/run /var/log/nginx && \
    chown -R nginx-user:nginx-user /var/cache/nginx /var/run /var/log/nginx /usr/share/nginx/html && \
    chmod -R 755 /usr/share/nginx/html

# Configuration Nginx pour tourner en non-root
RUN sed -i 's/user  nginx;/user  nginx-user;/' /etc/nginx/nginx.conf && \
    sed -i 's|/var/run/nginx.pid|/tmp/nginx.pid|' /etc/nginx/nginx.conf && \
    sed -i 's|listen       80;|listen       8080;|' /etc/nginx/conf.d/default.conf

# Exposer le port non-privilegié
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8080 || exit 1

# Passer à l'utilisateur non-root
USER nginx-user

CMD ["nginx", "-g", "daemon off;"]
