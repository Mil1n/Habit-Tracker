import { describe,it,expect } from 'vitest'
import type { Habit } from '../types'
import { routineDay,toggleRoutineStep,removeRoutineStep,moveRoutineStep,challengeProgress,toggleChallengeDay,challengeEnd } from './Plans'
import { routinesSchema,challengesSchema, type Routine, type Challenge } from './plans-schema'
const routine:Routine={id:'a',title:'Утро',period:'morning',createdOn:'2026-03-01',
 steps:[{id:'one',title:'Вода',minutes:1,createdOn:'2026-03-01'},{id:'two',title:'Чтение',minutes:0,createdOn:'2026-03-03'}],logs:[]}
const manual:Challenge={id:'c',title:'Прогулка',startDate:'2026-03-01',days:7,target:5,source:'manual',dates:[]}
const h:Habit={id:'h',title:'Ходьба',icon:'',color:'#ffffff',period:'День',type:'boolean',target:1,unit:'',createdAt:'2026-03-01',schedule:{type:'daily',days:[],startDate:'2026-03-01'},entries:[]}
const entry=(date:string,completed=true,frozen=false)=>({date,value:completed?1:0,completed,frozen,updatedAt:'2026-03-01T10:00:00Z'})

describe('daily routines',()=>{
 it('logs each step once on selected day, never future or before creation',()=>{
   const r=toggleRoutineStep(routine,'one','2026-03-01','2026-03-03')
   expect(routineDay(r,'2026-03-01')).toMatchObject({done:1,total:1,complete:true})
   expect(routineDay(r,'2026-03-03')).toMatchObject({done:0,total:2,complete:false})
   expect(toggleRoutineStep(r,'two','2026-03-01','2026-03-03')).toBe(r)
   expect(toggleRoutineStep(r,'one','2026-03-04','2026-03-03')).toBe(r)
   expect(toggleRoutineStep(r,'one','2026-02-28','2026-03-03')).toBe(r)
   expect(toggleRoutineStep(r,'one','2026-03-01','2026-03-03').logs).toEqual([])
   expect(routine.logs).toEqual([])
 })
 it('reordering preserves logs and removing a step removes only its references',()=>{
   let r=toggleRoutineStep(routine,'one','2026-03-03','2026-03-03')
   r=toggleRoutineStep(r,'two','2026-03-03','2026-03-03')
   expect(routineDay(r,'2026-03-03').complete).toBe(true)
   const reordered=moveRoutineStep(r,'two',-1)
   expect(reordered.steps.map(x=>x.id)).toEqual(['two','one'])
   expect(reordered.logs).toEqual(r.logs)
   const trimmed=removeRoutineStep(reordered,'one')
   expect(trimmed.logs[0].stepIds).toEqual(['two'])
   expect(routinesSchema.safeParse([trimmed]).success).toBe(true)
 })
 it('rejects duplicate IDs, invalid dates or log references, timer out of bounds',()=>{
   expect(routinesSchema.safeParse([routine,routine]).success).toBe(false)
   expect(routinesSchema.safeParse([{...routine,logs:[{date:'2026-03-01',stepIds:['two']}]}]).success).toBe(false)
   expect(routinesSchema.safeParse([{...routine,steps:[{...routine.steps[0],minutes:121}]}]).success).toBe(false)
   expect(routinesSchema.safeParse([{...routine,createdOn:'2026-02-30'}]).success).toBe(false)
 })
})
describe('challenge progress',()=>{
 it('counts explicit logs in inclusive period without future progress; undo removes badge',()=>{
   let c=toggleChallengeDay(manual,'2026-03-02','2026-03-03')
   c=toggleChallengeDay(c,'2026-03-03','2026-03-03')
   expect(challengeProgress(c,[],'2026-03-03')).toMatchObject({count:2,percent:40,complete:false})
   expect(challengeProgress(c,[],'2026-03-03').badges.filter(b=>b.earned)).toHaveLength(1)
   expect(toggleChallengeDay(c,'2026-03-04','2026-03-03')).toBe(c)
   expect(toggleChallengeDay(c,'2026-02-28','2026-03-03')).toBe(c)
   c=toggleChallengeDay(c,'2026-03-03','2026-03-03')
   expect(challengeProgress(c,[],'2026-03-03').badges.filter(b=>b.earned)).toHaveLength(0)
   expect(challengeEnd(manual)).toBe('2026-03-07')
 })
 it('reads real habit entries, deduping dates and excluding frozen, incomplete, out-of-range and future',()=>{
   const c:Challenge={id:'linked',title:'Ходьба',startDate:'2026-03-01',days:7,target:3,source:'habit',habitId:'h'}
   const habit={...h,entries:[entry('2026-02-28'),entry('2026-03-01'),entry('2026-03-01'),entry('2026-03-02',false,true),entry('2026-03-03',false),entry('2026-03-04'),entry('2026-03-06'),entry('2026-03-08')]}
   expect(challengeProgress(c,[habit],'2026-03-04').dates).toEqual(['2026-03-01','2026-03-04'])
   expect(challengeProgress(c,[habit],'2026-03-09')).toMatchObject({count:3,complete:true,expired:true})
   expect(challengeProgress(c,[],'2026-03-04')).toMatchObject({count:0,missing:true})
   expect(toggleChallengeDay(c,'2026-03-03','2026-03-04')).toBe(c)
 })
 it('validates duration, goal, logs and calendar boundaries',()=>{
   expect(challengesSchema.safeParse([manual]).success).toBe(true)
   expect(challengesSchema.safeParse([{...manual,days:8}]).success).toBe(false)
   expect(challengesSchema.safeParse([{...manual,target:8}]).success).toBe(false)
   expect(challengesSchema.safeParse([{...manual,dates:['2026-03-01','2026-03-01']}]).success).toBe(false)
   expect(challengesSchema.safeParse([{...manual,dates:['2026-03-08']}]).success).toBe(false)
   expect(challengesSchema.safeParse([manual,manual]).success).toBe(false)
 })
})
