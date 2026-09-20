import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import { AuthenticatedHeader } from "@/components/AuthenticatedHeader";
import { ensureProfile } from "@/lib/access.functions";
import { enforceBrowserSessionPolicy, startInactivityWatch } from "@/lib/session-guard";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const closed = await enforceBrowserSessionPolicy();
    if (closed) throw redirect({ to: "/" });
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/" });
    const profile = await ensureProfile();
    if (!profile.approved) throw redirect({ to: "/pending" });
    return { user: data.user, isAdmin: profile.isAdmin };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const navigate = useNavigate();
  useEffect(() =>
    startInactivityWatch(async () => {
      await supabase.auth.signOut();
      navigate({ to: "/", replace: true, search: { timeout: "1" } as never });
    }),
  );
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AuthenticatedHeader />
      <Outlet />
    </div>
  );
}
