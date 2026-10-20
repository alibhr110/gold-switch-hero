import { botMarketOpen, buyQuantity, entryTarget, normalizeFund, rotationTarget } from "./bot-start";

/** سفارش واقعی از دفتر مستقل ربات ساخته می‌شود، نه نتیجهٔ فوروارد تست. */
export async function processLiveBots(db: any, now = new Date()) {
  if (!botMarketOpen(now)) return { queued: 0 };
  const settingsRes = await db.from("bot_settings").select("*").eq("id", "main").maybeSingle();
  if (!settingsRes.data?.live_enabled || settingsRes.data.emergency_stop) return { queued: 0 };
  const [botsRes, quotesRes, ordersRes] = await Promise.all([
    db.from("strategies").select("*").eq("enabled", true),
    db.from("symbol_quotes").select("symbol,ask,bid,fetched_at"),
    db.from("broker_orders").select("*").order("created_at", { ascending: false }).limit(2000),
  ]);
  for (const r of [botsRes, quotesRes, ordersRes]) if (r.error) throw new Error(r.error.message);
  let queued = 0;
  for (const s of botsRes.data ?? []) {
    if (!s.account_id) continue;
    const orders = (ordersRes.data ?? []).filter((o: any) => o.strategy_id === s.id);
    if (orders.some((o: any) => o.status === "pending" || o.status === "sent" || (o.status === "filled" && !o.ledger_applied))) continue;
    let target = entryTarget(s, orders), side = "buy", source = "bot:initial";
    if (target && orders.some((o: any) => o.side === "sell" && o.status === "filled")) source = "bot:continue";
    if (!target && s.holding && Number(s.units) > 0) {
      const { data: samples, error } = await db.from("fund_samples").select("symbol,t,price").in("symbol", s.funds).order("t", { ascending: false }).limit(s.funds.length * s.ma_window * 3);
      if (error) throw new Error(error.message);
      const next = rotationTarget(s, samples ?? [], s.ma_window, Number(s.band_pct));
      if (!next) continue;
      source = `bot:rotation:${next}`; target = s.holding; side = "sell";
    }
    if (!target) continue;
    const q = (quotesRes.data ?? []).find((q: any) => normalizeFund(q.symbol) === normalizeFund(target));
    const age = now.getTime() - new Date(q?.fetched_at ?? "").getTime();
    if (!Number.isFinite(age) || age < 0 || age > 360_000) continue;
    const price = Number(side === "buy" ? q.ask : q.bid);
    if (!(price > 0)) continue;
    const qty = side === "buy" ? buyQuantity(Number(s.cash_capital), Number(s.reserved_capital), price) : Math.floor(Number(s.units));
    if (!qty) continue;
    const { data, error } = await db.rpc("enqueue_bot_order", { _strategy_id: s.id, _symbol: target, _side: side, _quantity: qty, _price: price, _source: source });
    if (error) throw new Error(error.message);
    if (data) queued++;
  }
  return { queued };
}