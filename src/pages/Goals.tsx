import { useState } from 'react'
import { Plus, Target } from 'lucide-react'
import { goalProgress, experience, goalMap } from '../lib/analytics'
import { streaks } from '../lib/habits'
import { Bar, Empty, Modal, type PageProps } from '../components/ui'
import type { Goal } from '../types'

export function Goals({ data, update }: PageProps) {
  const [edit, setEdit] = useState<Goal | null>()
  const [invalid, setInvalid] = useState(false)
  const close = () => {
    setInvalid(false)
    setEdit(undefined)
  }
  const save = (form: HTMLFormElement) => {
    const fields = new FormData(form)
    const goal: Goal = {
      title: String(fields.get('title')).trim(),
      id: edit?.id ?? crypto.randomUUID(),
      target: Number(fields.get('target')),
      habitIds: fields.getAll('habit').map(String),
      color: '#7567e8',
    }
    if (!goal.title || !goal.habitIds.length) {
      setInvalid(true)
      return
    }
    if (
      update((d) => ({
        ...d,
        goals: edit ? d.goals.map((g) => (g.id === edit.id ? goal : g)) : [...d.goals, goal],
      }))
    )
      close()
  }
  return (
    <>
      <div className="section-title">
        <p>Учитываются все выполнения выбранных привычек за всё время.</p>
        <button className="soft" disabled={!data.habits.length} onClick={() => setEdit(null)}>
          <Plus size={16} />
          Добавить цель
        </button>
      </div>
      {!data.goals.length && (
        <Empty>{data.habits.length ? 'Создайте первую цель' : 'Сначала добавьте привычку'}</Empty>
      )}
      <div className="cards-grid">
        {data.goals.map((goal) => {
          const { habits, total, percent } = goalProgress(data, goal)
          const map = goalMap(data,goal)
          return (
            <article className="page-card goal-large" key={goal.id}>
              <Target style={{ color: goal.color }} />
              <p className="eyebrow">{percent === 100 ? 'ЦЕЛЬ ДОСТИГНУТА' : 'АКТИВНАЯ ЦЕЛЬ'}</p>
              <h2>{goal.title}</h2>
              <p className="muted">{habits.map((h) => h.title).join(' · ')}</p>
              <Bar percent={percent} />
              <b>
                {total} / {goal.target} выполнений · {percent}%
              </b>
              <details className="goal-map">
                <summary>Карта цели · {map.remaining ? 'осталось '+map.remaining : 'достигнута'}</summary>
                <ol className="goal-milestones" aria-label="Этапы цели">
                  {map.milestones.map(m=><li key={m.mark} data-reached={m.reached}><strong>{m.reached?'✓ ':''}{m.mark}%</strong><small>{m.target}</small></li>)}
                </ol>
                <p>{map.next ? 'До следующего этапа: '+Math.max(0,map.next.target-total) : 'Все этапы пройдены'}</p>
                {map.contributions.map(({habit,completed})=><div key={habit.id} className="goal-contribution"><span>{habit.icon} {habit.title}</span><b>{completed}</b><meter min={0} max={Math.max(total,1)} value={completed} aria-label={habit.title+': '+completed} /></div>)}
              </details>
              <button className="soft" onClick={() => setEdit(goal)}>
                Изменить
              </button>
            </article>
          )
        })}
      </div>
      {edit !== undefined && (
        <Modal title={edit ? 'Изменить цель' : 'Новая цель'} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save(e.currentTarget)
            }}
          >
            <label>
              Название цели
              <input name="title" defaultValue={edit?.title} maxLength={300} pattern=".*\S.*" required />
            </label>
            <label>
              Количество выполнений
              <input
                name="target"
                type="number"
                defaultValue={edit?.target ?? 30}
                min="1"
                max="1000000000"
                required
              />
            </label>
            <fieldset>
              <legend>Выберите хотя бы одну привычку</legend>
              {data.habits.map((h) => (
                <label key={h.id}>
                  <input
                    type="checkbox"
                    name="habit"
                    value={h.id}
                    defaultChecked={edit?.habitIds.includes(h.id) ?? !h.archived}
                  />
                  {h.title}
                </label>
              ))}
            </fieldset>
            {invalid && <p role="alert">Укажите название и выберите хотя бы одну привычку.</p>}
            <div className="modal-actions">
              {edit && (
                <button
                  type="button"
                  className="cancel"
                  onClick={() => {
                    if (
                      confirm('Удалить цель? Отметки привычек останутся.') &&
                      update((d) => ({ ...d, goals: d.goals.filter((g) => g.id !== edit.id) }))
                    )
                      close()
                  }}
                >
                  Удалить
                </button>
              )}
              <button className="new">Сохранить</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}

export function Achievements({ data, today }: PageProps) {
  const { habits } = data
  const best = Math.max(
    0,
    ...habits.filter((h) => h.schedule.type !== 'weekly').map((h) => streaks(h, today).best),
  )
  const { total, level, xp, remaining } = experience(habits)
  const items = [
    ['🔥', 'Первое пламя', 'Серия 3 дня', best >= 3],
    ['⚡', 'В ритме', 'Серия 7 дней', best >= 7],
    ['🏆', 'Неудержимый', 'Серия 30 дней', best >= 30],
    ['💯', 'Сотня', '100 выполнений', total >= 100],
    [
      '🌅',
      'Ранний старт',
      '10 утренних выполнений',
      experience(habits.filter((h) => h.period === 'Утро')).total >= 10,
    ],
    [
      '🗓️',
      'Своя неделя',
      'Недельная цель 2 недели подряд',
      habits.some((h) => h.schedule.type === 'weekly' && streaks(h, today).best >= 2),
    ],
  ] as const
  return (
    <>
      <section className="page-card chart-card">
        <p className="eyebrow">ВАШ ОПЫТ</p>
        <h2>
          Уровень {level} · {xp} XP
        </h2>
        <p className="muted">+10 XP за выполнение. До следующего уровня ещё {remaining} XP.</p>
        <Bar percent={100 - remaining} />
      </section>
      <div className="achievement-grid">
        {items.map(([icon, title, text, unlocked]) => (
          <article className={'achievement ' + (unlocked ? 'unlocked' : '')} key={title}>
            <span>{icon}</span>
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
            <small>{unlocked ? 'Получено' : 'В процессе'}</small>
          </article>
        ))}
      </div>
    </>
  )
}
