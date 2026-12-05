import { describe, expect, it } from 'vitest'
import {
  calculateEqualShareCOP,
  calculateMonthlySavings,
  formatCOPPlain,
  normalizeCOP,
  roundUpCOP100,
} from '../money'

describe('money utilities (COP entero múltiplo de 100)', () => {
  it('redondea hacia arriba al múltiplo de 100 más cercano', () => {
    expect(roundUpCOP100(6666.6667)).toBe(6700)
    expect(roundUpCOP100(16666.6667)).toBe(16700)
    expect(roundUpCOP100(6000)).toBe(6000)
    expect(roundUpCOP100(22500)).toBe(22500)
    expect(roundUpCOP100(22501)).toBe(22600)
    expect(roundUpCOP100(0)).toBe(0)
    expect(roundUpCOP100(-500)).toBe(0)
  })

  it('calcula cuotas equitativas sin decimales', () => {
    expect(calculateEqualShareCOP(20000, 3)).toBe(6700)
    expect(calculateEqualShareCOP(50000, 3)).toBe(16700)
    expect(calculateEqualShareCOP(30000, 5)).toBe(6000)
    expect(calculateEqualShareCOP(45000, 2)).toBe(22500)
    expect(calculateEqualShareCOP(20000, 0)).toBe(0)
  })

  it('normaliza y formatea COP sin decimales', () => {
    expect(normalizeCOP(30500.4)).toBe(30500)
    expect(formatCOPPlain(6700)).toBe('$ 6.700')
    expect(formatCOPPlain(30500)).toBe('$ 30.500')
  })

  it('calcula el ahorro mensual al compartir suscripciones', () => {
    expect(
      calculateMonthlySavings([
        { platformCost: 24000, chargeAmount: 6000 },
        { platformCost: 20000, chargeAmount: 5000 },
      ]),
    ).toBe(33000)
    expect(calculateMonthlySavings([{ platformCost: 15000, chargeAmount: 18000 }])).toBe(0)
    expect(calculateMonthlySavings([])).toBe(0)
  })
})
