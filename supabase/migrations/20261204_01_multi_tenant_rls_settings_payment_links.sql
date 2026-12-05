-- Migración 1: Multi-tenant (user_id + RLS estricto), user_settings, payment_links, RPCs y Storage payment-qr

-- 1. Agregar user_id a las 5 tablas principales y asignar data existente a camilo.sabogal@hotmail.com
ALTER TABLE public.members ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.platforms ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.member_subscriptions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.charges ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.payment_history ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

UPDATE public.members SET user_id = 'd78a8420-e641-4925-a853-9b2026383636' WHERE user_id IS NULL;
UPDATE public.platforms SET user_id = 'd78a8420-e641-4925-a853-9b2026383636' WHERE user_id IS NULL;
UPDATE public.member_subscriptions SET user_id = 'd78a8420-e641-4925-a853-9b2026383636' WHERE user_id IS NULL;
UPDATE public.charges SET user_id = 'd78a8420-e641-4925-a853-9b2026383636' WHERE user_id IS NULL;
UPDATE public.payment_history SET user_id = 'd78a8420-e641-4925-a853-9b2026383636' WHERE user_id IS NULL;

ALTER TABLE public.members ALTER COLUMN user_id SET NOT NULL, ALTER COLUMN user_id SET DEFAULT auth.uid();
ALTER TABLE public.platforms ALTER COLUMN user_id SET NOT NULL, ALTER COLUMN user_id SET DEFAULT auth.uid();
ALTER TABLE public.member_subscriptions ALTER COLUMN user_id SET NOT NULL, ALTER COLUMN user_id SET DEFAULT auth.uid();
ALTER TABLE public.charges ALTER COLUMN user_id SET NOT NULL, ALTER COLUMN user_id SET DEFAULT auth.uid();
ALTER TABLE public.payment_history ALTER COLUMN user_id SET NOT NULL, ALTER COLUMN user_id SET DEFAULT auth.uid();

