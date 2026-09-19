import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";

import { listAccounts } from "@/lib/accounts.functions";
import { BUY_FEE_PCT, SELL_FEE_PCT } from "@/lib/fees";
import { modifiedDietz, timeWeightedReturn } from "@/lib/performance";
import {
  adjustCapital,
  allocateFromPortfolio,
  createStrategy,
  deleteStrategy,
  listFundSymbols,
  listStrategies,
  updateStrategy,
} from "@/lib/strategies.functions";

const DEFAULT_FUNDS = ["مثقال", "کهربا", "طلا", "عیار", "جواهر", "گنج", "زر", "آلتون"];
const money = (n: number) => Math.round(Number(n || 0)).toLocaleString("fa-IR");
const pct = (v: number | null) => (v == null ? "—" : (v * 100).toFixed(2) + "٪");

type Holding = { symbol?: string; quantity?: number; value?: number };

export function StrategiesCard() {
  const qc = useQueryClient();
  const fetchStrategies = useServerFn(listStrategies);
  const fetchAccounts = useServerFn(listAccounts);
  const fetchSymbols = useServerFn(listFundSymbols);
  const create = useServerFn(createStrategy);
  const patch = useServerFn(updateStrategy);
  const remove = useServerFn(deleteStrategy);
  const capital = useServerFn(adjustCapital);
  const allocAssets = useServerFn(allocateFromPortfolio);

  const { data } = useQuery({
    queryKey: ["strategies"],
    queryFn: () => fetchStrategies(),
    refetchInterval: 20_000,
  });
  const { data: accounts } = useQuery({ queryKey: ["accounts"], queryFn: () => fetchAccounts() });
  const { data: symbols } = useQuery({
    queryKey: ["fund-symbols"],
    queryFn: () => fetchSymbols(),
    refetchInterval: 60_000,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["strategies"] });
  const createMut = useMutation({
    mutationFn: (v: { kind: "multi" | "pair"; name: string; funds: string[] }) =>
      create({ data: v }),
    onSuccess: invalidate,
  });
  const patchMut = useMutation({
    mutationFn: (v: any) => patch({ data: v }),
    onSuccess: invalidate,
  });
  const delMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: invalidate,
  });
  const capMut = useMutation({
    mutationFn: (v: { id: string; amount: number }) => capital({ data: v }),
    onSuccess: invalidate,
  });
  const assetsMut = useMutation({
    mutationFn: (v: {
      id: string;
      accountId: string;
      assets: { symbol: string; units: number; value: number }[];
    }) => allocAssets({ data: v }),
    onSuccess: invalidate,
  });

  const strategies = data?.strategies ?? [];
  const flows = data?.flows ?? [];
  const valuations = data?.valuations ?? [];

  const allFunds = useMemo(() => {
    const set = new Set<string>(DEFAULT_FUNDS);
    for (const s of symbols ?? []) set.add(s);
    for (const s of strategies) for (const f of (s as any).funds ?? []) set.add(f);
    return Array.from(set);
  }, [symbols, strategies]);

  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<"multi" | "pair">("multi");
  const [newFunds, setNewFunds] = useState<string[]>(DEFAULT_FUNDS.slice(0, 6));
  const [customFund, setCustomFund] = useState("");

  const toggleNewFund = (f: string) =>
    setNewFunds((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">🎛️ استراتژی‌ها و تخصیص سرمایه</h2>
        <span className="text-[11px] text-muted-foreground">
          کارمزد کارگزاری: خرید {BUY_FEE_PCT}٪ · فروش {SELL_FEE_PCT}٪ (خودکار)
        </span>
      </div>

      <div className="rounded-md border border-dashed border-border p-3 space-y-2">
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            placeholder="نام استراتژی"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-2 text-sm"
          />
          <select
            value={newKind}
            onChange={(e) => {
              const k = e.target.value as "multi" | "pair";
              setNewKind(k);
              setNewFunds((cur) => (k === "pair" ? cur.slice(0, 2) : cur));
            }}
            className="rounded-md border border-border bg-background px-2 py-2 text-sm"
          >
            <option value="multi">چند صندوقی</option>
            <option value="pair">جفت صندوق</option>
          </select>
          <button
            onClick={() =>
              newName.trim() &&
              createMut.mutate({ kind: newKind, name: newName.trim(), funds: newFunds })
            }
            className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            ساخت استراتژی
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {allFunds.map((f) => (
            <button
              key={f}
              onClick={() => toggleNewFund(f)}
              className={`rounded-full border px-3 py-1 text-xs ${
                newFunds.includes(f)
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            placeholder="افزودن صندوق دلخواه (نماد فارسی)"
            value={customFund}
            onChange={(e) => setCustomFund(e.target.value)}
            className="flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-xs"
          />
          <button
            onClick={() => {
              const f = customFund.trim();
              if (!f) return;
              setNewFunds((cur) => (cur.includes(f) ? cur : [...cur, f]));
              setCustomFund("");
            }}
            className="rounded-md border border-border px-3 py-1.5 text-xs"
          >
            افزودن
          </button>
        </div>
      </div>

      {strategies.map((s: any) => {
        const sFlows = flows
          .filter((f: any) => f.strategy_id === s.id)
          .map((f: any) => ({ t: f.t as string, amount: Number(f.amount) }));
        const sVals = valuations
          .filter((v: any) => v.strategy_id === s.id)
          .map((v: any) => ({ t: v.t as string, value: Number(v.value) }));
        const startVal = sVals[0]?.value ?? Number(s.allocated_capital);
        const endVal = sVals[sVals.length - 1]?.value ?? Number(s.current_value ?? s.allocated_capital);
        const dietz =
          sVals.length >= 2
            ? modifiedDietz(startVal, endVal, new Date(sVals[0]!.t), new Date(sVals[sVals.length - 1]!.t), sFlows)
            : null;
        const twr = timeWeightedReturn(sVals, sFlows);
        const account = (accounts ?? []).find((a) => a.id === s.account_id);
        const holdings: Holding[] = Array.isArray(account?.portfolio)
          ? (account!.portfolio as Holding[])
          : [];

        return (
          <div key={s.id} className="rounded-md border border-border p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">
                {s.name}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {s.kind === "pair" ? "جفت صندوق" : "چند صندوقی"} — {(s.funds ?? []).join("، ")}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={!!s.enabled}
                    onChange={(e) => patchMut.mutate({ id: s.id, enabled: e.target.checked })}
                  />
                  فعال
                </label>
                <select
                  value={s.mode}
                  onChange={(e) => patchMut.mutate({ id: s.id, mode: e.target.value })}
                  className="rounded border border-border bg-background px-2 py-1"
                >
                  <option value="auto">خودکار</option>
                  <option value="manual">دستی (فقط سیگنال)</option>
                </select>
                <select
                  value={s.account_id ?? ""}
                  onChange={(e) =>
                    patchMut.mutate({ id: s.id, account_id: e.target.value || null })
                  }
                  className="rounded border border-border bg-background px-2 py-1"
                >
                  <option value="">بدون حساب</option>
                  {(accounts ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <button onClick={() => delMut.mutate(s.id)} className="underline text-rose-500">
                  حذف
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {allFunds.map((f) => {
                const on = (s.funds ?? []).includes(f);
                return (
                  <button
                    key={f}
                    onClick={() => {
                      const funds = on
                        ? (s.funds as string[]).filter((x) => x !== f)
                        : [...(s.funds as string[]), f];
                      if (funds.length < 2) return;
                      if (s.kind === "pair" && funds.length > 2) return;
                      patchMut.mutate({ id: s.id, funds });
                    }}
                    className={`rounded-full border px-3 py-1 text-xs ${
                      on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-2 sm:grid-cols-3 text-xs">
              <NumField
                label="باند (٪)"
                value={Number(s.band_pct)}
                step={0.05}
                onCommit={(v) => patchMut.mutate({ id: s.id, band_pct: v })}
              />
              <NumField
                label="پنجره میانگین"
                value={Number(s.ma_window)}
                step={1}
                onCommit={(v) => patchMut.mutate({ id: s.id, ma_window: Math.round(v) })}
              />
              <NumField
                label="فاصله نمونه (ثانیه)"
                value={Number(s.sample_interval_sec)}
                step={60}
                onCommit={(v) =>
                  patchMut.mutate({ id: s.id, sample_interval_sec: Math.round(v) })
                }
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-4 text-xs">
              <Stat label="سرمایه تخصیصی" value={money(s.allocated_capital) + " ریال"} />
              <Stat label="نقد استراتژی" value={money(s.cash_capital) + " ریال"} />
              <Stat label="بازده Modified Dietz" value={pct(dietz)} />
              <Stat label="بازده TWR" value={pct(twr)} />
            </div>

            <CapitalForm onSubmit={(amount) => capMut.mutate({ id: s.id, amount })} />

            <PortfolioAllocator
              holdings={holdings}
              hasAccount={!!account}
              seeded={(s.seed_assets ?? []) as { symbol: string; units: number }[]}
              onSubmit={(assets) =>
                account && assetsMut.mutate({ id: s.id, accountId: account.id, assets })
              }
            />
          </div>
        );
      })}

      {strategies.length === 0 && (
        <div className="text-xs text-muted-foreground">هنوز استراتژی‌ای ساخته نشده است.</div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-muted p-2">
      <div className="text-muted-foreground">{label}</div>
      <div className="font-mono mt-1">{value}</div>
    </div>
  );
}

function NumField({
  label,
  value,
  step,
  onCommit,
}: {
  label: string;
  value: number;
  step: number;
  onCommit: (v: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <label className="space-y-1 block">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="number"
        step={step}
        value={draft}
        dir="ltr"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const v = Number(draft);
          if (isFinite(v) && v > 0 && v !== value) onCommit(v);
        }}
        className="w-full rounded-md border border-border bg-background px-2 py-1 font-mono"
      />
    </label>
  );
}

function CapitalForm({ onSubmit }: { onSubmit: (amount: number) => void }) {
  const [amount, setAmount] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = Number(amount);
        if (isFinite(v) && v !== 0) {
          onSubmit(v);
          setAmount("");
        }
      }}
      className="flex flex-wrap items-center gap-2 text-xs"
    >
      <input
        placeholder="مبلغ نقدی (مثبت = واریز، منفی = برداشت)"
        value={amount}
        dir="ltr"
        onChange={(e) => setAmount(e.target.value)}
        className="flex-1 min-w-48 rounded-md border border-border bg-background px-2 py-2"
      />
      <button className="rounded-md border border-border px-3 py-2">اعمال سرمایه نقدی</button>
    </form>
  );
}

