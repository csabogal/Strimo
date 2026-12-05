-- Agrega historial reciente de pagos del miembro al RPC público /pagar/:token (sin exponer PII)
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
    v_recent_payments JSONB;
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

    RETURN jsonb_build_object(
        'collector_name', COALESCE(v_settings.display_name, 'Administrador Strimo'),
        'breb_key', v_settings.breb_key,
        'qr_image_url', v_settings.qr_image_url,
        'member_name', COALESCE(v_member_name, 'Suscriptor'),
        'charges', v_charges,
        'total_pending', v_total_pending,
        'recent_payments', v_recent_payments,
        'expires_at', v_link.expires_at
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_payment_details(TEXT) TO anon, authenticated;
