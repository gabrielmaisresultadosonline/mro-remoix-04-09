-- Pixel isolado da página /extrarendz; preserva cadastros, visitas e configurações.
ALTER TABLE public.extrarendz_settings
  ADD COLUMN IF NOT EXISTS pixel_id text NOT NULL DEFAULT '569414052132145',
  ADD COLUMN IF NOT EXISTS pixel_enabled boolean NOT NULL DEFAULT true;
