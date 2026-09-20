ALTER TABLE public.strategies
  ADD COLUMN IF NOT EXISTS bot_name text,
  ADD COLUMN IF NOT EXISTS max_order_value numeric NOT NULL DEFAULT 10000000,
  ADD COLUMN IF NOT EXISTS max_orders_per_day integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS max_price_dev_pct numeric NOT NULL DEFAULT 1;

ALTER TABLE public.symbol_quotes
  ADD COLUMN IF NOT EXISTS close_price numeric,
  ADD COLUMN IF NOT EXISTS pct_change numeric,
  ADD COLUMN IF NOT EXISTS volume numeric,
  ADD COLUMN IF NOT EXISTS trade_value numeric,
  ADD COLUMN IF NOT EXISTS market_cap numeric;

CREATE TABLE IF NOT EXISTS public.fund_universe (
  symbol text PRIMARY KEY,
  label text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.fund_universe TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fund_universe TO authenticated;
GRANT ALL ON public.fund_universe TO service_role;

ALTER TABLE public.fund_universe ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fund_universe public read" ON public.fund_universe FOR SELECT USING (true);
CREATE POLICY "fund_universe authenticated write" ON public.fund_universe FOR ALL TO authenticated USING (true) WITH CHECK (true);