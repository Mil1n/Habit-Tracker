import type { Habit } from '../types'
import { plannedOn, entryFor } from './habits'

export const pending = (habits: Habit[], date: string) =>
  habits.filter((h) => {
    const entry = entryFor(h, date)
    return plannedOn(h, date, date) && !entry?.completed && !entry?.frozen
  })
