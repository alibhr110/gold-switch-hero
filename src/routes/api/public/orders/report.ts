import { createFileRoute } from "@tanstack/react-router";
import { isRunnerReportStatus, validBrokerOrderReference } from "@/lib/order-report";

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
        if (!id || !isRunnerReportStatus(status)) {
          return json(400, { error: "وضعیت انجام‌شده فقط پس از تطبیق پرتفو ثبت می‌شود" });
        }
        const brokerOrderId = validBrokerOrderReference(body?.brokerOrderId);
        if (body?.brokerOrderId != null && !brokerOrderId) {
          return json(400, { error: "شناسه سفارش کارگزاری معتبر نیست" });
        }

        const nowIso = new Date().toISOString();
        const update: Record<string, unknown> = { status };
        if (status === "sent") update["sent_at"] = nowIso;
        else update["finished_at"] = nowIso;
        if (brokerOrderId) update["broker_order_id"] = brokerOrderId;
        if (body?.error != null) update["error"] = String(body.error).slice(0, 2000);
        if (body?.raw != null) update["raw_response"] = body.raw;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: order } = await supabaseAdmin.from("broker_orders").select("*").eq("id", id).maybeSingle();
        if (!order) return json(404, { error: "سفارش پیدا نشد" });
        if (status === "sent" && !brokerOrderId) {
          const [{ data: settings }, { data: strategy }] = await Promise.all([
            supabaseAdmin.from("bot_settings").select("*").eq("id", "main").maybeSingle(),
            supabaseAdmin.from("strategies").select("enabled").eq("id", order.strategy_id ?? "").maybeSingle(),
          ]);
          if (!settings?.live_enabled || settings.emergency_stop || !strategy?.enabled || order.needs_approval) return json(409, { error: "اجرای سفارش متوقف است" });
        }
        let query = supabaseAdmin
          .from("broker_orders")
          .update(update as never)
          .eq("id", id);
        if (status === "sent" && !brokerOrderId) query = query.eq("status", "pending").eq("needs_approval", false);
        else query = query.in("status", ["pending", "sent"]);
        const { data: changed, error } = await query.select("id");
        if (error) return json(500, { error: error.message });
        if (!changed?.length) return json(409, { error: "این سفارش قبلاً اجرا شده یا در حال اجراست" });

        await supabaseAdmin
          .from("broker_session")
          .update({ last_seen_at: nowIso })
          .eq("id", "main");

        return json(200, { ok: true, id, status });
      },
    },
  },
});
