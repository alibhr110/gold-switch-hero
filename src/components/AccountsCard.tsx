import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import {
  addAccount,
  deleteAccount,
  listAccounts,
  updateAccount,
} from "@/lib/accounts.functions";

const fmt = (n: number | null | undefined) =>
  n == null ? "—" : Math.round(Number(n)).toLocaleString("fa-IR") + " ریال";

type Holding = {
  symbol?: string;
  quantity?: number;
  value?: number | null;
  marketPrice?: number | null;
  averagePrice?: number | null;
  costValue?: number | null;
};

export function AccountsCard() {
  const qc = useQueryClient();
  const fetchAccounts = useServerFn(listAccounts);
  const add = useServerFn(addAccount);
  const patch = useServerFn(updateAccount);
  const remove = useServerFn(deleteAccount);

  const { data: accounts } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => fetchAccounts(),
    refetchInterval: 20_000,
  });

  const [label, setLabel] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["accounts"] });
  const addMut = useMutation({
    mutationFn: () => add({ data: { label, username, password } }),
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
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">🔐 حساب‌های کارگزاری</h2>
        <span className="text-[11px] text-muted-foreground">
          رمزها با AES‑256 رمزنگاری و فقط لحظه‌ی ورود ربات باز می‌شوند
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addMut.mutate();
        }}
        className="grid gap-2 sm:grid-cols-4"
      >
        <input
          placeholder="نام حساب"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="rounded-md border border-border bg-background px-2 py-2 text-sm"
        />
        <input
          placeholder="نام کاربری کارگزاری"
          dir="ltr"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="rounded-md border border-border bg-background px-2 py-2 text-sm"
        />
        <input
          placeholder="رمز کارگزاری"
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
      </form>
      {error && <div className="text-xs text-amber-500">{error}</div>}

      <div className="space-y-3">
        {(accounts ?? []).map((a) => {
          const holdings = Array.isArray(a.portfolio) ? (a.portfolio as Holding[]) : [];
          return (
            <div key={a.id} className="rounded-md border border-border p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold">
                  {a.label}{" "}
                  <span className="text-xs text-muted-foreground font-normal">({a.username})</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className={a.logged_in ? "text-emerald-500" : "text-muted-foreground"}>
                    {a.logged_in ? "متصل به کارگزاری" : "قطع"}
                  </span>
                  <button
                    onClick={() => patchMut.mutate({ id: a.id, active: !a.active })}
                    className="underline text-muted-foreground"
                  >
                    {a.active ? "غیرفعال کن" : "فعال کن"}
                  </button>
                  <button
                    onClick={() => delMut.mutate(a.id)}
                    className="underline text-rose-500"
                  >
                    حذف
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                <div className="rounded bg-muted p-2">
                  <div className="text-muted-foreground">موجودی حساب</div>
                  <div className="font-mono mt-1">{fmt(a.balance)}</div>
                </div>
                <div className="rounded bg-muted p-2">
                  <div className="text-muted-foreground">قابل معامله</div>
                  <div className="font-mono mt-1">{fmt(a.tradeable_balance)}</div>
                </div>
                <div className="rounded bg-muted p-2">
                  <div className="text-muted-foreground">آخرین ارتباط</div>
                  <div className="font-mono mt-1">
                    {a.last_seen_at ? new Date(a.last_seen_at).toLocaleString("fa-IR") : "—"}
                  </div>
                </div>
              </div>

              {holdings.length > 0 && (
                <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-xs">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="text-right font-normal py-1">نماد</th>
                      <th className="text-right font-normal">تعداد</th>
                      <th className="text-right font-normal">آخرین قیمت</th>
                      <th className="text-right font-normal">ارزش روز</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holdings.map((h, i) => (
                      <tr key={i} className="border-t border-border">
                        <td className="py-1">{h.symbol ?? "—"}</td>
                        <td className="font-mono">
                          {Number(h.quantity ?? 0).toLocaleString("fa-IR")}
                        </td>
                        <td className="font-mono">{fmt(h.marketPrice)}</td>
                        <td className="font-mono">{fmt(h.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}

              {a.last_error && <div className="text-[11px] text-rose-500">{a.last_error}</div>}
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
