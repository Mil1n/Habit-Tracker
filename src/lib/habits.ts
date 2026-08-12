import type { Habit } from '../types';

export const dateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export const isComplete = (habit: Habit, date = dateKey()) => habit.completedDates.includes(date) || habit.value >= habit.target;
export const completion = (habit: Habit) => Math.min(100, Math.round((habit.value / habit.target) * 100));

export function calculateStreak(completedDates: string[], today = new Date()): number {
  const completed = new Set(completedDates);
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!completed.has(dateKey(cursor))) cursor.setDate(cursor.getDate()-1);
  let streak=0;
  while (completed.has(dateKey(cursor))) { streak++; cursor.setDate(cursor.getDate()-1); }
  return streak;
}

export const initialHabits: Habit[] = [
 {id:'water',title:'Выпить 2 литра воды',icon:'💧',color:'#5c8df6',period:'Утро',type:'number',target:2,value:1.5,unit:'л',streak:18,completedDates:[]},
 {id:'vitamins',title:'Принять витамины',icon:'✦',color:'#f2b758',period:'Утро',type:'boolean',target:1,value:1,unit:'',streak:47,completedDates:[dateKey()]},
 {id:'meditation',title:'Медитация',icon:'◉',color:'#9c7aea',period:'Утро',type:'time',target:10,value:10,unit:'мин',streak:9,completedDates:[dateKey()]},
 {id:'steps',title:'10 000 шагов',icon:'↗',color:'#59b992',period:'День',type:'number',target:10000,value:8421,unit:'шагов',streak:12,completedDates:[]},
 {id:'workout',title:'Тренировка',icon:'⌁',color:'#ef795f',period:'Вечер',type:'boolean',target:1,value:0,unit:'',streak:3,completedDates:[]},
 {id:'reading',title:'Читать книгу',icon:'▤',color:'#8b6ad9',period:'Вечер',type:'time',target:30,value:20,unit:'мин',streak:31,completedDates:[]},
];
