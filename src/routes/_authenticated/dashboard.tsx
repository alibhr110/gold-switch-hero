import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { getMarketTable, addFundSymbol, removeFundSymbol } from "@/lib/market.functions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "بازار صندوق‌های طلا — داشبورد معاملاتی" },
      {
        name: "description",
        content:
          "جدول زنده‌ی صندوق‌های طلای بورسی همراه با حساب معاملاتی، تعریف استراتژی، ربات‌ها و تست استراتژی.",
      },
      { property: "og:title", content: "بازار صندوق‌های طلا — داشبورد معاملاتی" },
      {
        property: "og:description",
        content: "جدول زنده‌ی صندوق‌های طلای بورسی، حساب‌ها، ربات‌ها و تست استراتژی.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MarketPage,
});

const num = (n: number | null, d = 0) =>
  n == null || !isFinite(n) ? "—" : Number(n).toLocaleString("fa-IR", { maximumFractionDigits: d });
const pct = (n: number | null) =>
  n == null ? "—" : (n * 100).toLocaleString("fa-IR", { maximumFractionDigits: 2 }) + "٪";

const BOXES = [
  { to: "/accounts", title: "حساب معاملاتی", desc: "تعریف و پایش حساب‌های کارگزاری" },
  { to: "/bots/new", title: "تعریف استراتژی", desc: "ساخت استراتژی و ربات جدید" },
  { to: "/bots", title: "ربات‌ها", desc: "وضعیت، سود و معاملات ربات‌ها" },
  { to: "/backtest", title: "تست استراتژی‌ها", desc: "شبیه‌سازی جفتی و شش‌صندوقی" },
] as const;

function MarketPage() {
  const fetchTable = useServerFn(getMarketTable);
  const add = useServerFn(addFundSymbol);
  const remove = useServerFn(removeFundSymbol);
  const [symbol, setSymbol] = useState("");

  const { data: rows, refetch } = useQuery({
    queryKey: ["market-table"],
    queryFn: () => fetchTable(),
    refetchInterval: 20_000,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4" dir="rtl">
      <h1 className="text-lg font-bold">بازار صندوق‌های طلا</h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {BOXES.map((b) => (
          <Link
            key={b.to}
            to={b.to}
            className="rounded-lg border border-border bg-card p-4 transition hover:border-primary"
          >
            <div className="text-sm font-semibold">{b.title}</div>
            <div className="mt-1 text-[11px] text-muted-foreground">{b.desc}</div>
          </Link>
        ))}
      </div>

      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">جدول صندوق‌ها</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!symbol.trim()) return;
              await add({ data: { symbol: symbol.trim() } });
              setSymbol("");
              refetch();
            }}
            className="flex gap-2"
          >
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="افزودن نماد صندوق"
              className="rounded-md border border-border bg-background px-2 py-1 text-xs"
            />
            <button className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
              افزودن
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 text-right font-normal">نماد</th>
                <th className="text-right font-normal">آخرین قیمت</th>
                <th className="text-right font-normal">درصد تغییر</th>
                <th className="text-right font-normal">حجم</th>
                <th className="text-right font-normal">ارزش معامله</th>
                <th className="text-right font-normal">ارزش بازار</th>
                <th className="text-right font-normal">بازده یک ماه</th>
                <th className="text-right font-normal">وزن در پرتفو</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((r) => (
                <tr key={r.symbol} className="border-t border-border">
                  <td className="py-2 font-semibold">{r.symbol}</td>
                  <td className="font-mono">{num(r.last)}</td>
                  <td
                    className={
                      r.pctChange == null
                        ? "font-mono"
                        : r.pctChange >= 0
                          ? "font-mono text-emerald-500"
                          : "font-mono text-rose-500"
                    }
                  >
                    {r.pctChange == null
                      ? "—"
                      : r.pctChange.toLocaleString("fa-IR", { maximumFractionDigits: 2 }) + "٪"}
                  </td>
                  <td className="font-mono">{num(r.volume)}</td>
                  <td className="font-mono">{num(r.tradeValue)}</td>
                  <td className="font-mono">{num(r.marketCap)}</td>
                  <td className="font-mono">{pct(r.monthReturn)}</td>
                  <td className="font-mono">{pct(r.portfolioWeight)}</td>
                  <td>
                    <button
                      onClick={async () => {
                        await remove({ data: { symbol: r.symbol } });
                        refetch();
                      }}
                      className="text-[11px] text-muted-foreground underline"
                    >
                      حذف
                    </button>
                  </td>
                </tr>
              ))}
              {(rows ?? []).length === 0 && (
                <tr>
                  <td colSpan={9} className="py-4 text-center text-muted-foreground">
                    هنوز صندوقی ثبت نشده است.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-muted-foreground">
          حجم، ارزش معامله و ارزش بازار از دیتاگیر روی سرور خوانده می‌شود؛ تا زمانی که دیتاگیر این
          مقادیر را نفرستد خط تیره نمایش داده می‌شود.
        </p>
      </div>
    </div>
  );
}
