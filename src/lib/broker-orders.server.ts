// صف سفارش‌های واقعی کارگزاری — سمت سرور
// موتورهای چرخش (جفتی و شش‌صندوقی) هنگام تصمیم به جابه‌جایی، سفارش‌های
// فروش/خرید را اینجا ثبت می‌کنند تا ربات روی VPS آن‌ها را اجرا کند.

export type OrderDraft = {
  source: string;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
};

export type BotSettings = {
  live_enabled: boolean;
  emergency_stop: boolean;
  max_order_value: number;
  max_orders_per_day: number;
  max_price_dev_pct: number;
};

export async function loadBotSettings(db: any): Promise<BotSettings | null> {
  const { data } = await db.from("bot_settings").select("*").eq("id", "main").maybeSingle();
  return data ?? null;
}

export type OrderRoute = {
  strategyId: string;
  needsApproval: boolean;
  maxOrderValue: number;
  maxOrdersPerDay: number;
};

/**
 * سفارش‌ها را پس از بررسی نگهبان‌های ریسک در صف می‌گذارد.
 * فقط سیگنال‌هایی که به یک ربات فعال وصل‌اند سفارش واقعی می‌سازند.
 */
export async function queueOrders(
  db: any,
  settings: BotSettings | null,
  drafts: OrderDraft[],
  now: Date,
  routes: Map<string, OrderRoute>,
): Promise<{ queued: number; skipped: string[] }> {
  const skipped: string[] = [];
  if (!settings) return { queued: 0, skipped: ["no settings"] };
  if (!settings.live_enabled) return { queued: 0, skipped: ["live trading off"] };
  if (settings.emergency_stop) return { queued: 0, skipped: ["emergency stop"] };
  if (!drafts.length) return { queued: 0, skipped };
  if (!routes.size) return { queued: 0, skipped: ["no active bot"] };

  // سقف تعداد سفارش روزانه
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count } = await db
    .from("broker_orders")
    .select("id", { count: "exact", head: true })
    .gte("created_at", dayStart.toISOString());
  let used = Number(count ?? 0);

  const rows: any[] = [];

  for (const d of drafts) {
    const route = routes.get(d.source);
    if (!route) {
      skipped.push(`${d.symbol}: بدون ربات فعال`);
      continue;
    }
    if (!d.price || !d.quantity || d.quantity <= 0) {
      skipped.push(`${d.symbol}: invalid price/qty`);
      continue;
    }
    const dailyCap = Math.min(settings.max_orders_per_day, route.maxOrdersPerDay);
    if (used >= dailyCap) {
      skipped.push(`${d.symbol}: daily order limit`);
      continue;
    }
    const cap = Math.min(Number(settings.max_order_value), Number(route.maxOrderValue));
    const value = d.price * d.quantity;
    let qty = d.quantity;
    if (value > cap) {
      // به سقف مبلغ محدود می‌شود، نه اینکه کلاً رد شود
      qty = Math.floor(cap / d.price);
      if (qty <= 0) {
        skipped.push(`${d.symbol}: below max order value`);
        continue;
      }
    }
    // سفارش تکراری در انتظار برای همان نماد و جهت
    const { data: dup } = await db
      .from("broker_orders")
      .select("id")
      .eq("symbol", d.symbol)
      .eq("side", d.side)
      .in("status", ["pending", "sent"])
      .limit(1);
    if (dup && dup.length) {
      skipped.push(`${d.symbol}: duplicate pending`);
      continue;
    }
    rows.push({
      source: d.source,
      strategy_id: route.strategyId,
      needs_approval: route.needsApproval,
      symbol: d.symbol,
      side: d.side,
      quantity: Math.floor(qty),
      price: Math.round(d.price),
      order_value: Math.round(d.price * Math.floor(qty)),
      status: "pending",
    });
    used += 1;
  }


  if (!rows.length) return { queued: 0, skipped };
  const { error } = await db.from("broker_orders").insert(rows);
  if (error) return { queued: 0, skipped: [...skipped, error.message] };
  return { queued: rows.length, skipped };
}
