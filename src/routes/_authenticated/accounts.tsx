import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { addAccount, deleteAccount, listAccounts, updateAccount } from "@/lib/accounts.functions";
import { listBots } from "@/lib/bots.functions";

export const Route = createFileRoute("/_authenticated/accounts")({
  head: () => ({
    meta: [
      { title: "حساب‌های معاملاتی — داشبورد صندوق‌های طلا" },
      {
        name: "description",
        content: "تعریف حساب کارگزاری، مشاهده موجودی، موجودی قابل معامله و پرتفوی هر حساب.",
      },
      { property: "og:title", content: "حساب‌های معاملاتی" },
      { property: "og:description", content: "تعریف حساب کارگزاری و پایش موجودی و پرتفو." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountsPage,
});

const rial = (n: number | null | undefined) =>
  n == null ? "—" : Math.round(Number(n)).toLocaleString("fa-IR") + " ریال";

const COLORS = ["#eab308", "#0ea5e9", "#22c55e", "#f97316", "#a855f7", "#ef4444", "#14b8a6"];

type Holding = { symbol?: string; quantity?: number; value?: number };

// کارگزاری‌های سامانه‌ی تدبیر — آدرس همه به شکل api2.<slug>.ir است
const BROKERS: { slug: string; name: string }[] = [
  { slug: "etebartaban", name: "اعتبار تابان" },
  { slug: "ipb", name: "ایساتیس پویا" },
  { slug: "emofid", name: "مفید" },
  { slug: "agah", name: "آگاه" },
  { slug: "refahbroker", name: "رفاه" },
  { slug: "khbb", name: "خبرگان سهام" },
];
const brokerName = (slug?: string | null) =>
  BROKERS.find((b) => b.slug === slug)?.name ?? slug ?? "—";

function Donut({ holdings }: { holdings: Holding[] }) {
  const total = holdings.reduce((a, h) => a + Number(h.value ?? 0), 0);
  if (!total) return null;
  let acc = 0;
  const stops = holdings.map((h, i) => {
    const start = (acc / total) * 100;
    acc += Number(h.value ?? 0);
    const end = (acc / total) * 100;
    return `${COLORS[i % COLORS.length]} ${start}% ${end}%`;
  });
  return (
    <div className="flex items-center gap-3">
      <div
        className="h-24 w-24 rounded-full"
        style={{
          background: `conic-gradient(${stops.join(",")})`,
          mask: "radial-gradient(circle, transparent 52%, #000 53%)",
          WebkitMask: "radial-gradient(circle, transparent 52%, #000 53%)",
        }}
      />
      <ul className="space-y-1 text-[11px]">
        {holdings.map((h, i) => (
          <li key={i} className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: COLORS[i % COLORS.length] }}
            />
            <span>{h.symbol}</span>
            <span className="font-mono text-muted-foreground">
              {((Number(h.value ?? 0) / total) * 100).toLocaleString("fa-IR", {
                maximumFractionDigits: 1,
              })}
              ٪
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AccountsPage() {
  const qc = useQueryClient();
  const fetchAccounts = useServerFn(listAccounts);
  const fetchBots = useServerFn(listBots);
  const add = useServerFn(addAccount);
  const patch = useServerFn(updateAccount);
  const remove = useServerFn(deleteAccount);

  const { data: accounts } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => fetchAccounts(),
    refetchInterval: 20_000,
  });
  const { data: botData } = useQuery({ queryKey: ["bots"], queryFn: () => fetchBots() });

  const [label, setLabel] = useState("");
  const [broker, setBroker] = useState("etebartaban");
  const [customBroker, setCustomBroker] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["accounts"] });
  const addMut = useMutation({
    mutationFn: () =>
      add({
        data: {
          label,
          broker: broker === "custom" ? customBroker : broker,
          username,
          password,
        },
      }),
    onSuccess: () => {
      setLabel("");
      setUsername("");
      setPassword("");
      setError(null);
      invalidate();
    },
    onError: (e: Error) => setError(e.message),
  });
  const patchMut = useMutation({
    mutationFn: (v: { id: string; active?: boolean }) => patch({ data: v }),
    onSuccess: invalidate,
  });
  const delMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: invalidate,
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4" dir="rtl">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">حساب‌های معاملاتی</h1>
        <Link to="/dashboard" className="text-xs underline text-muted-foreground">
          بازگشت به بازار
        </Link>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addMut.mutate();
        }}
        className="grid gap-2 rounded-lg border border-border bg-card p-4 sm:grid-cols-5"
      >
        <input
          placeholder="نام حساب"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="rounded-md border border-border bg-background px-2 py-2 text-sm"
        />
        <div className="space-y-1">
          <select
            value={broker}
            onChange={(e) => setBroker(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm"
          >
            {BROKERS.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.name}
              </option>
            ))}
            <option value="custom">کارگزاری دیگر (تدبیر)…</option>
          </select>
          {broker === "custom" && (
            <input
              placeholder="مثلاً ipb"
              dir="ltr"
              value={customBroker}
              onChange={(e) => setCustomBroker(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm"
            />
          )}
        </div>
        <input
          placeholder="نام کاربری"
          dir="ltr"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="rounded-md border border-border bg-background px-2 py-2 text-sm"
        />
        <input
          placeholder="رمز عبور کارگزاری"
          type="password"
          dir="ltr"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-md border border-border bg-background px-2 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={addMut.isPending}
          className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          افزودن حساب
        </button>
        {error && <div className="text-xs text-amber-500 sm:col-span-5">{error}</div>}
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        {(accounts ?? []).map((a) => {
          const holdings = Array.isArray(a.portfolio) ? (a.portfolio as Holding[]) : [];
          const bots = (botData?.bots ?? []).filter((b) => b.account_id === a.id);
          return (
            <div key={a.id} className="space-y-3 rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold">
                  {a.label}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({a.username}) — {brokerName((a as { broker?: string }).broker)}
                  </span>
                </div>
                <span className={a.logged_in ? "text-xs text-emerald-500" : "text-xs text-muted-foreground"}>
                  {a.logged_in ? "متصل به کارگزاری" : "قطع"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                <div className="rounded bg-muted p-2">
                  <div className="text-muted-foreground">موجودی حساب</div>
                  <div className="mt-1 font-mono">{rial(a.balance)}</div>
                </div>
                <div className="rounded bg-muted p-2">
                  <div className="text-muted-foreground">قابل معامله</div>
                  <div className="mt-1 font-mono">{rial(a.tradeable_balance)}</div>
                </div>
                <div className="rounded bg-muted p-2">
                  <div className="text-muted-foreground">آخرین ارتباط</div>
                  <div className="mt-1 font-mono">
                    {a.last_seen_at ? new Date(a.last_seen_at).toLocaleString("fa-IR") : "—"}
                  </div>
                </div>
              </div>

              {holdings.length > 0 && (
                <div className="space-y-2">
                  <Donut holdings={holdings} />
                  <table className="w-full text-xs">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="py-1 text-right font-normal">نماد</th>
                        <th className="text-right font-normal">تعداد</th>
                        <th className="text-right font-normal">ارزش</th>
                      </tr>
                    </thead>
                    <tbody>
                      {holdings.map((h, i) => (
                        <tr key={i} className="border-t border-border">
                          <td className="py-1">{h.symbol ?? "—"}</td>
                          <td className="font-mono">
                            {Number(h.quantity ?? 0).toLocaleString("fa-IR")}
                          </td>
                          <td className="font-mono">{rial(h.value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="text-xs">
                وضعیت ربات:{" "}
                {bots.length === 0 ? (
                  <span className="text-muted-foreground">رباتی به این حساب متصل نیست</span>
                ) : (
                  <span className="text-emerald-500">
                    {bots.length} ربات ({bots.filter((b) => b.enabled).length} فعال)
                  </span>
                )}
              </div>

              {a.last_error && <div className="text-[11px] text-rose-500">{a.last_error}</div>}

              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3 text-xs">
                <Link
                  to="/bots/new"
                  search={{ account: a.id }}
                  className="rounded-md bg-primary px-3 py-2 font-semibold text-primary-foreground"
                >
                  تعریف ربات و استراتژی
                </Link>
                <button
                  onClick={() => patchMut.mutate({ id: a.id, active: !a.active })}
                  className="underline text-muted-foreground"
                >
                  {a.active ? "غیرفعال کن" : "فعال کن"}
                </button>
                <button onClick={() => delMut.mutate(a.id)} className="underline text-rose-500">
                  حذف حساب
                </button>
              </div>
            </div>
          );
        })}
        {(accounts ?? []).length === 0 && (
          <div className="text-xs text-muted-foreground">هنوز حسابی اضافه نشده است.</div>
        )}
      </div>
    </div>
  );
}
