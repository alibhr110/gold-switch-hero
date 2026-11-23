#!/usr/bin/env bash
# همه تصویرهای لازم برای اجرای کامل سایت؛ این فایل با source اجرا می‌شود.
set -euo pipefail

SELECTOR="$(dirname "${BASH_SOURCE[0]}")/docker-image.sh"
export DB_IMAGE="$(bash "$SELECTOR" "${DB_IMAGE:-supabase/postgres:15.8.1.060}")"
export AUTH_IMAGE="$(bash "$SELECTOR" "${AUTH_IMAGE:-supabase/gotrue:v2.158.1}")"
export REST_IMAGE="$(bash "$SELECTOR" "${REST_IMAGE:-postgrest/postgrest:v12.2.3}")"
export NGINX_IMAGE="$(bash "$SELECTOR" "${NGINX_IMAGE:-nginx:1.27-alpine}")"
export CERTBOT_IMAGE="$(bash "$SELECTOR" "${CERTBOT_IMAGE:-certbot/certbot:latest}")"
export NODE_IMAGE="$(bash "$SELECTOR" "${NODE_IMAGE:-node:22-bookworm-slim}")"
export ALPINE_IMAGE="$(bash "$SELECTOR" "${ALPINE_IMAGE:-alpine:3.20}")"
export OPENSSL_IMAGE="$(bash "$SELECTOR" "${OPENSSL_IMAGE:-alpine/openssl:latest}")"
