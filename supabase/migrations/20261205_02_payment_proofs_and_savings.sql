-- 1. Tabla de comprobantes de pago reportados por miembros desde /pagar/:token
CREATE TABLE IF NOT EXISTS public.payment_proofs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    payment_link_id UUID REFERENCES public.payment_links(id) ON DELETE SET NULL,
    charge_ids UUID[] NOT NULL,
    expected_amount NUMERIC NOT NULL DEFAULT 0,
    reference_text TEXT,
    proof_image_path TEXT,
    ai_detected_amount NUMERIC,
    ai_detected_date TEXT,
    ai_detected_reference TEXT,
    ai_confidence TEXT CHECK (ai_confidence IN ('high', 'medium', 'low')),
    ai_notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payment_proofs_user_status
    ON public.payment_proofs (user_id, status, created_at DESC);

ALTER TABLE public.payment_proofs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own payment_proofs" ON public.payment_proofs;
CREATE POLICY "Users manage own payment_proofs"
    ON public.payment_proofs
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 2. Bucket privado payment-proofs y políticas de acceso por carpeta de usuario
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'payment-proofs',
    'payment-proofs',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Users read own payment-proofs" ON storage.objects;
CREATE POLICY "Users read own payment-proofs"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (bucket_id = 'payment-proofs' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users delete own payment-proofs" ON storage.objects;
CREATE POLICY "Users delete own payment-proofs"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (bucket_id = 'payment-proofs' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 3. Actualizar get_public_payment_details con ahorro mensual y comprobante en revisión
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
    v_monthly_savings NUMERIC;
    v_recent_payments JSONB;
    v_pending_proof JSONB;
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
                    'platform_cost', COALESCE(p.cost, c.amount),
                    'amount', c.amount,
                    'due_date', c.due_date,
                    'status', c.status
                )
                ORDER BY c.due_date ASC
            ),
            '[]'::jsonb
        ),
        COALESCE(SUM(CASE WHEN c.status = 'pending' THEN c.amount ELSE 0 END), 0),
        COALESCE(
            SUM(
                CASE
                    WHEN c.status = 'pending' AND COALESCE(p.cost, 0) > c.amount
                    THEN p.cost - c.amount
                    ELSE 0
                END
            ),
            0
        )
    INTO v_charges, v_total_pending, v_monthly_savings
    FROM public.charges c
    LEFT JOIN public.platforms p ON p.id = c.platform_id
    WHERE c.user_id = v_link.user_id
      AND c.id = ANY(v_link.charge_ids);

    SELECT COALESCE(
        jsonb_agg(sub.item),
        '[]'::jsonb
    )
    INTO v_recent_payments
    FROM (
        SELECT jsonb_build_object(
            'id', ph.id,
            'platform_name', COALESCE(p.name, 'Suscripción'),
            'amount_paid', ph.amount_paid,
            'payment_date', ph.payment_date
        ) AS item
        FROM public.payment_history ph
        INNER JOIN public.charges c ON c.id = ph.charge_id
        LEFT JOIN public.platforms p ON p.id = c.platform_id
        WHERE ph.user_id = v_link.user_id
          AND c.member_id = v_link.member_id
        ORDER BY ph.payment_date DESC NULLS LAST, ph.created_at DESC
        LIMIT 12
    ) sub;

    SELECT jsonb_build_object(
        'id', pp.id,
        'status', pp.status,
        'reference_text', pp.reference_text,
        'ai_detected_amount', pp.ai_detected_amount,
        'ai_notes', pp.ai_notes,
        'created_at', pp.created_at
    )
    INTO v_pending_proof
    FROM public.payment_proofs pp
    WHERE pp.user_id = v_link.user_id
      AND pp.member_id = v_link.member_id
      AND pp.status = 'pending_review'
    ORDER BY pp.created_at DESC
    LIMIT 1;

    RETURN jsonb_build_object(
        'collector_name', COALESCE(v_settings.display_name, 'Administrador Strimo'),
        'breb_key', v_settings.breb_key,
        'qr_image_url', v_settings.qr_image_url,
        'member_name', COALESCE(v_member_name, 'Suscriptor'),
        'charges', v_charges,
        'total_pending', v_total_pending,
        'monthly_savings', v_monthly_savings,
        'recent_payments', v_recent_payments,
        'pending_proof', v_pending_proof,
        'expires_at', v_link.expires_at
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_payment_details(TEXT) TO anon, authenticated;

-- 4. RPC para aprobar o rechazar comprobantes reportados
CREATE OR REPLACE FUNCTION public.resolve_payment_proof(
    p_proof_id UUID,
    p_action TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_proof public.payment_proofs%ROWTYPE;
    v_paid_count INTEGER := 0;
BEGIN
    SELECT * INTO v_proof
    FROM public.payment_proofs
    WHERE id = p_proof_id
      AND user_id = auth.uid()
      AND status = 'pending_review';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Comprobante no encontrado o ya fue procesado';
    END IF;

    IF p_action = 'approve' THEN
        SELECT public.record_charges_payment(
            v_proof.charge_ids,
            'breb_proof',
            COALESCE(
                'Aprobado desde comprobante: ' || NULLIF(v_proof.reference_text, ''),
                'Aprobado desde comprobante Bre-B'
            )
        ) INTO v_paid_count;

        UPDATE public.payment_proofs
        SET status = 'approved',
            reviewed_at = now()
        WHERE id = p_proof_id;

        RETURN COALESCE(v_paid_count, 0);
    ELSIF p_action = 'reject' THEN
        UPDATE public.payment_proofs
        SET status = 'rejected',
            reviewed_at = now()
        WHERE id = p_proof_id;

        RETURN 0;
    ELSE
        RAISE EXCEPTION 'Acción inválida';
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_payment_proof(UUID, TEXT) TO authenticated;
