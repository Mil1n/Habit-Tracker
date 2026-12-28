import type { Habit, HabitEntry, Pause, Schedule } from '../types'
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

export const pauseOn = (h: Habit, date: string) => h.pauses?.find(p => p.startDate <= date && date <= p.endDate)
export const pauseLabel = (reason: Pause['reason']) => ({vacation:'Отпуск',illness:'Самочувствие',rest:'Отдых',other:'Личная пауза'}[reason])
export function addPause(h: Habit, range: Pause, today: string): Habit | null {
  const valid = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && dateKey(fromKey(d)) === d
  const pauses = h.pauses ?? []
  if(h.archived || !valid(range.startDate) || !valid(range.endDate) || range.startDate < today ||
    range.startDate > range.endDate || daysBetween(range.startDate,range.endDate)>365 ||
    !['vacation','illness','rest','other'].includes(range.reason) || pauses.length>=52 ||
    pauses.some(p=> p.startDate<=range.endDate && range.startDate<=p.endDate)) return null
  return {...h,pauses:[...pauses,range].sort((a,b)=>a.startDate.localeCompare(b.startDate))}
}
export function resumePause(h: Habit, startDate: string, today: string): Habit {
  // Retain every elapsed pause date. Cancelling a future range does not touch history.
  const pauses=(h.pauses??[]).flatMap(p=> {
    if(p.startDate!==startDate || p.endDate<today)return [p]
    return p.startDate<today?[{...p,endDate:shiftDate(today,-1)}]:[]
  })
  return {...h,pauses}
}
const normallyLoggable = (h: Habit,date:string) =>
  (!h.archived || (!!h.archivedOn && date < h.archivedOn)) && isScheduled(h.schedule,date)
const completedPause = (h: Habit,date:string) => !!pauseOn(h,date) && !!entryFor(h,date)?.completed
// A partial pause caps the weekly quota to the available days. Existing
// completions inside a later-added pause still count as actual work.
export function weekTarget(h: Habit,date:string) {
  const monday=weekStart(date)
  let unavailable=0,available=0
  for(let i=0;i<7;i++){
    const d=shiftDate(monday,i)
    if(!normallyLoggable(h,d))continue
    if(pauseOn(h,d) && !entryFor(h,d)?.completed)unavailable++
    else available++
  }
  // With no pause, retain the original nominal week target. If rest
  // removes intrinsically loggable dates, only actually available days
  // can contribute to the quota (including a midweek start/archive).
  return unavailable>0?Math.min(h.schedule.count??1,available):(h.schedule.count??1)
}
export function weekProgress(h: Habit, date: string) {
  const monday = weekStart(date)
  const entries = h.entries.filter(
    (e) => e.date >= monday && e.date >= h.schedule.startDate && e.date <= date,
  )
  return { done: entries.filter((e) => e.completed).length, protected: entries.some((e) => e.frozen && !pauseOn(h,e.date)), target:weekTarget(h,date) }
}

export function canLog(h: Habit, date: string) {
  return normallyLoggable(h,date) && !pauseOn(h,date)
}

// Flexible targets only count as misses when there aren't enough days left to catch up.
export function plannedOn(h: Habit, date: string, today = dateKey()) {
  if (!canLog(h, date)) return normallyLoggable(h,date) && completedPause(h,date)
  if (h.schedule.type !== 'weekly') return true
  const entry = entryFor(h, date)
  if (entry?.completed || entry?.frozen || entry?.value) return true
  const week = weekProgress(h, date)
  const left = week.target - week.done - (date < today && week.protected ? 1 : 0)
  const remaining = Array.from({length:7-daysBetween(weekStart(date),date)},(_,i)=>shiftDate(date,i))
    .filter(d=>!pauseOn(h,d)||completedPause(h,d)).length
  return left > 0 && (date >= today || left >= remaining)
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
        if (e?.frozen && !pauseOn(h,key)) frozen = true
      }
      const target=weekTarget(h,monday)
      if(target===0) continue
      record(done >= target, frozen && done + 1 >= target, shiftDate(monday, 6) >= through)
    }
  } else {
    for (; cursor <= through; cursor = shiftDate(cursor, 1)) {
      if (!isScheduled(h.schedule, cursor)) continue
      const e = entries.get(cursor)
      if (pauseOn(h,cursor) && !e?.completed) continue
      record(!!e?.completed, !!e?.frozen, cursor === through)
    }
  }
  return { current, best }
}
export const calculateStreak = (habit: Habit, today = new Date()) => streaks(habit, dateKey(today)).current
export const streakUnit = (h: Habit) => (h.schedule.type === 'weekly' ? 'нед.' : 'дн.')

export function upsertEntry(h: Habit, date: string, value: number): Habit {
  if (pauseOn(h,date)) return h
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
  if (entry?.value || entry?.completed || h.entries.some(e=>e.frozen && weekStart(e.date)===weekStart(date))) return h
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
