export type Period = 'Утро' | 'День' | 'Вечер';
export type HabitType = 'boolean' | 'number' | 'time';
export interface Habit { id:string; title:string; icon:string; color:string; period:Period; type:HabitType; target:number; value:number; unit:string; streak:number; completedDates:string[]; archived?:boolean }
