#!/usr/bin/env bash
# انتخاب اولین منبعی که تصویر رسمی Node را واقعاً ارائه می‌دهد.
set -euo pipefail

if [ -n "${NODE_IMAGE:-}" ]; then
  printf '%s\n' "$NODE_IMAGE"
  exit 0
fi

exec bash "$(dirname "$0")/docker-image.sh" "node:22-bookworm-slim"
