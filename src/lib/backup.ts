import { trackerSchema, type AppData } from '../types'
import { dateKey } from './dates'

export const emptyData = (): AppData => ({
  version: 4,
  habits: [],
  goals: [],
  moods: {},
  settings: { name: '', theme: 'light', smartReminders: false, reminderTime: '20:00' },
})
export const maxBackupBytes = 3 * 1024 * 1024

export function parseBackup(text: string): AppData {
  if (new Blob([text]).size > maxBackupBytes) throw new Error('Файл больше 3 МБ')
  const raw = JSON.parse(text)
  if (raw?.version === 2) {
    // Older demo data can contain both a completed and a partial entry for today.
    raw.version = 3
    raw.moods = {}
    for (const h of raw.habits) {
      h.entries = [...new Map(h.entries.map((e: { date: string }) => [e.date, e])).values()]
      if (h.archived) h.archivedOn = dateKey()
    }
  }
  const parsed=trackerSchema.parse(raw)
  return {...parsed,version:4}
}

export function migrateLocal(storage: Storage) {
  const legacy = storage.getItem('better-data')
  const data = legacy ? parseBackup(legacy) : emptyData()
  if (storage.getItem('theme') === 'dark') data.settings.theme = 'dark'
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith('mood-')) {
      const mood = storage.getItem(key)
      if (mood) data.moods[key.slice(5)] = mood as AppData['moods'][string]
    }
  }
  return trackerSchema.parse(data)
}

function cell(value: string | number | boolean) {
  let s = String(value)
  if (typeof value === 'string' && /^\s*[=+@-]/.test(s)) s = "'" + s
  return '"' + s.replaceAll('"', '""') + '"'
}
export function csv(data: AppData) {
  const rows = data.habits.flatMap((h) =>
    h.entries.map((e) => [h.title, e.date, e.value, h.unit, e.completed, !!e.frozen].map(cell).join(',')),
  )
  return ['habit,date,value,unit,completed,frozen', ...rows].join('\r\n')
}
export function download(content: string, format: 'csv' | 'json', name = 'better') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([format === 'csv' ? '\uFEFF' + content : content], {
      type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
    }),
  )
  a.download = name + '-' + dateKey() + '.' + format
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
