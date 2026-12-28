import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  BarChart3,
  CalendarDays,
  LayoutGrid,
  Moon,
  Plus,
  Settings as Gear,
  Sparkles,
  Sun,
  Target,
  Trophy,
  Ellipsis,
  ArrowUpRight,
  ListChecks, BookOpen, NotebookPen,
} from 'lucide-react'
import type { Habit } from './types'
import { dateKey, fromKey } from './lib/dates'
import { experience } from './lib/analytics'
import { useTracker } from './hooks/useTracker'
import { useReminders } from './hooks/useReminders'
import { useWidget } from './hooks/useWidget'
import { HabitModal } from './components/HabitModal'
import { Modal } from './components/ui'
import { Today } from './pages/Today'
import { Habits } from './pages/Habits'
import { Calendar } from './pages/Calendar'
import { Analytics } from './pages/Analytics'
import { Goals, Achievements } from './pages/Goals'
import { Settings } from './pages/Settings'
import { Plans } from './studio/Plans'
import { Insights } from './studio/Insights'
import { Library } from './studio/Library'

const nav = [
  ['today', 'Сегодня', LayoutGrid],
  ['habits', 'Привычки', Activity],
  ['calendar', 'Календарь', CalendarDays],
  ['analytics', 'Аналитика', BarChart3],
  ['goals', 'Цели', Target],
  ['achievements', 'Достижения', Trophy],
  ['plans', 'Планы и челленджи', ListChecks],
  ['insights', 'Разбор недели', NotebookPen],
  ['library', 'Библиотека и исключения', BookOpen],
  ['settings', 'Настройки', Gear],
] as const

function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    function change() {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const [route, when] = hash.slice(1).split('/')
  const [page, title] = nav.find(([id]) => route === id) ?? nav[0]
  const initial = /^\d{4}-\d{2}-\d{2}$/.test(when) && dateKey(fromKey(when)) === when ? when : undefined
  return { page, title, initial, compact: route === 'widget' }
}

function useLocalTime() {
  const [time, setTime] = useState(() => new Date())
  useEffect(() => {
    function tick() {
      setTime(new Date())
    }
    const timer = setInterval(tick, 30000)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }, [])
  return time
}

export function App() {
  const tracker = useTracker()
  if (tracker.blocked)
    return (
      <section className="page-card" role="alert">
        <h1>Не удалось открыть хранилище</h1>
        <p>Проверьте доступ к локальным данным или версию приложения. Существующая копия не перезаписана.</p>
        <button className="new" onClick={() => location.reload()}>
          Повторить
        </button>
      </section>
    )
  return <Tracker tracker={tracker} />
}

