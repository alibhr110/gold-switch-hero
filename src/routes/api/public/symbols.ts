import { createFileRoute } from "@tanstack/react-router";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Ingest-Token",
} as const;

/** فهرست نمادهای فعال برای اسکریپت دیتاگیر روی VPS */
export const Route = createFileRoute("/api/public/symbols")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      GET: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin
          .from("fund_universe")
          .select("symbol")
          .eq("active", true);
        return new Response(
          JSON.stringify({ symbols: (data ?? []).map((r) => r.symbol as string) }),
          { headers: { "Content-Type": "application/json", ...cors } },
        );
      },
    },
  },
});
