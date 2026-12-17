import { describe, expect, it } from 'vitest'
import { calculateStreak, dateKey, dayCompletion, isScheduled, shiftDate, upsertEntry } from './habits'
import type { Habit, Schedule } from '../types'
const make = (schedule: Schedule, dates: string[]): Habit => ({
  id: 'x',
  title: 'x',
  icon: 'x',
  color: '#000',
  period: 'Утро',
  type: 'boolean',
  target: 1,
  unit: '',
  createdAt: '2024-01-01',
  schedule,
  entries: dates.map((date) => ({ date, value: 1, completed: true, updatedAt: date })),
})
describe('scheduling and streaks', () => {
  it('uses local leap-day keys', () => expect(dateKey(new Date(2024, 1, 29))).toBe('2024-02-29'))
  it('crosses a year boundary', () => expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31'))
  it('does not break a weekday streak on weekends', () => {
    const h = make({ type: 'weekdays', days: [1, 2, 3, 4, 5], startDate: '2026-01-01' }, [
      '2026-08-07',
      '2026-08-10',
    ])
    expect(calculateStreak(h, new Date(2026, 7, 10))).toBe(2)
  })
  it('supports interval schedules', () => {
    const s: Schedule = { type: 'interval', days: [], interval: 3, startDate: '2026-08-01' }
    expect(isScheduled(s, '2026-08-07')).toBe(true)
    expect(isScheduled(s, '2026-08-08')).toBe(false)
  })
  it('upserts an entry without duplicates', () => {
    const h = make({ type: 'daily', days: [], startDate: '2026-01-01' }, [])
    const next = upsertEntry(upsertEntry(h, '2026-08-12', 1), '2026-08-12', 0)
    expect(next.entries).toHaveLength(1)
    expect(next.entries[0].completed).toBe(false)
  })
  it('calculates completion from scheduled habits only', () => {
    const s: Schedule = { type: 'weekdays', days: [3], startDate: '2026-01-01' }
    expect(dayCompletion([make(s, ['2026-08-12'])], '2026-08-12')).toBe(100)
  })
})
