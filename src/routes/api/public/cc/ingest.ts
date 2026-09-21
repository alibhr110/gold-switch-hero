import { createFileRoute } from "@tanstack/react-router";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Ingest-Token",
} as const;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });

/** دریافت داده خام دیده‌بان بازار از VPS ایران و ذخیره زنجیره اختیار خرید */
export const Route = createFileRoute("/api/public/cc/ingest")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const expected = process.env.INGEST_TOKEN;
        if (!expected) return json(500, { error: "INGEST_TOKEN not configured" });
        const token =
          request.headers.get("x-ingest-token") ??
          (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
        if (token !== expected) return json(401, { error: "unauthorized" });

        const raw = await request.text();
        if (raw.split("@").length < 4) return json(400, { error: "invalid market watch payload" });

        const { buildCallOptions } = await import("@/lib/cc/tsetmc-parse");
        let rows;
        try {
          rows = buildCallOptions(raw);
        } catch (e) {
          return json(400, { error: e instanceof Error ? e.message : "parse error" });
        }
        if (!rows.length) return json(400, { error: "no call options parsed" });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("cc_snapshot")
          .upsert(
            { id: "main", rows: rows as any, fetched_at: new Date().toISOString() },
            { onConflict: "id" },
          );
        if (error) return json(500, { error: error.message });

        return json(200, { ok: true, count: rows.length });
      },
    },
  },
});
