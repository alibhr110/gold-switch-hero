CREATE TABLE public.cc_snapshot (
  id text PRIMARY KEY,
  rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.cc_snapshot TO authenticated;
GRANT ALL ON public.cc_snapshot TO service_role;

ALTER TABLE public.cc_snapshot ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated can read cc snapshot"
ON public.cc_snapshot FOR SELECT TO authenticated USING (true);