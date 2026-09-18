import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { updateBotSettings, cancelPendingOrders } from "@/lib/bot.functions";

export type BotSettingsRow = {
  live_enabled: boolean;
  emergency_stop: boolean;
  max_order_value: number;
  max_orders_per_day: number;
  max_price_dev_pct: number;
  updated_at: string;
};

export type BrokerOrderRow = {
  id: number;
  created_at: string;
  sent_at: string | null;
  finished_at: string | null;
  source: string;
  symbol: string;
  side: string;
  quantity: number;
  price: number;
  order_value: number;
  status: string;
  broker_order_id: string | null;
  error: string | null;
};

export type BrokerSessionRow = {
  logged_in: boolean;
  last_login_at: string | null;
  last_seen_at: string | null;
  last_error: string | null;
  note: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  pending: "در انتظار",
  sent: "ارسال‌شده",
  filled: "انجام‌شده",
  failed: "ناموفق",
  canceled: "لغو‌شده",
};

const STATUS_CLASS: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-600",
  sent: "bg-sky-500/15 text-sky-600",
  filled: "bg-emerald-500/15 text-emerald-600",
  failed: "bg-destructive/15 text-destructive",
  canceled: "bg-muted text-muted-foreground",
};

const fmt = (n: number) => Math.round(n).toLocaleString("fa-IR");
const fmtTime = (iso: string | null) =>
  !iso
    ? "—"
    : new Date(iso).toLocaleString("fa-IR", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });

