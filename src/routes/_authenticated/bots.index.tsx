import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { deleteBot, listBots, setBotEnabled } from "@/lib/bots.functions";
import { UnitProfitChart, type UnitProfitPoint } from "@/components/UnitProfitChart";
import { Button } from "@/components/ui/button";
import { approveOrder, rejectOrder, updateStrategy } from "@/lib/strategies.functions";
import { Check, X } from "lucide-react";
import { canApproveOrder, canRejectOrder, validBrokerOrderReference } from "@/lib/order-report";
import * as XLSX from "xlsx";

export const Route = createFileRoute("/_authenticated/bots/")({
  head: () => ({
    meta: [
      { title: "ربات‌ها — داشبورد صندوق‌های طلا" },
      {
        name: "description",
        content: "وضعیت هر ربات، سود ریالی و واحدی، نمودار سود واحدی، معاملات و خروجی اکسل.",
      },
      { property: "og:title", content: "ربات‌های معامله‌گر" },
      { property: "og:description", content: "وضعیت، سود و معاملات ربات‌های چرخش صندوق طلا." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BotsPage,
});

const rial = (n: number) => Math.round(n).toLocaleString("fa-IR") + " ریال";

type OrderStatusInput = {
  status: string;
  needs_approval: boolean;
  broker_order_id: string | null;
  error: string | null;
};

function orderStatusLabel(order: OrderStatusInput) {
  const brokerReference = validBrokerOrderReference(order.broker_order_id);
  if (order.status === "pending") return order.needs_approval ? "در انتظار تأیید" : "در صف ارسال";
  if (order.status === "sent" && !brokerReference) {
    return order.error?.includes("UNCERTAIN:") ? "نیازمند بررسی در کارگزاری" : "در حال ارسال";
  }
  if (order.status === "sent") return "ثبت‌شده در کارگزاری";
  if (order.status === "filled") {
    if (order.broker_order_id?.toUpperCase().includes("DRY-RUN")) return "آزمایشی؛ ارسال نشده";
    return brokerReference ? "انجام‌شده" : "وضعیت نامعتبر؛ بررسی شود";
  }
  if (order.status === "failed") return "ناموفق";
  if (order.status === "canceled") return "لغوشده";
  return order.status;
}

function BotsPage() {
  const qc = useQueryClient();
  const fetchBots = useServerFn(listBots);
  const toggle = useServerFn(setBotEnabled);
  const remove = useServerFn(deleteBot);
  const reject = useServerFn(rejectOrder);
  const approve = useServerFn(approveOrder);
  const saveMode = useServerFn(updateStrategy);

  const { data } = useQuery({
    queryKey: ["bots"],
    queryFn: () => fetchBots(),
    refetchInterval: 20_000,
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["bots"] });
  const toggleMut = useMutation({
    mutationFn: (v: { id: string; enabled: boolean }) => toggle({ data: v }),
    onSuccess: invalidate,
  });
  const delMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: invalidate,
  });
  const rejectMut = useMutation({
    mutationFn: (id: number) => reject({ data: { id } }),
    onSuccess: invalidate,
  });
  const approveMut = useMutation({
    mutationFn: (id: number) => approve({ data: { id } }),
    onSuccess: invalidate,
  });
  const modeMut = useMutation({
    mutationFn: (v: { id: string; mode: "auto" | "manual" }) => saveMode({ data: v }),
    onSuccess: invalidate,
  });

  const bots = data?.bots ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4" dir="rtl">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">ربات‌ها</h1>
        <div className="flex gap-3 text-xs">
          <Link to="/bots/new" search={{ account: undefined }} className="underline">
            ربات جدید
          </Link>
          <Link to="/dashboard" className="underline text-muted-foreground">
            بازگشت به بازار
          </Link>
        </div>
      </div>

      {bots.length === 0 && (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          ربات تعریف نشده است.
        </div>
      )}

      {bots.map((b, idx) => {
        const orders = (data?.orders ?? []).filter((o) => o.strategy_id === b.id);
        const valuations = (data?.valuations ?? []).filter((v) => v.strategy_id === b.id);
        const allocated = Number(b.allocated_capital);
        const currentValue = valuations.length
          ? Number(valuations[valuations.length - 1].value)
          : allocated;
        const profit = currentValue - allocated;
        const startUnits = Number(b.units) || 0;
        const refSymbol = (b.ref_symbol ?? (b.funds as string[])?.[0] ?? "") as string;
        const refSeries = (data?.refSamples ?? [])
          .filter((s) => s.symbol === refSymbol)
          .map((s) => ({ ms: new Date(s.t).getTime(), price: s.price }));
        const priceAt = (ms: number) => {
          let best: number | null = null;
          let bestGap = Infinity;
          for (const s of refSeries) {
            const gap = Math.abs(s.ms - ms);
            if (gap < bestGap) {
              bestGap = gap;
              best = s.price;
            }
          }
          return best;
        };
        const points: UnitProfitPoint[] = valuations
          .map((v) => {
            const p = refSeries.length ? priceAt(new Date(v.t as string).getTime()) : null;
            const units = p && p > 0 ? Number(v.value) / p : allocated > 0 ? Number(v.value) / allocated : 0;
            return { t: v.t as string, equivalentUnits: units };
          })
          .filter((p) => isFinite(p.equivalentUnits) && p.equivalentUnits > 0);
        const baseUnits = points.length ? points[0].equivalentUnits : 1;
        const account = (data?.accounts ?? []).find((a) => a.id === b.account_id);

        return (
          <div key={b.id} className="space-y-3 rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">
                ربات {(idx + 1).toLocaleString("fa-IR")} — {b.bot_name ?? b.name}
                <span className="mr-2 text-xs font-normal text-muted-foreground">
                  {b.kind === "pair" ? "جفتی" : "شش‌صندوقی"} · {b.mode === "auto" ? "خودکار" : "دستی"}
                  {account ? ` · ${account.label}` : ""}
                </span>
              </div>
              <span className={b.enabled ? "text-xs text-emerald-500" : "text-xs text-muted-foreground"}>
                {b.enabled ? "فعال" : "غیرفعال"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded bg-muted p-2">
                <div className="text-muted-foreground">سرمایه تخصیصی</div>
                <div className="mt-1 font-mono">{rial(allocated)}</div>
              </div>
              <div className="rounded bg-muted p-2">
                <div className="text-muted-foreground">سود ریالی</div>
                <div className={profit >= 0 ? "mt-1 font-mono text-emerald-500" : "mt-1 font-mono text-rose-500"}>
                  {rial(profit)}
                </div>
              </div>
              <div className="rounded bg-muted p-2">
                <div className="text-muted-foreground">سود واحدی</div>
                <div className="mt-1 font-mono">
                  {allocated > 0
                    ? ((currentValue / allocated - 1) * 100).toLocaleString("fa-IR", {
                        maximumFractionDigits: 2,
                      }) + "٪"
                    : "—"}
                </div>
              </div>
              <div className="rounded bg-muted p-2">
                <div className="text-muted-foreground">واحدهای فعلی</div>
                <div className="mt-1 font-mono">
                  {startUnits.toLocaleString("fa-IR", { maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-muted-foreground">
                نمودار سود واحدی بر مبنای صندوق {refSymbol || "—"}
              </div>
              {points.length > 1 ? (
                <UnitProfitChart
                  points={points}
                  startUnits={baseUnits}
                  referenceSymbol={refSymbol}
                />
              ) : (
                <div className="rounded border border-border p-4 text-center text-xs text-muted-foreground">
                  برای رسم نمودار هنوز داده کافی ثبت نشده است.
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="sticky right-0 z-10 bg-card text-right font-normal">عملیات</th>
                    <th className="py-1 text-right font-normal">زمان</th>
                    <th className="text-right font-normal">نماد</th>
                    <th className="text-right font-normal">سمت</th>
                    <th className="text-right font-normal">تعداد</th>
                    <th className="text-right font-normal">قیمت</th>
                    <th className="text-right font-normal">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 20).map((o) => (
                    <tr key={o.id} className="border-t border-border">
                      <td className="sticky right-0 z-10 bg-card py-1 pr-1">
                        <div className="flex flex-col items-start gap-1">
                          {canApproveOrder(o) && (
                            <Button
                              size="sm"
                              disabled={!b.enabled || approveMut.isPending || rejectMut.isPending}
                              aria-label={`تأیید سفارش ${o.side === "buy" ? "خرید" : "فروش"} ${o.symbol} شماره ${o.id}`}
                              onClick={() => {
                                if (!window.confirm(`تأیید ${o.side === "buy" ? "خرید" : "فروش"} ${Number(o.quantity).toLocaleString("fa-IR")} واحد ${o.symbol} با قیمت ${rial(Number(o.price))}؟ این سفارش برای ارسال واقعی به کارگزاری آزاد می‌شود.`)) return;
                                approveMut.mutate(o.id);
                              }}
                            >
                              <Check className="size-4" />
                              {approveMut.isPending && approveMut.variables === o.id ? "در حال تأیید…" : "تأیید سفارش"}
                            </Button>
                          )}
                          {canRejectOrder(o) && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={rejectMut.isPending || approveMut.isPending}
                              aria-label={`${o.status === "filled" ? "اصلاح سفارش نامعتبر" : "رد درخواست"} ${o.side === "buy" ? "خرید" : "فروش"} ${o.symbol} شماره ${o.id}`}
                              onClick={() => {
                                if (o.status === "filled" && !window.confirm("فقط اگر در کارگزاری چنین سفارشی ثبت یا انجام نشده است، این رکورد اشتباه را لغو کنید. آیا در کارگزاری بررسی کرده‌اید؟")) return;
                                rejectMut.mutate(o.id);
                              }}
                            >
                              <X className="size-4" />
                              {rejectMut.isPending && rejectMut.variables === o.id
                                ? "در حال انجام…"
                                : o.status === "filled" ? "اصلاح سفارش نامعتبر" : "رد درخواست"}
                            </Button>
                          )}
                        </div>
                        {approveMut.isError && approveMut.variables === o.id && (
                          <p role="alert" className="mt-1 max-w-40 text-destructive">تأیید انجام نشد؛ وضعیت سفارش را بررسی و دوباره تلاش کنید.</p>
                        )}
                        {rejectMut.isError && rejectMut.variables === o.id && (
                          <p role="alert" className="mt-1 text-destructive">عملیات انجام نشد؛ دوباره تلاش کنید.</p>
                        )}
                      </td>
                      <td className="py-1">{new Date(o.created_at).toLocaleString("fa-IR")}</td>
                      <td>{o.symbol}</td>
                      <td>{o.side === "buy" ? "خرید" : "فروش"}</td>
                      <td className="font-mono">{Number(o.quantity).toLocaleString("fa-IR")}</td>
                      <td className="font-mono">{Number(o.price).toLocaleString("fa-IR")}</td>
                      <td className="max-w-44">
                        <div>{orderStatusLabel(o)}</div>
                        {o.error && (
                          <div className="mt-1 text-[10px] leading-4 text-rose-500" dir="auto" title={o.error}>
                            {o.error.replaceAll("UNCERTAIN:", "وضعیت نامطمئن:")}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-3 text-center text-muted-foreground">
                        هنوز سفارشی ثبت نشده است.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap gap-3 border-t border-border pt-3 text-xs">
              <button
                onClick={() => {
                  const sheet = XLSX.utils.json_to_sheet(
                    orders.map((o) => ({
                      زمان: new Date(o.created_at).toLocaleString("fa-IR"),
                      نماد: o.symbol,
                      سمت: o.side === "buy" ? "خرید" : "فروش",
                      تعداد: Number(o.quantity),
                      قیمت: Number(o.price),
                      ارزش: Number(o.order_value),
                      وضعیت: o.status,
                    })),
                  );
                  const wb = XLSX.utils.book_new();
                  XLSX.utils.book_append_sheet(wb, sheet, "orders");
                  XLSX.writeFile(wb, `bot-${idx + 1}.xlsx`);
                }}
                className="rounded-md border border-border px-3 py-2"
              >
                خروجی اکسل
              </button>
              <button
                onClick={() => toggleMut.mutate({ id: b.id, enabled: !b.enabled })}
                className="rounded-md border border-border px-3 py-2"
              >
                {b.enabled ? "توقف فعالیت ربات" : "فعال کردن ربات"}
              </button>
              <button
                disabled={modeMut.isPending}
                onClick={() => {
                  const next = b.mode === "auto" ? "manual" : "auto";
                  if (next === "auto" && !window.confirm("در حالت خودکار، سفارش‌های ربات بدون تأیید شما به کارگزاری ارسال می‌شوند. ادامه می‌دهید؟")) return;
                  modeMut.mutate({ id: b.id, mode: next });
                }}
                className="rounded-md border border-border px-3 py-2"
              >
                {b.mode === "auto" ? "تبدیل به حالت دستی" : "تبدیل به حالت خودکار"}
              </button>
              {modeMut.isError && modeMut.variables?.id === b.id && (
                <span role="alert" className="self-center text-destructive">تغییر حالت انجام نشد.</span>
              )}
              <button
                onClick={() => delMut.mutate(b.id)}
                className="rounded-md border border-rose-500/40 px-3 py-2 text-rose-500"
              >
                حذف ربات
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
