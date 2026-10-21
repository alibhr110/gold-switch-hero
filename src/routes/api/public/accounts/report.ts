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

/** ربات وضعیت لاگین، موجودی و پرتفوی هر حساب را اینجا گزارش می‌کند. */
export const Route = createFileRoute("/api/public/accounts/report")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const expected = process.env["INGEST_TOKEN"];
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
        const id = String(body?.accountId ?? "");
        if (!id) return json(400, { error: "Missing accountId" });

        const nowIso = new Date().toISOString();
        const update: Record<string, unknown> = { last_seen_at: nowIso, updated_at: nowIso };
        if (typeof body.loggedIn === "boolean") {
          update["logged_in"] = body.loggedIn;
          if (body.loggedIn && body.freshLogin) update["last_login_at"] = nowIso;
        }
        if (body.error != null) update["last_error"] = String(body.error).slice(0, 2000);
        if (body.error == null && body.loggedIn) update["last_error"] = null;
        if (body.balance != null) update["balance"] = Number(body.balance) || 0;
        if (body.tradeableBalance != null)
          update["tradeable_balance"] = Number(body.tradeableBalance) || 0;
        if (Array.isArray(body.portfolio)) update["portfolio"] = body.portfolio;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("broker_accounts")
          .update(update as never)
          .eq("id", id);
        if (error) return json(500, { error: error.message });

        if (body.loggedIn && Array.isArray(body.portfolio)) {
          const { error: reconcileError } = await supabaseAdmin.rpc("reconcile_bot_snapshot" as never, { _account_id: id } as never);
          if (reconcileError) return json(503, { error: "نصب تغییرات دفتر سرمایه ربات یا تطبیق پرتفوی ناموفق بود" });
        }

        // کش کد ISIN: ربات هر کدی را که پیدا کرد یک‌بار ذخیره می‌کند
        if (body.isin && typeof body.isin === "object") {
          const rows = Object.entries(body.isin as Record<string, string>)
            .filter(([s, v]) => s && v)
            .map(([symbol, isin]) => ({ symbol, isin, updated_at: nowIso }));
          if (rows.length)
            await supabaseAdmin.from("isin_cache").upsert(rows as never, { onConflict: "symbol" });
        }

        return json(200, { ok: true });
      },
    },
  },
});
