import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { ensureProfile } from "@/lib/access.functions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/" });
    const profile = await ensureProfile({ data: undefined });
    if (!profile.approved) throw redirect({ to: "/pending" });
    return { user: data.user, isAdmin: profile.isAdmin };
  },
  component: () => <Outlet />,
});
