// موتور بک‌تست مشترک برای مقایسه‌ی استراتژی جفتی و سبد چندصندوقی
// داده‌ی ورودی: سری قیمت هر نماد (نمونه‌های ۵ دقیقه‌ای) از جدول fund_samples

import { ROUND_TRIP_FEE_PCT } from "@/lib/fees";

export type Point = { t: string; price: number };
export type Series = Record<string, Point[]>;

export type BacktestResult = {
  id: string;
  label: string;
  kind: "pair" | "basket";
  funds: string[];
  trades: number;
  /** رشد واحدهای معادل نسبت به نگهداری صندوق مرجع */
  unitProfit: number;
  /** بازده کل سرمایه */
  totalReturn: number;
  /** بازده نگهداری ساده‌ی صندوق مرجع */
  buyHoldReturn: number;
  samples: number;
};

/** نقشه‌ی زمان → قیمت؛ زمان‌ها در سطل‌های یک‌دقیقه‌ای گرد می‌شوند تا نمادها هم‌تراز شوند */
const BUCKET_MS = 60_000;
function toMap(points: Point[]) {
  const m = new Map<number, number>();
  for (const p of points) {
    const t = new Date(p.t).getTime();
    if (isFinite(t) && isFinite(p.price) && p.price > 0) m.set(Math.round(t / BUCKET_MS), p.price);
  }
  return m;
}

/** تیک‌های مشترک بین چند نماد (هم‌ترازی زمانی) */
function alignedTicks(maps: Map<number, number>[]) {
  if (!maps.length) return [];
  const base = Array.from(maps[0]!.keys()).sort((a, b) => a - b);
  return base.filter((t) => maps.every((m) => m.has(t)));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function backtestPair(
  a: string,
  b: string,
  series: Series,
  bandPct: number,
  maWindow: number,
): BacktestResult | null {
  const pa = series[a];
  const pb = series[b];
  if (!pa?.length || !pb?.length) return null;
  const ma_ = toMap(pa);
  const mb = toMap(pb);
  const ticks = alignedTicks([ma_, mb]);
  if (ticks.length < maWindow + 2) return null;

  const band = bandPct / 100;
  const fee = ROUND_TRIP_FEE_PCT / 100;
  const startPriceA = ma_.get(ticks[0]!)!;
  let holding: "A" | "B" = "A";
  let units = 1; // یک واحد از صندوق A در شروع
  let trades = 0;
  const ratios: number[] = ticks.map((t) => ma_.get(t)! / mb.get(t)!);

  for (let i = maWindow; i < ticks.length; i++) {
    const window = ratios.slice(i - maWindow, i);
    const maRatio = mean(window);
    const dev = ratios[i]! / maRatio - 1;
    const target: "A" | "B" | null = dev > band ? "B" : dev < -band ? "A" : null;
    if (!target || target === holding) continue;
    const t = ticks[i]!;
    const sellPrice = holding === "A" ? ma_.get(t)! : mb.get(t)!;
    const buyPrice = target === "A" ? ma_.get(t)! : mb.get(t)!;
    const cash = units * sellPrice * (1 - fee);
    units = cash / buyPrice;
    holding = target;
    trades++;
  }

  const last = ticks[ticks.length - 1]!;
  const endPriceA = ma_.get(last)!;
  const finalValue = units * (holding === "A" ? ma_.get(last)! : mb.get(last)!);
  const equivalentUnits = finalValue / endPriceA;
  return {
    id: `${a}-${b}`,
    label: `${a} / ${b}`,
    kind: "pair",
    funds: [a, b],
    trades,
    unitProfit: equivalentUnits - 1,
    totalReturn: finalValue / startPriceA - 1,
    buyHoldReturn: endPriceA / startPriceA - 1,
    samples: ticks.length,
  };
}

export function backtestBasket(
  name: string,
  funds: string[],
  series: Series,
  bandPct: number,
  maWindow: number,
): BacktestResult | null {
  const usable = funds.filter((f) => series[f]?.length);
  if (usable.length < 2) return null;
  const maps = new Map<string, Map<number, number>>();
  for (const f of usable) maps.set(f, toMap(series[f]!));
  const ticks = alignedTicks(Array.from(maps.values()));
  if (ticks.length < maWindow + 2) return null;

  const band = bandPct / 100;
  const fee = ROUND_TRIP_FEE_PCT / 100;
  const ref = usable[0]!;
  const refMap = maps.get(ref)!;
  const startRef = refMap.get(ticks[0]!)!;
  let holding = ref;
  let units = 1;
  let trades = 0;

  for (let i = maWindow; i < ticks.length; i++) {
    const t = ticks[i]!;
    const hMap = maps.get(holding)!;
    let best: { fund: string; dev: number } | null = null;
    for (const x of usable) {
      if (x === holding) continue;
      const xMap = maps.get(x)!;
      const hist: number[] = [];
      for (let k = i - maWindow; k < i; k++) {
        const tk = ticks[k]!;
        hist.push(hMap.get(tk)! / xMap.get(tk)!);
      }
      const maRatio = mean(hist);
      const dev = hMap.get(t)! / xMap.get(t)! / maRatio - 1;
      if (dev > band && (!best || dev > best.dev)) best = { fund: x, dev };
    }
    if (!best) continue;
    const sellPrice = hMap.get(t)!;
    const buyPrice = maps.get(best.fund)!.get(t)!;
    units = (units * sellPrice * (1 - fee)) / buyPrice;
    holding = best.fund;
    trades++;
  }

  const last = ticks[ticks.length - 1]!;
  const endRef = refMap.get(last)!;
  const finalValue = units * maps.get(holding)!.get(last)!;
  return {
    id: `basket:${name}`,
    label: `${name} (${usable.join("، ")})`,
    kind: "basket",
    funds: usable,
    trades,
    unitProfit: finalValue / endRef - 1,
    totalReturn: finalValue / startRef - 1,
    buyHoldReturn: endRef / startRef - 1,
    samples: ticks.length,
  };
}
