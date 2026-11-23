# Build and run the dashboard on your own server (plain Node.js, no Cloudflare).
# اسکریپت به‌روزرسانی در صورت مسدود بودن Docker Hub، میرور سالم را در این متغیر می‌گذارد.
ARG NODE_IMAGE=node:22-bookworm-slim
FROM ${NODE_IMAGE} AS build
WORKDIR /app

ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_SUPABASE_PROJECT_ID=selfhosted
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
    VITE_SUPABASE_PROJECT_ID=$VITE_SUPABASE_PROJECT_ID

# منبع بسته‌ها: auto یعنی اولین منبع در دسترس (npm جهانی یا میرورهای داخل ایران)
ARG NPM_REGISTRY=auto
COPY package.json bun.lock ./
COPY selfhost/scripts/public-registry.mjs ./selfhost/scripts/public-registry.mjs
# نصب دقیقاً همان نسخه‌های قفل‌شده در bun.lock؛ فقط آدرس دریافت عوض می‌شود
RUN REG="$(node selfhost/scripts/public-registry.mjs bun.lock "$NPM_REGISTRY")" \
    && npm install -g bun@1.2.23 --no-audit --no-fund --registry="$REG" \
    && printf 'registry=%s\n' "$REG" > .npmrc \
    && bun install --frozen-lockfile --registry="$REG"

COPY . .
# node-server preset (see selfhost/vite.selfhost.config.ts)
RUN bunx vite build --config selfhost/vite.selfhost.config.ts

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/.output ./.output
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
