import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canApproveOrder, canRejectOrder } from "./order-report";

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

/** همه‌ی نمادهای صندوقی که تا کنون قیمت داشته‌اند — برای انتخاب آزاد صندوق‌ها. */
export const listFundSymbols = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [quotes, samples] = await Promise.all([
      context.supabase.from("symbol_quotes").select("symbol"),
      context.supabase.from("fund_samples").select("symbol").limit(5000),
    ]);
    const set = new Set<string>();
    for (const r of quotes.data ?? []) if (r.symbol) set.add(r.symbol);
    for (const r of samples.data ?? []) if (r.symbol) set.add(r.symbol);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fa"));
  });

/** تخصیص سرمایه از روی دارایی‌های پرتفوی یک حساب کارگزاری. */
export const allocateFromPortfolio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id: string;
      accountId: string;
      assets: { symbol: string; units: number; value: number }[];
    }) => {
      if (!input?.id || !input.assets?.length) throw new Error("حداقل یک دارایی انتخاب کنید");
      return input;
    },
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const total = data.assets.reduce((a, x) => a + Number(x.value || 0), 0);
    const nowIso = new Date().toISOString();
    const { error } = await supabaseAdmin
      .from("strategies")
      .update({
        account_id: data.accountId,
        allocation_mode: "assets",
        seed_assets: data.assets.map((a) => ({ symbol: a.symbol, units: a.units })),
        allocated_capital: total,
        updated_at: nowIso,
      } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    const { error: flowErr } = await supabaseAdmin.from("capital_flows").insert({
      strategy_id: data.id,
      amount: total,
      value_after: total,
      note: "تخصیص از پرتفو",
    } as never);
    if (flowErr) throw new Error(flowErr.message);
    return { ok: true, total };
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
    const { data: order, error: readError } = await supabaseAdmin
      .from("broker_orders")
      .select("status,needs_approval")
      .eq("id", data.id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!order || !canApproveOrder(order)) throw new Error("این سفارش دیگر منتظر تأیید نیست");
    const { data: changed, error } = await supabaseAdmin
      .from("broker_orders")
      .update(update as never)
      .eq("id", data.id)
      .eq("status", "pending")
      .eq("needs_approval", true)
      .select("id");
    if (error) throw new Error(error.message);
    if (!changed?.length) throw new Error("وضعیت سفارش تغییر کرده است؛ صفحه را تازه کنید");
    return { ok: true };
  });

export const rejectOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error: readError } = await supabaseAdmin
      .from("broker_orders")
      .select("source,status,needs_approval,ledger_applied,broker_order_id")
      .eq("id", data.id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!order || !canRejectOrder(order)) throw new Error("این سفارش قابل رد یا اصلاح از داشبورد نیست");
    const { error } = await supabaseAdmin
      .from("broker_orders")
      .update({ status: "canceled", finished_at: new Date().toISOString() } as never)
      .eq("id", data.id)
      .eq("status", order.status);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