export function TradingBotCard({
  settings,
  orders,
  session,
}: {
  settings: BotSettingsRow | null;
  orders: BrokerOrderRow[];
  session: BrokerSessionRow | null;
}) {
  const qc = useQueryClient();
  const saveSettings = useServerFn(updateBotSettings);
  const cancelAll = useServerFn(cancelPendingOrders);

  const [maxValue, setMaxValue] = useState("");
  const [maxCount, setMaxCount] = useState("");
  const [maxDev, setMaxDev] = useState("");

  useEffect(() => {
    if (!settings) return;
    setMaxValue(String(settings.max_order_value));
    setMaxCount(String(settings.max_orders_per_day));
    setMaxDev(String(settings.max_price_dev_pct));
  }, [settings?.max_order_value, settings?.max_orders_per_day, settings?.max_price_dev_pct]);

  const mutate = useMutation({
    mutationFn: (input: Record<string, unknown>) => saveSettings({ data: input as never }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }),
  });
  const cancel = useMutation({
    mutationFn: () => cancelAll(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  const live = Boolean(settings?.live_enabled) && !settings?.emergency_stop;
  const pendingCount = orders.filter((o) => o.status === "pending").length;
  const seenAgeMin = session?.last_seen_at
    ? Math.round((Date.now() - new Date(session.last_seen_at).getTime()) / 60000)
    : null;
  // ربات هر ۶۰ ثانیه heartbeat می‌فرستد؛ اگر بیش از ۳ دقیقه خبری نبود آفلاین است
  const botAlive = seenAgeMin != null && seenAgeMin < 3;

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">🤖 ربات معامله‌گر (اعتبار تابان)</h2>
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`rounded-full px-2 py-1 font-medium ${
              live ? "bg-emerald-500/15 text-emerald-600" : "bg-muted text-muted-foreground"
            }`}
          >
            {settings?.emergency_stop
              ? "توقف اضطراری"
              : live
                ? "معامله زنده روشن"
                : "معامله زنده خاموش"}
          </span>
          <span
            className={`rounded-full px-2 py-1 font-medium ${
              botAlive && session?.logged_in
                ? "bg-emerald-500/15 text-emerald-600"
                : "bg-destructive/15 text-destructive"
            }`}
          >
            {botAlive ? (session?.logged_in ? "ربات متصل" : "ربات بدون لاگین") : "ربات آفلاین"}
          </span>
        </div>
      </header>

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => mutate.mutate({ live_enabled: !settings?.live_enabled })}
          className={`rounded-xl px-4 py-3 text-sm font-bold transition ${
            settings?.live_enabled
              ? "bg-muted text-foreground hover:bg-muted/70"
              : "bg-emerald-600 text-white hover:bg-emerald-700"
          }`}
        >
          {settings?.live_enabled ? "خاموش کردن معامله زنده" : "روشن کردن معامله زنده"}
        </button>
        <button
          type="button"
          onClick={() => {
            mutate.mutate({ emergency_stop: !settings?.emergency_stop, live_enabled: false });
            if (!settings?.emergency_stop) cancel.mutate();
          }}
          className={`rounded-xl px-4 py-3 text-sm font-bold transition ${
            settings?.emergency_stop
              ? "bg-muted text-foreground hover:bg-muted/70"
              : "bg-destructive text-white hover:opacity-90"
          }`}
        >
          {settings?.emergency_stop ? "لغو توقف اضطراری" : "⛔ توقف اضطراری و لغو سفارش‌ها"}
        </button>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-muted-foreground">
          سقف مبلغ هر سفارش (تومان)
          <input
            value={maxValue}
            onChange={(e) => setMaxValue(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={() => mutate.mutate({ max_order_value: Number(maxValue) })}
            inputMode="numeric"
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          حداکثر سفارش در روز
          <input
            value={maxCount}
            onChange={(e) => setMaxCount(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={() => mutate.mutate({ max_orders_per_day: Number(maxCount) })}
            inputMode="numeric"
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          حداکثر انحراف قیمت مجاز (٪)
          <input
            value={maxDev}
            onChange={(e) => setMaxDev(e.target.value.replace(/[^\d.]/g, ""))}
            onBlur={() => mutate.mutate({ max_price_dev_pct: Number(maxDev) })}
            inputMode="decimal"
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
      </div>

      <div className="mb-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
        <div>
          آخرین ارتباط ربات: {fmtTime(session?.last_seen_at ?? null)}
          {seenAgeMin != null ? ` (${fmt(seenAgeMin)} دقیقه پیش)` : ""}
        </div>
        <div>آخرین لاگین موفق: {fmtTime(session?.last_login_at ?? null)}</div>
        <div>سفارش‌های در انتظار: {fmt(pendingCount)}</div>
      </div>
      {session?.last_error ? (
        <p className="mb-4 rounded-lg bg-destructive/10 p-2 text-xs text-destructive">
          آخرین خطای ربات: {session.last_error}
        </p>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-right text-xs">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-2">زمان</th>
              <th>منبع</th>
              <th>نماد</th>
              <th>جهت</th>
              <th>تعداد</th>
              <th>قیمت</th>
              <th>ارزش</th>
              <th>وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {orders.slice(0, 30).map((o) => (
              <tr key={o.id} className="border-t border-border/60">
                <td className="py-2">{fmtTime(o.created_at)}</td>
                <td>{o.source}</td>
                <td className="font-medium">{o.symbol}</td>
                <td className={o.side === "buy" ? "text-emerald-600" : "text-destructive"}>
                  {o.side === "buy" ? "خرید" : "فروش"}
                </td>
                <td>{fmt(Number(o.quantity))}</td>
                <td>{fmt(Number(o.price))}</td>
                <td>{fmt(Number(o.order_value))}</td>
                <td>
                  <span
                    className={`rounded-full px-2 py-1 ${STATUS_CLASS[o.status] ?? "bg-muted"}`}
                    title={o.error ?? undefined}
                  >
                    {STATUS_LABEL[o.status] ?? o.status}
                  </span>
                </td>
              </tr>
            ))}
            {orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 text-center text-muted-foreground">
                  هنوز سفارشی ثبت نشده است.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <details className="mt-4 rounded-xl bg-muted/40 p-3 text-xs leading-6">
        <summary className="cursor-pointer font-bold">راه‌اندازی ربات روی VPS</summary>
        <ol className="mt-2 list-decimal space-y-1 pr-5">
          <li>
            سه فایل را کنار هم دانلود کنید:{" "}
            <a href="/taban_bot.py" download className="text-primary underline">
              taban_bot.py
            </a>
            {" · "}
            <a href="/solve_captcha.py" download className="text-primary underline">
              solve_captcha.py
            </a>
            {" · "}
            <a href="/captcha_model.npz" download className="text-primary underline">
              captcha_model.npz
            </a>{" "}
            (مدل تشخیص کپچا، آموزش‌دیده روی ۱۰۰۰ تصویر خودتان)
          </li>
          <li>
            روی VPS: <code>pip install requests numpy pillow</code> — نیازی به
            TensorFlow یا tesseract نیست.
          </li>
          <li>
            در بالای <code>taban_bot.py</code>: نام کاربری و رمز کارگزاری، توکن ingest، و
            کد ISIN هر شش صندوق را در <code>ISIN_MAP</code> وارد کنید.
          </li>
          <li>
            اول با <code>DRY_RUN = True</code> چند روز رصد کنید؛ بعد برای معامله واقعی
            آن را <code>False</code> کنید.
          </li>
          <li>
            اجرا به‌صورت سرویس: <code>nohup python3 taban_bot.py &gt; bot.log 2&gt;&amp;1 &amp;</code>
          </li>
        </ol>
        <p className="mt-2 text-muted-foreground">
          نام کاربری و رمز فقط روی سرور خودتان ذخیره می‌شود و هرگز به این داشبورد
          فرستاده نمی‌شود. دقت مدل کپچا روی تصاویر دیده‌نشده حدود ۷۸٪ برای هر رقم است؛
          ربات تا ۱۲ بار کپچای جدید می‌گیرد تا لاگین موفق شود.
        </p>
      </details>

    </section>
  );
}
