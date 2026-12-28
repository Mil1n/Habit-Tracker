import { useRef, useState, type FormEvent } from 'react'
import { Modal, type PageProps } from '../components/ui'
import type { AppData, HabitType, Period, ScheduleType } from '../types'
import { recentDays } from '../lib/dates'
import type { AvoidHabit, AvoidStatus } from './avoid-schema'
import { CATEGORIES, TEMPLATES, type Category, type Template, type TemplateDraft, templateDraft, createTemplateHabit, insertTemplate, duplicateTitle, makeId, makeAvoidHabit, insertAvoid, markAvoid, avoidStats, dateValid } from './library'
import { avoidHabitsSchema } from './avoid-schema'
import './library.css'
const text=(error:unknown)=>error instanceof Error?error.message:'Не удалось сохранить изменение.'
const scheduleNames={daily:'Ежедневно',weekdays:'По дням недели',weekly:'Несколько раз за неделю',interval:'С интервалом'}
const statusLabels={avoided:'День без привычки',setback:'Привычка была',untracked:'Не отслеживал(а)'}

function TemplateEditor({template,props,close}:{template:Template;props:PageProps;close:()=>void}){
  const {data,update,notify,today}=props;const [draft,setDraft]=useState(()=>templateDraft(template,today));const [error,setError]=useState('');const busy=useRef(false)
  const set=<K extends keyof TemplateDraft>(key:K,value:TemplateDraft[K])=>{setDraft(old=>({...old,[key]:value}));setError('')}
  const duplicate=duplicateTitle(data.habits,draft.title)
  function submit(e:FormEvent){e.preventDefault();if(busy.current)return;busy.current=true;try{
    const habit=createTemplateHabit(template,draft,today,makeId());let added=false
    const ok=update(current=>{const next=insertTemplate(current,habit);added=next!==current;return next})
    if(!ok||!added){setError(!ok?'Не удалось сохранить. Повторите попытку.':'Привычка с таким названием уже существует. Выберите другое название.');return}
    notify('Шаблон добавлен как новая привычка');close()
  }catch(error){setError(text(error))}finally{busy.current=false}}
  return <Modal title="Настроить шаблон" close={close}><form className="habit-library-form" onSubmit={submit}>
    <p className="muted">{template.icon} {template.description} Это пример, измените его под себя. До сохранения ничего не создаётся.</p>
    <label>Название привычки<input required autoFocus maxLength={300} value={draft.title} onChange={e=>set('title',e.target.value)}/></label>
    <label>Время дня<select value={draft.period} onChange={e=>set('period',e.target.value as Period)}>{['Утро','День','Вечер'].map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Тип привычки<select value={draft.type} onChange={e=>set('type',e.target.value as HabitType)}><option value="boolean">Выполнить</option><option value="number">Количество</option><option value="time">Время в минутах</option></select></label>
    {draft.type!=='boolean'&&<div className="hl-fields"><label>Цель{draft.type==='time'?' (мин)':''}<input required type="number" min="0.001" max="1000000000" step="any" value={draft.target} onChange={e=>set('target',e.target.value)}/></label>{draft.type==='number'&&<label>Единицы<input maxLength={32} value={draft.unit} onChange={e=>set('unit',e.target.value)}/></label>}</div>}
    <label>Расписание<select value={draft.schedule} onChange={e=>set('schedule',e.target.value as ScheduleType)}>{Object.entries(scheduleNames).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    {draft.schedule==='weekdays'&&<fieldset className="hl-dayset"><legend>Выберите дни</legend>{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((day,i)=>{const n=(i+1)%7;return <label key={n}><input type="checkbox" checked={draft.days.includes(n)} onChange={()=>set('days',draft.days.includes(n)?draft.days.filter(d=>d!==n):[...draft.days,n])}/>{day}</label>})}</fieldset>}
    {draft.schedule==='weekly'&&<label>Дней в неделю<input type="number" required min="1" max="7" step="1" value={draft.count} onChange={e=>set('count',e.target.value)}/></label>}
    {draft.schedule==='interval'&&<label>Интервал в днях<input type="number" required min="2" max="3650" step="1" value={draft.interval} onChange={e=>set('interval',e.target.value)}/></label>}
    <label>Начало расписания<input type="date" required min="1900-01-01" max={today} value={draft.start} onChange={e=>set('start',e.target.value)}/></label>
    {(error||duplicate)&&<p role="alert" className="hl-error">{error||'Привычка с таким названием уже существует, возможно в архиве. Измените название.'}</p>}
    <div className="modal-actions"><button className="cancel" type="button" onClick={close}>Отмена</button><button className="new" disabled={!draft.title.trim()||duplicate||(draft.schedule==='weekdays'&&!draft.days.length)}>Добавить привычку</button></div>
  </form></Modal>
}
export function HabitTemplates(props:PageProps){
  const [category,setCategory]=useState<Category|'Все'>('Все');const [selected,setSelected]=useState<Template|null>(null)
  const list=TEMPLATES.filter(t=>category==='Все'||t.category===category)
  return <section className="page-card hl-panel" aria-labelledby="hl-templates"><div className="hl-heading"><div><p className="group-label">БИБЛИОТЕКА</p><h2 id="hl-templates">Начать с готового шаблона</h2><p className="muted">Выбирайте только подходящее. Название, цель, расписание и время дня можно изменить перед добавлением.</p></div><span className="hl-icon" aria-hidden="true">✦</span></div>
    <div className="hl-chips" role="group" aria-label="Категории шаблонов">{(['Все',...CATEGORIES] as const).map(x=><button type="button" key={x} className="soft" aria-pressed={category===x} onClick={()=>setCategory(x)}>{x}</button>)}</div>
    <div className="hl-templates">{list.map(t=><article key={t.id} className="hl-template"><span aria-hidden="true" className="hl-template-icon">{t.icon}</span><div><p className="group-label">{t.category}</p><h3>{t.title}</h3><p className="muted">{t.description}</p><small>{t.type==='boolean'?'Отметка':`${t.target} ${t.unit}`} · {scheduleNames[t.schedule]} · {t.period}</small></div><button className="soft" type="button" onClick={()=>setSelected(t)} aria-label={`Настроить ${t.title}`}>Настроить</button></article>)}</div>
    {selected&&<TemplateEditor key={selected.id} template={selected} props={props} close={()=>setSelected(null)}/>}
  </section>
}

function AvoidEditor({props,habit,close}:{props:PageProps;habit?:AvoidHabit;close:()=>void}){
  const [title,setTitle]=useState(habit?.title??'');const [start,setStart]=useState(habit?.createdAt??props.today);const [error,setError]=useState('');const busy=useRef(false)
  const current=props.data.avoidHabits??[];const duplicate=duplicateTitle(current.filter(h=>h.id!==habit?.id),title)
  function submit(e:FormEvent){e.preventDefault();if(busy.current)return;busy.current=true;try{
    let changed=false
    const newHabit=habit?null:makeAvoidHabit(title,start,makeId())
    if(!habit&&(!dateValid(start)||start>props.today))throw Error('Дата начала должна быть не позднее сегодня.')
    const ok=props.update(data=>{
      if(habit){const list=data.avoidHabits??[];if(duplicateTitle(list.filter(h=>h.id!==habit.id),title))return data;const next=list.map(h=>h.id===habit.id?{...h,title:title.trim()}:h);if(!list.some(h=>h.id===habit.id)||!avoidHabitsSchema.safeParse(next).success)return data;changed=true;return {...data,avoidHabits:next}}
      const next=insertAvoid(data,newHabit!);changed=next!==data;return next
    });if(!ok||!changed){setError('Не удалось сохранить. Проверьте название и доступ к хранилищу.');return}props.notify(habit?'Название сохранено':'Личное наблюдение добавлено');close()
  }catch(e){setError(text(e))}finally{busy.current=false}}
  return <Modal title={habit?'Изменить название':'Новое личное наблюдение'} close={close}><form className="habit-library-form" onSubmit={submit}><p className="muted">Укажите нейтральное название понятное только вам. Не нужно записывать подробности, причины или личные данные.</p><label>Что вы хотите делать реже?<input autoFocus required maxLength={300} value={title} onChange={e=>{setTitle(e.target.value);setError('')}} placeholder="Например, отвлекаться на телефон"/></label>{!habit&&<label>Начало наблюдения<input type="date" required min="1900-01-01" max={props.today} value={start} onChange={e=>setStart(e.target.value)}/></label>}{(error||duplicate)&&<p role="alert" className="hl-error">{error||'Наблюдение с таким названием уже существует.'}</p>}<div className="modal-actions"><button className="cancel" type="button" onClick={close}>Отмена</button><button className="new" disabled={!title.trim()||duplicate}>Сохранить наблюдение</button></div></form></Modal>
}
function AvoidCard({habit,props,edit}:{habit:AvoidHabit;props:PageProps;edit:()=>void}){
  const [selected,setSelected]=useState(props.today);const day=selected>=habit.createdAt&&selected<=props.today?selected:props.today;const [error,setError]=useState('');const stats=avoidStats(habit,props.today);const marked=habit.entries.find(e=>e.date===day)?.status
  function write(status:AvoidStatus|null){try{let found=false;const ok=props.update(data=>{const list=data.avoidHabits??[];const next=list.map(h=>{if(h.id!==habit.id)return h;found=true;return markAvoid(h,day,status,props.today,new Date().toISOString())});return found?{...data,avoidHabits:next}:data});if(!ok||!found)throw Error('Не удалось сохранить отметку.');setError('');props.notify(status===null?'Отметка снята':'Отметка сохранена')}catch(e){setError(text(e))}}
  function archive(){let found=false;const ok=props.update(data=>{const next=(data.avoidHabits??[]).map(h=>{if(h.id!==habit.id)return h;found=true;return {...h,archived:!habit.archived}});return found?{...data,avoidHabits:next}:data});if(ok&&found)props.notify(habit.archived?'Наблюдение восстановлено':'Наблюдение в архиве, история сохранена');else setError('Не удалось изменить архив.')}
  return <article className="hl-avoid-card"><header className="hl-heading"><div><p className="group-label">{habit.archived?'АРХИВ':'ЛИЧНОЕ НАБЛЮДЕНИЕ'}</p><h3>{habit.title}</h3><small className="muted">С {habit.createdAt}</small></div><div className="hl-chips"><button className="soft" type="button" onClick={edit}>Название</button><button className="soft" type="button" onClick={archive}>{habit.archived?'Восстановить':'В архив'}</button></div></header>
    <div className="hl-stats"><div><strong>{stats.avoided}</strong><small>Дней без привычки</small></div><div><strong>{stats.setbacks}</strong><small>Дней с привычкой</small></div><div><strong>{stats.best}</strong><small>Личный рекорд подряд</small></div><div><strong>{stats.current}</strong><small>Серия до сегодня</small></div></div>
    <div className="hl-timeline" aria-label="Отметки за последние 14 календарных дней">{recentDays(props.today,14).map(date=>{const s=habit.entries.find(e=>e.date===date)?.status;return <div key={date} className={'hl-day hl-'+(s??'none')} title={`${date} · ${s?statusLabels[s]:date<habit.createdAt?'До начала':'Нет отметки'}`}><span>{date.slice(8)}</span><b>{s==='avoided'?'✓':s==='setback'?'•':s==='untracked'?'—':'·'}</b><span className="hl-sr">{s?statusLabels[s]:date<habit.createdAt?'До начала':'Нет отметки'}</span></div>})}</div>
    {!habit.archived&&<div className="hl-mark"><label>Дата отметки<input type="date" aria-label={`Дата наблюдения ${habit.title}`} value={day} min={habit.createdAt} max={props.today} onChange={e=>{if(dateValid(e.target.value)&&e.target.value>=habit.createdAt&&e.target.value<=props.today)setSelected(e.target.value)}}/></label><div className="hl-chips" role="group" aria-label="Отметить выбранный день">{(Object.entries(statusLabels) as [AvoidStatus,string][]).map(([s,label])=><button key={s} className="soft" type="button" aria-pressed={marked===s} onClick={()=>write(s)}>{label}</button>)}{marked&&<button className="soft" type="button" onClick={()=>write(null)}>Снять отметку</button>}</div><p className="muted">{marked?statusLabels[marked]:'Нет отметки'} · {stats.untracked} явно не отслеженных дней. Пропущенные даты не считаются успехом или неудачей.</p></div>}
    {error&&<p role="alert" className="hl-error">{error}</p>}
  </article>
}
export function AvoidHabits(props:PageProps){
  const [edit,setEdit]=useState<AvoidHabit|null>();const [showArchive,setShowArchive]=useState(false);const list=props.data.avoidHabits??[];const visible=list.filter(h=>!h.archived||showArchive)
  return <section className="page-card hl-panel" aria-labelledby="hl-avoid"><div className="hl-heading"><div><p className="group-label">ПРОГРЕСС БЕЗ ДАВЛЕНИЯ</p><h2 id="hl-avoid">Привычки, которые хочется сократить</h2><p className="muted">Добровольные отметки только для себя. Дни с привычкой не отменяют прошлые успехи, а отсутствие отметки не оценивается. Это дневник наблюдений, не медицинский инструмент.</p></div><button type="button" className="new" disabled={list.length>=100} onClick={()=>setEdit(null)}>Новое наблюдение</button></div>
    <p className="muted">Названия и отметки сохраняются в данных твоего трекера, входят в его резервные копии/включённую синхронизацию. Не добавляй чувствительные подробности.</p>
    {list.some(h=>h.archived)&&<label className="hl-archive"><input type="checkbox" checked={showArchive} onChange={e=>setShowArchive(e.target.checked)}/> Показать архив</label>}
    {visible.length?visible.map(h=><AvoidCard key={h.id} habit={h} props={props} edit={()=>setEdit(h)}/>):<div className="hl-empty">Наблюдений пока нет. Создайте одно, если хотите осознанно отслеживать свой прогресс.</div>}
    {edit!==undefined&&<AvoidEditor key={edit?.id??'new'} props={props} habit={edit??undefined} close={()=>setEdit(undefined)}/>}
  </section>
}
export function Library(props:PageProps){return <div className="habit-library"><HabitTemplates {...props}/><AvoidHabits {...props}/></div>}
