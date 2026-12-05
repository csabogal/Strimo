const SHORT_MONTHS_ES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
] as const

export interface RotationMemberInput {
  member_id: string
  rotation_order: number | null
}

export interface RotationScheduleEntry {
  memberId: string
  rotationOrder: number
  nextMonth: number
  nextYear: number
  nextMonthLabel: string
  isCurrentMonth: boolean
}

export const getRotationPayerIndex = (year: number, month: number, totalSubscribers: number): number => {
  if (totalSubscribers <= 0) return -1
  const globalMonthIndex = year * 12 + (month - 1)
  return ((globalMonthIndex % totalSubscribers) + totalSubscribers) % totalSubscribers
}

const sortByRotationOrder = <T extends RotationMemberInput>(members: T[]): T[] =>
  [...members].sort((a, b) => (a.rotation_order ?? Number.MAX_SAFE_INTEGER) - (b.rotation_order ?? Number.MAX_SAFE_INTEGER))

export const formatMonthYearShort = (month: number, year: number): string => {
  const label = SHORT_MONTHS_ES[((month - 1) % 12 + 12) % 12]
  return `${label} ${year}`
}

/**
 * Calcula para cada miembro en rotación el próximo mes y año en que le corresponde pagar,
 * empezando desde el mes/año de referencia (`referenceDate` o fecha actual).
 */
export const getRotationSchedule = (
  members: RotationMemberInput[],
  referenceDate: Date = new Date(),
): RotationScheduleEntry[] => {
  if (members.length === 0) return []

  const ordered = sortByRotationOrder(members)
  const total = ordered.length
  const baseMonth = referenceDate.getMonth() + 1
  const baseYear = referenceDate.getFullYear()
  const basePayerIndex = getRotationPayerIndex(baseYear, baseMonth, total)

  return ordered.map((member, index) => {
    const offsetMonths = (index - basePayerIndex + total) % total
    const zeroBasedMonth = baseMonth - 1 + offsetMonths
    const nextYear = baseYear + Math.floor(zeroBasedMonth / 12)
    const nextMonth = (zeroBasedMonth % 12) + 1

    return {
      memberId: member.member_id,
      rotationOrder: member.rotation_order ?? index + 1,
      nextMonth,
      nextYear,
      nextMonthLabel: formatMonthYearShort(nextMonth, nextYear),
      isCurrentMonth: offsetMonths === 0,
    }
  })
}

export const getCurrentAndNextRotationPayer = <T extends RotationMemberInput>(
  members: T[],
  referenceDate: Date = new Date(),
): { current: RotationScheduleEntry | null; next: RotationScheduleEntry | null } => {
  const schedule = getRotationSchedule(members, referenceDate)
  if (schedule.length === 0) {
    return { current: null, next: null }
  }

  const current = schedule.find((item) => item.isCurrentMonth) ?? null
  const nextDate = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1)
  const nextSchedule = getRotationSchedule(members, nextDate)
  const next = nextSchedule.find((item) => item.isCurrentMonth) ?? null

  return { current, next }
}
