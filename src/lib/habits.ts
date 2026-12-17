import type { Habit, HabitEntry, Schedule } from '../types'
import { dateKey, daysBetween, fromKey, shiftDate, weekStart } from './dates'
export { dateKey, fromKey, shiftDate } from './dates'

export const entryFor = (h: Habit, date = dateKey()) => h.entries.find((e) => e.date === date)
export const valueFor = (h: Habit, date = dateKey()) => entryFor(h, date)?.value ?? 0
export const isComplete = (h: Habit, date = dateKey()) => entryFor(h, date)?.completed ?? false
export const completion = (h: Habit, date = dateKey()) =>
  Math.min(100, Math.round((valueFor(h, date) / h.target) * 100))

export function isScheduled(s: Schedule, date: string) {
  if (date < s.startDate) return false
  if (s.type === 'weekdays') return s.days.includes(fromKey(date).getDay())
  if (s.type === 'interval') return daysBetween(s.startDate, date) % (s.interval ?? 1) === 0
  return true
}

export function weekProgress(h: Habit, date: string) {
  const monday = weekStart(date)
  const entries = h.entries.filter(
    (e) => e.date >= monday && e.date >= h.schedule.startDate && e.date <= date,
  )
  return { done: entries.filter((e) => e.completed).length, protected: entries.some((e) => e.frozen) }
}

export function canLog(h: Habit, date: string) {
  return (!h.archived || (!!h.archivedOn && date < h.archivedOn)) && isScheduled(h.schedule, date)
}

// Flexible targets only count as misses when there aren't enough days left to catch up.
export function plannedOn(h: Habit, date: string, today = dateKey()) {
  if (!canLog(h, date)) return false
  if (h.schedule.type !== 'weekly') return true
  const entry = entryFor(h, date)
  if (entry?.completed || entry?.frozen || entry?.value) return true
  const week = weekProgress(h, date)
  const left = (h.schedule.count ?? 1) - week.done - (date < today && week.protected ? 1 : 0)
  return left > 0 && (date >= today || left >= 7 - daysBetween(weekStart(date), date))
}

export function streaks(h: Habit, today = dateKey()) {
  const start = h.schedule.startDate
  const through = h.archivedOn && h.archivedOn <= today ? shiftDate(h.archivedOn, -1) : today
  let current = 0,
    best = 0
  const record = (completed: boolean, protectedPeriod: boolean, open: boolean) => {
    if (completed) current++
    else if (!protectedPeriod && !open) current = 0
    best = Math.max(best, current)
  }
  const entries = new Map(h.entries.map((e) => [e.date, e]))
  const first = h.entries.reduce((min, e) => (e.date < min ? e.date : min), through)
  let cursor = start > first ? start : first
  if (h.schedule.type === 'weekly') {
    for (let monday = weekStart(cursor); monday <= through; monday = shiftDate(monday, 7)) {
      let done = 0,
        frozen = false
      for (let i = 0; i < 7; i++) {
        const key = shiftDate(monday, i)
        if (key < start || key > through) continue
        const e = entries.get(key)
        if (e?.completed) done++
        if (e?.frozen) frozen = true
      }
      const target = h.schedule.count ?? 1
      record(done >= target, frozen && done + 1 >= target, shiftDate(monday, 6) >= through)
    }
  } else {
    for (; cursor <= through; cursor = shiftDate(cursor, 1)) {
      if (!isScheduled(h.schedule, cursor)) continue
      const e = entries.get(cursor)
      record(!!e?.completed, !!e?.frozen, cursor === through)
    }
  }
  return { current, best }
}
export const calculateStreak = (habit: Habit, today = new Date()) => streaks(habit, dateKey(today)).current
export const streakUnit = (h: Habit) => (h.schedule.type === 'weekly' ? 'нед.' : 'дн.')

export function upsertEntry(h: Habit, date: string, value: number): Habit {
  const next = Math.max(0, Math.min(value, h.target))
  const entry: HabitEntry = {
    date,
    value: next,
    completed: next >= h.target,
    updatedAt: new Date().toISOString(),
  }
  return { ...h, entries: [...h.entries.filter((e) => e.date !== date), entry] }
}

export function toggleFreeze(h: Habit, date: string, today = dateKey()): Habit {
  if (date > today || !canLog(h, date)) return h
  const entry = entryFor(h, date)
  if (entry?.frozen) return { ...h, entries: h.entries.filter((e) => e.date !== date) }
  if (entry?.value || entry?.completed || weekProgress(h, shiftDate(weekStart(date), 6)).protected) return h
  const frozen = { date, value: 0, completed: false, frozen: true, updatedAt: new Date().toISOString() }
  return { ...h, entries: [...h.entries.filter((e) => e.date !== date), frozen] }
}

export function dayStats(habits: Habit[], date: string, today = dateKey()) {
  const planned = habits.filter((h) => plannedOn(h, date, today) && !entryFor(h, date)?.frozen)
  const done = planned.filter((h) => isComplete(h, date)).length
  return { done, total: planned.length, rate: planned.length ? Math.round((done / planned.length) * 100) : 0 }
}
export const dayCompletion = (habits: Habit[], date: string) => dayStats(habits, date).rate

export function scheduleLabel(h: Habit) {
  const s = h.schedule
  switch (s.type) {
    case 'daily':
      return 'Каждый день'
    case 'interval':
      return 'Интервал ' + s.interval + ' дн.'
    case 'weekly':
      return s.count + ' ' + ((s.count ?? 0) > 1 && (s.count ?? 0) < 5 ? 'раза' : 'раз') + ' в неделю'
    case 'weekdays':
      return s.days.map((d) => ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][d]).join(', ')
  }
}
