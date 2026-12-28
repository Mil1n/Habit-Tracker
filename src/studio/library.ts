import { dateKey, fromKey, daysBetween } from '../lib/dates'
import { trackerSchema, type AppData, type Habit, type HabitType, type Period, type ScheduleType } from '../types'
import { avoidHabitsSchema, type AvoidHabit, type AvoidStatus } from './avoid-schema'
export const CATEGORIES=['Спорт','Сон','Учёба','Программирование','Финансы','Продуктивность'] as const
export type Category=typeof CATEGORIES[number]
export type Template = {id:string;category:Category;title:string;icon:string;color:string;type:HabitType;target:number;unit:string;period:Period;schedule:ScheduleType;days:number[];count?:number;interval?:number;description:string}
const T=(id:string,category:Category,title:string,icon:string,description:string,type:HabitType,target:number,unit:string,period:Period,schedule:ScheduleType='daily',days:number[]=[],count?:number):Template=>({id,category,title,icon,description,type,target,unit,period,schedule,days,count,color:'#7567e8'})
export const TEMPLATES:readonly Template[] = [
  T('walk','Спорт','Прогулка','🚶','Небольшая прогулка в удобном темпе.','time',15,'мин','День'),
  T('movement','Спорт','Разминка','🏃','Своя привычная разминка, без обязательной нагрузки.','boolean',1,'','Утро','weekly',[],3),
  T('wind-down','Сон','Спокойное завершение дня','🌙','Выбери свой вечерний ритуал.','boolean',1,'','Вечер'),
  T('sleep-note','Сон','Записать время сна','☀️','Отметить, что записал свой режим сна.','boolean',1,'','Утро'),
  T('reading','Учёба','Читать учебный материал','📖','Выделить удобное время на чтение.','time',20,'мин','День','weekdays',[1,2,3,4,5]),
  T('review','Учёба','Повторить материал','🧠','Вернуться к пройденной теме.','boolean',1,'','Вечер'),
  T('code','Программирование','Практика программирования','💻','Самостоятельная практика в своём проекте.','time',25,'мин','День','weekdays',[1,2,3,4,5]),
  T('design','Программирование','Разобрать одну задачу','🛠️','Небольшая самостоятельная задача или разбор кода.','number',1,'задач','День'),
  T('expenses','Финансы','Записать расходы','📝','Внести свои фактические расходы, без финансовых рекомендаций.','boolean',1,'','Вечер'),
  T('budget','Финансы','Проверить бюджет','📊','Просмотреть личные записи и план.','boolean',1,'','Вечер','weekly',[],1),
  T('plan','Продуктивность','План на день','🗓️','Записать несколько важных дел.','boolean',1,'','Утро'),
  T('focus','Продуктивность','Время без отвлечений','🎯','Выделить один спокойный рабочий отрезок.','time',20,'мин','День'),
]
export type TemplateDraft={title:string;type:HabitType;target:string;unit:string;period:Period;schedule:ScheduleType;days:number[];count:string;interval:string;start:string}
export function templateDraft(template:Template,today:string):TemplateDraft {
  return {title:template.title,type:template.type,target:String(template.target),unit:template.unit,period:template.period,schedule:template.schedule,days:[...template.days],count:String(template.count??3),interval:String(template.interval??2),start:today}
}
export function dateValid(v:string){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1900-01-01'&&dateKey(fromKey(v))===v}
export function normalizedTitle(t:string){return t.trim().normalize('NFKC').replace(/\s+/gu,' ').toLocaleLowerCase('ru')}
export function duplicateTitle(habits:readonly {title:string}[],title:string){return habits.some(h=>normalizedTitle(h.title)===normalizedTitle(title))}
export function makeId(){return globalThis.crypto.randomUUID?.()??Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}
function validNumber(raw:string,min:number,max:number,integer=false){const v=Number(raw);if(!raw.trim()||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error('Проверьте числовую цель и расписание.');return v}
export function createTemplateHabit(template:Template,draft:TemplateDraft,today:string,id:string):Habit {
  if(!dateValid(today)||!dateValid(draft.start)||draft.start>today)throw Error('Укажите корректную дату начала не позднее сегодня.')
  const title=draft.title.trim();if(!title||title.length>300)throw Error('Введите название до 300 символов.')
  if(!['boolean','number','time'].includes(draft.type)||!['Утро','День','Вечер'].includes(draft.period)||!['daily','weekdays','weekly','interval'].includes(draft.schedule))throw Error('Некорректный тип или расписание.')
  const days=draft.schedule==='weekdays'?[...new Set(draft.days)].sort((a,b)=>a-b):[]
  if(draft.schedule==='weekdays'&&(!days.length||days.some(d=>!Number.isInteger(d)||d<0||d>6)))throw Error('Выберите дни недели.')
  const unit=draft.type==='time'?'мин':draft.type==='number'?draft.unit.trim():''
  if(unit.length>32)throw Error('Единица измерения до 32 символов.')
  const habit:Habit={id,title,type:draft.type,period:draft.period,target:draft.type==='boolean'?1:validNumber(draft.target,.001,1e9),unit,icon:template.icon,color:template.color,createdAt:today,entries:[],schedule:{type:draft.schedule,days,startDate:draft.start,...(draft.schedule==='weekly'?{count:validNumber(draft.count,1,7,true)}:{}),...(draft.schedule==='interval'?{interval:validNumber(draft.interval,2,3650,true)}:{})}}
  return habit
}
export function insertTemplate(data:AppData,habit:Habit):AppData {
  if(data.habits.some(h=>h.id===habit.id)||duplicateTitle(data.habits,habit.title))return data
  // Validate the new entity without rewriting or normalizing existing history.
  const candidate={...data,habits:[...data.habits,habit]};if(!trackerSchema.safeParse(candidate).success)throw Error('Не удалось проверить привычку.');return candidate
}
export function makeAvoidHabit(title:string,today:string,id:string):AvoidHabit {
  const candidate={id,title:title.trim(),createdAt:today,entries:[]};let r=avoidHabitsSchema.safeParse([candidate]);if(!r.success)throw Error('Введите корректное название до 300 символов.');return r.data[0]
}
export function insertAvoid(data:AppData,habit:AvoidHabit):AppData {
  const current=data.avoidHabits??[];if(current.some(h=>h.id===habit.id)||duplicateTitle(current,habit.title))return data
  const next=[...current,habit];if(!avoidHabitsSchema.safeParse(next).success)throw Error('Достигнут предел списка или неверная запись.');return {...data,avoidHabits:next}
}
export function markAvoid(habit:AvoidHabit,day:string,status:AvoidStatus|null,today:string,updatedAt:string):AvoidHabit {
  if(habit.archived||!dateValid(day)||!dateValid(today)||day<habit.createdAt||day>today||status!==null&&!['avoided','setback','untracked'].includes(status))throw Error('Дата вне периода наблюдения.')
  const former=habit.entries.find(e=>e.date===day);if(former?.status===status||(!former&&status===null))return habit
  const next={...habit,entries:[...habit.entries.filter(e=>e.date!==day),...(status===null?[]:[{date:day,status,updatedAt}])].sort((a,b)=>a.date.localeCompare(b.date))}
  if(!avoidHabitsSchema.safeParse([next]).success)throw Error('Не удалось сохранить отметку.');return next
}
export function avoidStats(habit:AvoidHabit,today:string){
  const rows=habit.entries.filter(e=>e.date<=today&&e.date>=habit.createdAt).sort((a,b)=>a.date.localeCompare(b.date));let best=0,run=0,prev='',avoided=0,setbacks=0,untracked=0
  for(const entry of rows){if(entry.status==='avoided'){avoided++;run=prev&&daysBetween(prev,entry.date)===1?run+1:1;best=Math.max(best,run);prev=entry.date}else{if(entry.status==='setback')setbacks++;else untracked++;run=0;prev=''}}
  // Missing calendar days are not successful days. A current series ends only on today's explicit avoided check-in.
  const current=prev===today?run:0;return {avoided,setbacks,untracked,best,current,tracked:avoided+setbacks}
}
