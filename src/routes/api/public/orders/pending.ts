import { createFileRoute } from "@tanstack/react-router";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Ingest-Token",
} as const;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

function authorized(request: Request) {
  const expected = process.env.INGEST_TOKEN;
  if (!expected) return false;
  const provided =
    request.headers.get("x-ingest-token") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  return provided === expected;
}

export const Route = createFileRoute("/api/public/orders/pending")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      GET: async ({ request }) => {
        if (!authorized(request)) return json(401, { error: "Unauthorized" });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { processLiveBots } = await import("@/lib/live-bots.server");
        try {
          await processLiveBots(supabaseAdmin);
        } catch (error) {
          console.error("خطا در شروع ربات", error);
          return json(503, { error: "تغییرات خرید آغازین هنوز در دیتابیس نصب نشده یا دریافت داده ناموفق است", halted: true, orders: [] });
        }

        const [settingsRes, ordersRes, quotesRes, botsRes] = await Promise.all([
          supabaseAdmin.from("bot_settings").select("*").eq("id", "main").maybeSingle(),
          supabaseAdmin
            .from("broker_orders")
            .select("*")
            .eq("status", "pending")
            .eq("needs_approval", false)
            .order("created_at", { ascending: true })
            .limit(20),
          supabaseAdmin.from("symbol_quotes").select("symbol, bid, ask, last"),
          supabaseAdmin.from("strategies").select("id,enabled"),
        ]);

        const settings = settingsRes.data;
        const halted = !settings || !settings.live_enabled || settings.emergency_stop;

        return json(200, {
          ok: true,
          halted,
          maxPriceDevPct: settings?.max_price_dev_pct ?? 1,
          orders: halted ? [] : (ordersRes.data ?? []).filter((o) => o.strategy_id && (botsRes.data ?? []).some((s) => s.id === o.strategy_id && s.enabled)),
          quotes: quotesRes.data ?? [],
        });
      },
    },
  },
});
