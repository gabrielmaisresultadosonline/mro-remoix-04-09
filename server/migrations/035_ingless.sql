-- Isolated English offer; additive and repeatable, preserving existing products.
CREATE TABLE IF NOT EXISTS public.ingless_settings (
 id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
 hero_video_url text, hero_hls_url text, content_video_url text, content_hls_url text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ingless_settings TO service_role;
ALTER TABLE public.ingless_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.ingless_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.ingless_visits (
 id uuid PRIMARY KEY, ip text, country text, region text, city text, user_agent text,
 created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ingless_visits TO service_role;
ALTER TABLE public.ingless_visits ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS ingless_visits_last_seen ON public.ingless_visits(last_seen_at DESC);
CREATE TABLE IF NOT EXISTS public.ingless_video_views (
 visit_id uuid NOT NULL REFERENCES public.ingless_visits(id), slot text NOT NULL CHECK(slot IN ('hero','content')),
 video_key text NOT NULL, position_seconds numeric NOT NULL DEFAULT 0,
 watched_seconds numeric NOT NULL DEFAULT 0, duration_seconds numeric NOT NULL DEFAULT 0,
 last_seen_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(visit_id,slot,video_key)
);
GRANT ALL ON public.ingless_video_views TO service_role;
ALTER TABLE public.ingless_video_views ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS public.ingless_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, username text NOT NULL,
 phone text, plan_type text NOT NULL CHECK(plan_type IN ('monthly','annual')), amount numeric NOT NULL,
 currency text NOT NULL DEFAULT 'usd' CHECK(currency='usd'), status text NOT NULL DEFAULT 'pending',
 stripe_session_id text UNIQUE, stripe_subscription_id text, paid_at timestamptz, expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ingless_orders TO service_role;
ALTER TABLE public.ingless_orders ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS ingless_orders_subscription ON public.ingless_orders(stripe_subscription_id);
CREATE TABLE IF NOT EXISTS public.ingless_payments (
 payment_key text PRIMARY KEY, order_id uuid NOT NULL REFERENCES public.ingless_orders(id),
 event_id text NOT NULL UNIQUE, amount numeric NOT NULL, meta_sent boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ingless_payments TO service_role;
ALTER TABLE public.ingless_payments ENABLE ROW LEVEL SECURITY;
