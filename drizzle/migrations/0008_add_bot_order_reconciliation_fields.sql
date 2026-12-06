ALTER TABLE public.broker_orders
  ADD COLUMN IF NOT EXISTS position_before numeric,
  ADD COLUMN IF NOT EXISTS reserved_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ledger_applied boolean NOT NULL DEFAULT false;