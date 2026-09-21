import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";

import { listAccounts } from "@/lib/accounts.functions";
import { createBot } from "@/lib/bots.functions";
import { getMarketTable } from "@/lib/market.functions";

export const Route = createFileRoute("/_authenticated/bots/new")({
  validateSearch: (s: Record<string, unknown>) => ({
    account: typeof s["account"] === "string" ? (s["account"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "تعریف ربات و استراتژی — داشبورد صندوق‌های طلا" },
      {
        name: "description",
        content: "ساخت ربات معامله‌گر با انتخاب نوع استراتژی، صندوق‌ها، پارامترها و سرمایه تخصیصی.",
      },
      { property: "og:title", content: "تعریف ربات و استراتژی" },
      { property: "og:description", content: "ساخت ربات معامله‌گر روی حساب کارگزاری." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewBotPage,
});

const CORE_FUNDS = ["مثقال", "کهربا", "طلا", "عیار", "جواهر", "گنج"];
const BANDS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3];

type Holding = { symbol?: string; quantity?: number; value?: number };

function NewBotPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const fetchAccounts = useServerFn(listAccounts);
  const fetchTable = useServerFn(getMarketTable);
  const create = useServerFn(createBot);

  const { data: accounts } = useQuery({ queryKey: ["accounts"], queryFn: () => fetchAccounts() });
  const { data: market } = useQuery({ queryKey: ["market-table"], queryFn: () => fetchTable() });

  const [botName, setBotName] = useState("");
  const [strategyName, setStrategyName] = useState("");
  const [kind, setKind] = useState<"pair" | "multi">("multi");
  const [funds, setFunds] = useState<string[]>(CORE_FUNDS);
  const [pick, setPick] = useState("");
  const [refSymbol, setRefSymbol] = useState<string>(CORE_FUNDS[0]);
  const [mode, setMode] = useState<"auto" | "manual">("manual");
  const [accountId, setAccountId] = useState<string>(search.account ?? "");
  const [band, setBand] = useState(0.4);
  const [maWindow, setMaWindow] = useState(20);
  const [interval, setIntervalSec] = useState(300);
  const [cash, setCash] = useState(0);
  const [selectedAssets, setSelectedAssets] = useState<Record<string, boolean>>({});
  const [maxOrderValue, setMaxOrderValue] = useState(10_000_000);
  const [maxOrdersPerDay, setMaxOrdersPerDay] = useState(10);
  const [maxDev, setMaxDev] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const allSymbols = useMemo(() => {
    const set = new Set<string>(CORE_FUNDS);
    for (const r of market ?? []) set.add(r.symbol);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fa"));
  }, [market]);

  const account = (accounts ?? []).find((a) => a.id === accountId);
  const holdings: Holding[] = Array.isArray(account?.portfolio)
    ? (account!.portfolio as Holding[])
    : [];

  const seedAssets = holdings
    .filter((h) => h.symbol && selectedAssets[h.symbol])
    .map((h) => ({
      symbol: String(h.symbol),
      units: Number(h.quantity ?? 0),
      value: Number(h.value ?? 0),
    }));

  const mut = useMutation({
    mutationFn: (enabled: boolean) =>
      create({
        data: {
          botName,
          strategyName,
          kind,
          funds,
          refSymbol: funds.includes(refSymbol) ? refSymbol : (funds[0] ?? null),
          mode,
          accountId: accountId || null,
          bandPct: band,
          maWindow,
          sampleIntervalSec: interval,
          allocatedCash: cash,
          seedAssets,
          maxOrderValue,
          maxOrdersPerDay,
          maxPriceDevPct: maxDev,
          enabled,
        },
      }),
    onSuccess: () => navigate({ to: "/bots" }),
    onError: (e: Error) => setError(e.message),
  });

  const field = "rounded-md border border-border bg-background px-2 py-2 text-sm w-full";

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4" dir="rtl">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">تعریف ربات و استراتژی</h1>
        <Link to="/accounts" className="text-xs underline text-muted-foreground">
          بازگشت به حساب‌ها
        </Link>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span>نام ربات</span>
            <input value={botName} onChange={(e) => setBotName(e.target.value)} className={field} />
          </label>
          <label className="space-y-1 text-xs">
            <span>نام استراتژی</span>
            <input
              value={strategyName}
              onChange={(e) => setStrategyName(e.target.value)}
              className={field}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>نوع استراتژی</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "pair" | "multi")}
              className={field}
            >
              <option value="multi">شش‌صندوقی (چرخشی)</option>
              <option value="pair">جفتی</option>
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span>نوع ربات</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "auto" | "manual")}
              className={field}
            >
              <option value="manual">دستی (سیگنال + تأیید شما)</option>
              <option value="auto">خودکار</option>
            </select>
          </label>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold">صندوق‌های استراتژی</div>
          <div className="flex flex-wrap gap-2">
            {funds.map((f) => (
              <span
                key={f}
                className="flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs"
              >
                {f}
                <button
                  onClick={() => setFunds(funds.filter((x) => x !== f))}
                  className="text-rose-500"
                >
                  ×
                </button>
              </span>
            ))}
            {funds.length === 0 && (
              <span className="text-xs text-muted-foreground">صندوقی انتخاب نشده است.</span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              list="fund-options"
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              placeholder="نام صندوق را تایپ یا از فهرست انتخاب کنید"
              className={field}
            />
            <datalist id="fund-options">
              {allSymbols.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <button
              onClick={() => {
                const v = pick.trim();
                if (v && !funds.includes(v)) setFunds([...funds, v]);
                setPick("");
              }}
              className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
            >
              افزودن صندوق
            </button>
          </div>
          <label className="block space-y-1 text-xs">
            <span>صندوق مبنا (محاسبه سود واحدی)</span>
            <select
              value={funds.includes(refSymbol) ? refSymbol : (funds[0] ?? "")}
              onChange={(e) => setRefSymbol(e.target.value)}
              className={field}
            >
              {funds.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <span className="block text-[11px] text-muted-foreground">
              سود ربات بر حسب تعداد واحد این صندوق سنجیده می‌شود.
            </span>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span>نام حساب</span>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className={field}
            >
              <option value="">— انتخاب حساب —</option>
              {(accounts ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span>باند (٪)</span>
            <select
              value={band}
              onChange={(e) => setBand(Number(e.target.value))}
              className={field}
            >
              {BANDS.map((b) => (
                <option key={b} value={b}>
                  {b.toLocaleString("fa-IR")}٪
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span>پنجره میانگین</span>
            <input
              type="number"
              value={maWindow}
              onChange={(e) => setMaWindow(Number(e.target.value))}
              className={field}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>فاصله نمونه (ثانیه)</span>
            <input
              type="number"
              value={interval}
              onChange={(e) => setIntervalSec(Number(e.target.value))}
              className={field}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>سقف مبلغ هر سفارش (ریال)</span>
            <input
              type="number"
              value={maxOrderValue}
              onChange={(e) => setMaxOrderValue(Number(e.target.value))}
              className={field}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>حداکثر سفارش در روز</span>
            <input
              type="number"
              value={maxOrdersPerDay}
              onChange={(e) => setMaxOrdersPerDay(Number(e.target.value))}
              className={field}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>حداکثر انحراف قیمت مجاز (٪)</span>
            <input
              type="number"
              step="0.1"
              value={maxDev}
              onChange={(e) => setMaxDev(Number(e.target.value))}
              className={field}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>اعمال سرمایه نقدی (ریال)</span>
            <input
              type="number"
              value={cash}
              onChange={(e) => setCash(Number(e.target.value))}
              className={field}
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold">تخصیص دارایی از پرتفوی حساب</div>
          {holdings.length === 0 ? (
            <div className="text-xs text-muted-foreground">
              برای دیدن دارایی‌ها ابتدا حساب را انتخاب کنید.
            </div>
          ) : (
            <ul className="space-y-1 text-xs">
              {holdings.map((h, i) => (
                <li key={i} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!selectedAssets[String(h.symbol)]}
                    onChange={(e) =>
                      setSelectedAssets({ ...selectedAssets, [String(h.symbol)]: e.target.checked })
                    }
                  />
                  <span>{h.symbol}</span>
                  <span className="font-mono text-muted-foreground">
                    {Number(h.quantity ?? 0).toLocaleString("fa-IR")} واحد —{" "}
                    {Math.round(Number(h.value ?? 0)).toLocaleString("fa-IR")} ریال
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted-foreground">
            دارایی انتخاب‌شده اگر جزو سیگنال ربات باشد نگه داشته می‌شود، در غیر این صورت با فعال شدن
            ربات فروخته و نقد می‌شود.
          </p>
        </div>

        {error && <div className="text-xs text-amber-500">{error}</div>}

        <div className="flex gap-3">
          <button
            onClick={() => mut.mutate(true)}
            disabled={mut.isPending}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            فعال کردن ربات
          </button>
          <button
            onClick={() => mut.mutate(false)}
            disabled={mut.isPending}
            className="rounded-md border border-border px-4 py-2 text-sm"
          >
            ذخیره بدون فعال‌سازی
          </button>
        </div>
      </div>
    </div>
  );
}
