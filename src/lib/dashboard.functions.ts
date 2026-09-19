import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function serverClient() {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export const getDashboard = createServerFn({ method: "GET" }).handler(async () => {
  const sb = serverClient();
  const [pairsRes, statesRes, quotesRes, tradesRes] = await Promise.all([
    sb.from("pairs").select("*").order("id"),
    sb.from("pair_state").select("*"),
    sb.from("symbol_quotes").select("*"),
    sb.from("trades").select("*").order("t", { ascending: false }).limit(200),
  ]);

  // Recent samples per pair (for MA / chart)
  const pairIds = (pairsRes.data ?? []).map((p) => p.id);
  const samplesByPair: Record<string, { t: string; a: number; b: number; ratio: number }[]> = {};
  await Promise.all(
    pairIds.map(async (id) => {
      const { data } = await sb
        .from("samples")
        .select("t, a, b, ratio")
        .eq("pair_id", id)
        .order("t", { ascending: false })
        .limit(600);
      samplesByPair[id] = (data ?? [])
        .map((r) => ({
          t: r.t as string,
          a: Number(r.a),
          b: Number(r.b),
          ratio: Number(r.ratio),
        }))
        .reverse();
    }),
  );

  const [multiStateRes, multiTradesRes, fundSamplesRes] = await Promise.all([
    sb.from("multi_state").select("*").eq("id", "main").maybeSingle(),
    sb.from("multi_trades").select("*").order("t", { ascending: false }).limit(300),
    sb.from("fund_samples").select("symbol, t, price").order("t", { ascending: false }).limit(3000),
  ]);
  const fundSeries: Record<string, { t: string; price: number }[]> = {};
  for (const r of (fundSamplesRes.data ?? []).slice().reverse()) {
    (fundSeries[r.symbol as string] ??= []).push({ t: r.t as string, price: Number(r.price) });
  }

  const [botSettingsRes, brokerOrdersRes, brokerSessionRes] = await Promise.all([
    sb.from("bot_settings").select("*").eq("id", "main").maybeSingle(),
    sb.from("broker_orders").select("*").order("created_at", { ascending: false }).limit(200),
    sb.from("broker_session").select("*").eq("id", "main").maybeSingle(),
  ]);

  // وضعیت ربات را از حساب‌های کارگزاری (نسخه چندحسابی) می‌گیریم؛ ردیف قدیمی broker_session
  // دیگر توسط ربات به‌روز نمی‌شود.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: accountRows } = await supabaseAdmin
    .from("broker_accounts")
    .select("logged_in, last_login_at, last_seen_at, last_error")
    .eq("active", true);

  const newest = (accountRows ?? [])
    .slice()
    .sort((a: any, b: any) =>
      String(b.last_seen_at ?? "").localeCompare(String(a.last_seen_at ?? "")),
    )[0] as any;

  const brokerSession = newest
    ? {
        logged_in: Boolean((accountRows ?? []).some((a: any) => a.logged_in)),
        last_login_at: newest.last_login_at ?? null,
        last_seen_at: newest.last_seen_at ?? null,
        last_error: newest.last_error ?? null,
        note: null,
      }
    : (brokerSessionRes.data ?? null);

  return {
    botSettings: botSettingsRes.data ?? null,
    brokerOrders: brokerOrdersRes.data ?? [],
    brokerSession,
    pendingApproval: (brokerOrdersRes.data ?? []).filter(
      (o: any) => o.needs_approval && o.status === "pending",
    ),
    multiState: multiStateRes.data ?? null,
    multiTrades: multiTradesRes.data ?? [],
    fundSeries,
    pairs: pairsRes.data ?? [],
    states: statesRes.data ?? [],
    quotes: quotesRes.data ?? [],
    trades: tradesRes.data ?? [],
    samplesByPair,
    fetchedAt: new Date().toISOString(),
  };
});
