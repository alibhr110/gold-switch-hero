import { normalizeFund } from "./bot-start";

type Allocation = { allocation_mode?: string; seed_assets?: unknown };
type Sale = { symbol?: string; source?: string; side?: string; quantity?: number; status?: string; ledger_applied?: boolean };

/** فقط سهم تخصیص‌یافته و هنوز نقدنشده مجوز فروش دارد؛ کل پرتفوی مجوز نیست. */
export function remainingSeedAssets(bot: Allocation, orders: Sale[]) {
  if (bot.allocation_mode !== "assets" || !Array.isArray(bot.seed_assets)) return [];
  const totals = new Map<string, { symbol: string; units: number }>();
  for (const asset of bot.seed_assets) {
    if (!asset || typeof asset.symbol !== "string") continue;
    const units = Number(asset.units);
    if (!Number.isFinite(units) || units <= 0) continue;
    const key = normalizeFund(asset.symbol);
    const previous = totals.get(key);
    totals.set(key, { symbol: asset.symbol, units: (previous?.units ?? 0) + Math.floor(units) });
  }
  return [...totals.values()].map((asset) => {
    const sold = orders.reduce((total, order) => {
      if (order.status !== "filled" || !order.ledger_applied || order.side !== "sell" || !order.source?.startsWith("bot:liquidate:") || normalizeFund(order.symbol ?? "") !== normalizeFund(asset.symbol)) return total;
      const qty = Number(order.quantity);
      return total + (Number.isFinite(qty) && qty > 0 ? qty : 0);
    }, 0);
    return { symbol: asset.symbol, units: Math.max(0, asset.units - sold) };
  }).filter((asset) => asset.units >= 1);
}

/** سفارش قدیمی خارج از تخصیص حتی پس از روشن‌شدن ربات نباید به اجراکننده برسد. */
export function allocatedLiquidationAllowed(bot: Allocation, order: Sale, history: Sale[]) {
  if (!order.source?.startsWith("bot:liquidate:")) return true;
  const remaining = remainingSeedAssets(bot, history).find((asset) => normalizeFund(asset.symbol) === normalizeFund(order.symbol ?? ""));
  return order.side === "sell" && Number(order.quantity) >= 1 && Number(order.quantity) <= (remaining?.units ?? 0);
}