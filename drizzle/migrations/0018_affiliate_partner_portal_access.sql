ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'partner';

ALTER TABLE public.affiliate_partners ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_partners_user_id_key ON public.affiliate_partners (user_id) WHERE user_id IS NOT NULL;
COMMENT ON COLUMN public.affiliate_partners.user_id IS 'Konto logowania partnera do panelu partnera (rola partner).';