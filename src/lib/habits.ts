import type { AppData, Habit, HabitEntry, Schedule } from '../types';

export const dateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export const fromKey = (key: string) => { const [y,m,d]=key.split('-').map(Number); return new Date(y,m-1,d) };
export const shiftDate = (key:string, days:number) => { const d=fromKey(key); d.setDate(d.getDate()+days); return dateKey(d) };
export const entryFor = (habit: Habit, date = dateKey()) => habit.entries.find(entry=>entry.date===date);
export const valueFor = (habit: Habit, date = dateKey()) => entryFor(habit,date)?.value ?? 0;
export const isComplete = (habit: Habit, date = dateKey()) => entryFor(habit,date)?.completed ?? false;
export const completion = (habit: Habit, date = dateKey()) => Math.min(100, Math.round(valueFor(habit,date)/habit.target*100));

export function isScheduled(schedule: Schedule, dateKeyValue: string): boolean {
  const date=fromKey(dateKeyValue); if(date < fromKey(schedule.startDate)) return false;
  if(schedule.type==='daily') return true;
  if(schedule.type==='weekdays') return schedule.days.includes(date.getDay());
  if(schedule.type==='interval') return Math.floor((date.getTime()-fromKey(schedule.startDate).getTime())/86400000)%(schedule.interval||1)===0;
  return schedule.days.length ? schedule.days.includes(date.getDay()) : true;
}

export function calculateStreak(habit: Habit, today = new Date()): number {
  let cursor=dateKey(today); let streak=0; let inspected=0;
  if(isScheduled(habit.schedule,cursor)&&!isComplete(habit,cursor)) cursor=shiftDate(cursor,-1);
  while(inspected++<3660){
    if(!isScheduled(habit.schedule,cursor)){cursor=shiftDate(cursor,-1);continue}
    if(!isComplete(habit,cursor)) break;
    streak++; cursor=shiftDate(cursor,-1);
  }
  return streak;
}

export function upsertEntry(habit: Habit, date: string, value: number): Habit {
  const next=Math.max(0,Math.min(value,habit.target));
  const entry:HabitEntry={date,value:next,completed:next>=habit.target,updatedAt:new Date().toISOString()};
  return {...habit,entries:[...habit.entries.filter(item=>item.date!==date),entry]};
}

export function dayCompletion(habits:Habit[],date:string){
  const planned=habits.filter(h=>!h.archived&&isScheduled(h.schedule,date));
  return planned.length?Math.round(planned.filter(h=>isComplete(h,date)).length/planned.length*100):0;
}

const today=dateKey();
const history=(streak:number):HabitEntry[]=>Array.from({length:streak},(_,i)=>({date:shiftDate(today,-i),value:1,completed:true,updatedAt:new Date().toISOString()}));
const schedule=(type:Schedule['type']='daily',days:number[]=[],interval?:number):Schedule=>({type,days,interval,startDate:shiftDate(today,-120)});
export const initialData:AppData={version:2,settings:{notifications:false,smartReminders:false,reminderTime:'20:00'},goals:[{id:'health',title:'Здоровое начало',habitIds:['water','steps','workout'],target:30,color:'#7567e8'}],habits:[
 {id:'water',title:'Выпить 2 литра воды',icon:'💧',color:'#5c8df6',period:'Утро',type:'number',target:2,unit:'л',schedule:schedule(),createdAt:shiftDate(today,-120),entries:[...history(18).map(e=>({...e,value:2})),{date:today,value:1.5,completed:false,updatedAt:new Date().toISOString()}]},
 {id:'vitamins',title:'Принять витамины',icon:'✦',color:'#f2b758',period:'Утро',type:'boolean',target:1,unit:'',schedule:schedule(),createdAt:shiftDate(today,-90),entries:history(47)},
 {id:'meditation',title:'Медитация',icon:'◉',color:'#9c7aea',period:'Утро',type:'time',target:10,unit:'мин',schedule:schedule('weekdays',[1,2,3,4,5]),createdAt:shiftDate(today,-60),entries:history(9)},
 {id:'steps',title:'10 000 шагов',icon:'↗',color:'#59b992',period:'День',type:'number',target:10000,unit:'шагов',schedule:schedule(),createdAt:shiftDate(today,-100),entries:[...history(12).map(e=>({...e,value:10000})),{date:today,value:8421,completed:false,updatedAt:new Date().toISOString()}]},
 {id:'workout',title:'Тренировка',icon:'⌁',color:'#ef795f',period:'Вечер',type:'boolean',target:1,unit:'',schedule:schedule('weekdays',[1,3,5]),createdAt:shiftDate(today,-50),entries:history(3)},
 {id:'reading',title:'Читать книгу',icon:'▤',color:'#8b6ad9',period:'Вечер',type:'time',target:30,unit:'мин',schedule:schedule(),createdAt:shiftDate(today,-100),entries:[...history(31).map(e=>({...e,value:30})),{date:today,value:20,completed:false,updatedAt:new Date().toISOString()}]},
]};
