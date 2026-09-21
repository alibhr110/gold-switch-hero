// Build config used ONLY for self-hosting on your own VPS.
// It is identical to the root vite.config.ts, except the server bundle targets
// a plain Node.js server instead of Cloudflare Workers.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  nitro: {
    preset: "node-server",
  },
});
