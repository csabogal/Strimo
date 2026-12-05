/**
 * Utilidades monetarias para pesos colombianos (COP) sin decimales flotantes.
 * Política de redondeo: hacia arriba al múltiplo de $100 COP más cercano.
 */

export const roundUpCOP100 = (amount: number): number => {
  if (!Number.isFinite(amount) || amount <= 0) return 0
  return Math.ceil(amount / 100) * 100
}

export const normalizeCOP = (amount: number): number => {
  if (!Number.isFinite(amount) || amount <= 0) return 0
  return Math.round(amount)
}

export const calculateEqualShareCOP = (totalCost: number, subscribersCount: number): number => {
  if (!Number.isFinite(totalCost) || totalCost <= 0 || subscribersCount <= 0) return 0
  return roundUpCOP100(totalCost / subscribersCount)
}

export const formatCOP = (amount: number): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(normalizeCOP(amount))

export const formatCOPPlain = (amount: number): string =>
  formatCOP(amount).replace(/\u00a0/g, ' ')

/**
 * Calcula el ahorro mensual total al compartir plataformas frente a pagarlas individualmente.
 */
export const calculateMonthlySavings = (
  items: { platformCost: number; chargeAmount: number }[],
): number =>
  items.reduce((sum, item) => {
    const cost = normalizeCOP(item.platformCost)
    const charge = normalizeCOP(item.chargeAmount)
    return sum + Math.max(0, cost - charge)
  }, 0)
