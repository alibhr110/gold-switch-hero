import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type FtRow = {
  id: string;
  kind: "pair" | "basket";
  label: string;
  funds: string[];
  holding: string | null;
  units: number;
  unitProfit: number;
  trades: number;
  startedAt: string | null;
  lastUpdated: string | null;
  bandPct: number;
  maWindow: number;
  refSymbol: string;
};

/** وضعیت فوروارد تست همه‌ی استراتژی‌ها */
export const getForwardTests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("ft_state")
      .select("*")
      .order("unit_profit", { ascending: false });
    const rows: FtRow[] = (data ?? []).map((r: any) => ({
      id: r.id,
      kind: r.kind,
      label: r.label,
      funds: r.funds ?? [],
      holding: r.holding,
      units: Number(r.units),
      unitProfit: Number(r.unit_profit),
      trades: Number(r.trades),
      startedAt: r.started_at,
      lastUpdated: r.last_updated,
      bandPct: Number(r.band_pct),
      maWindow: Number(r.ma_window),
      refSymbol: r.ref_symbol,
    }));
    return { rows };
  });

/** جزئیات یک استراتژی: معاملات + سری قیمت صندوق‌های آن */
export const getForwardTestDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: state } = await sb.from("ft_state").select("*").eq("id", data.id).maybeSingle();
    if (!state) return { state: null, trades: [], series: {} as Record<string, { t: string; price: number }[]> };

    const { data: trades } = await sb
      .from("ft_trades")
      .select("*")
      .eq("state_id", data.id)
      .order("t", { ascending: true });

    const funds: string[] = (state as any).funds ?? [];
    const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, "").trim();
    const wanted = new Set(funds.map(norm));
    const { data: samples } = await sb
      .from("fund_samples")
      .select("symbol, t, price")
      .in("symbol", Array.from(wanted))
      .order("t", { ascending: true })
      .limit(20000);

    const series: Record<string, { t: string; price: number }[]> = {};
    for (const r of samples ?? []) {
      (series[r.symbol as string] ??= []).push({
        t: r.t as string,
        price: Number(r.price),
      });
    }
    return { state, trades: trades ?? [], series };
  });
