import { describe, expect, it } from "vitest";
import { processLiveBots } from "./live-bots.server";

function database({ emergency = false, kind = "pair", ask = 1000, orders = [] as unknown[], portfolio = [] as unknown[] } = {}) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const tables: Record<string, unknown> = {
    bot_settings: { live_enabled: true, emergency_stop: emergency },
    strategies: [{ id: "test-bot", account_id: "test-account", kind, funds: kind === "pair" ? ["عیار", "جواهر"] : ["مثقال", "کهربا", "طلا", "عیار", "جواهر", "گنج"], ref_symbol: "عیار", holding: null, units: 0, cash_capital: 100120, reserved_capital: 0 }],
    symbol_quotes: [{ symbol: "عیار", ask, bid: 990, fetched_at: "2026-10-20T10:02:00Z" }],
    broker_orders: orders,
    broker_accounts: [{ id: "test-account", portfolio }],
  };
  const db = {
    from(name: string) {
      if (!(name in tables)) throw new Error("شروع نباید منتظر میانگین قیمت باشد");
      const result = { data: tables[name], error: null };
      const chain: any = { then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve) };
      for (const method of ["select", "eq", "order", "limit", "maybeSingle"]) chain[method] = () => chain;
      return chain;
    },
    async rpc(name: string, args: Record<string, unknown>) { calls.push({ name, args }); return { data: 123, error: null }; },
  };
  return { db, calls };
}
describe("مسیر صف خرید آغازین", () => {
  for (const kind of ["pair", "multi"]) it(`${kind}: خرید عیار در نخستین بررسی بدون انتظار MA`, async () => {
    const { db, calls } = database({ kind });
    expect(await processLiveBots(db, new Date("2026-10-20T10:02:00Z"))).toEqual({ queued: 1 });
    expect(calls).toEqual([{ name: "enqueue_bot_order", args: { _strategy_id: "test-bot", _symbol: "عیار", _side: "buy", _quantity: 100, _price: 1000, _source: "bot:initial" } }]);
  });
  it("توقف اضطراری خرید ندارد", async () => {
    const { db, calls } = database({ emergency: true });
    expect(await processLiveBots(db, new Date("2026-10-20T10:02:00Z"))).toEqual({ queued: 0 });
    expect(calls).toHaveLength(0);
  });
  it("نبود قیمت ask سفارش نمی‌سازد", async () => {
    const { db, calls } = database({ ask: 0 });
    await processLiveBots(db, new Date("2026-10-20T10:02:00Z"));
    expect(calls).toHaveLength(0);
  });
  it("سفارش آغازین موجود دوباره ساخته نمی‌شود", async () => {
    const { db, calls } = database({ orders: [{ strategy_id: "test-bot", status: "pending", source: "bot:initial", side: "buy" }] });
    await processLiveBots(db, new Date("2026-10-20T10:02:00Z"));
    expect(calls).toHaveLength(0);
  });
  it("دارایی غیرصندوق پرتفو ابتدا فروخته می‌شود، نه خرید مبنا", async () => {
    const { db, calls } = database({ portfolio: [{ symbol: "شستا", quantity: 500, value: 2500000 }] });
    expect(await processLiveBots(db, new Date("2026-10-20T10:02:00Z"))).toEqual({ queued: 1 });
    expect(calls).toEqual([{ name: "enqueue_bot_order", args: { _strategy_id: "test-bot", _symbol: "شستا", _side: "sell", _quantity: 500, _price: 5000, _source: "bot:liquidate:شستا" } }]);
  });
  it("دارایی صندوقی پرتفو باعث فروش اولیه نمی‌شود", async () => {
    const { db, calls } = database({ portfolio: [{ symbol: "عیار", quantity: 100, value: 100000 }] });
    await processLiveBots(db, new Date("2026-10-20T10:02:00Z"));
    expect(calls).toEqual([{ name: "enqueue_bot_order", args: { _strategy_id: "test-bot", _symbol: "عیار", _side: "buy", _quantity: 100, _price: 1000, _source: "bot:initial" } }]);
  });
});