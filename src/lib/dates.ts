export const dateKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')

export function fromKey(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

export function shiftDate(key: string, days: number) {
  const d = fromKey(key)
  d.setDate(d.getDate() + days)
  return dateKey(d)
}

// Calendar days can be 23 or 25 hours long in the local time zone.
export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86400000
}

export const weekStart = (key: string) => shiftDate(key, -((fromKey(key).getDay() + 6) % 7))
export const recentDays = (last: string, n: number) =>
  Array.from({ length: n }, (_, i) => shiftDate(last, i - n + 1))
export const dayLabel = (key: string) =>
  fromKey(key).toLocaleDateString('ru', { day: 'numeric', month: 'long' })
export const weekday = (key: string) => ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][fromKey(key).getDay()]
export const clock = (d: Date) =>
  [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
