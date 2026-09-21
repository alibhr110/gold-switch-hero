import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CompareSeries = Record<string, { t: string; price: number }[]>;

/** سری قیمت همه‌ی صندوق‌ها برای مقایسه‌ی استراتژی‌ها */
export const getCompareSeries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const { data } = await sb
      .from("fund_samples")
      .select("symbol, t, price")
      .order("t", { ascending: false })
      .limit(40000);

    const series: CompareSeries = {};
    for (const r of (data ?? []).slice().reverse()) {
      (series[r.symbol as string] ??= []).push({ t: r.t as string, price: Number(r.price) });
    }
    return { series, fetchedAt: new Date().toISOString() };
  });
