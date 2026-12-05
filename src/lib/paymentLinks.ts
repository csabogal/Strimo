import { supabase } from './supabase'

export const createPaymentLink = async (memberId: string, chargeIds: string[]): Promise<string | null> => {
  if (!memberId || chargeIds.length === 0) return null

  const token = crypto.randomUUID().replaceAll('-', '')
  const { error } = await supabase.from('payment_links').insert({
    token,
    member_id: memberId,
    charge_ids: chargeIds,
  })

  if (error) {
    console.error('Error creando enlace de pago:', error.message)
    return null
  }

  return `${window.location.origin}/pagar/${token}`
}
