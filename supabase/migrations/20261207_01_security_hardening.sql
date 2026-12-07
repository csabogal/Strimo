-- 1. Restringir bucket público payment-qr a imágenes válidas y máximo 2 MB
UPDATE storage.buckets
SET file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'payment-qr';

-- 2. Índice único parcial para impedir duplicados concurrentes de comprobantes en revisión
CREATE UNIQUE INDEX IF NOT EXISTS uniq_pending_proof_per_link
    ON public.payment_proofs (payment_link_id)
    WHERE status = 'pending_review' AND payment_link_id IS NOT NULL;
