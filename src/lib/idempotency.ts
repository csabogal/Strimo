/**
 * Utilidades de idempotencia del lado del cliente (patrón Idempotency-Key).
 */

export const createIdempotencyKey = (prefix = 'strimo'): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export const createStablePayloadSignature = (parts: unknown[]): string =>
  JSON.stringify(parts)
