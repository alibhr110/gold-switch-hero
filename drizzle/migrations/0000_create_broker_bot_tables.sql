-- Bot control settings (single row)
CREATE TABLE public.bot_settings (
  id text PRIMARY KEY,
  live_enabled boolean NOT NULL DEFAULT false,
  emergency_stop boolean NOT NULL DEFAULT false,
  max_order_value numeric NOT NULL DEFAULT 10000000,
  max_orders_per_day integer NOT NULL DEFAULT 10,
  max_price_dev_pct numeric NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bot_settings TO anon, authenticated;
GRANT ALL ON public.bot_settings TO service_role;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bot_settings public read" ON public.bot_settings FOR SELECT USING (true);

INSERT INTO public.bot_settings (id) VALUES ('main');

-- Broker orders queue
CREATE TABLE public.broker_orders (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  finished_at timestamptz,
  source text NOT NULL,
  symbol text NOT NULL,
  side text NOT NULL,
  quantity numeric NOT NULL,
  price numeric NOT NULL,
  order_value numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  broker_order_id text,
  error text,
  raw_response jsonb
);
CREATE INDEX broker_orders_status_idx ON public.broker_orders (status, created_at);
GRANT SELECT ON public.broker_orders TO anon, authenticated;
GRANT ALL ON public.broker_orders TO service_role;
ALTER TABLE public.broker_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "broker_orders public read" ON public.broker_orders FOR SELECT USING (true);

-- Bot session / health
CREATE TABLE public.broker_session (
  id text PRIMARY KEY,
  logged_in boolean NOT NULL DEFAULT false,
  last_login_at timestamptz,
  last_seen_at timestamptz,
  last_error text,
  note text
);
GRANT SELECT ON public.broker_session TO anon, authenticated;
GRANT ALL ON public.broker_session TO service_role;
ALTER TABLE public.broker_session ENABLE ROW LEVEL SECURITY;
CREATE POLICY "broker_session public read" ON public.broker_session FOR SELECT USING (true);

INSERT INTO public.broker_session (id) VALUES ('main');