import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type NewAccountInput = {
  label: string;
  broker?: string;
  username: string;
  password: string;
};

/** فهرست حساب‌ها — بدون رمز، حتی رمزنگاری‌شده. */
export const listAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("broker_accounts")
      .select(
        "id, label, broker, username, active, logged_in, last_login_at, last_seen_at, last_error, balance, tradeable_balance, portfolio, created_at",
      )
      .order("created_at");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const addAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: NewAccountInput) => {
    if (!input?.label?.trim() || !input?.username?.trim() || !input?.password)
      throw new Error("نام، نام کاربری و رمز لازم است");
    return input;
  })
  .handler(async ({ data }) => {
    const { encryptSecret } = await import("./crypto.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const password_enc = await encryptSecret(data.password);
    const { data: row, error } = await supabaseAdmin
      .from("broker_accounts")
      .insert({
        label: data.label.trim(),
        broker: (data.broker || "etebartaban").trim().toLowerCase(),
        username: data.username.trim(),
        password_enc,
      } as never)
      .select("id, label, broker, username, active")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { id: string; label?: string; broker?: string; active?: boolean; password?: string }) =>
      input,
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.label) update["label"] = data.label.trim();
    if (data.broker) update["broker"] = data.broker.trim().toLowerCase();
    if (typeof data.active === "boolean") update["active"] = data.active;
    if (data.password) {
      const { encryptSecret } = await import("./crypto.server");
      update["password_enc"] = await encryptSecret(data.password);
    }
    const { error } = await supabaseAdmin
      .from("broker_accounts")
      .update(update as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("broker_accounts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
