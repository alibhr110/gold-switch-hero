import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getCompareSeries } from "@/lib/compare.functions";
import { backtestBasket, backtestPair, type BacktestResult } from "@/lib/backtest-engine";
import { PAIR_LIST, FUND_BASKETS } from "@/lib/fund-catalog";

const BAND_OPTIONS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3];
const MA_OPTIONS = [10, 20, 30, 50];

const pct = (n: number) =>
  (n * 100).toLocaleString("fa-IR", { maximumFractionDigits: 2 }) + "٪";

type Filter = "all" | "pair" | "basket";

export function StrategyCompareCard() {
  const fetchSeries = useServerFn(getCompareSeries);
  const { data } = useQuery({
    queryKey: ["compare-series"],
    queryFn: () => fetchSeries(),
    refetchInterval: 60_000,
  });

  const [band, setBand] = useState(0.4);
  const [maWindow, setMaWindow] = useState(20);
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(25);

  const results = useMemo<BacktestResult[]>(() => {
    const series = data?.series ?? {};
    if (!Object.keys(series).length) return [];
    const out: BacktestResult[] = [];
    for (const b of FUND_BASKETS) {
      const r = backtestBasket(b.name, b.funds, series, band, maWindow);
      if (r) out.push(r);
    }
    for (const [a, b] of PAIR_LIST) {
      const r = backtestPair(a, b, series, band, maWindow);
      if (r) out.push(r);
    }
    return out.sort((x, y) => y.unitProfit - x.unitProfit);
  }, [data, band, maWindow]);

  const shown = results.filter((r) => filter === "all" || r.kind === filter).slice(0, limit);
  const ready = Object.keys(data?.series ?? {}).length;

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">مقایسه‌ی استراتژی‌ها</h2>
          <p className="text-[11px] text-muted-foreground mt-1">
            {PAIR_LIST.length} جفت صندوق و {FUND_BASKETS.length} سبد چندصندوقی روی داده‌های ثبت‌شده
            بک‌تست می‌شوند و بر اساس رشد واحدهای معادل مرتب می‌شوند.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1">
            باند
            <select
              value={band}
              onChange={(e) => setBand(Number(e.target.value))}
              className="rounded border border-border bg-background px-2 py-1"
            >
              {BAND_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b.toLocaleString("fa-IR")}٪
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1">
            پنجره
            <select
              value={maWindow}
              onChange={(e) => setMaWindow(Number(e.target.value))}
              className="rounded border border-border bg-background px-2 py-1"
            >
              {MA_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m.toLocaleString("fa-IR")}
                </option>
              ))}
            </select>
          </label>
          <div className="flex overflow-hidden rounded border border-border">
            {(
              [
                ["all", "همه"],
                ["pair", "جفتی"],
                ["basket", "چندصندوقی"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                onClick={() => setFilter(v)}
                className={
                  "px-2 py-1 " + (filter === v ? "bg-primary text-primary-foreground" : "")
                }
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!ready ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          در حال خواندن داده‌های قیمت… (اگر خالی ماند یعنی هنوز نمونه‌ی کافی برای این نمادها ثبت
          نشده است)
        </p>
      ) : shown.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          هنوز داده‌ی کافی برای بک‌تست این نمادها جمع نشده است؛ پس از چند ساعت جمع‌آوری قیمت نتایج
          نمایش داده می‌شود.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 text-right font-normal">#</th>
                <th className="text-right font-normal">استراتژی</th>
                <th className="text-right font-normal">نوع</th>
                <th className="text-right font-normal">سود واحدی</th>
                <th className="text-right font-normal">بازده کل</th>
                <th className="text-right font-normal">نگهداری ساده</th>
                <th className="text-right font-normal">تعداد چرخش</th>
                <th className="text-right font-normal">نمونه‌ها</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="py-2 text-muted-foreground">
                    {(i + 1).toLocaleString("fa-IR")}
                  </td>
                  <td className="font-semibold">{r.label}</td>
                  <td>{r.kind === "pair" ? "جفتی" : "چندصندوقی"}</td>
                  <td
                    className={
                      r.unitProfit >= 0
                        ? "font-mono text-emerald-500"
                        : "font-mono text-rose-500"
                    }
                  >
                    {pct(r.unitProfit)}
                  </td>
                  <td className="font-mono">{pct(r.totalReturn)}</td>
                  <td className="font-mono text-muted-foreground">{pct(r.buyHoldReturn)}</td>
                  <td className="font-mono">{r.trades.toLocaleString("fa-IR")}</td>
                  <td className="font-mono text-muted-foreground">
                    {r.samples.toLocaleString("fa-IR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {results.filter((r) => filter === "all" || r.kind === filter).length > limit && (
            <button
              onClick={() => setLimit((l) => l + 25)}
              className="mt-3 w-full rounded border border-border py-2 text-xs"
            >
              نمایش بیشتر
            </button>
          )}
        </div>
      )}
    </div>
  );
}
