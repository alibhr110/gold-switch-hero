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

if [ -z "${NODE_IMAGE:-}" ]; then
  export NODE_IMAGE="$(bash scripts/node-image.sh)"
fi

# 1) Build the app with the final public URL baked in
docker compose build app

# 2) Placeholder self-signed certificate inside the certbot volume so nginx can
#    start BEFORE the real certificate exists.
docker compose up -d certbot >/dev/null
VOL="$(docker compose ps -q certbot)"
sh_in_vol() { docker run --rm --volumes-from "$VOL" --entrypoint sh alpine:3.20 -c "$1"; }

if ! sh_in_vol "test -f /etc/letsencrypt/live/$DOMAIN/privkey.pem"; then
  sh_in_vol "mkdir -p /etc/letsencrypt/live/$DOMAIN"
  docker run --rm --volumes-from "$VOL" --entrypoint openssl alpine/openssl:latest \
    req -x509 -nodes -newkey rsa:2048 -days 1 \
    -keyout "/etc/letsencrypt/live/$DOMAIN/privkey.pem" \
    -out "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" \
    -subj "/CN=$DOMAIN" 2>/dev/null
fi

# 3) Render the edge config and start everything
sed "s/__DOMAIN__/$DOMAIN/g" nginx/edge.conf.template > nginx/edge.conf
docker compose up -d edge-nginx

# 4) Issue the real certificate unless a real lineage already exists.
if ! sh_in_vol "ls -d /etc/letsencrypt/archive/$DOMAIN* >/dev/null 2>&1"; then
  # Move the placeholder out of certbot's way (certbot refuses an existing live dir).
  sh_in_vol "rm -rf /etc/letsencrypt/live/.placeholder-$DOMAIN; if [ -d /etc/letsencrypt/live/$DOMAIN ] && [ ! -d /etc/letsencrypt/archive/$DOMAIN ]; then mv /etc/letsencrypt/live/$DOMAIN /etc/letsencrypt/live/.placeholder-$DOMAIN; fi"

  if ! docker compose run --rm --entrypoint certbot certbot certonly \
      --webroot -w /var/www/certbot \
      -d "$DOMAIN" \
      --email "$LETSENCRYPT_EMAIL" \
      --agree-tos --no-eff-email --non-interactive; then
    sh_in_vol "if [ ! -d /etc/letsencrypt/live/$DOMAIN ] && [ -d /etc/letsencrypt/live/.placeholder-$DOMAIN ]; then mv /etc/letsencrypt/live/.placeholder-$DOMAIN /etc/letsencrypt/live/$DOMAIN; fi"
    echo "" >&2
    echo "Certificate issuance failed — the site is still up with the temporary certificate." >&2
    echo "Check that $DOMAIN points to this server's IP and port 80 is reachable, then re-run this script." >&2
    exit 1
  fi
fi

# 4b) Point /live/$DOMAIN at the real lineage (certbot may have used $DOMAIN-0001).
sh_in_vol "set -e
real=''
for d in /etc/letsencrypt/live/$DOMAIN /etc/letsencrypt/live/$DOMAIN-*; do
  [ -f \"\$d/fullchain.pem\" ] || continue
  case \"\$d\" in */$DOMAIN) [ -d /etc/letsencrypt/archive/$DOMAIN ] || continue;; esac
  real=\"\$d\"
done
if [ -n \"\$real\" ] && [ \"\$real\" != /etc/letsencrypt/live/$DOMAIN ]; then
  rm -rf /etc/letsencrypt/live/$DOMAIN /etc/letsencrypt/live/.placeholder-$DOMAIN
  ln -s \"\$(basename \$real)\" /etc/letsencrypt/live/$DOMAIN
fi"

# 5) Reload nginx so it picks up the real certificate
docker compose exec edge-nginx nginx -s reload

echo
echo "Done. Dashboard:  https://$DOMAIN"
echo "Renewal runs automatically inside the certbot container."
