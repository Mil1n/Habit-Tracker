import {describe,it,expect} from 'vitest'
import type {Habit,Pause} from '../types'
import {trackerSchema} from '../types'
import {emptyData,parseBackup} from './backup'
import {addPause,resumePause,canLog,plannedOn,upsertEntry,streaks,weekTarget,weekProgress,dayStats,toggleFreeze} from './habits'
import {experience,habitBreakdown} from './analytics'
import {pending} from './reminders'
const h:Habit={id:'fixture',title:'Прогулка',icon:'✦',color:'#7567e8',period:'День',type:'boolean',target:1,unit:'',entries:[],createdAt:'2026-03-23',schedule:{type:'daily',days:[],startDate:'2026-03-23'}}
const pause=(startDate:string,endDate:string):Pause=>({startDate,endDate,reason:'rest'})
const done=(habit:Habit,days:string[])=>days.reduce((a,d)=>upsertEntry(a,d,1),habit)
describe('flexible local rest dates',()=>{
 it('excludes pause dates from schedule, reminders and analytics without losing completed history',()=>{
  const existing=done(h,['2026-03-23','2026-03-24','2026-03-25'])
  const paused={...existing,pauses:[pause('2026-03-25','2026-03-28')]}
  expect(canLog(paused,'2026-03-25')).toBe(false)
  expect(plannedOn(paused,'2026-03-25')).toBe(true)
  expect(plannedOn(paused,'2026-03-26')).toBe(false)
  expect(dayStats([paused],'2026-03-25')).toMatchObject({done:1,total:1})
  expect(dayStats([paused],'2026-03-26').total).toBe(0)
  expect(pending([paused],'2026-03-26')).toEqual([])
  expect(upsertEntry(paused,'2026-03-25',0)).toBe(paused)
  expect(toggleFreeze(paused,'2026-03-26','2026-03-28')).toBe(paused)
  expect(experience([paused]).total).toBe(3)
  expect(streaks(paused,'2026-03-28')).toEqual({current:3,best:3})
  expect(streaks(done(paused,['2026-03-29']),'2026-03-29').current).toBe(4)
  expect(habitBreakdown([paused],'2026-03-28',7)[0]).toMatchObject({done:3,planned:3,rate:100})
 })
 it('caps weekly quota by unpaused days, protects entire paused week without credit',()=>{
  const weekly={...h,schedule:{...h.schedule,type:'weekly' as const,count:5}}
  const prior=done(weekly,['2026-03-23','2026-03-24','2026-03-25','2026-03-26','2026-03-27'])
  const paused={...prior,pauses:[pause('2026-03-30','2026-04-05'),pause('2026-04-08','2026-04-12')]}
  expect(weekTarget(paused,'2026-03-30')).toBe(0)
  expect(streaks(paused,'2026-04-05').current).toBe(1)
  expect(weekTarget(paused,'2026-04-06')).toBe(2)
  expect(weekProgress(paused,'2026-04-06').target).toBe(2)
  const after=done(paused,['2026-04-06','2026-04-07'])
  expect(streaks(after,'2026-04-13').current).toBe(2)
  expect(dayStats([after],'2026-04-08').total).toBe(0)
 })
 it('does not penalize a partially eligible week when all its available dates are paused',()=>{
  const midweek={...h,schedule:{...h.schedule,type:'weekly' as const,count:5,startDate:'2026-03-26'}}
  expect(weekTarget(midweek,'2026-03-26')).toBe(5)
  const startPaused={...midweek,pauses:[pause('2026-03-26','2026-03-29')]}
  expect(weekTarget(startPaused,'2026-03-26')).toBe(0)
  const archived={...h,schedule:{...h.schedule,type:'weekly' as const,count:3},archived:true,archivedOn:'2026-03-26',pauses:[pause('2026-03-23','2026-03-25')]}
  expect(weekTarget(archived,'2026-03-23')).toBe(0)
  const historical={...done(midweek,['2026-03-26']),pauses:[pause('2026-03-26','2026-03-29')]}
  expect(weekTarget(historical,'2026-03-26')).toBe(1)
  expect(streaks(historical,'2026-03-30').current).toBe(1)
 })
 it('validates ranges and resume retains elapsed dates',()=>{
  const base=addPause(h,pause('2026-03-26','2026-04-02'),'2026-03-26')!
  expect(addPause(base,pause('2026-04-02','2026-04-03'),'2026-03-26')).toBeNull()
  expect(addPause(base,pause('2026-02-31','2026-04-03'),'2026-02-01')).toBeNull()
  expect(addPause(base,pause('2026-03-23','2026-03-25'),'2026-03-26')).toBeNull()
  expect(addPause(base,pause('2026-05-01','2027-05-03'),'2026-03-26')).toBeNull()
  const resumed=resumePause(base,'2026-03-26','2026-03-29')
  expect(resumed.pauses).toEqual([pause('2026-03-26','2026-03-28')])
  expect(canLog(resumed,'2026-03-29')).toBe(true)
  expect(canLog(resumed,'2026-03-28')).toBe(false)
  expect(resumePause(base,'2026-03-26','2026-03-25').pauses).toEqual([])
 })
 it('handles weekday and interval schedules without shifting the original anchor',()=>{
  const weekday={...h,schedule:{...h.schedule,type:'weekdays' as const,days:[1,3,5]},pauses:[pause('2026-03-24','2026-03-27')]}
  expect(canLog(weekday,'2026-03-25')).toBe(false)
  expect(canLog(weekday,'2026-03-30')).toBe(true)
  const interval={...h,schedule:{...h.schedule,type:'interval' as const,interval:3},pauses:[pause('2026-03-26','2026-03-28')]}
  expect(canLog(interval,'2026-03-26')).toBe(false)
  expect(canLog(interval,'2026-03-29')).toBe(true)
 })
 it('migrates v2 and v3, validates optional v4 studio arrays and pause ranges',()=>{
  const old={...emptyData(),version:3,habits:[h]}
  expect(parseBackup(JSON.stringify(old))).toEqual({...old,version:4})
  expect(parseBackup(JSON.stringify({...old,version:2})).version).toBe(4)
  const newData={...emptyData(),habits:[{...h,pauses:[pause('2026-03-26','2026-03-28')]}],routines:[],challenges:[],weeklyReviews:[],avoidHabits:[]}
  expect(parseBackup(JSON.stringify(newData))).toEqual(newData)
  expect(trackerSchema.safeParse({...newData,habits:[{...h,pauses:[pause('2026-03-26','2026-03-28'),pause('2026-03-28','2026-03-29')]}]}).success).toBe(false)
  expect(trackerSchema.safeParse({...newData,habits:[{...h,pauses:[pause('2026-03-29','2026-03-26')]}]}).success).toBe(false)
 })
})
