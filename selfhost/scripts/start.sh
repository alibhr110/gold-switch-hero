#!/usr/bin/env bash
# اولین اجرای کامل سایت با انتخاب خودکار میرورهای در دسترس.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/docker-images.sh
docker compose up -d --build
docker compose ps
