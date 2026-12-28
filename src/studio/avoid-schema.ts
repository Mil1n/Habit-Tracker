import { z } from 'zod'
import { dateKey, fromKey } from '../lib/dates'

const date = z.iso.date().refine((value) => value >= '1900-01-01' && dateKey(fromKey(value)) === value)
const entry = z.object({
  date,
  status: z.enum(['avoided', 'setback', 'untracked']),
  updatedAt: z.iso.datetime({ offset: true }),
})
const entity = z.object({
  id: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(300),
  createdAt: date,
  archived: z.boolean().optional(),
  entries: z.array(entry).max(10000),
}).refine((habit) => new Set(habit.entries.map((e) => e.date)).size === habit.entries.length && habit.entries.every((e) => e.date >= habit.createdAt))

// Optional top-level AppData field; intentionally independent of positive habits and XP.
export const avoidHabitsSchema = z.array(entity).max(100).refine((habits) => new Set(habits.map((h) => h.id)).size === habits.length)
export type AvoidHabit = z.infer<typeof entity>
export type AvoidEntry = z.infer<typeof entry>
export type AvoidStatus = AvoidEntry['status']
