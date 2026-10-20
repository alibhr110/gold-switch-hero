import { BUY_FEE_PCT } from "./fees";
import { isIranHoliday } from "./market-holidays";

export const normalizeFund = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]/g, "");
export function botMarketOpen(now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now).map((v) => [v.type, v.value]));
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  return p.weekday !== "Thu" && p.weekday !== "Fri" && !isIranHoliday(now) && minutes >= 720 && minutes < 1020;
}
type Bot = { funds: string[]; ref_symbol: string | null; holding: string | null; units: number };
type Order = { source: string; status: string; side: string; ledger_applied?: boolean };
export function entryTarget(bot: Bot, orders: Order[]) {
  if (bot.holding || bot.units > 0) return null;
  if (orders.some((o) => o.status === "pending" || o.status === "sent" || (o.status === "filled" && !o.ledger_applied))) return null;
  const lastSale = orders.find((o) => o.status === "filled" && o.side === "sell" && o.source.startsWith("bot:rotation:"));
  if (lastSale) return bot.funds.find((f) => normalizeFund(f) === normalizeFund(lastSale.source.slice(13))) ?? null;
  if (orders.some((o) => o.status === "filled" && o.side === "buy")) return null;
  return bot.funds.find((f) => normalizeFund(f) === normalizeFund(bot.ref_symbol ?? bot.funds[0] ?? "")) ?? null;
}
export function buyQuantity(cash: number, reserved: number, ask: number) {
  return Number.isFinite(ask) && ask > 0 ? Math.max(0, Math.floor((cash - reserved) / (ask * (1 + BUY_FEE_PCT / 100)))) : 0;
}
export function rotationTarget(bot: Bot, samples: { symbol: string; t: string; price: number }[], window: number, bandPct: number) {
  if (!bot.holding || bot.units < 1 || window < 1) return null;
  const series = new Map<string, Map<string, number>>();
  for (const r of samples) {
    if (!(r.price > 0)) continue;
    const key = normalizeFund(r.symbol), map = series.get(key) ?? new Map<string, number>();
    map.set(r.t, Number(r.price)); series.set(key, map);
  }
  const held = series.get(normalizeFund(bot.holding));
  if (!held) return null;
  let best = bandPct / 100, target: string | null = null;
  for (const f of bot.funds) {
    if (normalizeFund(f) === normalizeFund(bot.holding)) continue;
    const cand = series.get(normalizeFund(f));
    if (!cand) continue;
    const times = [...held.keys()].filter((t) => cand.has(t)).sort().slice(-window);
    if (times.length < window) continue;
    const ratios = times.map((t) => Number(held.get(t)) / Number(cand.get(t)));
    const ma = ratios.reduce((sum, x) => sum + x, 0) / window, current = ratios.at(-1);
    if (current === undefined || !ma) continue;
    const dev = current / ma - 1;
    if (dev > best) { best = dev; target = f; }
  }
  return target;
}