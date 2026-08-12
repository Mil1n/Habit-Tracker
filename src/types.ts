export type Period = 'Утро' | 'День' | 'Вечер';
export type HabitType = 'boolean' | 'number' | 'time';
export type ScheduleType = 'daily' | 'weekdays' | 'weekly' | 'interval';

export interface Schedule {
  type: ScheduleType;
  days: number[];
  count?: number;
  interval?: number;
  startDate: string;
}

export interface HabitEntry { date: string; value: number; completed: boolean; updatedAt: string }
export interface Habit {
  id: string; title: string; icon: string; color: string; period: Period; type: HabitType;
  target: number; unit: string; entries: HabitEntry[]; schedule: Schedule; archived?: boolean;
  createdAt: string;
}
export interface Goal { id: string; title: string; habitIds: string[]; target: number; color: string }
export interface SettingsState { notifications: boolean; smartReminders: boolean; reminderTime: string }
export interface AppData { habits: Habit[]; goals: Goal[]; settings: SettingsState; version: number }
