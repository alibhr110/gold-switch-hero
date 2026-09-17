import { createServerFn } from "@tanstack/react-start";

export type BotSettingsInput = {
  live_enabled?: boolean;
  emergency_stop?: boolean;
  max_order_value?: number;
  max_orders_per_day?: number;
  max_price_dev_pct?: number;
};

export const updateBotSettings = createServerFn({ method: "POST" })
  .inputValidator((input: BotSettingsInput) => input)
  .handler(async ({ data }) => {
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof data.live_enabled === "boolean") update["live_enabled"] = data.live_enabled;
    if (typeof data.emergency_stop === "boolean") update["emergency_stop"] = data.emergency_stop;
    if (typeof data.max_order_value === "number" && data.max_order_value > 0)
      update["max_order_value"] = Math.round(data.max_order_value);
    if (typeof data.max_orders_per_day === "number" && data.max_orders_per_day >= 0)
      update["max_orders_per_day"] = Math.round(data.max_orders_per_day);
    if (typeof data.max_price_dev_pct === "number" && data.max_price_dev_pct >= 0)
      update["max_price_dev_pct"] = data.max_price_dev_pct;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("bot_settings")
      .update(update as never)
      .eq("id", "main")
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const cancelPendingOrders = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin
    .from("broker_orders")
    .update({ status: "canceled", finished_at: new Date().toISOString() })
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  return { ok: true };
});
