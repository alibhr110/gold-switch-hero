import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeFund } from "./bot-start";

export type BotInput = {
  botName: string;
  strategyName: string;
  kind: "pair" | "multi";
  funds: string[];
  refSymbol?: string | null;
  mode: "auto" | "manual";
  accountId: string | null;
  bandPct: number;
  maWindow: number;
  sampleIntervalSec: number;
  allocatedCash: number;
  seedAssets: { symbol: string; units: number; value: number }[];
  maxOrderValue: number;
  maxOrdersPerDay: number;
  maxPriceDevPct: number;
  enabled: boolean;
};

/** ساخت ربات + استراتژی در یک گام. هر ردیف strategies یعنی یک ربات. */
export const createBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: BotInput) => {
    if (!input?.botName?.trim()) throw new Error("نام ربات لازم است");
    if (!input.strategyName?.trim()) throw new Error("نام استراتژی لازم است");
    if (input.kind === "pair" && input.funds.length !== 2)
      throw new Error("استراتژی جفتی دقیقاً دو صندوق می‌خواهد");
    if (input.kind === "multi" && input.funds.length < 2)
      throw new Error("حداقل دو صندوق انتخاب کنید");
    if (input.refSymbol && !input.funds.some((f) => normalizeFund(f) === normalizeFund(input.refSymbol ?? "")))
      throw new Error("صندوق مبنا باید از صندوق‌های همین استراتژی باشد");
    return input;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const seedValue = data.seedAssets.reduce((a, x) => a + Number(x.value || 0), 0);
    const allocated = Number(data.allocatedCash || 0) + seedValue;
    const { data: row, error } = await supabaseAdmin
      .from("strategies")
      .insert({
        kind: data.kind,
        name: data.strategyName.trim(),
        bot_name: data.botName.trim(),
        account_id: data.accountId,
        enabled: data.enabled,
        mode: data.mode,
        funds: data.funds,
        ref_symbol: data.refSymbol?.trim() || data.funds[0] || null,
        band_pct: data.bandPct,
        ma_window: data.maWindow,
        sample_interval_sec: data.sampleIntervalSec,
        allocation_mode: seedValue > 0 ? "assets" : "cash",
        allocated_capital: allocated,
        cash_capital: Number(data.allocatedCash || 0),
        seed_assets: data.seedAssets.map((a) => ({ symbol: a.symbol, units: a.units })),
        max_order_value: data.maxOrderValue,
        max_orders_per_day: data.maxOrdersPerDay,
        max_price_dev_pct: data.maxPriceDevPct,
      } as never)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (allocated > 0) {
      await supabaseAdmin.from("capital_flows").insert({
        strategy_id: row.id,
        amount: allocated,
        value_after: allocated,
        note: "تخصیص اولیه هنگام ساخت ربات",
      } as never);
    }
    return row;
  });

export const listBots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const [stratRes, accountsRes, ordersRes, flowsRes, valRes] = await Promise.all([
      sb.from("strategies").select("*").order("created_at"),
      sb.from("broker_accounts").select("id, label, logged_in, last_seen_at"),
      sb.from("broker_orders").select("*").order("created_at", { ascending: false }).limit(500),
      sb.from("capital_flows").select("*").order("t"),
      sb.from("strategy_valuations").select("*").order("t"),
    ]);
    const refSymbols = Array.from(
      new Set(
        (stratRes.data ?? [])
          .map((s) => (s.ref_symbol ?? (s.funds as string[])?.[0]) as string | null)
          .filter((s): s is string => !!s),
      ),
    );
    let refSamples: { symbol: string; t: string; price: number }[] = [];
    if (refSymbols.length) {
      const { data } = await sb
        .from("fund_samples")
        .select("symbol, t, price")
        .in("symbol", refSymbols)
        .order("t")
        .limit(20000);
      refSamples = (data ?? []).map((r) => ({
        symbol: r.symbol,
        t: r.t as string,
        price: Number(r.price),
      }));
    }
    return {
      bots: stratRes.data ?? [],
      accounts: accountsRes.data ?? [],
      orders: ordersRes.data ?? [],
      flows: flowsRes.data ?? [],
      valuations: valRes.data ?? [],
      refSamples,
    };
  });

export const setBotEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; enabled: boolean }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("strategies")
      .update({ enabled: data.enabled, updated_at: new Date().toISOString() } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("capital_flows").delete().eq("strategy_id", data.id);
    await supabaseAdmin.from("strategy_valuations").delete().eq("strategy_id", data.id);
    const { error } = await supabaseAdmin.from("strategies").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
