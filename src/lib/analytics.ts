import type { AppData, Habit, Goal } from '../types'
import { clock, dateKey, fromKey, recentDays, shiftDate } from './dates'
import { dayStats, streaks, streakUnit } from './habits'

export function experience(habits: Habit[]) {
  const total = habits.reduce((sum, h) => sum + h.entries.filter((e) => e.completed).length, 0)
  const xp = total * 10
  return { total, xp, level: Math.floor(xp / 100) + 1, remaining: 100 - (xp % 100) }
}
export function goalProgress(data: AppData, goal: Goal) {
  const habits = data.habits.filter((h) => goal.habitIds.includes(h.id))
  const { total } = experience(habits)
  return { habits, total, percent: Math.min(100, Math.floor((total / goal.target) * 100)) }
}
export function timeline(habits: Habit[], today: string, length: number) {
  return recentDays(today, length).map((date) => ({ date, ...dayStats(habits, date, today) }))
}

type Day = ReturnType<typeof timeline>[number]
export function average(days: Day[]) {
  const planned = days.filter((d) => d.total)
  return planned.length ? Math.round(planned.reduce((sum, d) => sum + d.rate, 0) / planned.length) : null
}

export function observations(habits: Habit[], today: string) {
  const days = timeline(habits, today, 57).slice(0, -1)
  const current = days.slice(28).filter((d) => d.total)
  const previous = days.slice(0, 28).filter((d) => d.total)
  const weekends = current.filter((d) => [0, 6].includes(fromKey(d.date).getDay()))
  const workdays = current.filter((d) => !weekends.includes(d))
  const notes: string[] = []
  if (current.length >= 7 && previous.length >= 7) {
    notes.push(
      'Среднее за последние 28 полных дней — ' +
        average(current) +
        '%. За предыдущие 28 — ' +
        average(previous) +
        '%.',
    )
  }
  if (weekends.length >= 3 && workdays.length >= 5) {
    const a = average(weekends)!,
      b = average(workdays)!
    notes.push(
      'В выходные выполнено в среднем ' +
        a +
        '% плана, в будни — ' +
        b +
        '%.' +
        (a + 10 <= b ? ' Попробуйте оставить на выходные одну короткую привычку.' : ''),
    )
  }
  const best = habits
    .filter((h) => !h.archived)
    .map((h) => ({ h, ...streaks(h, today) }))
    .sort((a, b) => b.current - a.current)[0]
  if (best && best.current >= 2) {
    notes.push(
      '«' +
        best.h.title +
        '» — ' +
        best.current +
        ' ' +
        streakUnit(best.h) +
        ' подряд. ' +
        (best.current === best.best
          ? 'Это ваша лучшая серия по этой привычке.'
          : 'Личный рекорд — ' + best.best + ' ' + streakUnit(best.h)),
    )
  }
  if (!notes.length)
    notes.push('Продолжайте отмечать привычки. Здесь появятся ваши серии и сравнение будней с выходными.')
  return notes
}

// Suggest a local time slightly before the median check-in. Ignore backfilled dates.
export function suggestedTime(habits: Habit[], today: string) {
  const start = shiftDate(today, -27)
  const times = habits
    .flatMap((h) => h.entries)
    .filter((e) => e.completed && e.date >= start && e.date <= today)
    .flatMap((e) => {
      const d = new Date(e.updatedAt)
      return dateKey(d) === e.date ? [d.getHours() * 60 + d.getMinutes()] : []
    })
    .sort((a, b) => a - b)
  if (times.length < 3) return null
  return clock(
    new Date(
      2000,
      0,
      1,
      0,
      Math.max(
        0,
        Math.round((times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2) -
          15,
      ),
    ),
  )
}

// Compare habits against their actual planned days; freeze days are excluded.
export function habitBreakdown(habits: Habit[], today: string, length: 7 | 28 | 90) {
  return habits.map(habit => {
    const days = timeline([habit], today, length)
    const done = days.reduce((sum, day) => sum + day.done, 0)
    const planned = days.reduce((sum, day) => sum + day.total, 0)
    return { habit, done, planned, rate: planned ? Math.round(done / planned * 100) : null }
  }).sort((a,b) => (b.rate ?? -1) - (a.rate ?? -1) || a.habit.title.localeCompare(b.habit.title))
}

export function goalMap(data: AppData, goal: Goal) {
  const {habits,total,percent}=goalProgress(data,goal)
  const milestones=[25,50,75,100].map(mark=>({mark,target:Math.ceil(goal.target*mark/100),reached:total>=Math.ceil(goal.target*mark/100)}))
  return {total,percent,remaining:Math.max(0,goal.target-total),milestones,next:milestones.find(m=>!m.reached),
    contributions:habits.map(habit=>({habit,completed:experience([habit]).total})).sort((a,b)=>b.completed-a.completed)}
}
