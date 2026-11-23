#!/usr/bin/env bash
# Loads the exported data (selfhost/dump/public_full.sql) into the local database.
# Run from the selfhost folder:  bash scripts/restore-dump.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PGPW="$(grep '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)"
DBUSER="supabase_admin"

export DB_IMAGE="$(bash scripts/docker-image.sh "${DB_IMAGE:-supabase/postgres:15.8.1.060}")"
docker compose up -d db
echo "waiting for database..."
until docker compose exec -T -e PGPASSWORD="$PGPW" db pg_isready -U "$DBUSER" >/dev/null 2>&1; do sleep 2; done

docker compose exec -T -e PGPASSWORD="$PGPW" db \
  psql -v ON_ERROR_STOP=0 -U "$DBUSER" -d postgres < dump/public_full.sql

# pg_dump does not reliably retain the role grants expected by the Data API.
# Apply them after every restore so RLS-protected tables are reachable again.
bash scripts/fix-data-access.sh

echo
echo "done. tables:"
docker compose exec -T -e PGPASSWORD="$PGPW" db \
  psql -U "$DBUSER" -d postgres -c "\dt public.*"
