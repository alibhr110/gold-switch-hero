import { createFileRoute } from "@tanstack/react-router";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Ingest-Token",
} as const;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

const STATUSES = ["pending", "sent", "filled", "failed", "canceled"] as const;

export const Route = createFileRoute("/api/public/orders/report")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const expected = process.env.INGEST_TOKEN;
        if (!expected) return json(500, { error: "INGEST_TOKEN not configured" });
        const provided =
          request.headers.get("x-ingest-token") ??
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
          "";
        if (provided !== expected) return json(401, { error: "Unauthorized" });

        let body: any;
        try {
          body = await request.json();
        } catch {
          return json(400, { error: "Invalid JSON body" });
        }
        const id = Number(body?.id);
        const status = String(body?.status ?? "");
        if (!id || !STATUSES.includes(status as (typeof STATUSES)[number]))
          return json(400, { error: "Missing or invalid 'id' / 'status'" });

        const nowIso = new Date().toISOString();
        const update: Record<string, unknown> = { status };
        if (status === "sent") update["sent_at"] = nowIso;
        else update["finished_at"] = nowIso;
        if (body?.brokerOrderId != null) update["broker_order_id"] = String(body.brokerOrderId);
        if (body?.error != null) update["error"] = String(body.error).slice(0, 2000);
        if (body?.raw != null) update["raw_response"] = body.raw;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("broker_orders")
          .update(update as never)
          .eq("id", id);
        if (error) return json(500, { error: error.message });

        await supabaseAdmin
          .from("broker_session")
          .update({ last_seen_at: nowIso })
          .eq("id", "main");

        return json(200, { ok: true, id, status });
      },
    },
  },
});
