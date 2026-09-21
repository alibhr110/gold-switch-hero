import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getForwardTests, getForwardTestDetail, type FtRow } from "@/lib/forward-test.functions";
import { UnitProfitChart, type UnitProfitPoint } from "@/components/UnitProfitChart";

const pct = (n: number) => (n * 100).toLocaleString("fa-IR", { maximumFractionDigits: 2 }) + "٪";
const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, "").trim();
const fmtTime = (s: string | null) =>
  s ? new Date(s).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" }) : "—";

type Filter = "all" | "pair" | "basket";

function Detail({ id }: { id: string }) {
  const fetchDetail = useServerFn(getForwardTestDetail);
  const { data } = useQuery({
    queryKey: ["ft-detail", id],
    queryFn: () => fetchDetail({ data: { id } }),
    refetchInterval: 60_000,
  });

  const points = useMemo<UnitProfitPoint[]>(() => {
    const state: any = data?.state;
    const trades: any[] = (data?.trades as any[]) ?? [];
    const series = (data?.series ?? {}) as Record<string, { t: string; price: number }[]>;
    if (!state || !trades.length) return [];
    const refSeries = series[norm(state.ref_symbol)] ?? [];
    if (!refSeries.length) return [];

    // بازسازی سری واحدهای معادل: در هر نمونه، ارزش پوزیشن ÷ قیمت صندوق مرجع
    const priceAt = (fund: string, ts: number) => {
      const arr = series[norm(fund)] ?? [];
      let val: number | null = null;
      for (const p of arr) {
        if (new Date(p.t).getTime() <= ts) val = p.price;
        else break;
      }
      return val;
    };

    const out: UnitProfitPoint[] = [];
    for (const p of refSeries) {
      const ts = new Date(p.t).getTime();
      let holding: string | null = null;
      let units = 0;
      for (const tr of trades) {
        if (new Date(tr.t).getTime() > ts) break;
        holding = tr.to_fund;
        units = Number(tr.units_after);
      }
      if (!holding || !(units > 0)) continue;
      const hp = priceAt(holding, ts);
      if (!hp || !(p.price > 0)) continue;
      out.push({ t: p.t, equivalentUnits: (units * hp) / p.price });
    }
    return out;
  }, [data]);

  const trades: any[] = (data?.trades as any[]) ?? [];
  const state: any = data?.state;

  return (
    <div className="space-y-3 border-t border-border bg-muted/20 p-3">
      <UnitProfitChart
        points={points}
        startUnits={1}
        referenceSymbol={state?.ref_symbol ?? ""}
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[11px]">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 text-right font-normal">زمان</th>
              <th className="text-right font-normal">از</th>
              <th className="text-right font-normal">به</th>
              <th className="text-right font-normal">قیمت فروش</th>
              <th className="text-right font-normal">قیمت خرید</th>
              <th className="text-right font-normal">انحراف</th>
              <th className="text-right font-normal">واحد پس از چرخش</th>
            </tr>
          </thead>
          <tbody>
            {trades.length === 0 && (
              <tr>
                <td colSpan={7} className="py-3 text-center text-muted-foreground">
                  هنوز چرخشی ثبت نشده است.
                </td>
              </tr>
            )}
            {trades
              .slice()
              .reverse()
              .map((tr) => (
                <tr key={tr.id} className="border-t border-border">
                  <td className="py-1 font-mono">{fmtTime(tr.t)}</td>
                  <td>{tr.from_fund ?? "شروع"}</td>
                  <td className="font-semibold">{tr.to_fund}</td>
                  <td className="font-mono">
                    {tr.sell_price ? Number(tr.sell_price).toLocaleString("fa-IR") : "—"}
                  </td>
                  <td className="font-mono">{Number(tr.buy_price).toLocaleString("fa-IR")}</td>
                  <td className="font-mono">
                    {tr.dev_pct
                      ? Number(tr.dev_pct).toLocaleString("fa-IR", { maximumFractionDigits: 2 }) +
                        "٪"
                      : "—"}
                  </td>
                  <td className="font-mono">
                    {Number(tr.units_after).toLocaleString("fa-IR", { maximumFractionDigits: 4 })}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ForwardTestCard() {
  const fetchRows = useServerFn(getForwardTests);
  const { data } = useQuery({
    queryKey: ["forward-tests"],
    queryFn: () => fetchRows(),
    refetchInterval: 60_000,
  });

  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(25);
  const [open, setOpen] = useState<string | null>(null);

  const rows: FtRow[] = data?.rows ?? [];
  const filtered = rows.filter((r) => filter === "all" || r.kind === filter);
  const shown = filtered.slice(0, limit);
  const started = rows.filter((r) => r.holding).length;

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">فوروارد تست زنده‌ی استراتژی‌ها</h2>
          <p className="mt-1 text-[11px] text-muted-foreground">
            هر {rows.length.toLocaleString("fa-IR")} استراتژی از لحظه‌ی شروع با سرمایه‌ی یک واحد
            به‌صورت زنده دنبال می‌شود (باند ۰٫۴٪، میانگین ۲۰، کارمزد رفت‌وبرگشت ۰٫۲۴٪). فعال:{" "}
            {started.toLocaleString("fa-IR")}
          </p>
        </div>
        <div className="flex overflow-hidden rounded border border-border text-xs">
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
              className={"px-2 py-1 " + (filter === v ? "bg-primary text-primary-foreground" : "")}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          فوروارد تست در اولین اجرای دیتاگیر در ساعات بازار آغاز می‌شود.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 text-right font-normal">#</th>
                <th className="text-right font-normal">استراتژی</th>
                <th className="text-right font-normal">نوع</th>
                <th className="text-right font-normal">پوزیشن فعلی</th>
                <th className="text-right font-normal">سود واحدی</th>
                <th className="text-right font-normal">چرخش</th>
                <th className="text-right font-normal">شروع</th>
                <th className="text-right font-normal">آخرین به‌روزرسانی</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <>
                  <tr
                    key={r.id}
                    onClick={() => setOpen(open === r.id ? null : r.id)}
                    className="cursor-pointer border-t border-border hover:bg-muted/40"
                  >
                    <td className="py-2 text-muted-foreground">{(i + 1).toLocaleString("fa-IR")}</td>
                    <td className="font-semibold">{r.label}</td>
                    <td>{r.kind === "pair" ? "جفتی" : "چندصندوقی"}</td>
                    <td>{r.holding ?? "—"}</td>
                    <td
                      className={
                        r.unitProfit >= 0 ? "font-mono text-emerald-500" : "font-mono text-rose-500"
                      }
                    >
                      {pct(r.unitProfit)}
                    </td>
                    <td className="font-mono">{r.trades.toLocaleString("fa-IR")}</td>
                    <td className="font-mono text-muted-foreground">{fmtTime(r.startedAt)}</td>
                    <td className="font-mono text-muted-foreground">{fmtTime(r.lastUpdated)}</td>
                  </tr>
                  {open === r.id && (
                    <tr key={r.id + ":d"}>
                      <td colSpan={8} className="p-0">
                        <Detail id={r.id} />
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
          {filtered.length > limit && (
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
