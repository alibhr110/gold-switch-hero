#!/usr/bin/env bash
# نصب تغییرات امن دیتابیس و به‌روزرسانی داشبورد
set -euo pipefail
cd "$(dirname "$0")/.."
# برای همه سرویس‌ها، تصویر محلی یا اولین میرور سالم انتخاب می‌شود.
source scripts/docker-images.sh
# اتصال با کاربر مدیر دیتابیس و رمز داخل خود کانتینر (نیازی به تایپ رمز نیست)
docker compose exec -T db sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1' < db/bot-base-start.sql
docker compose build --no-cache app
docker compose up -d
docker compose ps
