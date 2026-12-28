import { useState } from 'react'
import { ArrowUpRight, Check, Flame, MoreHorizontal, Snowflake } from 'lucide-react'
import type { Habit, Update } from '../types'
import {
  completion,
  entryFor,
  streaks,
  streakUnit,
  toggleFreeze,
  upsertEntry,
  weekProgress,
  canLog, pauseOn, pauseLabel,
} from '../lib/habits'
import { dateKey, dayLabel, weekStart } from '../lib/dates'
import { Modal, type Edit } from './ui'

export function Entry({
  habit: h,
  date,
  update,
  edit,
  detail = false,
}: {
  habit: Habit
  date: string
  update: Update
  edit?: Edit
  detail?: boolean
}) {
  const [input, setInput] = useState(false)
  const entry = entryFor(h, date)
  const done = !!entry?.completed,
    frozen = !!entry?.frozen
  const amount = entry?.value ?? 0
  const quick = h.target >= 1000 ? 500 : h.target >= 20 ? 5 : h.target >= 3 ? 1 : h.target / 4
  const progress =
    h.schedule.type === 'weekly' ? weekProgress(h, date).done + ' / ' + weekProgress(h, date).target + ' за неделю' : null
  const change = (fn: (habit: Habit) => Habit) =>
    update((d) => ({ ...d, habits: d.habits.map((item) => (item.id === h.id ? fn(item) : item)) }))
  const set = (value: number) => change((item) => upsertEntry(item, date, value))
  const used = h.entries.some(e=>e.frozen && weekStart(e.date)===weekStart(date))
  const pause=pauseOn(h,date)
  const disabled = date > dateKey() || !canLog(h,date)
  const status = done
    ? 'Выполнено'
    : frozen
      ? 'Заморозка'
      : h.type === 'boolean'
        ? 'В плане'
        : amount.toLocaleString('ru') + ' / ' + h.target.toLocaleString('ru') + ' ' + h.unit
  return (
    <article className={'habit-card' + (done ? ' done' : '') + (frozen ? ' frozen' : '')}>
      <span className="habit-icon" style={{ background: h.color + '18', color: h.color }}>
        {h.icon === '↗' ? <ArrowUpRight /> : h.icon}
      </span>
      <div className="habit-info">
        <h3>{h.title}</h3>
        <div className="habit-meta">
          {h.type !== 'boolean' && !disabled ? (
            <button
              className="amount"
              aria-label={'Изменить значение ' + h.title}
              onClick={() => setInput(true)}
            >
              {status}
            </button>
          ) : (
            <span className={done ? 'complete' : ''}>{status}</span>
          )}
          {!detail && (
            <span>
              <Flame size={13} fill="currentColor" />
              {streaks(h, date).current} {streakUnit(h)}
            </span>
          )}
          {progress && <span>{progress}</span>}
          {pause && <span className="pause-status">Пауза · {pauseLabel(pause.reason)}</span>}
        </div>
        {h.type !== 'boolean' && !frozen && (
          <div className="mini-bar">
            <i style={{ width: completion(h, date) + '%', background: h.color }} />
          </div>
        )}
      </div>
      {!disabled && (
        <>
          {!done && !frozen && h.type !== 'boolean' && (
            <button className="quick-button" onClick={() => set(amount + quick)}>
              +{quick.toLocaleString('ru', { maximumFractionDigits: 6 })}
            </button>
          )}
          <button
            className={'check ' + (done ? 'checked' : '')}
            onClick={() => set(done ? 0 : h.target)}
            aria-label={'Отметить ' + h.title}
            aria-pressed={done}
          >
            {done && <Check size={18} />}
          </button>
          {detail && !done && !amount && (
            <button
              className={'icon-btn freeze ' + (frozen ? 'active' : '')}
              aria-pressed={frozen}
              aria-label={(frozen ? 'Разморозить ' : 'Заморозить ') + h.title}
              disabled={!frozen && used}
              title={!frozen && used ? 'На этой неделе заморозка уже использована' : 'Защитить серию'}
              onClick={() => change((item) => toggleFreeze(item, date))}
            >
              <Snowflake size={17} />
            </button>
          )}
        </>
      )}
      {edit && (
        <button className="more" onClick={() => edit(h)} aria-label={'Редактировать ' + h.title}>
          <MoreHorizontal size={18} />
        </button>
      )}
      {input && (
        <Modal title={h.title} close={() => setInput(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (set(Number(new FormData(e.currentTarget).get('value')))) setInput(false)
            }}
          >
            <label>
              {dayLabel(date)} · {h.unit}
              <input
                autoFocus
                type="number"
                name="value"
                min="0"
                max={h.target}
                step="any"
                required
                defaultValue={amount}
              />
            </label>
            <button className="new">Сохранить</button>
          </form>
        </Modal>
      )}
    </article>
  )
}
