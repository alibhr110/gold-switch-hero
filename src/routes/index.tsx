import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { enforceBrowserSessionPolicy, setRememberMe } from "@/lib/session-guard";
import logo from "@/assets/bahriyeh-logo-compact.webp?inline";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "ورود — داشبورد چرخش صندوق‌های طلا" },
      {
        name: "description",
        content:
          "ورود به داشبورد خصوصی مدیریت استراتژی‌های چرخش صندوق‌های طلا، حساب‌های کارگزاری و ربات معامله‌گر.",
      },
      { property: "og:title", content: "ورود — داشبورد چرخش صندوق‌های طلا" },
      {
        property: "og:description",
        content: "ورود به داشبورد خصوصی مدیریت استراتژی‌های چرخش صندوق‌های طلا و ربات معامله‌گر.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [remember, setRemember] = useState(false);

  useEffect(() => {
    enforceBrowserSessionPolicy().then((closed) => {
      if (closed) return;
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) navigate({ to: "/dashboard" });
      });
    });
  }, [navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin },
          });
    setBusy(false);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    if (mode === "up") {
      setError("درخواست شما ثبت شد؛ پس از تأیید مدیر می‌توانید وارد شوید.");
      setMode("in");
      return;
    }
    if (res.data.session) {
      setRememberMe(remember);
      navigate({ to: "/dashboard" });
    }
  };

  const forgot = async () => {
    if (!email) {
      setError("ابتدا ایمیل را وارد کنید.");
      return;
    }
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setError(err ? err.message : "لینک بازیابی رمز به ایمیل شما ارسال شد.");
  };

  return (
    <div dir="rtl" className="min-h-screen flex items-center justify-center bg-background px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-border bg-card p-6 space-y-4"
      >
        <div className="space-y-1 text-center">
          <img src={logo} alt="لوگوی بحریه" width={112} height={112} className="mx-auto mb-3 h-28 w-28 object-contain" />
          <h1 className="text-xl font-bold">داشبورد چرخش صندوق‌های طلا</h1>
          <p className="text-xs text-muted-foreground">برای دیدن داشبورد ابتدا وارد شوید</p>
        </div>

        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">نام کاربری (ایمیل)</label>
          <input
            type="email"
            required
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">رمز عبور</label>
          <input
            type="password"
            required
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          مرا به خاطر بسپار (در غیر این صورت با بستن مرورگر خارج می‌شوید)
        </label>

        {error && <div className="text-xs text-amber-500">{error}</div>}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? "…" : mode === "in" ? "ورود" : "ساخت حساب"}
        </button>
        <button
          type="button"
          onClick={() => setMode((m) => (m === "in" ? "up" : "in"))}
          className="w-full text-xs text-muted-foreground underline"
        >
          {mode === "in" ? "هنوز حساب نساخته‌ام" : "حساب دارم، وارد می‌شوم"}
        </button>
        <button
          type="button"
          onClick={forgot}
          className="w-full text-xs text-muted-foreground underline"
        >
          رمز عبورم را فراموش کرده‌ام
        </button>
        <p className="text-[11px] text-muted-foreground text-center">
          حساب‌های جدید تا زمان تأیید مدیر به داشبورد دسترسی ندارند.
        </p>
      </form>
    </div>
  );
}
