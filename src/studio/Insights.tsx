import { useMemo, useState } from 'react'
import type { AppData, Update } from '../types'
import { dayLabel, shiftDate, weekStart } from '../lib/dates'
import { download } from '../lib/backup'
import { moodInsights, weeklyComparison } from './insights'
import { weeklyReviewsSchema, type WeeklyReview } from './review-schema'
import './insights.css'

type Props = { data: AppData; update: Update; notify: (text:string)=>void; today:string }
const labels = ['Непростое', 'Нейтральное', 'Обычное', 'Хорошее', 'Отличное']
const rateText=(value:number|null)=>value===null?'—':value+'%'

export function Insights({data, update, notify, today}:Props) {
  const [length,setLength]=useState<7|28|90>(28)
  const [week,setWeek]=useState(weekStart(today))
  const current=weekStart(today), chosen=week>current?current:week
  const mood=useMemo(()=>moodInsights(data,today,length),[data,today,length])
  const review=useMemo(()=>weeklyComparison(data.habits,chosen,today),[data.habits,chosen,today])
  const saved=(data.weeklyReviews??[]).find(row=>row.week===chosen)
  const history=[...(data.weeklyReviews??[])].sort((a,b)=>b.week.localeCompare(a.week))
  return <div className="habit-insights">
    <section className="page-card">
      <p className="eyebrow">ЛИЧНЫЕ НАБЛЮДЕНИЯ</p><h2>Настроение и выполнение привычек</h2>
      <p className="muted">Последние полные дни, без сегодняшнего дня. Сравнение описательное, только по вашим отметкам; это не медицинская оценка и не доказательство причин.</p>
      <div className="hi-row" role="group" aria-label="Период наблюдений">{([7,28,90] as const).map(days=><button type="button" className="hi-button" key={days} aria-pressed={length===days} onClick={()=>setLength(days)}>{days} дн.</button>)}</div>
      <div className="hi-metrics">
        <article><span>Отмечено настроение</span><strong>{mood.noted} / {length}</strong><small>Дней с отметкой</small></article>
        <article><span>Сопоставимо</span><strong>{mood.comparable}</strong><small>С настроением и планом</small></article>
        <article><span>Выполнение плана</span><strong>{rateText(mood.period.rate)}</strong><small>{mood.period.done} из {mood.period.planned} отметок</small></article>
      </div>
      <div className="hi-mood-list">{mood.groups.map((g,i)=><article key={g.mood}>
        <strong><span aria-hidden="true">{g.mood}</span> {labels[i]}</strong>
        <div><small>Дней с настроением: {g.noted} · с планом: {g.comparable}</small>
          {g.mean!==null?<><meter min={0} max={100} value={g.mean} aria-label={labels[i]+': '+g.mean+'%'} /><small>{g.mean}% — среднее выполнение за день</small></>:<small>Недостаточно данных (нужно ≥3 сопоставимых дней)</small>}</div>
      </article>)}</div>
      <p className="muted">Неучтённые дни без плана: {mood.noted-mood.comparable}. В расчёте плана отдельно исключены заморозки ({mood.period.frozen}) и паузы ({mood.period.paused}). Среднее для настроения — среднее дневных долей, а общий процент — доля выполненных отметок.</p>
    </section>
    <section className="page-card"><h2>Что можно попробовать</h2><ul className="hi-suggestions">{mood.suggestions.map(text=><li key={text}>{text}</li>)}</ul></section>
    {review&&<section className="page-card">
      <p className="eyebrow">ЕЖЕНЕДЕЛЬНЫЙ ОБЗОР</p><h2>Итоги недели</h2>
      <div className="hi-row"><button type="button" className="hi-button" disabled={chosen<='1900-01-08'} onClick={()=>setWeek(shiftDate(chosen,-7))}>← Предыдущая</button><button type="button" className="hi-button" disabled={chosen===current} onClick={()=>setWeek(shiftDate(chosen,7))}>Следующая →</button><button type="button" className="hi-button" onClick={()=>setWeek(current)}>Текущая</button></div>
      <p><strong>{dayLabel(review.week)} — {dayLabel(review.through)} {review.through.slice(0,4)}</strong>{review.partial&&' · неделя ещё идёт'}</p>
      <p className="muted">Сравнение с теми же днями предыдущей недели. Сегодняшние отметки могут измениться. История плана пересчитывается по текущим настройкам привычек.</p>
      <div className="hi-metrics">
        <article><span>Эта неделя</span><strong>{rateText(review.now.rate)}</strong><small>{review.now.done} из {review.now.planned} запланировано · {review.now.plannedDays} дн.</small></article>
        <article><span>Прошлая неделя</span><strong>{rateText(review.prior.rate)}</strong><small>{review.prior.done} из {review.prior.planned} запланировано · {review.prior.plannedDays} дн.</small></article>
        <article><span>Разница</span><strong>{review.difference===null?'—':(review.difference>0?'+':'')+review.difference+' п.п.'}</strong><small>Доля выполненных отметок</small></article>
      </div>
      <p className="muted">Эта неделя: заморозки {review.now.frozen} · паузы {review.now.paused} · другие дни без плана {review.now.noPlan} (по привычкам). Незавершённые цели без плана не считаются пропущенными.</p>
      <h3>По привычкам</h3>{!review.now.byHabit.some(r=>r.planned>0)?<p className="muted">За выбранный период плана пока нет.</p>:<div className="hi-habits">{review.now.byHabit.filter(r=>r.planned>0).map(r=><article key={r.habit.id}><strong>{r.habit.title}</strong><meter min={0} max={100} value={r.rate??0} aria-label={r.habit.title+': '+rateText(r.rate)}/><small>{r.done} / {r.planned}</small></article>)}</div>}
      <ReviewForm key={chosen} week={chosen} saved={saved} update={update} notify={notify}/>
    </section>}
    <section className="page-card"><h2>История обзоров</h2><p className="muted">До 104 записей. Сохраняются в данных трекера, входят в ваши резервные копии и, при настроенной синхронизации, передаются вашему серверу. Экспорт — отдельный JSON по вашему запросу.</p>
      {history.length===0?<p>Сохранённых обзоров пока нет.</p>:<div className="hi-history">{history.map(row=><button type="button" key={row.id} className="hi-button" onClick={()=>setWeek(row.week)}>{dayLabel(row.week)} {row.week.slice(0,4)} · Открыть</button>)}</div>}
      <button type="button" className="hi-button" disabled={!history.length} onClick={()=>download(JSON.stringify({version:1,weeklyReviews:history},null,2),'json','habit-weekly-reviews')}>Экспортировать обзоры</button>
    </section>
  </div>
}

