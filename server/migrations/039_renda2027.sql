-- "Renda 2027" (/extraoficialrend): cadastros do quiz, visitas e link do grupo (aditivo, idempotente).
CREATE TABLE IF NOT EXISTS public.renda2027_settings (
  id integer PRIMARY KEY DEFAULT 1,
  group_link text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT renda2027_settings_single CHECK (id = 1)
);
INSERT INTO public.renda2027_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.renda2027_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  email text NOT NULL,
  whatsapp text NOT NULL UNIQUE,
  tem_computador boolean NOT NULL DEFAULT false,
  group_released boolean NOT NULL DEFAULT false,
  ip text,
  country text,
  region text,
  city text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS renda2027_leads_created_idx ON public.renda2027_leads (created_at DESC);

CREATE TABLE IF NOT EXISTS public.renda2027_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL DEFAULT '',
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS renda2027_visits_created_idx ON public.renda2027_visits (created_at DESC);

ALTER TABLE public.renda2027_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renda2027_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renda2027_visits ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.renda2027_settings TO service_role;
    GRANT ALL ON public.renda2027_leads TO service_role;
    GRANT ALL ON public.renda2027_visits TO service_role;
  END IF;
END $$;
