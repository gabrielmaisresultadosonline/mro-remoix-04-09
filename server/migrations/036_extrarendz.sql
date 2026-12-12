-- Evento /extrarendz: estrutura isolada, aditiva e repetível.
CREATE TABLE IF NOT EXISTS public.extrarendz_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_date date NOT NULL DEFAULT '2026-12-15',
  group_link text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.extrarendz_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.extrarendz_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.extrarendz_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  email text NOT NULL,
  whatsapp text NOT NULL,
  tem_computador boolean NOT NULL,
  group_released boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.extrarendz_leads ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS extrarendz_leads_created_at ON public.extrarendz_leads (created_at DESC);

CREATE TABLE IF NOT EXISTS public.extrarendz_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.extrarendz_visits ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS extrarendz_visits_created_at ON public.extrarendz_visits (created_at DESC);
CREATE INDEX IF NOT EXISTS extrarendz_visits_visitor_id ON public.extrarendz_visits (visitor_id);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.extrarendz_settings TO service_role;
    GRANT ALL ON public.extrarendz_leads TO service_role;
    GRANT ALL ON public.extrarendz_visits TO service_role;
  END IF;
END $$;