/** تخصیص سرمایه از روی دارایی‌های پرتفوی حساب کارگزاری. */
function PortfolioAllocator({
  holdings,
  hasAccount,
  seeded,
  onSubmit,
}: {
  holdings: Holding[];
  hasAccount: boolean;
  seeded: { symbol: string; units: number }[];
  onSubmit: (assets: { symbol: string; units: number; value: number }[]) => void;
}) {
  const [picked, setPicked] = useState<Record<string, string>>({});

  if (!hasAccount)
    return (
      <p className="text-[11px] text-muted-foreground">
        برای تخصیص از پرتفو، ابتدا یک حساب کارگزاری به این استراتژی وصل کنید.
      </p>
    );

  if (holdings.length === 0)
    return (
      <p className="text-[11px] text-muted-foreground">
        پرتفوی این حساب هنوز خوانده نشده است؛ پس از ورود ربات به کارگزاری، دارایی‌ها اینجا
        برای انتخاب نمایش داده می‌شوند.
      </p>
    );

  return (
    <div className="rounded-md border border-dashed border-border p-3 space-y-2 text-xs">
      <div className="font-semibold">تخصیص از پرتفو (انتخاب دارایی)</div>
      {seeded.length > 0 && (
        <div className="text-[11px] text-muted-foreground">
          تخصیص فعلی: {seeded.map((a) => `${a.symbol} (${a.units})`).join("، ")}
        </div>
      )}
      <table className="w-full">
        <thead className="text-muted-foreground">
          <tr>
            <th className="text-right font-normal py-1">انتخاب</th>
            <th className="text-right font-normal">نماد</th>
            <th className="text-right font-normal">موجودی</th>
            <th className="text-right font-normal">تعداد تخصیصی</th>
          </tr>
        </thead>
        <tbody>
          {holdings.map((h, i) => {
            const sym = h.symbol ?? `#${i}`;
            const max = Number(h.quantity ?? 0);
            const on = picked[sym] !== undefined;
            return (
              <tr key={sym} className="border-t border-border">
                <td className="py-1">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) =>
                      setPicked((cur) => {
                        const next = { ...cur };
                        if (e.target.checked) next[sym] = String(max);
                        else delete next[sym];
                        return next;
                      })
                    }
                  />
                </td>
                <td>{sym}</td>
                <td className="font-mono">{max.toLocaleString("fa-IR")}</td>
                <td>
                  <input
                    dir="ltr"
                    disabled={!on}
                    value={picked[sym] ?? ""}
                    onChange={(e) =>
                      setPicked((cur) => ({ ...cur, [sym]: e.target.value.replace(/[^\d]/g, "") }))
                    }
                    className="w-24 rounded border border-border bg-background px-2 py-1 font-mono disabled:opacity-40"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button
        onClick={() => {
          const assets = holdings
            .filter((h) => picked[h.symbol ?? ""] !== undefined)
            .map((h) => {
              const sym = h.symbol!;
              const units = Number(picked[sym] || 0);
              const qty = Number(h.quantity ?? 0) || 1;
              const unitValue = Number(h.value ?? 0) / qty;
              return { symbol: sym, units, value: Math.round(units * unitValue) };
            })
            .filter((a) => a.units > 0);
          if (assets.length) onSubmit(assets);
        }}
        className="rounded-md border border-border px-3 py-2"
      >
        تخصیص دارایی‌های انتخاب‌شده
      </button>
    </div>
  );
}
