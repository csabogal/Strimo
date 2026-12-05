import { describe, expect, it } from 'vitest'
import { createIdempotencyKey, createStablePayloadSignature } from '../idempotency'

describe('idempotency helpers', () => {
  it('genera llaves únicas con prefijo', () => {
    const k1 = createIdempotencyKey('proof')
    const k2 = createIdempotencyKey('proof')

    expect(k1.startsWith('proof-')).toBe(true)
    expect(k2.startsWith('proof-')).toBe(true)
    expect(k1).not.toBe(k2)
  })

  it('produce firmas determinísticas para el mismo payload y distintas si cambia', () => {
    const s1 = createStablePayloadSignature(['tok-1', 'ref-123', ''])
    const s2 = createStablePayloadSignature(['tok-1', 'ref-123', ''])
    const s3 = createStablePayloadSignature(['tok-1', 'ref-999', ''])

    expect(s1).toBe(s2)
    expect(s1).not.toBe(s3)
  })
})
