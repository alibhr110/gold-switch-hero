import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type FundRow = {
  symbol: string;
  last: number | null;
  pctChange: number | null;
  volume: number | null;
  tradeValue: number | null;
  marketCap: number | null;
  monthReturn: number | null;
  portfolioWeight: number | null;
  fetchedAt: string | null;
};

/** جدول صندوق‌های طلا: آخرین قیمت، تغییر، حجم، ارزش، ارزش بازار، بازده یک ماه، وزن در پرتفو */
export const getMarketTable = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const [universeRes, quotesRes, samplesRes, accountsRes] = await Promise.all([
      sb.from("fund_universe").select("*").eq("active", true),
      sb.from("symbol_quotes").select("*"),
      sb
        .from("fund_samples")
        .select("symbol, t, price")
        .order("t", { ascending: false })
        .limit(8000),
      sb.from("broker_accounts").select("portfolio, active"),
    ]);

    const symbols = new Set<string>();
    for (const r of universeRes.data ?? []) symbols.add(r.symbol);
    for (const r of quotesRes.data ?? []) symbols.add(r.symbol);

    const quoteBy = new Map((quotesRes.data ?? []).map((q) => [q.symbol, q]));

    // بازده یک ماه: نزدیک‌ترین نمونه به ۳۰ روز پیش در برابر آخرین نمونه
    const monthAgo = Date.now() - 30 * 24 * 3600 * 1000;
    const firstAfter = new Map<string, number>();
    const latest = new Map<string, number>();
    for (const r of samplesRes.data ?? []) {
      const s = r.symbol as string;
      const p = Number(r.price);
      const t = new Date(r.t as string).getTime();
      if (!latest.has(s)) latest.set(s, p);
      if (t >= monthAgo) firstAfter.set(s, p); // آخرین بازدید = قدیمی‌ترین در بازه
    }

    // وزن هر نماد در مجموع پرتفوی حساب‌های فعال
    const valueBySymbol = new Map<string, number>();
    let totalValue = 0;
    for (const a of accountsRes.data ?? []) {
      if (!a.active) continue;
      const rows = Array.isArray(a.portfolio) ? (a.portfolio as Record<string, unknown>[]) : [];
      for (const h of rows) {
        const sym = String(h["symbol"] ?? "");
        const val = Number(h["value"] ?? 0);
        if (!sym || !isFinite(val)) continue;
        valueBySymbol.set(sym, (valueBySymbol.get(sym) ?? 0) + val);
        totalValue += val;
      }
    }

    const rows: FundRow[] = Array.from(symbols).map((symbol) => {
      const q = quoteBy.get(symbol);
      const old = firstAfter.get(symbol);
      const now = latest.get(symbol);
      return {
        symbol,
        last: q?.last == null ? null : Number(q.last),
        pctChange: q?.pct_change == null ? null : Number(q.pct_change),
        volume: q?.volume == null ? null : Number(q.volume),
        tradeValue: q?.trade_value == null ? null : Number(q.trade_value),
        marketCap: q?.market_cap == null ? null : Number(q.market_cap),
        monthReturn: old && now ? now / old - 1 : null,
        portfolioWeight: totalValue > 0 ? (valueBySymbol.get(symbol) ?? 0) / totalValue : null,
        fetchedAt: (q?.fetched_at as string | undefined) ?? null,
      };
    });
    rows.sort((a, b) => a.symbol.localeCompare(b.symbol, "fa"));
    return rows;
  });

export const addFundSymbol = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { symbol: string }) => {
    if (!input?.symbol?.trim()) throw new Error("نماد لازم است");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("fund_universe")
      .upsert({ symbol: data.symbol.trim(), active: true } as never);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeFundSymbol = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { symbol: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("fund_universe")
      .delete()
      .eq("symbol", data.symbol);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
