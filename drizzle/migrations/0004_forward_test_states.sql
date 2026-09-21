CREATE TABLE public.ft_state (
  id text PRIMARY KEY,
  kind text NOT NULL,
  label text NOT NULL,
  funds text[] NOT NULL,
  band_pct numeric NOT NULL DEFAULT 0.4,
  ma_window integer NOT NULL DEFAULT 20,
  ref_symbol text NOT NULL,
  holding text,
  units numeric NOT NULL DEFAULT 0,
  start_ref_price numeric,
  trades integer NOT NULL DEFAULT 0,
  unit_profit numeric NOT NULL DEFAULT 0,
  started_at timestamptz,
  last_updated timestamptz
);

GRANT SELECT ON public.ft_state TO authenticated;
GRANT ALL ON public.ft_state TO service_role;
ALTER TABLE public.ft_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ft_state readable by authenticated" ON public.ft_state FOR SELECT TO authenticated USING (true);

CREATE TABLE public.ft_trades (
  id bigserial PRIMARY KEY,
  state_id text NOT NULL REFERENCES public.ft_state(id) ON DELETE CASCADE,
  t timestamptz NOT NULL DEFAULT now(),
  from_fund text,
  to_fund text NOT NULL,
  sell_price numeric,
  buy_price numeric NOT NULL,
  units_before numeric,
  units_after numeric NOT NULL,
  dev_pct numeric
);
CREATE INDEX ft_trades_state_t_idx ON public.ft_trades (state_id, t);

GRANT SELECT ON public.ft_trades TO authenticated;
GRANT ALL ON public.ft_trades TO service_role;
ALTER TABLE public.ft_trades ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ft_trades readable by authenticated" ON public.ft_trades FOR SELECT TO authenticated USING (true);