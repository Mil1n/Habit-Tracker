import { z } from 'zod'
import { dateKey, daysBetween, fromKey, weekStart } from './lib/dates'

import { routinesSchema, challengesSchema } from './studio/plans-schema'
import { weeklyReviewsSchema } from './studio/review-schema'
import { avoidHabitsSchema } from './studio/avoid-schema'

// Use the interpreter even when the app is served with a strict Content Security Policy.
z.config({ jitless: true })

const date = z.iso.date().refine((s) => s >= '1900-01-01' && dateKey(fromKey(s)) === s)
const id = z.string().min(1).max(128)
const title = z.string().trim().min(1).max(300)
const color = z.string().regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
const positive = z.number().positive().max(1e9)
const unique = (values: string[]) => new Set(values).size === values.length
const schedule = z
  .object({
    type: z.enum(['daily', 'weekdays', 'weekly', 'interval']),
    days: z.array(z.int().min(0).max(6)).max(7),
    count: z.int().min(1).max(7).optional(),
    interval: z.int().min(2).max(3650).optional(),
    startDate: date,
  })
  .refine((s) =>
    s.type === 'weekdays'
      ? s.days.length > 0
      : s.type === 'weekly'
        ? !!s.count
        : s.type !== 'interval' || !!s.interval,
  )
const entry = z
  .object({
    date,
    value: z.number().min(0).max(1e9),
    completed: z.boolean(),
    updatedAt: z.iso.datetime({ offset: true }),
    frozen: z.boolean().optional(),
  })
  .refine((e) => !e.frozen || (!e.completed && e.value === 0))
const pause = z.object({
  startDate: date,
  endDate: date,
  reason: z.enum(['vacation', 'illness', 'rest', 'other']),
}).refine((p) => p.startDate <= p.endDate && daysBetween(p.startDate, p.endDate) <= 365)
const pauses = z.array(pause).max(52).refine((items) => {
  const sorted = [...items].sort((a,b) => a.startDate.localeCompare(b.startDate))
  return sorted.every((p,i) => i === 0 || sorted[i-1].endDate < p.startDate)
})
const habit = z
  .object({
    id,
    title,
    icon: z.string().max(32),
    color,
    period: z.enum(['Утро', 'День', 'Вечер']),
    type: z.enum(['boolean', 'number', 'time']),
    target: positive,
    unit: z.string().max(32),
    entries: z.array(entry),
    schedule,
    pauses: pauses.optional(),
    archived: z.boolean().optional(),
    archivedOn: date.optional(),
    createdAt: date,
  })
  .refine((h) => h.type !== 'boolean' || h.target === 1)
const goal = z.object({
  id,
  title,
  habitIds: z.array(id).refine(unique),
  target: z.int().positive().max(1e9),
  color,
})
const settings = z.object({
  name: z.string().max(40).default(''),
  theme: z.enum(['light', 'dark']).default('light'),
  smartReminders: z.boolean(),
  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
})
export const trackerSchema = z
  .object({
    version: z.union([z.literal(3), z.literal(4)]),
    settings,
    habits: z.array(habit),
    goals: z.array(goal),
    moods: z.record(date, z.enum(['😕', '😐', '🙂', '😊', '🤩'])),
    routines: routinesSchema.optional(),
    challenges: challengesSchema.optional(),
    weeklyReviews: weeklyReviewsSchema.optional(),
    avoidHabits: avoidHabitsSchema.optional(),
  })
  .refine((data) => {
    const ids = new Set(data.habits.map((h) => h.id))
    return (
      ids.size === data.habits.length &&
      unique(data.goals.map((g) => g.id)) &&
      data.habits.every(
        (h) =>
          unique(h.entries.map((e) => e.date)) &&
          unique(h.entries.filter((e) => e.frozen).map((e) => weekStart(e.date))),
      ) &&
      data.goals.every((g) => g.habitIds.length > 0 && g.habitIds.every((id) => ids.has(id)))
    )
  })

export type AppData = z.infer<typeof trackerSchema>
export type Habit = z.infer<typeof habit>
export type Pause = z.infer<typeof pause>
export type HabitEntry = z.infer<typeof entry>
export type Schedule = z.infer<typeof schedule>
export type Goal = z.infer<typeof goal>
export type Period = Habit['period']
export type HabitType = Habit['type']
export type ScheduleType = Schedule['type']
export type SettingsState = AppData['settings']
export type Update = (change: (data: AppData) => AppData) => boolean
