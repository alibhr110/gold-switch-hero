import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AdminUsersCard } from "@/components/AdminUsersCard";
import { Button } from "@/components/ui/button";
import { VpsSetupGuide } from "@/components/VpsSetupGuide";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/bahriyeh-logo-compact.webp?inline";

const NAV_ITEMS = [
  { to: "/dashboard", label: "صفحه اصلی" },
  { to: "/accounts", label: "حساب معاملاتی" },
  { to: "/bots/new", label: "تعریف استراتژی" },
  { to: "/bots", label: "ربات‌ها" },
  { to: "/backtest", label: "تست استراتژی‌ها" },
  { to: "/covered-call", label: "کاوردکال" },
] as const;

export function AuthenticatedHeader() {
  const [open, setOpen] = useState<"nav" | "account" | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => setOpen(null), [pathname]);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  return (
    <header ref={headerRef} className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur" dir="rtl">
      <div className="relative mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setOpen((value) => (value === "nav" ? null : "nav"))}
          aria-expanded={open === "nav"}
          aria-label="منوی صفحات"
        >
          {open === "nav" ? <X /> : <Menu />}
          <span>منو</span>
        </Button>

        <Link to="/dashboard" className="flex min-w-0 items-center gap-2" aria-label="صفحه اصلی">
          <img src={logo} alt="لوگوی بحریه" width={44} height={44} className="h-11 w-11 shrink-0 object-contain" />
          <span className="hidden text-sm font-bold sm:block sm:text-base">داشبورد صندوق‌های طلا</span>
        </Link>

        <Button
          type="button"
          variant="ghost"
          onClick={() => setOpen((value) => (value === "account" ? null : "account"))}
          aria-expanded={open === "account"}
          aria-label="حساب کاربری"
        >
          <UserRound />
          <span className="hidden sm:inline">حساب کاربری</span>
        </Button>

        {open === "nav" && (
          <nav className="absolute right-4 top-12 z-50 w-64 rounded-md border border-border bg-popover p-2 shadow-lg" aria-label="صفحات داشبورد">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                search={item.to === "/bots/new" ? { account: undefined } : undefined}
                className="block rounded-md px-3 py-2.5 text-sm hover:bg-accent"
                activeProps={{ className: "bg-accent font-semibold text-accent-foreground" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}

        {open === "account" && (
          <div className="absolute left-4 top-12 z-50 max-h-[calc(100vh-4.5rem)] w-[min(92vw,30rem)] space-y-3 overflow-y-auto rounded-md border border-border bg-popover p-3 shadow-lg">
            <AdminUsersCard />
            <details className="rounded-md border border-border bg-card p-3">
              <summary className="cursor-pointer text-sm font-bold">راهنمای تنظیم VPS</summary>
              <div className="mt-3 border-t border-border pt-3">
                <VpsSetupGuide compact />
              </div>
            </details>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={async () => {
                await supabase.auth.signOut();
                window.location.href = "/";
              }}
            >
              خروج از حساب
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}