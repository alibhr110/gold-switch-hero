import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * پروفایل کاربر جاری را می‌سازد (اگر نبود) و وضعیت تأیید را برمی‌گرداند.
 * اولین کاربر ثبت‌نام‌شده به‌صورت خودکار مدیر و تأییدشده است.
 */
export const ensureProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const email = (context.claims as { email?: string })?.email ?? null;

    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id, approved")
      .eq("id", userId)
      .maybeSingle();

    let approved = existing?.approved ?? false;

    if (!existing) {
      const { count } = await supabaseAdmin
        .from("profiles")
        .select("id", { count: "exact", head: true });
      const isFirst = (count ?? 0) === 0;
      approved = isFirst;
      await supabaseAdmin
        .from("profiles")
        .insert({ id: userId, email, approved: isFirst } as never);
      if (isFirst) {
        await supabaseAdmin
          .from("user_roles")
          .insert({ user_id: userId, role: "admin" } as never);
      }
    }

    const { data: roles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const isAdmin = (roles ?? []).some((r) => r.role === "admin");

    return { approved: approved || isAdmin, isAdmin, email };
  });

/** فهرست کاربران — فقط مدیر. */
export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("دسترسی ندارید");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, email, approved, created_at").order("created_at"),
      supabaseAdmin.from("user_roles").select("user_id, role"),
    ]);
    const adminIds = new Set((roles ?? []).filter((r) => r.role === "admin").map((r) => r.user_id));
    return (profiles ?? []).map((p) => ({ ...p, isAdmin: adminIds.has(p.id) }));
  });

/** تأیید یا لغو دسترسی یک کاربر — فقط مدیر. */
export const setUserApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; approved: boolean }) => {
    if (!input?.userId) throw new Error("شناسه کاربر لازم است");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("دسترسی ندارید");
    if (data.userId === context.userId && !data.approved)
      throw new Error("نمی‌توانید دسترسی خودتان را لغو کنید");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ approved: data.approved } as never)
      .eq("id", data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