-- 2. Índices por user_id e índice único parcial para evitar duplicados pendientes
CREATE INDEX IF NOT EXISTS idx_members_user_id ON public.members (user_id);
CREATE INDEX IF NOT EXISTS idx_platforms_user_id ON public.platforms (user_id);
CREATE INDEX IF NOT EXISTS idx_member_subscriptions_user_id ON public.member_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_charges_user_id ON public.charges (user_id);
CREATE INDEX IF NOT EXISTS idx_payment_history_user_id ON public.payment_history (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_charges_unique_pending
ON public.charges (user_id, platform_id, member_id, month, year)
WHERE status = 'pending' AND platform_id IS NOT NULL AND member_id IS NOT NULL;

-- 3. Tabla user_settings (datos de cobro Bre-B y QR por usuario)
CREATE TABLE IF NOT EXISTS public.user_settings (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT,
    breb_key TEXT,
    qr_image_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own settings" ON public.user_settings;
CREATE POLICY "Users manage own settings"
ON public.user_settings
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

INSERT INTO public.user_settings (user_id, display_name, breb_key, qr_image_url)
VALUES (
    'd78a8420-e641-4925-a853-9b2026383636',
    'Camilo Sabogal',
    '3195283936',
    'https://isqxgauxksazmxwstyhs.supabase.co/storage/v1/object/public/payment-qr/d78a8420-e641-4925-a853-9b2026383636/qr-breb.jpeg'
)
ON CONFLICT (user_id) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    breb_key = EXCLUDED.breb_key,
    qr_image_url = EXCLUDED.qr_image_url,
    updated_at = now();

-- 4. Tabla payment_links (enlaces públicos temporales para pagar sin login)
CREATE TABLE IF NOT EXISTS public.payment_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    charge_ids UUID[] NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '45 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_links_user_id ON public.payment_links (user_id);

ALTER TABLE public.payment_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own payment_links" ON public.payment_links;
CREATE POLICY "Users manage own payment_links"
ON public.payment_links
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- 5. RPC público para consultar detalle de pago por token (sin exponer PII)
CREATE OR REPLACE FUNCTION public.get_public_payment_details(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_link public.payment_links%ROWTYPE;
    v_settings public.user_settings%ROWTYPE;
    v_member_name TEXT;
    v_charges JSONB;
    v_total_pending NUMERIC;
BEGIN
    SELECT * INTO v_link
    FROM public.payment_links
    WHERE token = p_token
      AND expires_at > now();

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT * INTO v_settings
    FROM public.user_settings
    WHERE user_id = v_link.user_id;

    SELECT name INTO v_member_name
    FROM public.members
    WHERE id = v_link.member_id
      AND user_id = v_link.user_id;

    SELECT
        COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', c.id,
                    'platform_name', COALESCE(p.name, 'Suscripción'),
                    'amount', c.amount,
                    'due_date', c.due_date,
                    'status', c.status
                )
                ORDER BY c.due_date ASC
            ),
            '[]'::jsonb
        ),
        COALESCE(SUM(CASE WHEN c.status = 'pending' THEN c.amount ELSE 0 END), 0)
    INTO v_charges, v_total_pending
    FROM public.charges c
    LEFT JOIN public.platforms p ON p.id = c.platform_id
    WHERE c.user_id = v_link.user_id
      AND c.id = ANY(v_link.charge_ids);

    RETURN jsonb_build_object(
        'collector_name', COALESCE(v_settings.display_name, 'Administrador Strimo'),
        'breb_key', v_settings.breb_key,
        'qr_image_url', v_settings.qr_image_url,
        'member_name', COALESCE(v_member_name, 'Suscriptor'),
        'charges', v_charges,
        'total_pending', v_total_pending,
        'expires_at', v_link.expires_at
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_payment_details(TEXT) TO anon, authenticated;

-- 6. RPC atómico para registrar pagos desde el Dashboard
CREATE OR REPLACE FUNCTION public.record_charges_payment(
    p_charge_ids UUID[],
    p_method TEXT DEFAULT 'manual',
    p_notes TEXT DEFAULT 'Pago registrado desde Dashboard'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER := 0;
BEGIN
    WITH updated AS (
        UPDATE public.charges
        SET status = 'paid'
        WHERE id = ANY(p_charge_ids)
          AND user_id = auth.uid()
          AND status = 'pending'
        RETURNING id, amount, user_id
    ),
    inserted AS (
        INSERT INTO public.payment_history (charge_id, amount_paid, payment_date, method, notes, user_id)
        SELECT id, amount, now(), p_method, p_notes, user_id
        FROM updated
        RETURNING 1
    )
    SELECT count(*) INTO v_count FROM inserted;

    RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_charges_payment(UUID[], TEXT, TEXT) TO authenticated;

-- 7. Reemplazar bloqueo temporal por políticas multi-tenant estrictas
DO $$
DECLARE
    t TEXT;
    r RECORD;
BEGIN
    FOREACH t IN ARRAY ARRAY['members','platforms','member_subscriptions','charges','payment_history']
    LOOP
        FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t
        LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', r.policyname, t);
        END LOOP;

        EXECUTE format(
            'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
            'Users manage own ' || t,
            t
        );
    END LOOP;
END $$;

-- 8. Bucket público payment-qr y políticas de Storage
INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-qr', 'payment-qr', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read payment-qr" ON storage.objects;
CREATE POLICY "Public read payment-qr"
ON storage.objects
FOR SELECT
USING (bucket_id = 'payment-qr');

DROP POLICY IF EXISTS "Users upload own payment-qr" ON storage.objects;
CREATE POLICY "Users upload own payment-qr"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'payment-qr' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users update own payment-qr" ON storage.objects;
CREATE POLICY "Users update own payment-qr"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'payment-qr' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'payment-qr' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users delete own payment-qr" ON storage.objects;
CREATE POLICY "Users delete own payment-qr"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'payment-qr' AND (storage.foldername(name))[1] = auth.uid()::text);
