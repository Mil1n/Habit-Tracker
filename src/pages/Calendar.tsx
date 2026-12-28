import { useState } from 'react'
import { ChevronLeft, ChevronRight, Snowflake } from 'lucide-react'
import { dateKey, fromKey, dayLabel } from '../lib/dates'
import { canLog, dayStats, entryFor, pauseOn, pauseLabel } from '../lib/habits'
import { Entry } from '../components/Entry'
import type { PageProps } from '../components/ui'

export function Calendar({ data, today, update, initial }: { initial?: string } & PageProps) {
  const [selected, select] = useState(initial ?? today)
  const current = fromKey(selected)
  const year = current.getFullYear(),
    month = current.getMonth()
  const first = new Date(year, month, 1)
  const count = new Date(year, month + 1, 0).getDate()
  const cells = Array.from({ length: count }, (_, i) => dateKey(new Date(year, month, i + 1)))
  const paused=data.habits.filter(h=>pauseOn(h,selected)&&(!h.archivedOn||selected<h.archivedOn)&&selected>=h.schedule.startDate)
  const planned = data.habits.filter((h) => canLog(h, selected)|| (paused.includes(h)&&!!entryFor(h,selected)))
  const move = (delta: number) => select(dateKey(new Date(year, month + delta, 1)))
  return (
    <div className="calendar-layout">
      <section className="page-card">
        <div className="calendar-head">
          <button className="icon-btn" aria-label="Предыдущий месяц" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <h2>{first.toLocaleDateString('ru', { month: 'long', year: 'numeric' })}</h2>
          <button className="icon-btn" aria-label="Следующий месяц" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
        <div className="calendar-grid">
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
            <small key={d}>{d}</small>
          ))}
          {cells.map((date, i) => {
            const { rate, total } = dayStats(data.habits, date, today)
            return (
              <button
                key={date}
                style={i === 0 ? { gridColumnStart: ((first.getDay() + 6) % 7) + 1 } : undefined}
                className={'heat heat-' + Math.ceil(rate / 25) + (date === selected ? ' selected' : '')}
                aria-label={date}
                aria-pressed={selected === date}
                aria-current={date === today ? 'date' : undefined}
                onClick={() => select(date)}
              >
                <span>{i + 1}</span>
                <i>{date > today || !total ? '—' : rate + '%'}</i>
              </button>
            )
          })}
        </div>
        <button className="soft calendar-today" onClick={() => select(today)}>
          Сегодня
        </button>
      </section>
      <section className="page-card day-detail">
        <p className="eyebrow">ДЕТАЛИ ДНЯ</p>
        <h2>
          {dayLabel(selected)} {data.moods[selected]}
        </h2>
        {selected > today && <p className="muted">Будущие дни доступны только для просмотра.</p>}
        {paused.length>0 && <div className="pause-empty"><h3>Запланированный отдых</h3>{paused.map(h=><p className="pause-status" key={h.id}>{h.title} · {pauseLabel(pauseOn(h,selected)!.reason)}</p>)}</div>}
        {planned.length ? (
          planned.map((h) => <Entry key={h.id + selected} habit={h} date={selected} update={update} detail />)
        ) : (
          <p className="muted">На этот день ничего не запланировано.</p>
        )}
        {selected <= today && planned.length > 0 && (
          <p className="hint">
            <Snowflake size={16} /> Одна заморозка на привычку в неделю. Она защищает серию при одном пропуске
            и не даёт XP. Нажмите ещё раз для отмены.
          </p>
        )}
      </section>
    </div>
  )
}
