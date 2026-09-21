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

# 2) Placeholder self-signed certificate inside the certbot volume so nginx can
#    start BEFORE the real certificate exists. It lives in the normal lineage
#    path but is moved aside right before certbot runs, so it never blocks
#    issuance (certbot refuses to write into an existing "live" directory).
docker compose up -d certbot >/dev/null
VOL="$(docker compose ps -q certbot)"
if ! docker run --rm --volumes-from "$VOL" alpine/openssl:latest \
    sh -c "test -f '/etc/letsencrypt/live/$DOMAIN/privkey.pem'"; then
  docker run --rm --volumes-from "$VOL" alpine/openssl:latest \
    req -x509 -nodes -newkey rsa:2048 -days 1 \
    -keyout "/etc/letsencrypt/live/$DOMAIN/privkey.pem" \
    -out "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" \
    -subj "/CN=$DOMAIN" 2>/dev/null
fi

# 3) Render the edge config and start everything
sed "s/__DOMAIN__/$DOMAIN/g" nginx/edge.conf.template > nginx/edge.conf
docker compose up -d edge-nginx

# 4) Issue the real certificate (skip if a real one already exists — renewals
#    are handled automatically by the certbot container).
if ! docker compose run --rm --entrypoint sh certbot \
    -c "test -d '/etc/letsencrypt/archive/$DOMAIN'"; then
  # Move the placeholder out of certbot's way.
  docker compose run --rm --entrypoint sh certbot -c \
    "if [ -d '/etc/letsencrypt/live/$DOMAIN' ]; then mv '/etc/letsencrypt/live/$DOMAIN' '/etc/letsencrypt/live/.placeholder-$DOMAIN'; fi"

  if ! docker compose run --rm --entrypoint certbot certbot certonly \
      --webroot -w /var/www/certbot \
      -d "$DOMAIN" \
      --email "$LETSENCRYPT_EMAIL" \
      --agree-tos --no-eff-email --non-interactive; then
    # Issuance failed — restore the placeholder so the site keeps running.
    docker compose run --rm --entrypoint sh certbot -c \
      "if [ ! -d '/etc/letsencrypt/live/$DOMAIN' ] && [ -d '/etc/letsencrypt/live/.placeholder-$DOMAIN' ]; then mv '/etc/letsencrypt/live/.placeholder-$DOMAIN' '/etc/letsencrypt/live/$DOMAIN'; fi"
    echo "" >&2
    echo "Certificate issuance failed — the site is still up with the temporary certificate." >&2
    echo "Check that $DOMAIN points to this server's IP and port 80 is reachable, then re-run this script." >&2
    exit 1
  fi
fi

# 5) Reload nginx so it picks up the real certificate
docker compose exec edge-nginx nginx -s reload

echo
echo "Done. Dashboard:  https://$DOMAIN"
echo "Renewal runs automatically inside the certbot container."
