#!/usr/bin/env bash
# Rebuilds and restarts the dashboard after you copy new code onto the server.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose build app
docker compose up -d
docker compose ps
