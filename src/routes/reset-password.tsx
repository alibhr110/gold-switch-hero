import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "تغییر رمز عبور — داشبورد چرخش صندوق‌های طلا" },
      { name: "description", content: "تعیین رمز عبور جدید برای ورود به داشبورد." },
      { property: "og:title", content: "تغییر رمز عبور — داشبورد چرخش صندوق‌های طلا" },
      { property: "og:description", content: "تعیین رمز عبور جدید برای ورود به داشبورد." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setMsg(error.message);
      return;
    }
    setMsg("رمز عبور تغییر کرد.");
    setTimeout(() => navigate({ to: "/dashboard" }), 800);
  };

  return (
    <div dir="rtl" className="min-h-screen flex items-center justify-center bg-background px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-border bg-card p-6 space-y-4"
      >
        <h1 className="text-lg font-bold text-center">رمز عبور جدید</h1>
        <input
          type="password"
          required
          minLength={6}
          dir="ltr"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="رمز جدید"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        {msg && <div className="text-xs text-amber-500">{msg}</div>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? "…" : "ثبت رمز جدید"}
        </button>
      </form>
    </div>
  );
}
