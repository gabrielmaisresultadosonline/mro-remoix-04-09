-- "Site Oficial" (/ferramentamropromo): visitas, cliques e cadastros do quiz do grupo (aditivo, idempotente).
CREATE TABLE IF NOT EXISTS public.site_oficial_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL DEFAULT '',
  event_type text NOT NULL,
  ref_email text,
  ref_phone text,
  ip text,
  country text,
  region text,
  city text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_oficial_events_created_idx ON public.site_oficial_events (created_at DESC);
CREATE INDEX IF NOT EXISTS site_oficial_events_type_idx ON public.site_oficial_events (event_type);
CREATE INDEX IF NOT EXISTS site_oficial_events_visitor_idx ON public.site_oficial_events (visitor_id);

CREATE TABLE IF NOT EXISTS public.site_oficial_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL DEFAULT '',
  has_business boolean NOT NULL DEFAULT false,
  instagram text NOT NULL,
  whatsapp text NOT NULL UNIQUE,
  ip text,
  country text,
  region text,
  city text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_oficial_leads_created_idx ON public.site_oficial_leads (created_at DESC);

ALTER TABLE public.site_oficial_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_oficial_leads ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.site_oficial_events TO service_role;
    GRANT ALL ON public.site_oficial_leads TO service_role;
  END IF;
END $$;
