import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";

import { listAccounts } from "@/lib/accounts.functions";
import { modifiedDietz, timeWeightedReturn } from "@/lib/performance";
import {
  adjustCapital,
  createStrategy,
  deleteStrategy,
  listStrategies,
  updateStrategy,
} from "@/lib/strategies.functions";

const ALL_FUNDS = ["مثقال", "کهربا", "طلا", "عیار", "جواهر", "گنج", "زر", "آلتون"];
const money = (n: number) => Math.round(Number(n || 0)).toLocaleString("fa-IR");
const pct = (v: number | null) => (v == null ? "—" : (v * 100).toFixed(2) + "٪");

export function StrategiesCard() {
  const qc = useQueryClient();
  const fetchStrategies = useServerFn(listStrategies);
  const fetchAccounts = useServerFn(listAccounts);
  const create = useServerFn(createStrategy);
  const patch = useServerFn(updateStrategy);
  const remove = useServerFn(deleteStrategy);
  const capital = useServerFn(adjustCapital);

  const { data } = useQuery({
    queryKey: ["strategies"],
    queryFn: () => fetchStrategies(),
    refetchInterval: 20_000,
  });
  const { data: accounts } = useQuery({ queryKey: ["accounts"], queryFn: () => fetchAccounts() });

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

  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<"multi" | "pair">("multi");
  const [newFunds, setNewFunds] = useState<string[]>(ALL_FUNDS.slice(0, 6));

  const toggleNewFund = (f: string) =>
    setNewFunds((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));

  const strategies = data?.strategies ?? [];
  const flows = data?.flows ?? [];
  const valuations = data?.valuations ?? [];

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <h2 className="text-sm font-semibold">🎛️ استراتژی‌ها و تخصیص سرمایه</h2>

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
          {ALL_FUNDS.map((f) => (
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
              {ALL_FUNDS.map((f) => {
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

            <div className="grid gap-2 sm:grid-cols-4 text-xs">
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
                label="کارمزد (٪)"
                value={Number(s.fee_pct)}
                step={0.01}
                onCommit={(v) => patchMut.mutate({ id: s.id, fee_pct: v })}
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
  useMemo(() => setDraft(String(value)), [value]);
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
        placeholder="مبلغ (مثبت = واریز، منفی = برداشت)"
        value={amount}
        dir="ltr"
        onChange={(e) => setAmount(e.target.value)}
        className="flex-1 min-w-48 rounded-md border border-border bg-background px-2 py-2"
      />
      <button className="rounded-md border border-border px-3 py-2">اعمال سرمایه</button>
    </form>
  );
}
