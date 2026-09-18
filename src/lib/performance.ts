// محاسبه بازده با روش‌های استاندارد وقتی سرمایه در طول زمان تغییر می‌کند.

export type Flow = { t: string; amount: number };
export type Valuation = { t: string; value: number };

/**
 * Modified Dietz: بازده دوره با وزن زمانی جریان‌های نقدی.
 * R = (V1 - V0 - F) / (V0 + Σ w_i * F_i)
 */
export function modifiedDietz(
  startValue: number,
  endValue: number,
  startT: Date,
  endT: Date,
  flows: Flow[],
): number | null {
  const total = endT.getTime() - startT.getTime();
  if (total <= 0) return null;
  let netFlow = 0;
  let weighted = 0;
  for (const f of flows) {
    const ts = new Date(f.t).getTime();
    if (ts < startT.getTime() || ts > endT.getTime()) continue;
    const w = (endT.getTime() - ts) / total;
    netFlow += f.amount;
    weighted += w * f.amount;
  }
  const denom = startValue + weighted;
  if (!isFinite(denom) || denom === 0) return null;
  return (endValue - startValue - netFlow) / denom;
}

/**
 * Time-Weighted Return: ضرب بازده زیر-دوره‌ها؛ هر جریان نقدی یک مرز زیر-دوره است.
 * valuations باید ارزش پورتفوی درست قبل از هر جریان و در انتهای دوره را داشته باشد.
 */
export function timeWeightedReturn(valuations: Valuation[], flows: Flow[]): number | null {
  if (valuations.length < 2) return null;
  const points = [...valuations].sort((a, b) => +new Date(a.t) - +new Date(b.t));
  const sortedFlows = [...flows].sort((a, b) => +new Date(a.t) - +new Date(b.t));

  let growth = 1;
  let ok = false;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const cur = points[i]!;
    const flowIn = sortedFlows
      .filter((f) => {
        const ts = +new Date(f.t);
        return ts > +new Date(prev.t) && ts <= +new Date(cur.t);
      })
      .reduce((a, f) => a + f.amount, 0);
    const base = prev.value + flowIn;
    if (base <= 0) continue;
    growth *= cur.value / base;
    ok = true;
  }
  return ok ? growth - 1 : null;
}
