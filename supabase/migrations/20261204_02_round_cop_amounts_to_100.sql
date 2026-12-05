-- Migración 2: Redondear hacia arriba a múltiplo de $100 COP en montos fraccionados y recalcular cuotas equal

WITH sub_counts AS (
    SELECT platform_id, count(*) AS cnt
    FROM public.member_subscriptions
    GROUP BY platform_id
)
UPDATE public.member_subscriptions ms
SET share_cost = CEIL((p.cost / sc.cnt)::numeric / 100.0) * 100
FROM public.platforms p
JOIN sub_counts sc ON sc.platform_id = p.id
WHERE ms.platform_id = p.id
  AND p.payment_strategy = 'equal'
  AND sc.cnt > 0;

UPDATE public.charges
SET amount = CEIL(amount::numeric / 100.0) * 100
WHERE amount <> floor(amount);

UPDATE public.payment_history
SET amount_paid = CEIL(amount_paid::numeric / 100.0) * 100
WHERE amount_paid <> floor(amount_paid);
