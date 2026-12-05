import { formatCOPPlain } from './money'

export interface WhatsAppMessageParams {
  memberName: string
  charges: { platformName: string; amount: number }[]
  totalAmount: number
  dueDate: string
  brebKey?: string | null
  paymentUrl?: string | null
}

export const generateWhatsAppMessage = ({
  memberName,
  charges,
  totalAmount,
  dueDate,
  brebKey,
  paymentUrl,
}: WhatsAppMessageParams): string => {
  const lines = charges.map((c) => `• *${c.platformName}:* ${formatCOPPlain(c.amount)}`).join('\n')

  const sections = [
    `*STRIMO · Recordatorio de pago*`,
    `¡Hola ${memberName}! Te comparto el resumen de tus suscripciones pendientes 👋`,
    lines,
    `💰 *Total a pagar:* ${formatCOPPlain(totalAmount)}\n📅 *Fecha límite:* ${dueDate}`,
  ]

  if (brebKey) {
    sections.push(`🔑 *Llave Bre-B:* ${brebKey}`)
  }

  if (paymentUrl) {
    sections.push(`🔗 *Ver detalle y escanear QR:*\n${paymentUrl}`)
  }

  sections.push('Cuando hagas la transferencia me confirmas porfa. ¡Gracias! 🙌')

  return sections.join('\n\n')
}
