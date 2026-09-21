// فوروارد تست زنده برای همه‌ی استراتژی‌ها (۱۸۶ جفت + ۵ سبد چندصندوقی)
// در هر تیک ingest اجرا می‌شود؛ وضعیت هر استراتژی در ft_state و چرخش‌ها در ft_trades ثبت می‌شود.

import { ROUND_TRIP_FEE_PCT } from "@/lib/fees";
import { PAIR_LIST, FUND_BASKETS } from "@/lib/fund-catalog";

export type Quote = { bid?: number | null; ask?: number | null; last?: number | null };

const BUCKET_MS = 60_000;
const FEE = ROUND_TRIP_FEE_PCT / 100;

export function ftSeedRows() {
  const rows: any[] = [];
  for (const [a, b] of PAIR_LIST) {
    rows.push({
      id: `p:${a}|${b}`,
      kind: "pair",
      label: `${a} / ${b}`,
      funds: [a, b],
      ref_symbol: a,
      band_pct: 0.4,
      ma_window: 20,
    });
  }
  for (const bk of FUND_BASKETS) {
    rows.push({
      id: `b:${bk.name}`,
      kind: "basket",
      label: `${bk.name} (${bk.funds.join("، ")})`,
      funds: bk.funds,
      ref_symbol: bk.funds[0]!,
      band_pct: 0.4,
      ma_window: 20,
    });
  }
  return rows;
}

function buyPrice(q: Quote | undefined, fallback: number) {
  const v = Number(q?.ask ?? q?.last ?? 0);
  return v > 0 ? v : fallback;
}
function sellPrice(q: Quote | undefined, fallback: number) {
  const v = Number(q?.bid ?? q?.last ?? 0);
  return v > 0 ? v : fallback;
}

export async function runForwardTests(
  db: any,
  priceMap: Map<string, Quote>,
  norm: (s: string) => string,
  now: Date,
) {
  const nowIso = now.toISOString();

  const { data: states } = await db.from("ft_state").select("*");
  if (!states || states.length === 0) {
    await db.from("ft_state").upsert(ftSeedRows(), { onConflict: "id" });
    return { seeded: true, updated: 0, rotations: 0 };
  }

  // سری قیمت شش ساعت اخیر برای همه‌ی نمادها (هم‌تراز در سطل‌های یک‌دقیقه‌ای)
  const cutoff = new Date(now.getTime() - 6 * 3600_000).toISOString();
  const { data: samples } = await db
    .from("fund_samples")
    .select("symbol, t, price")
    .gte("t", cutoff)
    .order("t", { ascending: true })
    .limit(20000);

  const series = new Map<string, Map<number, number>>();
  for (const r of samples ?? []) {
    const s = norm(r.symbol as string);
    const price = Number(r.price);
    if (!(price > 0)) continue;
    const bucket = Math.round(new Date(r.t as string).getTime() / BUCKET_MS);
    let m = series.get(s);
    if (!m) series.set(s, (m = new Map()));
    m.set(bucket, price);
  }
  const lastPrice = (f: string) => {
    const m = series.get(norm(f));
    if (!m || !m.size) return 0;
    const keys = Array.from(m.keys());
    let max = keys[0]!;
    for (const k of keys) if (k > max) max = k;
    return m.get(max)!;
  };
  const quoteOf = (f: string) => priceMap.get(norm(f));

  const tradeRows: any[] = [];
  const updates: any[] = [];
  let rotations = 0;

  for (const st of states) {
    const funds: string[] = st.funds ?? [];
    const maWindow: number = st.ma_window;
    const band = Number(st.band_pct) / 100;
    const maps = funds.map((f) => series.get(norm(f)));
    if (maps.some((m) => !m || m.size === 0)) continue;

    const refNow = lastPrice(st.ref_symbol);
    if (!refNow) continue;

    // شروع: یک واحد از صندوق مرجع
    if (!st.holding) {
      const entry = buyPrice(quoteOf(st.ref_symbol), refNow);
      if (!entry) continue;
      tradeRows.push({
        state_id: st.id,
        t: nowIso,
        from_fund: null,
        to_fund: st.ref_symbol,
        buy_price: entry,
        units_after: 1,
      });
      updates.push({
        ...st,
        holding: st.ref_symbol,
        units: 1,
        start_ref_price: entry,
        trades: 0,
        unit_profit: 0,
        started_at: nowIso,
        last_updated: nowIso,
      });
      continue;
    }

    const held = st.holding as string;
    const heldMap = series.get(norm(held));
    if (!heldMap) continue;

    let target: string | null = null;
    let bestDev = band;
    for (const cand of funds) {
      if (cand === held) continue;
      const candMap = series.get(norm(cand))!;
      const common: number[] = [];
      for (const t of heldMap.keys()) if (candMap.has(t)) common.push(t);
      if (common.length < maWindow) continue;
      common.sort((a, b) => a - b);
      const win = common.slice(-maWindow);
      let sum = 0;
      for (const t of win) sum += heldMap.get(t)! / candMap.get(t)!;
      const ma = sum / maWindow;
      if (!ma) continue;
      const lastT = win[win.length - 1]!;
      const dev = heldMap.get(lastT)! / candMap.get(lastT)! / ma - 1;
      if (dev > bestDev) {
        bestDev = dev;
        target = cand;
      }
    }

    let units = Number(st.units);
    let holding = held;
    let trades = Number(st.trades);

    if (target) {
      const sp = sellPrice(quoteOf(held), lastPrice(held));
      const bp = buyPrice(quoteOf(target), lastPrice(target));
      if (sp > 0 && bp > 0) {
        const newUnits = (units * sp * (1 - FEE)) / bp;
        tradeRows.push({
          state_id: st.id,
          t: nowIso,
          from_fund: held,
          to_fund: target,
          sell_price: sp,
          buy_price: bp,
          units_before: units,
          units_after: newUnits,
          dev_pct: bestDev * 100,
        });
        units = newUnits;
        holding = target;
        trades += 1;
        rotations += 1;
      }
    }

    const value = units * lastPrice(holding);
    const unitProfit = value / refNow - 1;
    updates.push({
      ...st,
      holding,
      units,
      trades,
      unit_profit: unitProfit,
      last_updated: nowIso,
    });
  }

  if (tradeRows.length) await db.from("ft_trades").insert(tradeRows);
  if (updates.length) await db.from("ft_state").upsert(updates, { onConflict: "id" });

  return { seeded: false, updated: updates.length, rotations };
}
