ALTER TABLE public.broker_accounts
  ADD COLUMN IF NOT EXISTS broker text NOT NULL DEFAULT 'etebartaban';