import { useEffect, useState } from 'react'
import type { AppData, Habit, Update } from '../types'
import { shiftDate, dayLabel } from '../lib/dates'
import {
  type Routine, type Challenge, MAX_ROUTINES, MAX_STEPS, MAX_ROUTINE_LOGS,
  MAX_CHALLENGES, CHALLENGE_DAYS, routinesSchema, challengesSchema,
} from './plans-schema'
import './plans.css'

export function routineDay(r:Routine,date:string){
  const steps=r.steps.filter(s=>s.createdOn<=date)
  const ids=new Set(r.logs.find(l=>l.date===date)?.stepIds??[])
  const done=steps.filter(s=>ids.has(s.id)).length
  return {steps,done,total:steps.length,complete:steps.length>0&&done===steps.length,ids}
}
export function toggleRoutineStep(r:Routine,stepId:string,date:string,today:string):Routine{
  if(date>today||date<r.createdOn||!r.steps.some(s=>s.id===stepId&&s.createdOn<=date))return r
  const log=r.logs.find(l=>l.date===date)
  if(!log&&r.logs.length>=MAX_ROUTINE_LOGS)return r
  const ids=new Set(log?.stepIds??[])
  if(ids.has(stepId))ids.delete(stepId);else ids.add(stepId)
  return {...r,logs:[...r.logs.filter(l=>l.date!==date),...(ids.size?[{date,stepIds:[...ids]}]:[])]}
}
export function removeRoutineStep(r:Routine,stepId:string):Routine{
  if(r.steps.length<=1||!r.steps.some(s=>s.id===stepId))return r
  return {...r,steps:r.steps.filter(s=>s.id!==stepId),logs:r.logs.map(l=>({...l,stepIds:l.stepIds.filter(id=>id!==stepId)})).filter(l=>l.stepIds.length)}
}
export function moveRoutineStep(r:Routine,stepId:string,direction:-1|1):Routine{
  const i=r.steps.findIndex(s=>s.id===stepId),j=i+direction
  if(i<0||j<0||j>=r.steps.length)return r
  const steps=[...r.steps]; [steps[i],steps[j]]=[steps[j],steps[i]];return {...r,steps}
}
export function challengeEnd(c:Challenge){return shiftDate(c.startDate,c.days-1)}
export function challengeProgress(c:Challenge,habits:Habit[],today:string){
  const end=challengeEnd(c),through=today<end?today:end
  const habit=c.source==='habit'?habits.find(h=>h.id===c.habitId):undefined
  const raw=c.source==='manual'?c.dates:habit?.entries.filter(e=>e.completed&&!e.frozen).map(e=>e.date)??[]
  const dates=[...new Set(raw.filter(d=>d>=c.startDate&&d<=through))].sort()
  const count=dates.length
  const thresholds=[...new Set([.25,.5,.75,1].map(f=>Math.ceil(c.target*f)))]
  const badges=thresholds.map((target,index)=>({target,earned:count>=target,label:target===c.target?'Финиш':`Этап ${index+1}`}))
  return {end,dates,count,badges,percent:Math.min(100,Math.round(count/c.target*100)),complete:count>=c.target,
    missing:c.source==='habit'&&!habit,habit,upcoming:today<c.startDate,expired:today>end}
}
export function toggleChallengeDay(c:Challenge,date:string,today:string):Challenge{
  if(c.source!=='manual'||date<c.startDate||date>today||date>challengeEnd(c))return c
  return {...c,dates:c.dates.includes(date)?c.dates.filter(d=>d!==date):[...c.dates,date].sort()}
}
const newId=()=>crypto.randomUUID()
const fmt=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
function Timer({minutes}:{minutes:number}){
  const [seconds,setSeconds]=useState(minutes*60)
  const [deadline,setDeadline]=useState<number|null>(null)
  useEffect(()=>{
    if(deadline===null)return
    const tick=()=>{const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));setSeconds(left);if(left===0)setDeadline(null)}
    const timer=window.setInterval(tick,250);tick();return()=>clearInterval(timer)
  },[deadline])
  return <div className="plans-timer">
    <strong aria-label="Оставшееся время">{fmt(seconds)}</strong>
    <button type="button" className="plans-button" disabled={seconds===0&&deadline===null} onClick={()=>{
      if(deadline!==null){setSeconds(Math.max(0,Math.ceil((deadline-Date.now())/1000)));setDeadline(null)}
      else setDeadline(Date.now()+seconds*1000)
    }}>{deadline===null?'Пуск':'Пауза'}</button>
    <button type="button" className="plans-button" onClick={()=>{setDeadline(null);setSeconds(minutes*60)}}>Сброс</button>
    {seconds===0&&<small role="status">Время вышло. Отметьте шаг сами.</small>}
  </div>
}
type Props={data:AppData;update:Update;notify:(text:string)=>void;today:string}
const readMinutes=(value:string)=>value.trim()===''?0:Number(value)
const validMinutes=(n:number)=>Number.isInteger(n)&&n>=0&&n<=120
function StepInputs({title,setTitle,minutes,setMinutes,prefix}:{title:string;setTitle:(s:string)=>void;minutes:string;setMinutes:(s:string)=>void;prefix:string}){
  return <>
    <label>{prefix}<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} placeholder="Например, выпить стакан воды"/></label>
    <label>Таймер, мин. (необязательно)<input value={minutes} onChange={e=>setMinutes(e.target.value)} type="number" min={0} max={120} step={1} placeholder="0"/></label>
  </>
}
function RoutineCard({routine:r,date,today,mutate,notify}:{routine:Routine;date:string;today:string;mutate:(fn:(r:Routine)=>Routine|null,msg:string)=>void;notify:Props['notify']}){
  const [newTitle,setNewTitle]=useState(''),[minutes,setMinutes]=useState('')
  const day=routineDay(r,date)
  function add(){
    const m=readMinutes(minutes),title=newTitle.trim()
    if(!title||!validMinutes(m)){notify('Введите шаг и время от 0 до 120 минут.');return}
    if(r.steps.length>=MAX_STEPS){notify('Не больше '+MAX_STEPS+' шагов.');return}
    mutate(old=>old.steps.length>=MAX_STEPS?old:{...old,steps:[...old.steps,{id:newId(),title,minutes:m,createdOn:today}]},'Шаг добавлен')
    setNewTitle('');setMinutes('')
  }
  return <article className="plans-card">
    <div className="plans-card-head">
      <div><small>{r.period==='morning'?'Утро':'Вечер'}</small><h3>{r.title}</h3></div>
      <span className={'plans-pill '+(day.complete?'plans-earned':'')}>{day.done}/{day.total}{day.complete?' · Выполнено':''}</span>
    </div>
    <progress max={Math.max(1,day.total)} value={day.done} aria-label={'Шаги '+r.title}/>
    {!day.total&&<p className="plans-muted">Рутина ещё не существовала в эту дату.</p>}
    <ol className="plans-steps">
      {day.steps.map((step)=>{
        const i=r.steps.findIndex(s=>s.id===step.id)
        return <li key={step.id} className={day.ids.has(step.id)?'plans-step done':'plans-step'}>
          <label className="plans-check"><input type="checkbox" checked={day.ids.has(step.id)} onChange={()=>mutate(old=>toggleRoutineStep(old,step.id,date,today),'Рутина обновлена')}/><span>{step.title}</span></label>
          {date===today&&step.minutes>0&&!day.ids.has(step.id)&&<Timer key={date+step.id} minutes={step.minutes}/>}
          <div className="plans-step-actions">
            <button type="button" className="plans-button" aria-label={'Поднять '+step.title} disabled={i===0} onClick={()=>mutate(old=>moveRoutineStep(old,step.id,-1),'Порядок обновлён')}>↑</button>
            <button type="button" className="plans-button" aria-label={'Опустить '+step.title} disabled={i===r.steps.length-1} onClick={()=>mutate(old=>moveRoutineStep(old,step.id,1),'Порядок обновлён')}>↓</button>
            <button type="button" className="plans-button" disabled={r.steps.length<=1} onClick={()=>{if(window.confirm('Удалить шаг и его отметки за прошлые дни?'))mutate(old=>removeRoutineStep(old,step.id),'Шаг удалён')}}>Удалить шаг</button>
          </div>
        </li>
      })}
    </ol>
    {date===today&&<details className="plans-details"><summary>Добавить шаг</summary><div className="plans-form">
      <StepInputs title={newTitle} setTitle={setNewTitle} minutes={minutes} setMinutes={setMinutes} prefix="Новый шаг"/>
      <button type="button" className="plans-button plans-primary" disabled={r.steps.length>=MAX_STEPS} onClick={add}>Добавить</button>
    </div></details>}
    <button type="button" className="plans-button plans-remove" onClick={()=>{if(window.confirm('Удалить рутину и все её отметки?'))mutate(()=>null,'Рутина удалена')}}>Удалить рутину</button>
  </article>
}
function ChallengeCard({challenge:c,data,today,mutate}:{challenge:Challenge;data:AppData;today:string;mutate:(fn:(c:Challenge)=>Challenge|null,msg:string)=>void}){
  const p=challengeProgress(c,data.habits,today)
  const last=today<p.end?today:p.end
  const [chosen,setChosen]=useState('')
  const date=chosen>=c.startDate&&chosen<=last?chosen:last
  const recorded=p.dates.includes(date)
  return <article className="plans-card">
    <div className="plans-card-head"><div><small>{c.days} дней · {c.source==='habit'?'По привычке':'Ручные отметки'}</small><h3>{c.title}</h3></div>
      <span className={'plans-pill '+(p.complete?'plans-earned':'')}>{p.complete?'Цель достигнута':p.upcoming?'Ещё не начат':p.expired?'Период завершён':'В процессе'}</span></div>
    <p className="plans-muted">{dayLabel(c.startDate)} — {dayLabel(p.end)} · {c.startDate} / {p.end}</p>
    <div className="plans-metric"><strong>{p.count} / {c.target}</strong><span>дней выполнения · {p.percent}%</span></div>
    <progress max={c.target} value={Math.min(c.target,p.count)} aria-label={'Прогресс '+c.title}/>
    <div className="plans-badges">{p.badges.map(b=><div key={b.target} className={'plans-badge '+(b.earned?'plans-earned':'')}>
      <span aria-hidden="true">{b.earned?'✓':'○'}</span><b>{b.label}</b><small>{b.target} дн.</small>
    </div>)}</div>
    <div className="plans-days" aria-label="Дни челленджа">{Array.from({length:c.days},(_,i)=>{
      const d=shiftDate(c.startDate,i),done=p.dates.includes(d)
      return <span key={d} title={d+(done?' · выполнено':d>today?' · будущий день':' · нет отметки')} aria-label={d+(done?' выполнено':d>today?' будущий день':' нет отметки')} className={done?'done':d>today?'future':''}>{i+1}</span>
    })}</div>
    {c.source==='habit'?<p className="plans-muted">{p.missing?'Связанная привычка удалена или недоступна. Прогресс не выдумывается.':'Источник: '+p.habit?.title+'. Учитываются только реально выполненные записи, один день максимум. Измените отметки в самой привычке.'}</p>:
      !p.upcoming&&<div className="plans-manual"><label>Дата отметки<input type="date" min={c.startDate} max={last} value={date} onChange={e=>setChosen(e.target.value)}/></label>
        <button type="button" className="plans-button plans-primary" onClick={()=>mutate(old=>toggleChallengeDay(old,date,today),recorded?'Отметка снята':'День отмечен')}>{recorded?'Снять отметку':'Отметить выполнение'}</button></div>}
    <p className="plans-muted">Значки вычисляются из фактического прогресса; они не начисляют XP и могут исчезнуть при отмене отметки.</p>
    <button type="button" className="plans-button plans-remove" onClick={()=>{if(window.confirm('Удалить челлендж? Связанные привычки останутся.'))mutate(()=>null,'Челлендж удалён')}}>Удалить челлендж</button>
  </article>
}
export function Plans({data,update,notify,today}:Props){
  const [tab,setTab]=useState<'routines'|'challenges'>('routines')
  const [routineDate,setRoutineDate]=useState('')
  const date=routineDate&&routineDate<=today?routineDate:today
  const [rTitle,setRTitle]=useState(''),[period,setPeriod]=useState<'morning'|'evening'>('morning')
  const [stepTitle,setStepTitle]=useState(''),[stepMinutes,setStepMinutes]=useState('')
  const [cTitle,setCTitle]=useState(''),[duration,setDuration]=useState<Challenge['days']>(7),[target,setTarget]=useState('7')
  const [source,setSource]=useState<'manual'|'habit'>('manual'),[habitId,setHabitId]=useState('')
  const [startDate,setStartDate]=useState(today)
  const routines=data.routines??[],challenges=data.challenges??[]
  const habits=data.habits.filter(h=>!h.archived)
  function change(field:'routines'|'challenges',fn:(d:AppData)=>AppData,msg:string){
    let changed=false,invalid=false
    const ok=update(d=>{
      const next=fn(d)
      const valid=field==='routines'?routinesSchema.safeParse(next.routines??[]).success:challengesSchema.safeParse(next.challenges??[]).success
      if(!valid){invalid=true;return d}
      changed=next!==d;return next
    })
    if(ok&&changed)notify(msg)
    else if(invalid)notify('Не удалось сохранить: проверьте данные и лимиты.')
    else if(ok)notify('Изменение не применено: запись недоступна или достигнут лимит.')
    return ok&&changed
  }
  function createRoutine(){
    const title=rTitle.trim(),step=stepTitle.trim(),minutes=readMinutes(stepMinutes)
    if(!title||!step||!validMinutes(minutes)){notify('Введите название, первый шаг и допустимое время.');return}
    const r:Routine={id:newId(),title,period,createdOn:today,steps:[{id:newId(),title:step,minutes,createdOn:today}],logs:[]}
    if(change('routines',d=>({...d,routines:[...(d.routines??[]),r]}),'Рутина создана')){setRTitle('');setStepTitle('');setStepMinutes('')}
  }
  function createChallenge(){
    const title=cTitle.trim(),n=Number(target)
    if(!title||!Number.isInteger(n)||n<1||n>duration||!startDate||(source==='habit'&&!habits.some(h=>h.id===habitId))){notify('Заполните название, цель, дату и источник.');return}
    const common={id:newId(),title,startDate,days:duration,target:n}
    const c:Challenge=source==='manual'?{...common,source,dates:[]}:{...common,source,habitId}
    if(change('challenges',d=>({...d,challenges:[...(d.challenges??[]),c]}),'Челлендж создан'))setCTitle('')
  }
  function mutateRoutine(id:string,fn:(r:Routine)=>Routine|null,msg:string){
    change('routines',d=>{const old=(d.routines??[]).find(x=>x.id===id);if(!old)return d;const next=fn(old);if(next===old)return d;return {...d,routines:(d.routines??[]).flatMap(x=>x.id===id?next?[next]:[]:[x])}},msg)
  }
  function mutateChallenge(id:string,fn:(c:Challenge)=>Challenge|null,msg:string){
    change('challenges',d=>{const old=(d.challenges??[]).find(x=>x.id===id);if(!old)return d;const next=fn(old);if(next===old)return d;return {...d,challenges:(d.challenges??[]).flatMap(x=>x.id===id?next?[next]:[]:[x])}},msg)
  }
  return <section className="habit-plans">
    <header className="plans-hero"><small>HABIT STUDIO / ПЛАНЫ</small><h2>Один шаг каждый день</h2><p>Соберите утренние и вечерние последовательности или выберите личный челлендж. Отмечайте только выполненное.</p></header>
    <div className="plans-tabs" aria-label="Рутины и челленджи">
      <button type="button" className="plans-button" aria-pressed={tab==='routines'} onClick={()=>setTab('routines')}>Рутины</button>
      <button type="button" className="plans-button" aria-pressed={tab==='challenges'} onClick={()=>setTab('challenges')}>Челленджи</button>
    </div>
    {tab==='routines'?<>
      <section className="plans-card"><h3>Новая рутина</h3><div className="plans-form">
        <label>Название<input value={rTitle} maxLength={100} onChange={e=>setRTitle(e.target.value)} placeholder="Спокойное утро"/></label>
        <label>Период<select aria-label="Период рутины" value={period} onChange={e=>setPeriod(e.target.value as typeof period)}><option value="morning">Утро</option><option value="evening">Вечер</option></select></label>
        <StepInputs title={stepTitle} setTitle={setStepTitle} minutes={stepMinutes} setMinutes={setStepMinutes} prefix="Первый шаг"/>
        <button type="button" className="plans-button plans-primary" disabled={routines.length>=MAX_ROUTINES} onClick={createRoutine}>Создать рутину</button>
      </div></section>
      <div className="plans-daybar"><label>Дата выполнения<input type="date" max={today} min="1900-01-01" value={date} onChange={e=>{if(e.target.value&&e.target.value<=today)setRoutineDate(e.target.value)}}/></label><button type="button" className="plans-button" onClick={()=>setRoutineDate('')}>Сегодня</button></div>
      <p className="plans-muted">Шаги учитываются один раз для выбранной локальной даты. Таймер не ставит отметку автоматически, не хранится после ухода со страницы и доступен только на сегодня. Добавленные шаги начинают действовать с текущего дня.</p>
      {!routines.length&&<p className="plans-empty">Пока нет рутин. Начните с небольшого первого шага.</p>}
      {(['morning','evening'] as const).map(p=>routines.some(r=>r.period===p)&&<section key={p} className="plans-list"><h3>{p==='morning'?'Утренние ритуалы':'Вечерние ритуалы'}</h3>{routines.filter(r=>r.period===p).map(r=><RoutineCard key={r.id} routine={r} date={date} today={today} notify={notify} mutate={(fn,msg)=>mutateRoutine(r.id,fn,msg)}/>)}</section>)}
    </>:<>
      <section className="plans-card"><h3>Новый челлендж</h3><div className="plans-form">
        <label>Название<input value={cTitle} maxLength={100} onChange={e=>setCTitle(e.target.value)} placeholder="Больше движения"/></label>
        <label>Период<select aria-label="Период" value={duration} onChange={e=>{const n=Number(e.target.value) as Challenge['days'];setDuration(n);setTarget(String(n))}}>{CHALLENGE_DAYS.map(n=><option key={n} value={n}>{n} дней</option>)}</select></label>
        <label>Дата начала<input type="date" min="1900-01-01" max="9998-12-31" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label>
        <label>Цель, дней выполнения<input type="number" min={1} max={duration} step={1} value={target} onChange={e=>setTarget(e.target.value)}/></label>
        <label>Источник<select aria-label="Источник" value={source} onChange={e=>setSource(e.target.value as typeof source)}><option value="manual">Отмечать вручную</option><option value="habit">Связать с привычкой</option></select></label>
        {source==='habit'&&<label>Привычка<select aria-label="Привычка" value={habitId} onChange={e=>setHabitId(e.target.value)}><option value="">Выберите</option>{habits.map(h=><option value={h.id} key={h.id}>{h.title}</option>)}</select></label>}
        <button type="button" className="plans-button plans-primary" disabled={challenges.length>=MAX_CHALLENGES} onClick={createChallenge}>Создать челлендж</button>
      </div><p className="plans-muted">Цель — число отдельных дней с выполнением в пределах периода. Если привычка не ежедневная, выберите достижимую цель.</p></section>
      {!challenges.length&&<p className="plans-empty">Нет челленджей. Выберите период и цель.</p>}
      <div className="plans-list">{challenges.map(c=><ChallengeCard key={c.id} challenge={c} data={data} today={today} mutate={(fn,msg)=>mutateChallenge(c.id,fn,msg)}/>)}</div>
    </>}
  </section>
}
