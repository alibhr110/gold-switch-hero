#!/usr/bin/env bash
# Issues a Let's Encrypt certificate for $DOMAIN (from .env) and brings up the
# HTTPS edge in front of the dashboard and the auth/db API.
# Usage (from the selfhost folder):  bash scripts/init-ssl.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "selfhost/.env not found — copy .env.example to .env first." >&2
  exit 1
fi
# shellcheck disable=SC1091
set -a; source .env; set +a

: "${DOMAIN:?DOMAIN is not set in selfhost/.env}"
: "${LETSENCRYPT_EMAIL:?LETSENCRYPT_EMAIL is not set in selfhost/.env}"

echo "==> Domain: $DOMAIN"

# 1) Build the app with the final public URL baked in
docker compose build app

# 2a) Make sure the live directory exists in the shared volume
docker compose run --rm --entrypoint sh certbot -c "mkdir -p /etc/letsencrypt/live/$DOMAIN"

# 2) Placeholder self-signed certificate inside the certbot volume so nginx can start
docker compose up -d certbot >/dev/null
VOL="$(docker compose ps -q certbot)"
docker run --rm --volumes-from "$VOL" alpine/openssl:latest \
  req -x509 -nodes -newkey rsa:2048 -days 1 \
  -keyout "/etc/letsencrypt/live/$DOMAIN/privkey.pem" \
  -out "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" \
  -subj "/CN=$DOMAIN" 2>/dev/null || true

# 3) Render the edge config and start everything
sed "s/__DOMAIN__/$DOMAIN/g" nginx/edge.conf.template > nginx/edge.conf
docker compose up -d edge-nginx

# 4) Issue the real certificate
docker compose run --rm --entrypoint certbot certbot certonly \
  --webroot -w /var/www/certbot \
  -d "$DOMAIN" \
  --email "$LETSENCRYPT_EMAIL" \
  --agree-tos --no-eff-email --non-interactive

# 5) Reload nginx so it picks up the real certificate
docker compose exec edge-nginx nginx -s reload

echo
echo "Done. Dashboard:  https://$DOMAIN"
echo "Renewal runs automatically inside the certbot container."
