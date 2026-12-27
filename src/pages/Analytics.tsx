import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { average, experience, observations, timeline, habitBreakdown } from '../lib/analytics'
import { dayLabel, fromKey } from '../lib/dates'
import { streaks, streakUnit } from '../lib/habits'
import type { PageProps } from '../components/ui'

export function Analytics({ data, today }: PageProps) {
  const { habits } = data
  const [period, setPeriod] = useState<7 | 28 | 90>(28)
  const year = timeline(habits, today, 365)
  const days = year.slice(-period)
  const breakdown = habitBreakdown(habits, today, period)
  const rate = average(days)
  const { total } = experience(habits)
  const leader = habits.map((h) => ({ h, ...streaks(h, today) })).sort((a, b) => b.best - a.best)[0]
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth
  }, [today])
  return (
    <>
      <div className="metric-grid">
        <div className="metric">
          <p className="eyebrow">ЗА {period} ДНЕЙ</p>
          <strong>{rate === null ? '—' : rate + '%'}</strong>
          <small>В среднем за день с планом</small>
        </div>
        <div className="metric">
          <p className="eyebrow">ВЫПОЛНЕНО</p>
          <strong>{total}</strong>
          <small>За всё время</small>
        </div>
        <div className="metric">
          <p className="eyebrow">РЕКОРД</p>
          <strong>{leader?.best ? leader.best + ' ' + streakUnit(leader.h) : '—'}</strong>
          <small>{leader?.best ? leader.h.title : 'Ваша лучшая серия'}</small>
        </div>
      </div>
      <section className="page-card chart-card">
        <p className="eyebrow">ПОСЛЕДНИЕ 365 ДНЕЙ</p>
        <h2>Карта активности</h2>
        <div className="map-scroll" ref={scroll}>
          <div className="year-map">
            {year.map(({ date, rate, total }, i) => {
              const label = date + ' · ' + (total ? rate + '%' : 'Нет плана')
              return (
                <a
                  key={date}
                  className={'tile heat-' + Math.ceil(rate / 25) + (total ? ' planned' : '')}
                  href={'#calendar/' + date}
                  aria-label={label}
                  title={label}
                  style={i === 0 ? { gridRowStart: ((fromKey(date).getDay() + 6) % 7) + 1 } : undefined}
                />
              )
            })}
          </div>
        </div>
        <div className="legend">
          <span>
            {dayLabel(year[0].date)} {year[0].date.slice(0, 4)} — {dayLabel(today)} {today.slice(0, 4)}
          </span>
          Меньше
          {[0, 1, 2, 3, 4].map((n) => (
            <i key={n} className={'tile heat-' + n} />
          ))}
          Больше
        </div>
      </section>
      <section className="page-card insight-box">
        <Sparkles />
        <div>
          <h3>Что видно по отметкам</h3>
          {observations(habits, today).map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </section>
      <section className="page-card chart-card">
        <p className="eyebrow">ПОСЛЕДНИЕ {period} ДНЕЙ</p>
        <h2>Выполнение плана</h2>
        <div className="analytics-period" role="group" aria-label="Период аналитики">
          {([7, 28, 90] as const).map(days => <button key={days} type="button" aria-pressed={period === days} onClick={() => setPeriod(days)}>{days} дн.</button>)}
        </div>
        <div className="trend">
          {days.map((d, i) => (
            <div key={d.date} title={dayLabel(d.date) + ' · ' + (d.total ? d.rate + '%' : 'Нет плана')}>
              <i style={{ height: Math.max(2, d.rate) + '%' }} />
              <small>{i % 7 === 0 ? d.date.slice(8) : ''}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="page-card">
        <p className="eyebrow">ЗА {period} ДНЕЙ</p>
        <h2>По привычкам</h2>
        <p className="muted">Учитываются только дни с планом, без замороженных дней.</p>
        <div className="habit-breakdown">
          {breakdown.map(({habit, done, planned, rate}) => (
            <article key={habit.id}>
              <div><strong>{habit.title}</strong><small>{planned ? `${done} из ${planned} запланированных` : 'Нет запланированных дней'}</small></div>
              <meter min={0} max={100} value={rate ?? 0} aria-label={habit.title + ': ' + (rate === null ? 'нет плана' : rate + '%')} />
              <b>{rate === null ? '—' : rate + '%'}</b>
            </article>
          ))}
          {!breakdown.length && <p>Добавьте привычку, чтобы увидеть статистику.</p>}
        </div>
      </section>
    </>
  )
}
