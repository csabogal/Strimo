import { describe, expect, it } from 'vitest'
import { getCurrentAndNextRotationPayer, getRotationPayerIndex, getRotationSchedule } from '../rotation'

describe('rotation schedule', () => {
  const spotifyMembers = [
    { member_id: 'aldo', rotation_order: 1 },
    { member_id: 'franky', rotation_order: 2 },
    { member_id: 'diego', rotation_order: 3 },
    { member_id: 'camilo', rotation_order: 4 },
    { member_id: 'viviana', rotation_order: 5 },
    { member_id: 'camila', rotation_order: 6 },
  ]

  it('calcula el índice rotativo mensual determinístico', () => {
    // Dic 2026: (2026 * 12 + 11) % 6 = 24323 % 6 = 5 -> Camila (index 5)
    expect(getRotationPayerIndex(2026, 12, 6)).toBe(5)
    // Ene 2027: (2027 * 12 + 0) % 6 = 24324 % 6 = 0 -> Aldo (index 0)
    expect(getRotationPayerIndex(2027, 1, 6)).toBe(0)
  })

  it('asigna el mes correcto a cada miembro y avanza año al cruzar diciembre', () => {
    const ref = new Date(2026, 11, 4) // 4 Dic 2026
    const schedule = getRotationSchedule(spotifyMembers, ref)

    expect(schedule).toHaveLength(6)
    expect(schedule.find((s) => s.memberId === 'camila')).toMatchObject({
      nextMonth: 12,
      nextYear: 2026,
      nextMonthLabel: 'Dic 2026',
      isCurrentMonth: true,
    })
    expect(schedule.find((s) => s.memberId === 'aldo')).toMatchObject({
      nextMonth: 1,
      nextYear: 2027,
      nextMonthLabel: 'Ene 2027',
      isCurrentMonth: false,
    })
    expect(schedule.find((s) => s.memberId === 'viviana')).toMatchObject({
      nextMonth: 5,
      nextYear: 2027,
      nextMonthLabel: 'May 2027',
      isCurrentMonth: false,
    })
  })

  it('actualiza los meses al reordenar turnos y devuelve actual/siguiente', () => {
    const reordered = [
      { member_id: 'camilo', rotation_order: 1 },
      { member_id: 'aldo', rotation_order: 2 },
    ]
    const ref = new Date(2026, 11, 4) // (2026*12+11)%2 = 1 -> aldo
    const { current, next } = getCurrentAndNextRotationPayer(reordered, ref)
    expect(current?.memberId).toBe('aldo')
    expect(next?.memberId).toBe('camilo')
    expect(next?.nextMonthLabel).toBe('Ene 2027')
  })
})
