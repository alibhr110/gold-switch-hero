import { useEffect, useMemo, useRef } from "react";
import {
  ColorType,
  LineSeries,
  createChart,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";

export type UnitProfitPoint = {
  t: string;
  equivalentUnits: number;
};

const fmtNum = (value: number, digits = 2) =>
  value.toLocaleString("fa-IR", { maximumFractionDigits: digits });

export function UnitProfitChart({
  points,
  startUnits,
  referenceSymbol,
}: {
  points: UnitProfitPoint[];
  startUnits: number;
  referenceSymbol: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const series = useMemo(() => {
    if (!(startUnits > 0)) return [];
    const bySecond = new Map<number, number>();
    for (const point of points) {
      const time = Math.floor(new Date(point.t).getTime() / 1000);
      if (!Number.isFinite(time) || !(point.equivalentUnits > 0)) continue;
      bySecond.set(time, (point.equivalentUnits / startUnits - 1) * 100);
    }
    return Array.from(bySecond.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([time, value]) => ({ time: time as UTCTimestamp, value }));
  }, [points, startUnits]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || series.length < 2) return;

    const styles = getComputedStyle(container);
    const foreground = styles.getPropertyValue("--foreground").trim() || "#64748b";
    const border = styles.getPropertyValue("--border").trim() || "#d4d4d8";
    const positive = styles.getPropertyValue("--chart-2").trim() || "#16a34a";
    const neutral = styles.getPropertyValue("--muted-foreground").trim() || "#71717a";
    const chart = createChart(container, {
      height: 250,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: foreground,
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: border },
        horzLines: { color: border },
      },
      rightPriceScale: { borderColor: border },
      timeScale: {
        borderColor: border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 3,
      },
      localization: {
        locale: "fa-IR",
        priceFormatter: (value: number) => `${fmtNum(value, 2)}٪`,
      },
    });
    chartRef.current = chart;

    const profit = chart.addSeries(LineSeries, {
      color: positive,
      lineWidth: 2,
      title: "سود واحدی",
      priceFormat: { type: "custom", formatter: (value: number) => `${fmtNum(value, 2)}٪` },
    });
    const zero = chart.addSeries(LineSeries, {
      color: neutral,
      lineWidth: 1,
      lineStyle: 2,
      title: "مبدأ",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    profit.setData(series);
    zero.setData(series.map((point) => ({ time: point.time, value: 0 })));
    chart.timeScale().fitContent();

    const observer = new ResizeObserver(() => {
      if (containerRef.current) chart.applyOptions({ width: containerRef.current.clientWidth });
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [series]);

  if (series.length < 2) {
    return (
      <div className="rounded-md border border-border/60 p-4 text-xs text-muted-foreground">
        برای رسم نمودار سود واحدی حداقل ۲ نمونه لازم است.
      </div>
    );
  }

  const latest = points[points.length - 1];
  const latestGrowth = latest ? latest.equivalentUnits / startUnits - 1 : null;

  return (
    <div className="rounded-md border border-border/60 bg-background/40 p-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1" dir="rtl">
        <div>
          <div className="text-xs font-semibold">روند سود واحدی بر مبنای {referenceSymbol}</div>
          {latest && latestGrowth != null && (
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {fmtNum(startUnits)} ← {fmtNum(latest.equivalentUnits)} واحد
              {" • "}
              {latestGrowth >= 0 ? "+" : ""}{fmtNum(latestGrowth * 100)}٪
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => chartRef.current?.timeScale().fitContent()}
          className="rounded border border-border px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          بازنشانی زوم
        </button>
      </div>
      <div ref={containerRef} className="w-full" dir="ltr" />
    </div>
  );
}