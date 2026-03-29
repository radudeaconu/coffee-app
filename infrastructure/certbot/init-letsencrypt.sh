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

# Step 2: Start/restart nginx (it can now start with the dummy cert)
echo "==> Starting nginx..."
docker compose -f $COMPOSE_FILE up -d --force-recreate nginx
echo "==> Waiting for nginx to be ready..."
sleep 10

# Step 3: Verify nginx is serving ACME challenges
echo "==> Testing ACME challenge path..."
curl -s -o /dev/null -w "%{http_code}" http://localhost/.well-known/acme-challenge/test || true
echo ""

# Step 4: Delete dummy certificate and request real one
echo "==> Removing dummy certificate..."
docker compose -f $COMPOSE_FILE run --rm --entrypoint "\
  rm -rf /etc/letsencrypt/live/$DOMAIN && \
  rm -rf /etc/letsencrypt/archive/$DOMAIN && \
  rm -rf /etc/letsencrypt/renewal/$DOMAIN.conf" certbot

echo "==> Requesting real certificate from Let's Encrypt..."
# Use standalone mode since nginx may have issues after cert deletion
docker compose -f $COMPOSE_FILE stop nginx

docker compose -f $COMPOSE_FILE run --rm -p 80:80 --entrypoint "\
  certbot certonly --standalone \
    -d $DOMAIN \
    --email $EMAIL \
    --agree-tos \
    --non-interactive" certbot

# Step 5: Start nginx with real certificate
echo "==> Starting nginx with real certificate..."
docker compose -f $COMPOSE_FILE up -d nginx
sleep 5

echo "==> Done! HTTPS is now active for $DOMAIN"
echo "    Test: curl https://$DOMAIN/health"
