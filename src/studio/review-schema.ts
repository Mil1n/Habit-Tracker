import { z } from 'zod'

const weekDate = z.iso.date().refine(value =>
  value >= '1900-01-01' && new Date(value + 'T12:00:00Z').getUTCDay() === 1,
  'Неделя должна начинаться в понедельник',
)
const note = z.string().max(1200)

export const weeklyReviewSchema = z.object({
  id: z.string().max(20),
  week: weekDate,
  worked: note,
  hindered: note,
  next: note,
  updatedAt: z.iso.datetime({ offset: true }),
}).strict().refine(review => review.id === 'week-' + review.week)

export const weeklyReviewsSchema = z.array(weeklyReviewSchema).max(104)
  .refine(rows => new Set(rows.map(row => row.week)).size === rows.length, 'Повтор недели')
export type WeeklyReview = z.infer<typeof weeklyReviewSchema>