function ReviewForm({week,saved,update,notify}:{week:string;saved?:WeeklyReview;update:Update;notify:Props['notify']}) {
  const [worked,setWorked]=useState(saved?.worked??''),[hindered,setHindered]=useState(saved?.hindered??''),[next,setNext]=useState(saved?.next??'')
  const [revision,setRevision]=useState(saved?.updatedAt??'')
  const [status,setStatus]=useState('')
  const changed=revision!==(saved?.updatedAt??'')
  const reset=()=>{setWorked(saved?.worked??'');setHindered(saved?.hindered??'');setNext(saved?.next??'');setRevision(saved?.updatedAt??'');setStatus('Текущая сохранённая копия загружена')}
  const save=()=>{
    if(changed){setStatus('Обзор изменился в другой сессии. Загрузите текущую сохранённую копию.');return}
    const record:WeeklyReview={id:'week-'+week,week,worked:worked.trim(),hindered:hindered.trim(),next:next.trim(),updatedAt:new Date().toISOString()}
    if(!record.worked&&!record.hindered&&!record.next){setStatus('Заполните хотя бы одну заметку.');return}
    let blocked=''
    const ok=update(data=>{
      const rows=data.weeklyReviews??[],existing=rows.find(row=>row.week===week)
      if((existing?.updatedAt??'')!==revision){blocked='Обзор изменился в другой сессии. Загрузите текущую копию.';return data}
      if(!existing&&rows.length>=104){blocked='Достигнут лимит обзоров. Удалите ненужную запись вручную после экспорта.';return data}
      const candidate=[...rows.filter(row=>row.week!==week),record],result=weeklyReviewsSchema.safeParse(candidate)
      if(!result.success){blocked='Не удалось проверить запись.';return data}
      return {...data,weeklyReviews:result.data}
    })
    if(ok&&!blocked){setRevision(record.updatedAt);setStatus('Обзор сохранён');notify('Обзор недели сохранён')}
    else setStatus(blocked||'Не удалось сохранить обзор. Проверьте хранилище.')
  }
  const remove=()=>{
    if(!saved||!window.confirm('Удалить сохранённый обзор этой недели?'))return
    let blocked=false
    const ok=update(data=>{const rows=data.weeklyReviews??[];if(rows.find(row=>row.week===week)?.updatedAt!==revision){blocked=true;return data}return {...data,weeklyReviews:rows.filter(row=>row.week!==week)}})
    if(ok&&!blocked){setWorked('');setHindered('');setNext('');setRevision('');setStatus('Обзор удалён');notify('Обзор удалён')}
    else setStatus(blocked?'Обзор изменён в другой сессии.':'Не удалось удалить обзор.')
  }
  return <form className="hi-review" onSubmit={e=>{e.preventDefault();save()}}>
    <h3>Ваши заметки</h3>
    <label>Что получилось<textarea maxLength={1200} rows={3} value={worked} onChange={e=>setWorked(e.target.value)}/></label>
    <label>Что мешало<textarea maxLength={1200} rows={3} value={hindered} onChange={e=>setHindered(e.target.value)}/></label>
    <label>Мой следующий шаг на следующую неделю<textarea maxLength={1200} rows={3} value={next} onChange={e=>setNext(e.target.value)}/></label>
    {changed&&<p role="alert">Обзор изменён. Чтобы не перезаписать новые данные, загрузите сохранённую копию.</p>}
    <div className="hi-row"><button className="hi-primary" disabled={changed}>Сохранить обзор</button>{changed&&<button type="button" className="hi-button" onClick={reset}>Загрузить сохранённую копию</button>}{saved&&<button type="button" className="hi-button" disabled={changed} onClick={remove}>Удалить обзор</button>}</div>
    <p role="status">{status}</p>
  </form>
}
