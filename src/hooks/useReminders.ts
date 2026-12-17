import { useEffect, useState } from 'react'
import type { AppData } from '../types'
import { dateKey, clock } from '../lib/dates'
import { pending } from '../lib/reminders'

const enabledKey = 'better-reminders'
const sentKey = 'better-last-sent'
const optedIn = () =>
  localStorage.getItem(enabledKey) === 'yes' &&
  'Notification' in window &&
  Notification.permission === 'granted'
async function show(body: string) {
  const options = { tag: 'better-today', body, icon: '/icon-192.png' }
  const registration = await navigator.serviceWorker?.getRegistration()
  if (registration?.active) await registration.showNotification('better. • План на сегодня', options)
  else new Notification('better. • План на сегодня', options)
}

export function useReminders(data: AppData, notify: (message: string) => void) {
  const [enabled, setEnabled] = useState(optedIn)
  useEffect(() => {
    function refresh(e: StorageEvent) {
      if (e.key === enabledKey || e.key === null) setEnabled(optedIn())
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])
  async function toggle() {
    try {
      if (!enabled) {
        if (!('Notification' in window)) return notify('Этот браузер не поддерживает уведомления')
        if ((await Notification.requestPermission()) !== 'granted')
          return notify('Разрешите уведомления в браузере')
      }
      localStorage.setItem(enabledKey, enabled ? 'no' : 'yes')
      setEnabled(!enabled)
    } catch {
      notify('Не удалось изменить настройки уведомлений')
    }
  }
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    async function check() {
      if (cancelled || !optedIn()) return
      const now = new Date(),
        date = dateKey(now)
      if (clock(now) < data.settings.reminderTime || localStorage.getItem(sentKey) === date) return
      const left = pending(data.habits, date)
      if (!left.length) return
      try {
        await show('Осталось привычек на сегодня — ' + left.length)
        localStorage.setItem(sentKey, date)
      } catch {
        setEnabled(false)
        localStorage.setItem(enabledKey, 'no')
        notify('Не удалось показать уведомление. Проверьте разрешения браузера')
      }
    }
    function tick() {
      if (navigator.locks) void navigator.locks.request('better-notification', check)
      else void check()
    }
    tick()
    const timer = setInterval(tick, 20000)
    window.addEventListener('focus', tick)
    return () => {
      cancelled = true
      clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }, [data, enabled, notify])
  return { enabled, toggle }
}
