import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { ensureProfile, listUsers, setUserApproval } from "@/lib/access.functions";
import { supabase } from "@/integrations/supabase/client";

export function AdminUsersCard() {
  const fetchMe = useServerFn(ensureProfile);
  const fetchUsers = useServerFn(listUsers);
  const approve = useServerFn(setUserApproval);

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => fetchMe({ data: undefined }) });
  const isAdmin = !!me?.isAdmin;
  const { data: users, refetch } = useQuery({
    queryKey: ["users"],
    queryFn: () => fetchUsers(),
    enabled: isAdmin,
  });

  const [pwd, setPwd] = useState("");
  const [curPwd, setCurPwd] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);

  const changeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailBusy(true);
    setEmailMsg(null);
    const { error } = await supabase.auth.updateUser({ email });
    setEmailBusy(false);
    setEmailMsg(
      error ? error.message : "لینک تأیید به ایمیل جدید ارسال شد؛ پس از تأیید، ایمیل تغییر می‌کند.",
    );
    if (!error) setEmail("");
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.updateUser({
      password: pwd,
      current_password: curPwd,
    } as Parameters<typeof supabase.auth.updateUser>[0]);
    setBusy(false);
    setMsg(error ? error.message : "رمز عبور تغییر کرد.");
    if (!error) {
      setPwd("");
      setCurPwd("");
    }
  };

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-4">
      <h2 className="text-sm font-bold">حساب کاربری و دسترسی‌ها</h2>

      <form onSubmit={changeEmail} className="space-y-2">
        <div className="text-xs text-muted-foreground">تغییر ایمیل (فعلی: {me?.email ?? "—"})</div>
        <input
          type="email"
          dir="ltr"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ایمیل جدید"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        {emailMsg && <div className="text-xs text-amber-500">{emailMsg}</div>}
        <button
          type="submit"
          disabled={emailBusy}
          className="rounded-md border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50"
        >
          ثبت ایمیل جدید
        </button>
      </form>

      <form onSubmit={changePassword} className="space-y-2">
        <div className="text-xs text-muted-foreground">تغییر رمز عبور ({me?.email ?? "—"})</div>
        <input
          type="password"
          dir="ltr"
          required
          value={curPwd}
          onChange={(e) => setCurPwd(e.target.value)}
          placeholder="رمز فعلی"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          type="password"
          dir="ltr"
          required
          minLength={6}
          value={pwd}
          onChange={(e) => setPwd(e.target.value)}
          placeholder="رمز جدید"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        {msg && <div className="text-xs text-amber-500">{msg}</div>}
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          ثبت رمز جدید
        </button>
      </form>

      {isAdmin && (
        <div className="space-y-2">
          <div className="text-xs text-muted-foreground">
            کاربران ثبت‌نام‌شده — بدون تأیید شما به داشبورد دسترسی ندارند
          </div>
          <div className="space-y-1">
            {(users ?? []).map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
              >
                <span dir="ltr" className="truncate">
                  {u.email ?? u.id}
                </span>
                <span className="flex items-center gap-2">
                  <span className={u.approved ? "text-emerald-500" : "text-amber-500"}>
                    {u.approved ? "تأییدشده" : "در انتظار"}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await approve({ data: { userId: u.id, approved: !u.approved } });
                      refetch();
                    }}
                    className="rounded-md border border-border px-2 py-1"
                  >
                    {u.approved ? "لغو" : "تأیید"}
                  </button>
                </span>
              </div>
            ))}
            {(users ?? []).length === 0 && (
              <div className="text-xs text-muted-foreground">کاربری ثبت نشده است.</div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
