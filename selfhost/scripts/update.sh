#!/usr/bin/env bash
# نصب تغییرات امن دیتابیس و به‌روزرسانی داشبورد
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < db/bot-base-start.sql
docker compose build app
docker compose up -d
docker compose ps
