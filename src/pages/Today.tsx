import { ArrowUpRight, Flame, PanelsTopLeft, Plus, Target } from 'lucide-react'
import { Bar, type PageProps, type Edit } from '../components/ui'
import { Entry } from '../components/Entry'
import { average, goalProgress, timeline } from '../lib/analytics'
import { weekday, dayLabel } from '../lib/dates'
import { dayStats, plannedOn, streaks, streakUnit, pauseOn, pauseLabel } from '../lib/habits'

type TodayProps = PageProps & { edit: Edit; create: () => void; openWidget: () => void; compact: boolean }
export function Today(props: TodayProps) {
  const { data, today, update, edit, create, compact, openWidget } = props
  const habits = data.habits.filter((h) => plannedOn(h, today))
  const paused=data.habits.filter(h=>!h.archived&&pauseOn(h,today))
  const { done, total, rate } = dayStats(habits, today)
  const lead = data.habits
    .filter((h) => !h.archived)
    .map((h) => ({ h, ...streaks(h, today) }))
    .sort((a, b) => b.current - a.current)[0]
  const complete = total > 0 && done === total
  return (
    <>
      {!compact && (
        <section className="hero">
          <div className="ring" style={{ '--progress': rate * 3.6 + 'deg' } as React.CSSProperties}>
            <div>
              <strong>{rate}%</strong>
              <small>сегодня</small>
            </div>
          </div>
          <div className="hero-copy">
            <p className="eyebrow">ПРОГРЕСС СЕГОДНЯ</p>
            <h2>{total ? 'Выполнено ' + done + ' из ' + total : 'Свободный день'}</h2>
            <p>
              {complete
                ? 'На сегодня всё. Отличная работа!'
                : total
                  ? 'Один шаг за другим.'
                  : 'Можно отдохнуть или выбрать новую привычку.'}
            </p>
            <Bar percent={rate} />
          </div>
          {lead && (
            <div className="streak">
              <span>
                <Flame fill="currentColor" size={22} />
              </span>
              <div>
                <small>ТЕКУЩАЯ СЕРИЯ</small>
                <strong>
                  {lead.current} {streakUnit(lead.h)}
                </strong>
                <em>{lead.h.title}</em>
              </div>
            </div>
          )}
        </section>
      )}
      <div className="content-grid">
        <section>
          <div className="section-title">
            <h2>{compact ? done + ' из ' + total + ' сегодня' : 'Сегодня'}</h2>
            {!compact && (
              <button onClick={openWidget}>
                <PanelsTopLeft size={16} />
                Виджет
              </button>
            )}
          </div>
          {paused.length>0 && <div className="pause-empty"><h3>На паузе · {paused.length}</h3>
            {paused.map(h=><p key={h.id} className="pause-status">{h.title} · {pauseLabel(pauseOn(h,today)!.reason)} до {dayLabel(pauseOn(h,today)!.endDate)}</p>)}
            {!compact && <a className="link" href="#habits">Управлять паузами</a>}</div>}
          {habits.length === 0 && (
            <div className="empty compact-empty">
              <div>
                <Plus />
              </div>
              <h2>{data.habits.length ? 'Сегодня нет планов' : 'С чего начнём?'}</h2>
              <p>Выберите одно маленькое действие. Например, читать по 10 минут перед сном.</p>
              <button className="new" onClick={create}>
                Создать привычку
              </button>
            </div>
          )}
          {(['Утро', 'День', 'Вечер'] as const).map((period) => {
            const items = habits.filter((h) => h.period === period)
            return (
              items.length > 0 && (
                <div key={period}>
                  <div className="group-label">
                    <span>{period}</span>
                    <i />
                  </div>
                  {items.map((h) => (
                    <Entry
                      key={h.id}
                      habit={h}
                      update={update}
                      date={today}
                      edit={compact ? undefined : edit}
                    />
                  ))}
                </div>
              )
            )
          })}
        </section>
        {!compact && (
          <aside className="insights">
            <Weekly {...props} />
            <NearestGoal {...props} />
            <section className="side-card mood">
              <p className="eyebrow">САМОЧУВСТВИЕ</p>
              <h3>Как проходит день?</h3>
              <div>
                {(['😕', '😐', '🙂', '😊', '🤩'] as const).map((mood) => (
                  <button
                    key={mood}
                    aria-pressed={data.moods[today] === mood}
                    className={data.moods[today] === mood ? 'selected' : ''}
                    onClick={() => update((d) => ({ ...d, moods: { ...d.moods, [today]: mood } }))}
                  >
                    {mood}
                  </button>
                ))}
              </div>
            </section>
          </aside>
        )}
      </div>
    </>
  )
}

function Weekly({ data, today }: PageProps) {
  const days = timeline(data.habits, today, 7)
  const rate = average(days)
  return (
    <section className="side-card">
      <div className="card-head">
        <div>
          <p className="eyebrow">7 ДНЕЙ</p>
          <h3>Ваш ритм</h3>
        </div>
        <b>{rate === null ? '—' : rate + '%'}</b>
      </div>
      <div className="week-bars">
        {days.map((d) => (
          <div key={d.date} title={dayLabel(d.date) + ' · ' + (d.total ? d.rate + '%' : 'Нет плана')}>
            <i style={{ height: Math.max(4, d.rate) + '%' }} className={d.date === today ? 'best' : ''} />
            <small>{weekday(d.date)}</small>
          </div>
        ))}
      </div>
    </section>
  )
}
function NearestGoal({ data }: PageProps) {
  const goals = data.goals
    .map((goal) => ({ goal, ...goalProgress(data, goal) }))
    .sort((a, b) => b.percent - a.percent)
  const next = goals.find((g) => g.percent < 100) ?? goals[0]
  return (
    <section className="side-card">
      <div className="card-head">
        <div>
          <p className="eyebrow">{next?.percent === 100 ? 'ЦЕЛЬ ДОСТИГНУТА' : 'БЛИЖАЙШАЯ ЦЕЛЬ'}</p>
          <h3>{next?.goal.title ?? 'Выберите цель'}</h3>
        </div>
        <Target size={20} />
      </div>
      {next && (
        <>
          <Bar percent={next.percent} />
          <p className="goal-count">
            {next.total} / {next.goal.target} выполнений <b>{next.percent}%</b>
          </p>
        </>
      )}
      <a className="link" href="#goals">
        {next ? 'Все цели' : 'Добавить цель'}
        <ArrowUpRight size={16} />
      </a>
    </section>
  )
}
