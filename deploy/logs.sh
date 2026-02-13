#!/bin/bash

# ===========================================
# Afficher les logs
# ===========================================

cd /var/www/restaurant-orders

case "$1" in
  api)
    docker logs -f restaurant-api
    ;;
  admin)
    docker logs -f restaurant-admin
    ;;
  nginx)
    docker logs -f restaurant-nginx
    ;;
  all)
    docker compose -f docker-compose.prod.yml logs -f
    ;;
  *)
    echo "Usage: ./logs.sh [api|admin|nginx|all]"
    echo ""
    echo "Exemples:"
    echo "  ./logs.sh api    - Logs du backend"
    echo "  ./logs.sh admin  - Logs du frontend"
    echo "  ./logs.sh all    - Tous les logs"
    ;;
esac
