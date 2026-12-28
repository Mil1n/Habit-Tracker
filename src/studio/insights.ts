import type { AppData, Habit } from '../types'
import { daysBetween, recentDays, shiftDate, weekStart } from '../lib/dates'
import { canLog, entryFor, isComplete, isScheduled, plannedOn } from '../lib/habits'

export const MOODS = ['😕', '😐', '🙂', '😊', '🤩'] as const
export type Mood = typeof MOODS[number]

export interface Counts {
  done: number
  planned: number
  frozen: number
  paused: number
  noPlan: number
}
const counts = (): Counts => ({done: 0, planned: 0, frozen: 0, paused: 0, noPlan: 0})
const ratio = (done: number, planned: number) => planned ? Math.round(done / planned * 100) : null
function add(target: Counts, source: Counts) {
  // Some callers carry habit metadata alongside the counters; never iterate those keys.
  for (const key of ['done', 'planned', 'frozen', 'paused', 'noPlan'] as const) target[key] += source[key]
}
function observed(habit: Habit, date: string, asOf: string): Counts {
  const count = counts()
  if (date < habit.schedule.startDate || (habit.archived && (!habit.archivedOn || date >= habit.archivedOn))) return count
  if (!isScheduled(habit.schedule, date)) {count.noPlan++; return count}
  // The shared planner keeps actual historical completions when a pause is added later.
  const planned = plannedOn(habit, date, asOf)
  if (planned && !entryFor(habit, date)?.frozen) {
    count.planned++
    if (isComplete(habit, date)) count.done++
    return count
  }
  if (!canLog(habit, date)) {count.paused++; return count}
  if (entryFor(habit, date)?.frozen) {count.frozen++; return count}
  count.noPlan++
  return count
}

export function summarizePeriod(habits: Habit[], start: string, end: string, asOf = end) {
  const n = Math.max(0, Math.min(366, daysBetween(start, end) + 1))
  const dates = recentDays(end, n)
  const total = counts()
  const byHabit = habits.map(habit => ({habit, ...counts()}))
  const days = dates.map(date => {
    const day = counts()
    habits.forEach((habit, i) => {
      const row = observed(habit, date, asOf)
      add(day, row); add(byHabit[i], row)
    })
    add(total, day)
    return {date, ...day, rate: ratio(day.done, day.planned)}
  })
  return {
    ...total, days, start, end, rate: ratio(total.done, total.planned),
    plannedDays: days.filter(day => day.planned > 0).length,
    byHabit: byHabit.map(h => ({...h, rate: ratio(h.done, h.planned)})),
  }
}

export function moodInsights(data: Pick<AppData, 'habits'|'moods'>, today: string, length: 7|28|90) {
  const last = shiftDate(today, -1) // current open day is not compared
  const period = summarizePeriod(data.habits, shiftDate(last, 1-length), last, today)
  const groups = MOODS.map(mood => {
    const noted = period.days.filter(day => data.moods[day.date] === mood)
    const comparable = noted.filter(day => day.planned > 0)
    const mean = comparable.length >= 3
      ? Math.round(comparable.reduce((sum, day) => sum + day.done / day.planned * 100, 0) / comparable.length)
      : null
    return {mood, noted: noted.length, comparable: comparable.length, mean}
  })
  const noted = groups.reduce((s, g) => s + g.noted, 0)
  const comparable = groups.reduce((s,g)=>s+g.comparable,0)
  const suggestions: string[] = []
  const busiest = [...period.byHabit].filter(r=>r.planned>=3&&r.done<r.planned)
    .sort((a,b)=>(b.planned-b.done)-(a.planned-a.done)||a.habit.title.localeCompare(b.habit.title))[0]
  if (busiest) suggestions.push('У привычки «'+busiest.habit.title+'» '+(busiest.planned-busiest.done)+' невыполненных отметок из '+busiest.planned+' запланированных. Если удобно, попробуйте уточнить время или сделать действие короче. Расписание не изменяется автоматически.')
  if (noted < 3) suggestions.push('Если хотите сравнивать собственные наблюдения, добавляйте настроение в конце дня. Необязательные отметки без плана не входят в сравнение.')
  if (groups.filter(g=>g.mean!==null).length>=2) suggestions.push('Посмотрите на выборки по настроению и при желании запишите, что происходило в эти дни. Различия не показывают причину и не являются оценкой здоровья.')
  if (!suggestions.length) suggestions.push('Можно выбрать одну привычку для следующей недели и записать небольшой конкретный шаг.')
  return {period,groups,noted,comparable,suggestions}
}

export function weeklyComparison(habits: Habit[], week: string, today: string) {
  const monday = weekStart(week), current = weekStart(today)
  if (monday > current) return null
  const end = monday === current ? today : shiftDate(monday,6)
  const previousStart=shiftDate(monday,-7), previousEnd=shiftDate(end,-7)
  const now=summarizePeriod(habits,monday,end,today)
  // Previous week's equivalent weekday cut-off is compared as it stood then.
  const prior=summarizePeriod(habits,previousStart,previousEnd,previousEnd)
  return {week:monday, through:end, partial:monday===current, now, prior, difference:now.rate===null||prior.rate===null?null:now.rate-prior.rate}
}
