-- Garante page_key nas configurações de vídeo da página Euro e índice por IP/data para painel em tempo real.
ALTER TABLE public.euro_page_settings
  ADD COLUMN IF NOT EXISTS page_key text NOT NULL DEFAULT 'euro';

CREATE INDEX IF NOT EXISTS euro_page_visits_ip_created_idx
  ON public.euro_page_visits (ip, created_at DESC);