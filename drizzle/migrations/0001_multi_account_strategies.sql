-- حساب‌های کارگزاری
CREATE TABLE public.broker_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  username text NOT NULL,
  password_enc text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  logged_in boolean NOT NULL DEFAULT false,
  last_login_at timestamptz,
  last_seen_at timestamptz,
  last_error text,
  balance numeric NOT NULL DEFAULT 0,
  tradeable_balance numeric NOT NULL DEFAULT 0,
  portfolio jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.broker_accounts TO authenticated;
GRANT ALL ON public.broker_accounts TO service_role;
ALTER TABLE public.broker_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "accounts authenticated all" ON public.broker_accounts FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- کش کد ISIN
CREATE TABLE public.isin_cache (
  symbol text PRIMARY KEY,
  isin text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.isin_cache TO authenticated;
GRANT ALL ON public.isin_cache TO service_role;
ALTER TABLE public.isin_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "isin authenticated read" ON public.isin_cache FOR SELECT TO authenticated USING (true);

-- استراتژی‌ها (چندصندوقی و جفتی) + دفتر مجازی سرمایه
CREATE TABLE public.strategies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'multi',
  name text NOT NULL,
  account_id uuid REFERENCES public.broker_accounts(id) ON DELETE SET NULL,
  enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'manual',
  funds text[] NOT NULL DEFAULT '{}',
  ref_symbol text,
  band_pct numeric NOT NULL DEFAULT 0.4,
  ma_window integer NOT NULL DEFAULT 20,
  fee_pct numeric NOT NULL DEFAULT 0.24,
  sample_interval_sec integer NOT NULL DEFAULT 300,
  use_bid_ask boolean NOT NULL DEFAULT true,
  allocation_mode text NOT NULL DEFAULT 'cash',
  allocated_capital numeric NOT NULL DEFAULT 0,
  reserved_capital numeric NOT NULL DEFAULT 0,
  holding text,
  units numeric NOT NULL DEFAULT 0,
  cash_capital numeric NOT NULL DEFAULT 0,
  seed_assets jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategies TO authenticated;
GRANT ALL ON public.strategies TO service_role;
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "strategies authenticated all" ON public.strategies FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- جریان‌های واریز/برداشت سرمایه (برای Modified Dietz و TWR)
CREATE TABLE public.capital_flows (
  id bigserial PRIMARY KEY,
  strategy_id uuid NOT NULL REFERENCES public.strategies(id) ON DELETE CASCADE,
  t timestamptz NOT NULL DEFAULT now(),
  amount numeric NOT NULL,
  value_before numeric,
  value_after numeric,
  note text
);
GRANT SELECT, INSERT, DELETE ON public.capital_flows TO authenticated;
GRANT ALL ON public.capital_flows TO service_role;
ALTER TABLE public.capital_flows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "flows authenticated all" ON public.capital_flows FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ارزش دوره‌ای هر استراتژی برای TWR
CREATE TABLE public.strategy_valuations (
  id bigserial PRIMARY KEY,
  strategy_id uuid NOT NULL REFERENCES public.strategies(id) ON DELETE CASCADE,
  t timestamptz NOT NULL DEFAULT now(),
  value numeric NOT NULL
);
GRANT SELECT ON public.strategy_valuations TO authenticated;
GRANT ALL ON public.strategy_valuations TO service_role;
ALTER TABLE public.strategy_valuations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "valuations authenticated read" ON public.strategy_valuations FOR SELECT TO authenticated USING (true);

-- ستون‌های تازه سفارش‌ها
ALTER TABLE public.broker_orders ADD COLUMN IF NOT EXISTS account_id uuid;
ALTER TABLE public.broker_orders ADD COLUMN IF NOT EXISTS strategy_id uuid;
ALTER TABLE public.broker_orders ADD COLUMN IF NOT EXISTS needs_approval boolean NOT NULL DEFAULT false;
ALTER TABLE public.broker_orders ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE public.broker_orders ADD COLUMN IF NOT EXISTS level_index integer NOT NULL DEFAULT 0;
GRANT SELECT, UPDATE ON public.broker_orders TO authenticated;

-- قفل موجودی مجازی: رزرو اتمیک سرمایه یک استراتژی
CREATE OR REPLACE FUNCTION public.reserve_strategy_capital(_strategy_id uuid, _amount numeric)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  avail numeric;
BEGIN
  SELECT allocated_capital - reserved_capital INTO avail
  FROM public.strategies WHERE id = _strategy_id FOR UPDATE;
  IF avail IS NULL OR avail < _amount THEN
    RETURN false;
  END IF;
  UPDATE public.strategies
     SET reserved_capital = reserved_capital + _amount, updated_at = now()
   WHERE id = _strategy_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_strategy_capital(_strategy_id uuid, _amount numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.strategies
     SET reserved_capital = GREATEST(reserved_capital - _amount, 0), updated_at = now()
   WHERE id = _strategy_id;
END;
$$;