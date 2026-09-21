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
  const expected = process.env["INGEST_TOKEN"];
  if (!expected) return false;
  const provided =
    request.headers.get("x-ingest-token") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  return provided === expected;
}

/** فقط ربات روی VPS (با INGEST_TOKEN) اطلاعات ورود رمزگشایی‌شده را می‌گیرد. */
export const Route = createFileRoute("/api/public/accounts/credentials")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      GET: async ({ request }) => {
        if (!authorized(request)) return json(401, { error: "Unauthorized" });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { decryptSecret } = await import("@/lib/crypto.server");

        const [accRes, isinRes] = await Promise.all([
          supabaseAdmin
            .from("broker_accounts")
            .select("id, label, broker, username, password_enc, active")
            .eq("active", true),
          supabaseAdmin.from("isin_cache").select("symbol, isin"),
        ]);

        const accounts: unknown[] = [];
        for (const a of accRes.data ?? []) {
          try {
            accounts.push({
              id: a.id,
              label: a.label,
              broker: (a as { broker?: string }).broker || "etebartaban",
              username: a.username,
              password: await decryptSecret(a.password_enc as string),
            });
          } catch {
            accounts.push({ id: a.id, label: a.label, error: "decrypt failed" });
          }
        }

        const isin: Record<string, string> = {};
        for (const r of isinRes.data ?? []) isin[r.symbol as string] = r.isin as string;

        return json(200, { ok: true, accounts, isin });
      },
    },
  },
});
