import { createFileRoute } from "@tanstack/react-router";

import { ROUND_TRIP_FEE_PCT } from "@/lib/fees";
import { isIranHoliday } from "@/lib/market-holidays";

// Normalize Persian characters and whitespace
const norm = (s: string) =>
  (s ?? "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, "").trim();

type IncomingQuote = {
  bid?: number | null;
  ask?: number | null;
  last?: number | null;
  close?: number | null;
  pctChange?: number | null;
  volume?: number | null;
  tradeValue?: number | null;
  marketCap?: number | null;
};

type IngestBody = { prices: Record<string, IncomingQuote> };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Ingest-Token",
} as const;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

// ---- Iran market session gate: Sat–Wed, 12:00–17:00 Asia/Tehran ----
function tehranParts(d: Date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
  return {
    weekday: String(parts["weekday"]),
    hour: Number(parts["hour"]),
    minute: Number(parts["minute"]),
  };
}

function marketOpen(d: Date) {
  const { weekday, hour, minute } = tehranParts(d);
  // Iranian weekend: Thursday & Friday
  if (weekday === "Thu" || weekday === "Fri") return false;
  // Official public holidays: bourse closed
  if (isIranHoliday(d)) return false;
  const mins = hour * 60 + minute;
  return mins >= 12 * 60 && mins <= 17 * 60;
}

function midPrice(q: { bid?: number | null; ask?: number | null; last?: number | null }, useBidAsk: boolean) {
  if (useBidAsk && q.bid && q.ask) return (q.bid + q.ask) / 2;
  return q.last ?? null;
}
function priceForBuy(q: any, useBidAsk: boolean) {
  if (useBidAsk && q?.ask) return Number(q.ask);
  return Number(q?.last ?? q?.bid ?? 0);
}
function priceForSell(q: any, useBidAsk: boolean) {
  if (useBidAsk && q?.bid) return Number(q.bid);
  return Number(q?.last ?? q?.ask ?? 0);
}