function Tracker({ tracker }: { tracker: ReturnType<typeof useTracker> }) {
  const { data, update, error, sync } = tracker
  const { name, theme } = data.settings
  const { page, title, initial, compact } = useRoute()
  const [editing, setEditing] = useState<Habit | null>()
  const [extras, setExtras] = useState(false)
  const [toast, setToast] = useState('')
  const notify = useCallback((text: string) => setToast(text), [])
  const reminders = useReminders(data, notify)
  const widget = useWidget(theme)
  const now = useLocalTime()
  const today = dateKey(now)
  const { level, xp } = experience(data.habits)
  const create = () => setEditing(null)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    if (!toast) return
    const timeout = setTimeout(() => setToast(''), 3600)
    return () => clearTimeout(timeout)
  }, [toast])
  const save = (habit: Habit) => {
    if (
      update((d) => ({
        ...d,
        habits: d.habits.some((h) => h.id === habit.id)
          ? d.habits.map((h) => (h.id === habit.id ? { ...habit, entries: h.entries, pauses: h.pauses } : h))
          : [...d.habits, habit],
      }))
    ) {
      setEditing(undefined)
      notify('Изменения сохранены')
    }
  }
  const greeting = now.getHours() < 12 ? 'Доброе утро' : now.getHours() < 18 ? 'Добрый день' : 'Добрый вечер'
  const link = ([id, text, Icon]: (typeof nav)[number]) => (
    <a
      href={'#' + id}
      className={page === id ? 'active' : ''}
      aria-current={page === id ? 'page' : undefined}
      key={id}
      onClick={() => setExtras(false)}
    >
      <Icon size={19} />
      {text}
    </a>
  )
  const props = { data, update, notify, today }
  const todayProps = { ...props, create, edit: setEditing, openWidget: widget.open }
  const mini = (
    <div className="widget">
      <a
        className="link"
        href="#today"
        onClick={(e) => {
          if (widget.panel) {
            e.preventDefault()
            window.focus()
            widget.panel.close()
            location.hash = 'today'
          }
        }}
      >
        ✦ better. <ArrowUpRight size={17} />
      </a>
      <Today
        {...todayProps}
        compact
        create={() => {
          widget.panel?.close()
          create()
        }}
      />
    </div>
  )
  return (
    <div className="app-shell">
      {compact ? (
        mini
      ) : (
        <>
          <aside className="sidebar">
            <div className="brand">
              <span>
                <Sparkles size={18} />
              </span>
              <b>better.</b>
            </div>
            <nav>{nav.slice(0, 6).map(link)}<p className="studio-nav-label">Habit Studio</p>{nav.slice(6,9).map(link)}</nav>
            <div className="sidebar-foot">
              {link(nav[9])}
              <a className="profile" href="#settings">
                <span className="avatar">{name ? Array.from(name)[0].toUpperCase() : '✦'}</span>
                <div>
                  <b>{name || 'Мой профиль'}</b>
                  <small>
                    Уровень {level} · {xp} XP
                  </small>
                </div>
              </a>
            </div>
          </aside>
          <main>
            <header>
              <div>
                <p className="eyebrow">
                  {now
                    .toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' })
                    .toUpperCase()}
                </p>
                <h1>{page === 'today' ? greeting + (name ? ', ' + name : '') + ' 👋' : title}</h1>
              </div>
              <div className="header-actions">
                <button
                  className="icon-btn"
                  onClick={() =>
                    update((d) => ({
                      ...d,
                      settings: { ...d.settings, theme: theme === 'light' ? 'dark' : 'light' },
                    }))
                  }
                  aria-label="Сменить тему"
                >
                  {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                </button>
                <button className="new" onClick={create} aria-label="Новая привычка">
                  <Plus size={19} />
                  <span>Новая привычка</span>
                </button>
              </div>
            </header>
            {sync.conflict && page !== 'settings' && (
              <a href="#settings" className="conflict">
                На устройствах разные данные. Выберите копию в настройках →
              </a>
            )}
            {page === 'today' && <Today {...todayProps} compact={false} />}
            {page === 'habits' && <Habits {...props} edit={setEditing} />}
            {page === 'calendar' && <Calendar {...props} key={initial ?? today} initial={initial} />}
            {page === 'analytics' && <Analytics {...props} />}
            {page === 'goals' && <Goals {...props} />}
            {page === 'achievements' && <Achievements {...props} />}
            {page === 'plans' && <Plans {...props} />}
            {page === 'insights' && <Insights {...props} />}
            {page === 'library' && <Library {...props} />}
            {page === 'settings' && <Settings {...props} reminders={reminders} sync={sync} />}
          </main>
          <nav className="mobile-nav">
            {nav.slice(0, 4).map(link)}
            <button onClick={() => setExtras(true)}>
              <Ellipsis size={19} />
              Ещё
            </button>
          </nav>
          {extras && (
            <Modal title="Ещё" close={() => setExtras(false)}>
              <nav className="extras">
                {nav.slice(4).map(link)}
                <a href="#widget" onClick={() => setExtras(false)}>
                  <LayoutGrid size={19} />
                  Виджет
                </a>
              </nav>
            </Modal>
          )}
        </>
      )}
      {widget.panel && createPortal(mini, widget.panel.document.body)}
      {editing !== undefined && (
        <HabitModal habit={editing} close={() => setEditing(undefined)} save={save} />
      )}
      {(error || toast) && (
        <div className="toast" role="status">
          {error || toast}
        </div>
      )}
    </div>
  )
}
