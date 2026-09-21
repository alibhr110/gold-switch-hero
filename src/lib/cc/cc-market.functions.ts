import { createServerFn } from "@tanstack/react-start";
import type { OptionRow } from "./sample-options";

export interface LiveMarketResult {
  rows: OptionRow[];
  fetchedAt: string;
  error: string | null;
}

export const getLiveCallOptions = createServerFn({ method: "GET" })
  .inputValidator((input: { proxyBase?: string } | undefined) => ({
    proxyBase: typeof input?.proxyBase === "string" ? input.proxyBase.slice(0, 300) : undefined,
  }))
  .handler(async ({ data }): Promise<LiveMarketResult> => {
    try {
      const { fetchCallOptions } = await import("./tsetmc.server");
      const rows = await fetchCallOptions(data.proxyBase);
      return { rows, fetchedAt: new Date().toISOString(), error: null };
    } catch (e) {
      return {
        rows: [],
        fetchedAt: new Date().toISOString(),
        error: e instanceof Error ? e.message : "خطای ناشناخته در دریافت داده",
      };
    }
  });

/** آخرین داده‌ای که دیتاگیر VPS به داشبورد فرستاده (بدون نیاز به آدرس IP) */
export const getStoredCallOptions = createServerFn({ method: "GET" }).handler(
  async (): Promise<LiveMarketResult> => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin
        .from("cc_snapshot")
        .select("rows, fetched_at")
        .eq("id", "main")
        .maybeSingle();
      if (error) throw new Error(error.message);
      const rows = (data?.rows ?? []) as unknown as OptionRow[];
      return {
        rows,
        fetchedAt: (data?.fetched_at as string) ?? new Date().toISOString(),
        error: rows.length ? null : "هنوز داده‌ای از دیتاگیر VPS دریافت نشده است",
      };
    } catch (e) {
      return {
        rows: [],
        fetchedAt: new Date().toISOString(),
        error: e instanceof Error ? e.message : "خطای ناشناخته در خواندن داده",
      };
    }
  },
);
