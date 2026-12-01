-- Página /ferramentass e aba Visitantes no /admin (aditivo, idempotente).
CREATE TABLE IF NOT EXISTS public.ferramentass_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pixel_id text NOT NULL DEFAULT '',
  pixel_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ferramentass_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL DEFAULT '',
  event_type text NOT NULL,
  ip text,
  country text,
  region text,
  city text,
  path text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ferramentass_events_created_idx ON public.ferramentass_events (created_at DESC);
CREATE INDEX IF NOT EXISTS ferramentass_events_type_idx ON public.ferramentass_events (event_type);
CREATE INDEX IF NOT EXISTS ferramentass_events_ip_idx ON public.ferramentass_events (ip);

ALTER TABLE public.ferramentass_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ferramentass_events ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.ferramentass_settings TO service_role;
    GRANT ALL ON public.ferramentass_events TO service_role;
  END IF;
END $$;