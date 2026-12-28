import { useState } from 'react'
import { ArrowUpRight, Archive, RotateCcw, Pencil, PauseCircle } from 'lucide-react'
import { Empty, Modal, Segments, type Edit, type PageProps } from '../components/ui'
import { scheduleLabel, pauseOn, pauseLabel, addPause, resumePause } from '../lib/habits'
import { shiftDate, dayLabel } from '../lib/dates'
import type { Pause } from '../types'

export function Habits({ data, update, today, edit }: PageProps & { edit: Edit }) {
  const [tab, setTab] = useState('active')
  const [pauseId,setPauseId]=useState<string>()
  const [pauseError,setPauseError]=useState('')
  const pauseHabit=data.habits.find(h=>h.id===pauseId&&!h.archived)
  const archived = tab === 'archive'
  const list = data.habits.filter((h) => !!h.archived === archived)
  return (
    <section className="page-card">
      <div className="toolbar">
        <Segments
          items={[
            ['active', 'Активные'],
            ['archive', 'Архив (' + data.habits.filter((h) => h.archived).length + ')'],
          ]}
          value={tab}
          change={setTab}
        />
      </div>
      {list.length ? (
        list.map((h) => (
          <article className="manage-row" key={h.id}>
            <span className="habit-icon" style={{ background: h.color + '18', color: h.color }}>
              {h.icon === '↗' ? <ArrowUpRight /> : h.icon}
            </span>
            <div>
              <b>{h.title}</b>
              <small>
                {scheduleLabel(h)} · {h.period}
                {pauseOn(h,today) && <span className="pause-status"> · Пауза до {dayLabel(pauseOn(h,today)!.endDate)}</span>}
              </small>
            </div>
            {!archived && <button className="soft pause-button" aria-label={'Паузы '+h.title} onClick={()=>{setPauseError('');setPauseId(h.id)}}><PauseCircle size={16}/> <span>Паузы</span></button>}
            <button className="soft" aria-label={'Редактировать ' + h.title} onClick={() => edit(h)}>
              <Pencil size={15} />
              <span>Редактировать</span>
            </button>
            <button
              className="icon-btn"
              onClick={() =>
                update((d) => ({
                  ...d,
                  habits: d.habits.map((item) =>
                    item.id === h.id
                      ? { ...item, archived: !archived, archivedOn: archived ? undefined : today }
                      : item,
                  ),
                }))
              }
              aria-label={archived ? 'Восстановить' : 'Архивировать'}
            >
              {archived ? <RotateCcw size={17} /> : <Archive size={17} />}
            </button>
          </article>
        ))
      ) : (
        <Empty>{archived ? 'Архив пока пуст' : 'Нет активных привычек'}</Empty>
      )}
      {pauseHabit && <Modal title={'Паузы · '+pauseHabit.title} close={()=>setPauseId(undefined)}>
        <p className="pause-note">Запланируйте дни отдыха. Они не считаются пропущенными. Уже сделанные отметки остаются в истории. Недельная цель ограничена количеством доступных дней.</p>
        <div className="pause-list">
          {(pauseHabit.pauses??[]).map(p=><article className="pause-card" key={p.startDate}>
            <div><b>{pauseLabel(p.reason)}</b><small>{dayLabel(p.startDate)} {p.startDate.slice(0,4)} — {dayLabel(p.endDate)} {p.endDate.slice(0,4)}</small><small>{p.endDate<today?'Завершена':p.startDate>today?'Запланирована':'На паузе'}</small></div>
            {p.endDate>=today && <button className="soft" onClick={()=>{
              const future=p.startDate>today
              if(future&&!confirm('Отменить запланированную паузу?'))return
              update(d=>({...d,habits:d.habits.map(h=>h.id===pauseHabit.id?resumePause(h,p.startDate,today):h)}))
            }}>{p.startDate>today?'Отменить':'Возобновить сегодня'}</button>}
          </article>)}
          {!pauseHabit.pauses?.length && <p className="muted">Периодов отдыха пока нет.</p>}
        </div>
        <form className="pause-form" onSubmit={e=>{
          e.preventDefault();const fields=new FormData(e.currentTarget)
          const range:Pause={startDate:String(fields.get('pauseStart')),endDate:String(fields.get('pauseEnd')),reason:String(fields.get('reason')) as Pause['reason']}
          const preview=addPause(pauseHabit,range,today)
          if(!preview){setPauseError('Проверьте даты: период от сегодняшнего дня, не более 366 дней, без пересечений. Лимит — 52 периода.');return}
          let applied=false
          const ok=update(d=>({...d,habits:d.habits.map(h=>{
            if(h.id!==pauseHabit.id)return h
            const next=addPause(h,range,today)
            if(!next)return h
            applied=true;return next
          })}))
          if(ok&&applied){setPauseError('');e.currentTarget.reset()}
          else setPauseError('Не удалось сохранить паузу. Проверьте обновлённое расписание и повторите попытку.')
        }}>
          <label>Начало паузы<input type="date" name="pauseStart" min={today} defaultValue={today} required/></label>
          <label>Конец паузы (включительно)<input type="date" name="pauseEnd" min={today} defaultValue={shiftDate(today,6)} required/></label>
          <label>Причина<select name="reason" defaultValue="rest"><option value="rest">Отдых</option><option value="vacation">Отпуск</option><option value="illness">Самочувствие</option><option value="other">Личная пауза</option></select></label>
          {pauseError && <p role="alert" className="muted">{pauseError}</p>}
          <button type="submit" className="new">Добавить паузу</button>
        </form>
      </Modal>}
    </section>
  )
}
