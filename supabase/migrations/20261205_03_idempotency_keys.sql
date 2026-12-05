-- 1. Tabla de llaves de idempotencia (patrón SHA-256 request_hash + replay)
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
    scope TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    request_hash TEXT NOT NULL,
    response_status INTEGER NOT NULL DEFAULT 200,
    response_body JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (scope, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at
    ON public.idempotency_keys (created_at DESC);

ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own idempotency_keys" ON public.idempotency_keys;
CREATE POLICY "Users manage own idempotency_keys"
    ON public.idempotency_keys
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 2. Actualizar record_charges_payment para soportar p_idempotency_key sin ambigüedad de sobrecarga
DROP FUNCTION IF EXISTS public.record_charges_payment(UUID[], TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.record_charges_payment(
    p_charge_ids UUID[],
    p_method TEXT DEFAULT 'manual',
    p_notes TEXT DEFAULT 'Pago registrado desde Dashboard',
    p_idempotency_key TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER := 0;
    v_key TEXT := NULLIF(trim(COALESCE(p_idempotency_key, '')), '');
    v_scope TEXT;
    v_canonical TEXT;
    v_hash TEXT;
    v_existing public.idempotency_keys%ROWTYPE;
    v_sorted_ids TEXT;
BEGIN
    IF v_key IS NOT NULL THEN
        v_scope := 'record_payment:' || auth.uid()::text;

        SELECT COALESCE(string_agg(id::text, ',' ORDER BY id::text), '')
        INTO v_sorted_ids
        FROM unnest(p_charge_ids) AS id;

        v_canonical := v_sorted_ids || '|' || COALESCE(p_method, '') || '|' || COALESCE(p_notes, '');
        v_hash := encode(sha256(convert_to(v_canonical, 'UTF8')), 'hex');

        SELECT * INTO v_existing
        FROM public.idempotency_keys
        WHERE scope = v_scope
          AND idempotency_key = v_key;

        IF FOUND THEN
            IF v_existing.request_hash <> v_hash THEN
                RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: La llave Idempotency-Key ya fue usada con otros cobros.';
            END IF;
            RETURN COALESCE((v_existing.response_body->>'paid_count')::INTEGER, 0);
        END IF;
    END IF;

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

    IF v_key IS NOT NULL THEN
        INSERT INTO public.idempotency_keys (
            scope,
            idempotency_key,
            user_id,
            request_hash,
            response_status,
            response_body
        )
        VALUES (
            v_scope,
            v_key,
            auth.uid(),
            v_hash,
            200,
            jsonb_build_object('paid_count', COALESCE(v_count, 0))
        )
        ON CONFLICT (scope, idempotency_key) DO NOTHING;

        IF NOT FOUND THEN
            SELECT * INTO v_existing
            FROM public.idempotency_keys
            WHERE scope = v_scope
              AND idempotency_key = v_key;

            IF FOUND THEN
                IF v_existing.request_hash <> v_hash THEN
                    RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: La llave Idempotency-Key ya fue usada con otros cobros.';
                END IF;
                RETURN COALESCE((v_existing.response_body->>'paid_count')::INTEGER, 0);
            END IF;
        END IF;
    END IF;

    RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_charges_payment(UUID[], TEXT, TEXT, TEXT) TO authenticated;
