import { describe, expect, it } from 'vitest'
import type { Habit, HabitEntry } from '../types'
import { dayStats } from '../lib/habits'
import { parseBackup } from '../lib/backup'
import { moodInsights, summarizePeriod, weeklyComparison } from './insights'
import { weeklyReviewsSchema } from './review-schema'

const entry=(date:string,completed=true,frozen=false):HabitEntry=>({date,completed,frozen,value:completed?1:0,updatedAt:date+'T12:00:00Z'})
const habit=(overrides:Partial<Habit>={}):Habit=>({
  id:'h', title:'Тест',icon:'★',color:'#123456',period:'Утро',type:'boolean',target:1,unit:'',
  entries:[],schedule:{type:'daily',days:[],startDate:'2026-03-01'},createdAt:'2026-03-01',...overrides,
})
describe('studio insights',()=>{
  it('uses shared daily counts; excludes freeze and non-scheduled days and distinguishes no plan',()=>{
    const h=habit({schedule:{type:'weekdays',days:[1,3,5],startDate:'2026-03-01'},entries:[entry('2026-03-02'),entry('2026-03-04',false,true)]})
    const s=summarizePeriod([h],'2026-03-02','2026-03-08','2026-03-09')
    expect(s).toMatchObject({done:1,planned:2,frozen:1,noPlan:4,rate:50,plannedDays:2})
    for(const d of s.days){const original=dayStats([h],d.date,'2026-03-09');expect(d.planned).toBe(original.total);expect(d.done).toBe(original.done)}
  })
  it('excludes paused planned days but preserves completed marks from before a pause',()=>{
    const h=habit({pauses:[{startDate:'2026-03-03',endDate:'2026-03-05',reason:'rest'}],entries:[entry('2026-03-03'),entry('2026-03-04',false,true)]})
    const s=summarizePeriod([h],'2026-03-02','2026-03-08','2026-03-09')
    expect(s).toMatchObject({done:1,planned:5,paused:2,frozen:0,rate:20})
    for(const d of s.days){const original=dayStats([h],d.date,'2026-03-09');expect(d.planned).toBe(original.total);expect(d.done).toBe(original.done)}
  })
  it('keeps habit metadata when accumulating tied missed counts, including legacy v3 records',()=>{
    const a=habit({id:'a',title:'А',entries:[entry('2026-03-02')]})
    const b=habit({id:'b',title:'Б',entries:[entry('2026-03-03')]})
    const data=parseBackup(JSON.stringify({version:3,habits:[a,b],moods:{},goals:[],settings:{name:'',theme:'light',smartReminders:false,reminderTime:'20:00'}}))
    const result=moodInsights(data,'2026-03-09',7)
    expect(result.period.byHabit.map(x=>x.habit.title)).toEqual(['А','Б'])
    expect(result.period.byHabit[0].habit).toBe(data.habits[0])
    expect(result.suggestions[0]).toContain('«А»')
  })
  it('uses actual mood records with denominator, minimum samples and excludes ongoing day',()=>{
    const h=habit({entries:[entry('2026-03-03'),entry('2026-03-04'),entry('2026-03-05',false,true)]})
    const result=moodInsights({habits:[h],moods:{'2026-03-02':'🙂','2026-03-03':'🙂','2026-03-04':'🙂','2026-03-05':'🙂','2026-03-06':'😕','2026-03-09':'🤩'}},'2026-03-09',7)
    expect(result.period.end).toBe('2026-03-08')
    expect(result.noted).toBe(5);expect(result.comparable).toBe(4)
    expect(result.groups.find(g=>g.mood==='🙂')).toMatchObject({noted:4,comparable:3,mean:67})
    expect(result.groups.find(g=>g.mood==='😕')).toMatchObject({noted:1,comparable:1,mean:null})
    expect(result.groups.find(g=>g.mood==='🤩')?.noted).toBe(0)
    expect(moodInsights({habits:[],moods:{'2026-03-02':'😊'}},'2026-03-09',7).period.rate).toBeNull()
  })
  it('compares matching weekdays in partial week and does not count future days',()=>{
    const h=habit({entries:[entry('2026-03-02'),entry('2026-03-09'),entry('2026-03-10')]})
    const r=weeklyComparison([h],'2026-03-09','2026-03-11')!
    expect(r.partial).toBe(true);expect(r.now.days).toHaveLength(3);expect(r.prior.days).toHaveLength(3)
    expect(r.now).toMatchObject({done:2,planned:3,rate:67});expect(r.prior).toMatchObject({done:1,planned:3,rate:33})
    expect(r.difference).toBe(34);expect(weeklyComparison([h],'2026-03-16','2026-03-11')).toBeNull()
  })
  it('uses the existing flexible weekly plan, without fabricating seven tasks',()=>{
    const h=habit({schedule:{type:'weekly',days:[],count:2,startDate:'2026-03-01'},entries:[entry('2026-03-02'),entry('2026-03-03')]})
    const r=weeklyComparison([h],'2026-03-02','2026-03-09')!
    expect(r.now).toMatchObject({done:2,planned:2,rate:100})
  })
  it('validates unique stable Monday records and bounds',()=>{
    const record={id:'week-2026-03-02',week:'2026-03-02',worked:'ok',hindered:'',next:'step',updatedAt:'2026-03-09T12:00:00Z'}
    expect(weeklyReviewsSchema.safeParse([record]).success).toBe(true)
    for(const bad of [[record,record],[{...record,week:'2026-02-30'}],[{...record,id:'wrong'}],[{...record,week:'2026-03-03',id:'week-2026-03-03'}],[{...record,next:'x'.repeat(1201)}],Array(105).fill(record)])expect(weeklyReviewsSchema.safeParse(bad).success).toBe(false)
  })
})
