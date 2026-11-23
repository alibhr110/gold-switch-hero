#!/usr/bin/env bash
# انتخاب اولین منبعی که تصویر رسمی Node را واقعاً ارائه می‌دهد.
set -euo pipefail

if [ -n "${NODE_IMAGE:-}" ]; then
  printf '%s\n' "$NODE_IMAGE"
  exit 0
fi

candidates=(
  "node:22-bookworm-slim"
  "mirror.gcr.io/library/node:22-bookworm-slim"
  "public.ecr.aws/docker/library/node:22-bookworm-slim"
  "docker.arvancloud.ir/library/node:22-bookworm-slim"
  "docker.iranserver.com/library/node:22-bookworm-slim"
  "mirror-docker.runflare.com/library/node:22-bookworm-slim"
)

for candidate in "${candidates[@]}"; do
  echo "بررسی تصویر پایه: $candidate" >&2
  if timeout 20s docker manifest inspect "$candidate" >/dev/null 2>&1; then
    echo "منبع تصویر پایه انتخاب شد: $candidate" >&2
    printf '%s\n' "$candidate"
    exit 0
  fi
done

echo "هیچ منبعی برای تصویر Node پاسخ نداد؛ اتصال اینترنت یا NODE_IMAGE را بررسی کنید." >&2
exit 1