export const Route = createFileRoute("/api/public/ingest")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      // Diagnostics: check server clock, Tehran time and market gate without a token
      GET: async () => {
        const now = new Date();
        return json(200, {
          ok: true,
          utc: now.toISOString(),
          tehran: tehranParts(now),
          marketOpen: marketOpen(now),
        });
      },
      POST: async ({ request }) => {
        const expected = process.env.INGEST_TOKEN;
        if (!expected) return json(500, { error: "INGEST_TOKEN not configured" });

        const provided =
          request.headers.get("x-ingest-token") ??
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
          "";
        if (provided !== expected) return json(401, { error: "Unauthorized" });

        let body: IngestBody;
        try {
          body = (await request.json()) as IngestBody;
        } catch {
          return json(400, { error: "Invalid JSON body" });
        }
        if (!body?.prices || typeof body.prices !== "object")
          return json(400, { error: "Missing 'prices' object" });

        // Normalize keys
        const priceMap = new Map<string, IncomingQuote>();
        for (const [k, v] of Object.entries(body.prices)) {
          priceMap.set(norm(k), {
            bid: v?.bid ?? null,
            ask: v?.ask ?? null,
            last: v?.last ?? null,
            close: v?.close ?? null,
            pctChange: v?.pctChange ?? null,
            volume: v?.volume ?? null,
            tradeValue: v?.tradeValue ?? null,
            marketCap: v?.marketCap ?? null,
          });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const now = new Date();
        const nowIso = now.toISOString();
        const isOpen = marketOpen(now);

        // Upsert latest quotes for UI
        const quoteRows = Array.from(priceMap.entries()).map(([symbol, q]) => ({
          symbol,
          bid: q.bid,
          ask: q.ask,
          last: q.last,
          close_price: q.close,
          pct_change: q.pctChange,
          volume: q.volume,
          trade_value: q.tradeValue,
          market_cap: q.marketCap,
          fetched_at: nowIso,
        }));
        if (quoteRows.length) {
          await supabaseAdmin.from("symbol_quotes").upsert(quoteRows, { onConflict: "symbol" });
        }


        if (!isOpen) {
          return json(200, {
            ok: true,
            at: nowIso,
            marketOpen: false,
            note: "بازار بسته است (شنبه تا چهارشنبه، ۱۲:۰۰ تا ۱۷:۰۰ به وقت تهران)",
            results: [],
          });
        }


        // ثبت نمونه‌ی قیمت برای همه‌ی صندوق‌های دریافتی (برای مقایسه‌ی استراتژی‌ها)
        try {
          const { data: msRow } = await supabaseAdmin
            .from("multi_state")
            .select("funds")
            .eq("id", "main")
            .maybeSingle();
          const handled = new Set(((msRow?.funds as string[]) ?? []).map(norm));
          const { data: lastRows } = await supabaseAdmin
            .from("fund_samples")
            .select("symbol, t")
            .order("t", { ascending: false })
            .limit(2000);
          const lastBySymbol = new Map<string, number>();
          for (const r of lastRows ?? []) {
            const s = r.symbol as string;
            if (!lastBySymbol.has(s)) lastBySymbol.set(s, new Date(r.t as string).getTime());
          }
          const rows: { symbol: string; t: string; price: number }[] = [];
          for (const [symbol, q] of priceMap.entries()) {
            if (handled.has(symbol)) continue;
            const price = midPrice(q, true);
            if (!price) continue;
            const prev = lastBySymbol.get(symbol) ?? 0;
            if (now.getTime() - prev < 240_000) continue;
            rows.push({ symbol, t: nowIso, price });
          }
          if (rows.length) await supabaseAdmin.from("fund_samples").insert(rows);
        } catch {
          // ثبت نمونه نباید مانع ادامه‌ی پردازش شود
        }

        // فوروارد تست زنده‌ی همه‌ی استراتژی‌ها (۱۸۶ جفت + ۵ سبد)
        let forwardTest: unknown = null;
        try {
          const { runForwardTests } = await import("@/lib/forward-test.server");
          forwardTest = await runForwardTests(supabaseAdmin, priceMap as any, norm, now);
        } catch (e) {
          forwardTest = { error: (e as Error).message };
        }

        const { data: pairs, error: pairsErr } = await supabaseAdmin
          .from("pairs")
          .select("*");
        if (pairsErr) return json(500, { error: pairsErr.message });

        const results: any[] = [];

        const { loadBotSettings, queueOrders } = await import("@/lib/broker-orders.server");
        const botSettings = await loadBotSettings(supabaseAdmin);
        const orderDrafts: {
          source: string;
          symbol: string;
          side: "buy" | "sell";
          quantity: number;
          price: number;
        }[] = [];

        for (const p of pairs ?? []) {
          const qa = priceMap.get(norm(p.symbol_a));
          const qb = priceMap.get(norm(p.symbol_b));
          if (!qa || !qb) {
            results.push({ pair: p.id, skipped: "missing quote" });
            continue;
          }
          const a = midPrice(qa, p.use_bid_ask);
          const b = midPrice(qb, p.use_bid_ask);
          if (!a || !b) {
            results.push({ pair: p.id, skipped: "no mid price" });
            continue;
          }

          // Load current state
          const { data: state } = await supabaseAdmin
            .from("pair_state")
            .select("*")
            .eq("pair_id", p.id)
            .maybeSingle();
          if (!state) continue;

          // Update last quotes on state
          const stateUpdate: any = {
            last_bid_a: qa.bid,
            last_ask_a: qa.ask,
            last_last_a: qa.last,
            last_bid_b: qb.bid,
            last_ask_b: qb.ask,
            last_last_b: qb.last,
            last_updated: nowIso,
          };

          // Should we add a new sample?
          const { data: lastSample } = await supabaseAdmin
            .from("samples")
            .select("t")
            .eq("pair_id", p.id)
            .order("t", { ascending: false })
            .limit(1)
            .maybeSingle();
          const elapsedMs = lastSample
            ? now.getTime() - new Date(lastSample.t).getTime()
            : Infinity;
          // Tolerance: cron jitter (e.g. running at 4m58s) must not skip a sample
          const tolerance = Math.min(60, p.sample_interval_sec * 0.2) * 1000;
          const shouldSample = elapsedMs >= p.sample_interval_sec * 1000 - tolerance;

          let sampleAdded = false;
          if (shouldSample) {
            const { error: sErr } = await supabaseAdmin
              .from("samples")
              .insert({ pair_id: p.id, t: nowIso, a, b, ratio: a / b });
            if (!sErr) sampleAdded = true;
          }

          // Evaluate signal on recent MA window (only if we have enough samples)
          const { data: recent } = await supabaseAdmin
            .from("samples")
            .select("ratio")
            .eq("pair_id", p.id)
            .order("t", { ascending: false })
            .limit(p.ma_window);
          const list = recent ?? [];
          let signal: "buyA" | "buyB" | "hold" | "wait" = "wait";
          if (list.length >= p.ma_window) {
            const ma = list.reduce((acc, r) => acc + Number(r.ratio), 0) / list.length;
            const lastRatio = a / b;
            const dev = lastRatio / ma - 1;
            const band = Number(p.band_pct) / 100;
            if (dev > band) signal = "buyB";
            else if (dev < -band) signal = "buyA";
            else signal = "hold";
          }

          // Execute switch if needed
          if (signal === "buyA" || signal === "buyB") {
            const target: "A" | "B" = signal === "buyA" ? "A" : "B";
            if (state.holding !== target) {
              const buyQ = target === "A" ? qa : qb;
              const sellQ =
                state.holding === "A" ? qa : state.holding === "B" ? qb : undefined;
              const buyPrice = priceForBuy(buyQ, p.use_bid_ask);
              const sellPrice = sellQ ? priceForSell(sellQ, p.use_bid_ask) : 0;

              if (buyPrice && (state.holding === null || sellPrice)) {
                // Initialize startUnitsA benchmark
                let startUnitsA = Number(state.start_units_a);
                if (startUnitsA === 0) {
                  const pa = priceForBuy(qa, p.use_bid_ask);
                  if (pa) startUnitsA = Number(p.start_capital) / pa;
                }

                const fee = ROUND_TRIP_FEE_PCT / 100;
                let saleAmount: number;
                let commission: number;
                let newCapital: number;
                const units = Number(state.units);
                const cash = Number(state.cash_capital);
                if (state.holding === null) {
                  saleAmount = cash;
                  commission = 0;
                  newCapital = cash;
                } else {
                  saleAmount = units * sellPrice;
                  commission = saleAmount * fee;
                  newCapital = saleAmount - commission;
                }
                const newUnits = newCapital / buyPrice;

                await supabaseAdmin.from("trades").insert({
                  pair_id: p.id,
                  t: nowIso,
                  from_side: state.holding ?? target,
                  to_side: target,
                  sell_price: sellPrice,
                  buy_price: buyPrice,
                  units_sold: units,
                  gross_sale: saleAmount,
                  commission,
                  new_capital: newCapital,
                  new_units: newUnits,
                });

                if (state.holding !== null && sellPrice) {
                  orderDrafts.push({
                    source: p.id,
                    symbol: state.holding === "A" ? p.symbol_a : p.symbol_b,
                    side: "sell",
                    quantity: units,
                    price: sellPrice,
                  });
                }
                orderDrafts.push({
                  source: p.id,
                  symbol: target === "A" ? p.symbol_a : p.symbol_b,
                  side: "buy",
                  quantity: newUnits,
                  price: buyPrice,
                });

                stateUpdate.holding = target;
                stateUpdate.units = newUnits;
                stateUpdate.cash_capital = newCapital;
                stateUpdate.start_units_a = startUnitsA;
              }
            }
          }

          await supabaseAdmin.from("pair_state").update(stateUpdate).eq("pair_id", p.id);
          results.push({ pair: p.id, signal, sampleAdded });
        }

        const { runMultiRotation } = await import("@/lib/multi-rotation.server");
        let multi: any = null;
        try {
          multi = await runMultiRotation(supabaseAdmin, priceMap, norm, now);
          if (multi?.orderDrafts?.length) orderDrafts.push(...multi.orderDrafts);
        } catch (e) {
          multi = { error: e instanceof Error ? e.message : String(e) };
        }

        // فقط سیگنال‌هایی که به یک ربات فعال وصل‌اند سفارش واقعی می‌سازند
        const { data: activeBots } = await supabaseAdmin
          .from("strategies")
          .select("*")
          .eq("enabled", true);
        const routes = new Map<string, import("@/lib/broker-orders.server").OrderRoute>();
        for (const s of activeBots ?? []) {
          const route = {
            strategyId: s.id as string,
            needsApproval: s.mode !== "auto",
            maxOrderValue: Number(s.max_order_value),
            maxOrdersPerDay: Number(s.max_orders_per_day),
          };
          const funds = ((s.funds as string[]) ?? []).map(norm);
          if (s.kind === "pair") {
            const match = (pairs ?? []).find(
              (p) =>
                funds.includes(norm(p.symbol_a)) &&
                funds.includes(norm(p.symbol_b)),
            );
            if (match) routes.set(match.id, route);
          } else {
            routes.set("multi", route);
          }
        }

        // صف کردن سفارش‌های واقعی برای ربات (در صورت روشن بودن معامله زنده)
        let bot: unknown = null;
        try {
          bot = await queueOrders(supabaseAdmin, botSettings, orderDrafts, now, routes);
        } catch (e) {
          bot = { error: e instanceof Error ? e.message : String(e) };
        }


        return json(200, { ok: true, at: nowIso, results, multi, bot });
      },
    },
  },
});
