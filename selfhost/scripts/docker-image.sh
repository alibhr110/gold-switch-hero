#!/usr/bin/env bash
# انتخاب یک تصویر محلی یا اولین میرور در دسترس برای هر تصویر Docker Hub.
set -euo pipefail

image="${1:?نام تصویر را وارد کنید}"
first_part="${image%%/*}"
hub_path=""

if [[ "$image" != */* ]]; then
  hub_path="library/$image"
elif [[ "$first_part" != *.* && "$first_part" != *:* && "$first_part" != "localhost" ]]; then
  hub_path="$image"
fi

if [ -z "$hub_path" ]; then
  candidates=("$image")
else
  candidates=(
    "$image"
    "mirror.gcr.io/$hub_path"
    "docker.arvancloud.ir/$hub_path"
    "docker.iranserver.com/$hub_path"
    "mirror-docker.runflare.com/$hub_path"
  )
  if [[ "$hub_path" == library/* ]]; then
    candidates=(
      "${candidates[@]:0:2}"
      "public.ecr.aws/docker/$hub_path"
      "${candidates[@]:2}"
    )
  fi
fi

# اگر تصویر قبلاً دریافت شده، هیچ درخواست شبکه‌ای لازم نیست.
for candidate in "${candidates[@]}"; do
  if docker image inspect "$candidate" >/dev/null 2>&1; then
    printf '%s\n' "$candidate"
    exit 0
  fi
done

for candidate in "${candidates[@]}"; do
  echo "بررسی تصویر: $candidate" >&2
  if timeout 20s docker manifest inspect "$candidate" >/dev/null 2>&1; then
    echo "منبع تصویر انتخاب شد: $candidate" >&2
    printf '%s\n' "$candidate"
    exit 0
  fi
done

echo "هیچ منبعی برای تصویر $image پاسخ نداد؛ اتصال اینترنت یا آدرس تصویر را بررسی کنید." >&2
exit 1
