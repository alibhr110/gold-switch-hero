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

export const Route = createFileRoute("/api/public/bot/heartbeat")({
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

        let body: any = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }

        const nowIso = new Date().toISOString();
        const loggedIn = Boolean(body?.loggedIn);
        const update: Record<string, unknown> = {
          logged_in: loggedIn,
          last_seen_at: nowIso,
          last_error: body?.error != null ? String(body.error).slice(0, 2000) : null,
          note: body?.note != null ? String(body.note).slice(0, 500) : null,
        };
        if (loggedIn && body?.freshLogin) update["last_login_at"] = nowIso;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("broker_session")
          .update(update as never)
          .eq("id", "main");
        if (error) return json(500, { error: error.message });
        return json(200, { ok: true, at: nowIso });
      },
    },
  },
});
