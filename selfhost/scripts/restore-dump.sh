#!/usr/bin/env bash
# Loads the exported data (selfhost/dump/public_full.sql) into the local database.
# Run from the selfhost folder:  bash scripts/restore-dump.sh
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose up -d db
echo "waiting for database..."
until docker compose exec -T db pg_isready -U postgres >/dev/null 2>&1; do sleep 2; done

docker compose exec -T db psql -v ON_ERROR_STOP=0 -U postgres -d postgres < dump/public_full.sql

echo
echo "done. tables:"
docker compose exec -T db psql -U postgres -d postgres -c "\dt public.*"
