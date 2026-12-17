import { useState } from 'react'
import type { Habit, HabitType, Period, ScheduleType } from '../types'
import { dateKey } from '../lib/dates'
import { Modal, Segments } from './ui'

const icons = ['✦', '💧', '📖', '🏃', '🧘', '🎧', '🌿', '☀️']
export function HabitModal({
  habit,
  close,
  save,
}: {
  habit: Habit | null
  close: () => void
  save: (h: Habit) => void
}) {
  const [title, setTitle] = useState(habit?.title ?? '')
  const [icon, setIcon] = useState(habit?.icon ?? icons[0])
  const [type, setType] = useState<HabitType>(habit?.type ?? 'boolean')
  const [period, setPeriod] = useState<Period>(habit?.period ?? 'Утро')
  const [schedule, setSchedule] = useState<ScheduleType>(habit?.schedule.type ?? 'daily')
  const [days, setDays] = useState(habit?.schedule.days ?? [])
  const submit = (form: HTMLFormElement) => {
    const fields = new FormData(form)
    const startDate = String(fields.get('start'))
    save({
      id: habit?.id ?? crypto.randomUUID(),
      title: title.trim(),
      icon,
      color: habit?.color ?? '#7567e8',
      period,
      type,
      target: type === 'boolean' ? 1 : Number(fields.get('target')),
      unit: type === 'time' ? 'мин' : type === 'number' ? String(fields.get('unit')).trim() : '',
      createdAt: habit?.createdAt ?? dateKey(),
      entries: habit?.entries ?? [],
      archived: habit?.archived,
      archivedOn: habit?.archivedOn,
      schedule: {
        type: schedule,
        days: schedule === 'weekdays' ? days : [],
        startDate,
        interval: schedule === 'interval' ? Number(fields.get('interval')) : undefined,
        count: schedule === 'weekly' ? Number(fields.get('count')) : undefined,
      },
    })
  }
  return (
    <Modal title={habit ? 'Редактировать привычку' : 'Новая привычка'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
        }}
      >
        <label>
          Название
          <input
            autoFocus
            required
            maxLength={300}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Например, читать 30 минут"
          />
        </label>
        <div className="weekday-picker">
          {icons.map((i) => (
            <button
              type="button"
              key={i}
              aria-pressed={icon === i}
              className={i === icon ? 'selected' : ''}
              onClick={() => setIcon(i)}
            >
              {i}
            </button>
          ))}
        </div>
        <div className="field">
          Тип
          <Segments
            items={[
              ['boolean', 'Выполнить'],
              ['number', 'Количество'],
              ['time', 'Время'],
            ]}
            value={type}
            change={setType}
          />
        </div>
        {type !== 'boolean' && (
          <div className="inline-fields">
            <label>
              Цель {type === 'time' ? 'в минутах' : ''}
              <input
                name="target"
                required
                type="number"
                step="any"
                min="0.001"
                max="1000000000"
                defaultValue={habit?.target ?? 1}
              />
            </label>
            {type === 'number' && (
              <label>
                Единицы
                <input name="unit" maxLength={32} defaultValue={habit?.unit || 'раз'} />
              </label>
            )}
          </div>
        )}
        <div className="field">
          Расписание
          <Segments
            items={[
              ['daily', 'Ежедневно'],
              ['weekdays', 'По дням'],
              ['weekly', 'За неделю'],
              ['interval', 'Интервал'],
            ]}
            value={schedule}
            change={setSchedule}
          />
        </div>
        {schedule === 'weekdays' && (
          <div className="weekday-picker">
            {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((label, i) => {
              const n = (i + 1) % 7
              return (
                <button
                  type="button"
                  className={days.includes(n) ? 'selected' : ''}
                  aria-pressed={days.includes(n)}
                  key={n}
                  onClick={() =>
                    setDays((old) => (old.includes(n) ? old.filter((x) => x !== n) : [...old, n]))
                  }
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}
        {schedule === 'interval' && (
          <label>
            Интервал в днях
            <input
              name="interval"
              required
              type="number"
              min="2"
              max="3650"
              defaultValue={habit?.schedule.interval ?? 2}
            />
          </label>
        )}
        {schedule === 'weekly' && (
          <label>
            Сколько дней в неделю (пн — вс)
            <input
              name="count"
              required
              type="number"
              min="1"
              max="7"
              defaultValue={habit?.schedule.count ?? 3}
            />
          </label>
        )}
        <label>
          Начало расписания
          <input
            name="start"
            type="date"
            required
            min="1900-01-01"
            max={dateKey()}
            defaultValue={habit?.schedule.startDate ?? dateKey()}
          />
        </label>
        {habit && habit.entries.length > 0 && (
          <small className="muted">
            Изменения расписания повлияют на расчёт прошлых серий. Отметки сохранятся.
          </small>
        )}
        <div className="field">
          Время дня
          <Segments
            items={[
              ['Утро', 'Утро'],
              ['День', 'День'],
              ['Вечер', 'Вечер'],
            ]}
            value={period}
            change={setPeriod}
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="cancel" onClick={close}>
            Отмена
          </button>
          <button className="new" disabled={!title.trim() || (schedule === 'weekdays' && !days.length)}>
            Сохранить
          </button>
        </div>
      </form>
    </Modal>
  )
}
