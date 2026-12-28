import { describe, expect, it } from 'vitest'
import { emptyData, parseBackup, csv } from './backup'
import { average, experience, goalProgress, observations, suggestedTime, timeline, habitBreakdown, goalMap } from './analytics'
import { dayStats, plannedOn, streaks, toggleFreeze, upsertEntry, isScheduled } from './habits'
import { pending } from './reminders'
import { recentDays, weekday, weekStart } from './dates'
import type { Habit } from '../types'

const monday = '2026-03-23'
const habit: Habit = {
  id: 'a',
  title: 'Прогулка',
  color: '#7567e8',
  icon: '✦',
  period: 'День',
  type: 'boolean',
  target: 1,
  unit: '',
  createdAt: monday,
  schedule: { type: 'daily', days: [], startDate: monday },
  entries: [],
}
const done = (dates: string[], h = habit) => dates.reduce((result, d) => upsertEntry(result, d, 1), h)
const data = { ...emptyData(), habits: [habit] }
describe('calendar and progress', () => {
  it('uses the actual week across the year boundary', () => {
    expect(weekStart('2026-01-01')).toBe('2025-12-29')
    expect(recentDays('2026-01-01', 3).map(weekday)).toEqual(['Вт', 'Ср', 'Чт'])
  })
  it('handles spring daylight savings without changing the interval', () => {
    expect(isScheduled({ ...habit.schedule, type: 'interval', interval: 7 }, '2026-03-30')).toBe(true)
  })
  it('distinguishes a record from an active streak and leaves today open', () => {
    const h = done([monday, '2026-03-24', '2026-03-26'])
    expect(streaks(h, '2026-03-27')).toEqual({ current: 1, best: 2 })
    expect(streaks(h, '2026-03-28')).toEqual({ current: 0, best: 2 })
  })
  it('protects one gap per habit and week, without awarding XP or sending reminders', () => {
    const h = toggleFreeze(done([monday, '2026-03-25']), '2026-03-24', '2026-03-26')
    expect(streaks(h, '2026-03-26').current).toBe(2)
    expect(experience([h]).xp).toBe(20)
    expect(toggleFreeze(h, '2026-03-26', '2026-03-26')).toBe(h)
    expect(toggleFreeze(h, '2026-03-30', '2026-03-26')).toBe(h)
    expect(pending([h], '2026-03-24')).toEqual([])
    expect(dayStats([h], '2026-03-24').total).toBe(0)
    expect(streaks(toggleFreeze(h, '2026-03-24', '2026-03-26'), '2026-03-26').current).toBe(1)
  })
  it('counts unique days and consecutive weeks for flexible schedules', () => {
    const h = done([monday, monday, '2026-03-25', '2026-03-26'], {
      ...habit,
      schedule: { ...habit.schedule, type: 'weekly', count: 3 },
    })
    expect(plannedOn(h, '2026-03-24', '2026-03-31')).toBe(false)
    expect(plannedOn(h, '2026-03-27', '2026-03-27')).toBe(false)
    expect(plannedOn(h, '2026-03-30', '2026-03-30')).toBe(true)
    expect(streaks(h, '2026-04-02').current).toBe(1)
    expect(streaks(h, '2026-04-06').current).toBe(0)
    const next = done(['2026-03-30', '2026-03-31'], h)
    expect(streaks(toggleFreeze(next, '2026-04-01', '2026-04-02'), '2026-04-06').current).toBe(1)
    expect(streaks(done(['2026-04-01'], next), '2026-04-06').current).toBe(2)
  })
  it('includes past archived days, excludes rest days from averages', () => {
    const h = { ...done([monday]), archived: true, archivedOn: '2026-03-24' }
    expect(average(timeline([h], '2026-03-25', 7))).toBe(100)
    expect(average(timeline([], '2026-03-25', 7))).toBeNull()
  })
  it('calculates XP, level and goal from actual completed entries', () => {
    const h = done(recentDays('2026-04-01', 10))
    expect(experience([h])).toEqual({ level: 2, total: 10, xp: 100, remaining: 100 })
    expect(
      goalProgress(
        { ...data, habits: [h] },
        { id: '1', title: 'Цель', habitIds: ['a'], target: 20, color: '#abc' },
      ).percent,
    ).toBe(50)
    expect(experience([upsertEntry(h, monday, 0)]).level).toBe(1)
  })
  it('derives trends and a local reminder time without counting backfills', () => {
    const h = done(recentDays('2026-04-19', 28))
    h.entries.forEach((e) => {
      e.updatedAt = new Date(e.date + 'T09:30:00').toISOString()
    })
    expect(suggestedTime([h], '2026-04-19')).toBe('09:15')
    expect(observations([h], '2026-04-20').join(' ')).toContain('В выходные')
    h.entries.forEach((e) => {
      e.updatedAt = new Date('2026-04-01T22:30:00').toISOString()
    })
    expect(suggestedTime([h], '2026-04-19')).toBeNull()
  })
})
describe('backup boundary', () => {
  it('deduplicates old demo entries and never imports notification permission', () => {
    const h = done([monday])
    const legacy = {
      ...data,
      version: 2,
      settings: { ...data.settings, notifications: true },
      habits: [{ ...h, entries: [...h.entries, ...h.entries] }],
    }
    const result = parseBackup(JSON.stringify(legacy))
    expect(result.version).toBe(4)
    expect(result.habits[0].entries).toHaveLength(1)
    expect(result.settings).not.toHaveProperty('notifications')
  })
  it('rejects invalid versions, dates, duplicates and malformed JSON', () => {
    for (const bad of [
      null,
      { ...data, version: 5 },
      { ...data, habits: [habit, habit] },
      { ...data, habits: [{ ...habit, createdAt: '2026-02-29' }] },
    ]) {
      expect(() => parseBackup(JSON.stringify(bad))).toThrow()
    }
    expect(() => parseBackup('{')).toThrow()
  })
  it('escapes spreadsheet formulas, commas and quotes', () => {
    expect(csv({ ...data, habits: [{ ...done([monday]), title: '=a,"b"' }] })).toContain(`"'=a,""b"""`)
  })
})

it('rejects duplicate weekly protections and missing goal references', () => {
  const h = toggleFreeze(habit, monday, monday)
  const entries = [...h.entries, { ...h.entries[0], date: '2026-03-24' }]
  expect(() => parseBackup(JSON.stringify({ ...data, habits: [{ ...h, entries }] }))).toThrow()
  const goal = { id: 'g', title: 'Прогулки', habitIds: ['missing'], target: 15, color: '#7567e8' }
  expect(() => parseBackup(JSON.stringify({ ...data, goals: [goal] }))).toThrow()
})

it('counts only scheduled, unfrozen habit days in a selected report interval', () => {
  const h = toggleFreeze(done([monday, '2026-03-25']), '2026-03-24', '2026-03-26')
  const result = habitBreakdown([h], '2026-03-26', 7)[0]
  expect(result).toMatchObject({ done: 2, planned: 3, rate: 67 })
  expect(habitBreakdown([h], '2026-03-20', 7)[0].rate).toBeNull()
})

it('maps goal milestones and linked habit contributions from actual completions',()=>{
 const h=done([monday,'2026-03-24','2026-03-25'])
 const result=goalMap({...data,habits:[h]}, {id:'g',title:'Goal',target:5,color:'#7567e8',habitIds:[h.id]})
 expect(result.remaining).toBe(2);expect(result.next?.target).toBe(4)
 expect(result.contributions[0].completed).toBe(3)
 expect(result.milestones.filter(m=>m.reached)).toHaveLength(2)
})
