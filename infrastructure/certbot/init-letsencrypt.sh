#!/bin/bash
# One-time script to obtain initial Let's Encrypt certificate.
# Run this on the server after the first deploy.
#
# Usage: ./infrastructure/certbot/init-letsencrypt.sh
# Must be run from the project root (where docker-compose.prod.yml lives).

set -e

DOMAIN="radu194.go.ro"
EMAIL="radu_ad2000@yahoo.com"
COMPOSE_FILE="docker-compose.prod.yml"

echo "==> Requesting Let's Encrypt certificate for $DOMAIN"

# Step 1: Create dummy certificate so nginx can start
echo "==> Creating dummy certificate..."
docker compose -f $COMPOSE_FILE run --rm --entrypoint "\
  mkdir -p /etc/letsencrypt/live/$DOMAIN" certbot

docker compose -f $COMPOSE_FILE run --rm --entrypoint "\
  openssl req -x509 -nodes -newkey rsa:2048 -days 1 \
    -keyout /etc/letsencrypt/live/$DOMAIN/privkey.pem \
    -out /etc/letsencrypt/live/$DOMAIN/fullchain.pem \
    -subj '/CN=localhost'" certbot

# Step 2: Start nginx (it can now start with the dummy cert)
echo "==> Starting nginx..."
docker compose -f $COMPOSE_FILE up -d nginx
sleep 5

# Step 3: Delete dummy certificate
echo "==> Removing dummy certificate..."
docker compose -f $COMPOSE_FILE run --rm --entrypoint "\
  rm -rf /etc/letsencrypt/live/$DOMAIN && \
  rm -rf /etc/letsencrypt/archive/$DOMAIN && \
  rm -rf /etc/letsencrypt/renewal/$DOMAIN.conf" certbot

# Step 4: Request real certificate
echo "==> Requesting real certificate from Let's Encrypt..."
docker compose -f $COMPOSE_FILE run --rm --entrypoint "\
  certbot certonly --webroot -w /var/www/certbot \
    -d $DOMAIN \
    --email $EMAIL \
    --agree-tos \
    --non-interactive \
    --force-renewal" certbot

# Step 5: Reload nginx with real certificate
echo "==> Reloading nginx..."
docker compose -f $COMPOSE_FILE exec nginx nginx -s reload

echo "==> Done! HTTPS is now active for $DOMAIN"
echo "    Test: curl https://$DOMAIN/health"
