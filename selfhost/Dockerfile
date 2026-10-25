# Build and run the dashboard on your own server (plain Node.js, no Cloudflare).
FROM node:22-bookworm-slim AS build
WORKDIR /app

ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_SUPABASE_PROJECT_ID=selfhosted
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
    VITE_SUPABASE_PROJECT_ID=$VITE_SUPABASE_PROJECT_ID

# نصب دقیقاً همان نسخه‌های قفل‌شده در bun.lock تا ناسازگاری نسخه پیش نیاید
RUN npm install -g bun@1.2.23 --no-audit --no-fund
COPY package.json bun.lock ./
COPY selfhost/scripts/public-registry.mjs ./selfhost/scripts/public-registry.mjs
# نسخه‌ها حفظ می‌شوند؛ آدرس داخلی فقط در نسخهٔ داخل کانتینر عمومی می‌شود
RUN node selfhost/scripts/public-registry.mjs bun.lock \
    && bun install --frozen-lockfile --registry=https://registry.npmjs.org

COPY . .
# node-server preset (see selfhost/vite.selfhost.config.ts)
RUN bunx vite build --config selfhost/vite.selfhost.config.ts

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/.output ./.output
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
