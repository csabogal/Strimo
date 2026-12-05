import { supabase } from './supabase'
import { calculateEqualShareCOP, normalizeCOP } from './money'
import { getRotationPayerIndex } from './rotation'
import type { Database } from './database.types'

type PlatformRow = Database['public']['Tables']['platforms']['Row']
type ChargeInsert = Database['public']['Tables']['charges']['Insert']

export interface PlannedChargeItem {
  platformId: string
  platformName: string
  memberId: string
  memberName: string
  amount: number
  dueDate: string
  strategy: 'equal' | 'rotation'
}

export interface MonthlyChargesPreview {
  month: number
  year: number
  toCreate: PlannedChargeItem[]
  skippedExistingCount: number
  totalAmount: number
}

const buildDueDateIso = (year: number, month: number, billingCycle: string | null): string => {
  const cycleDay = Math.max(1, Math.min(31, Number.parseInt(billingCycle || '1', 10) || 1))
  const daysInMonth = new Date(year, month, 0).getDate()
  const actualDay = Math.min(cycleDay, daysInMonth)
  return `${year}-${String(month).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`
}

export const previewMonthlyCharges = async (month: number, year: number): Promise<MonthlyChargesPreview> => {
  const [{ data: platforms, error: pError }, { data: subs, error: sError }, { data: existing, error: eError }] =
    await Promise.all([
      supabase.from('platforms').select('*').order('name'),
      supabase
        .from('member_subscriptions')
        .select('platform_id, member_id, rotation_order, members(name)')
        .order('rotation_order', { ascending: true }),
      supabase
        .from('charges')
        .select('platform_id, member_id')
        .eq('month', month)
        .eq('year', year),
    ])

  if (pError) throw pError
  if (sError) throw sError
  if (eError) throw eError

  const existingPairs = new Set(
    (existing ?? [])
      .filter((c) => c.platform_id && c.member_id)
      .map((c) => `${c.platform_id}:${c.member_id}`),
  )

  const subsByPlatform = new Map<
    string,
    { platform_id: string; member_id: string; rotation_order: number | null; memberName: string }[]
  >()

  for (const sub of subs ?? []) {
    const memberObj = sub.members as unknown as { name?: string } | null
    const list = subsByPlatform.get(sub.platform_id) ?? []
    list.push({
      platform_id: sub.platform_id,
      member_id: sub.member_id,
      rotation_order: sub.rotation_order,
      memberName: memberObj?.name ?? 'Miembro',
    })
    subsByPlatform.set(sub.platform_id, list)
  }

  const toCreate: PlannedChargeItem[] = []
  let skippedExistingCount = 0

  for (const platform of (platforms ?? []) as PlatformRow[]) {
    const platformSubs = subsByPlatform.get(platform.id) ?? []
    if (platformSubs.length === 0) continue

    const dueDate = buildDueDateIso(year, month, platform.billing_cycle)
    const strategy = platform.payment_strategy === 'rotation' ? 'rotation' : 'equal'

    if (strategy === 'equal') {
      const share = calculateEqualShareCOP(Number(platform.cost), platformSubs.length)
      for (const sub of platformSubs) {
        const key = `${platform.id}:${sub.member_id}`
        if (existingPairs.has(key)) {
          skippedExistingCount++
          continue
        }
        toCreate.push({
          platformId: platform.id,
          platformName: platform.name,
          memberId: sub.member_id,
          memberName: sub.memberName,
          amount: share,
          dueDate,
          strategy: 'equal',
        })
      }
    } else {
      const payerIndex = getRotationPayerIndex(year, month, platformSubs.length)
      const payerSub = platformSubs[payerIndex]
      if (!payerSub) continue

      const key = `${platform.id}:${payerSub.member_id}`
      if (existingPairs.has(key)) {
        skippedExistingCount++
        continue
      }

      toCreate.push({
        platformId: platform.id,
        platformName: platform.name,
        memberId: payerSub.member_id,
        memberName: payerSub.memberName,
        amount: normalizeCOP(Number(platform.cost)),
        dueDate,
        strategy: 'rotation',
      })
    }
  }

  const totalAmount = toCreate.reduce((sum, item) => sum + item.amount, 0)

  return {
    month,
    year,
    toCreate,
    skippedExistingCount,
    totalAmount,
  }
}

export const generateMonthlyCharges = async (
  month: number,
  year: number,
): Promise<{ created: number; skipped: number }> => {
  const preview = await previewMonthlyCharges(month, year)

  if (preview.toCreate.length === 0) {
    return { created: 0, skipped: preview.skippedExistingCount }
  }

  const payload: ChargeInsert[] = preview.toCreate.map((item) => ({
    member_id: item.memberId,
    platform_id: item.platformId,
    amount: item.amount,
    month,
    year,
    due_date: item.dueDate,
    status: 'pending',
  }))

  const { error } = await supabase.from('charges').insert(payload)
  if (error) throw error

  return {
    created: payload.length,
    skipped: preview.skippedExistingCount,
  }
}
