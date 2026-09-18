import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type StrategyPatch = {
  id: string;
  name?: string;
  account_id?: string | null;
  enabled?: boolean;
  mode?: "auto" | "manual";
  funds?: string[];
  ref_symbol?: string | null;
  band_pct?: number;
  ma_window?: number;
  fee_pct?: number;
  sample_interval_sec?: number;
  use_bid_ask?: boolean;
  allocation_mode?: "cash" | "assets";
  seed_assets?: { symbol: string; units: number }[];
};

export const listStrategies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [stratRes, flowRes, valRes] = await Promise.all([
      context.supabase.from("strategies").select("*").order("created_at"),
      context.supabase.from("capital_flows").select("*").order("t"),
      context.supabase.from("strategy_valuations").select("*").order("t"),
    ]);
    return {
      strategies: stratRes.data ?? [],
      flows: flowRes.data ?? [],
      valuations: valRes.data ?? [],
    };
  });

export const createStrategy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { kind: "multi" | "pair"; name: string; funds: string[] }) => {
    if (!input?.name?.trim()) throw new Error("نام استراتژی لازم است");
    if (input.kind === "pair" && input.funds.length !== 2)
      throw new Error("استراتژی جفتی دقیقاً دو صندوق می‌خواهد");
    if (input.kind === "multi" && input.funds.length < 2)
      throw new Error("حداقل دو صندوق لازم است");
    return input;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("strategies")
      .insert({
        kind: data.kind,
        name: data.name.trim(),
        funds: data.funds,
        ref_symbol: data.funds[0] ?? null,
      } as never)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateStrategy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: StrategyPatch) => input)
  .handler(async ({ data }) => {
    const { id, ...rest } = data;
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const [k, v] of Object.entries(rest)) if (v !== undefined) update[k] = v;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("strategies")
      .update(update as never)
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteStrategy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("strategies").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** واریز (+) یا برداشت (−) سرمایه؛ سرمایه تخصیص‌یافته و نقد استراتژی با هم به‌روز می‌شوند. */
export const adjustCapital = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; amount: number; note?: string }) => {
    if (!input?.id || !input.amount) throw new Error("مبلغ لازم است");
    return input;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: s, error: readErr } = await supabaseAdmin
      .from("strategies")
      .select("allocated_capital, cash_capital")
      .eq("id", data.id)
      .single();
    if (readErr) throw new Error(readErr.message);
    const allocated = Number(s.allocated_capital) + data.amount;
    const cash = Number(s.cash_capital) + data.amount;
    if (allocated < 0 || cash < 0) throw new Error("برداشت بیشتر از موجودی استراتژی");

    const nowIso = new Date().toISOString();
    const [{ error: upErr }, { error: flowErr }] = await Promise.all([
      supabaseAdmin
        .from("strategies")
        .update({ allocated_capital: allocated, cash_capital: cash, updated_at: nowIso } as never)
        .eq("id", data.id),
      supabaseAdmin.from("capital_flows").insert({
        strategy_id: data.id,
        amount: data.amount,
        value_before: Number(s.allocated_capital),
        value_after: allocated,
        note: data.note ?? null,
      } as never),
    ]);
    if (upErr) throw new Error(upErr.message);
    if (flowErr) throw new Error(flowErr.message);
    return { ok: true, allocated };
  });

/** تأیید دستی یک سفارش پیشنهادی (حالت معامله‌ی دستی). */
export const approveOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: number; quantity?: number; price?: number }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const update: Record<string, unknown> = {
      needs_approval: false,
      approved_at: new Date().toISOString(),
      status: "pending",
    };
    if (data.quantity && data.quantity > 0) update["quantity"] = Math.floor(data.quantity);
    if (data.price && data.price > 0) update["price"] = Math.round(data.price);
    if (data.quantity && data.price)
      update["order_value"] = Math.round(Math.floor(data.quantity) * Math.round(data.price));
    const { error } = await supabaseAdmin
      .from("broker_orders")
      .update(update as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const rejectOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("broker_orders")
      .update({ status: "canceled", finished_at: new Date().toISOString() } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
