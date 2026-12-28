import { describe, expect, it, vi, afterEach } from 'vitest'
import { emptyData, maxBackupBytes } from './backup'
import { credentials, decrypt, encrypt, normalizeAncestor, reconcileRemote, synchronize } from './sync'
import { mergeSnapshots, sameSnapshot } from './sync-merge'
import type { AppData, Habit, HabitEntry } from '../types'

const key='03'.repeat(32)
const date='2026-03-26'
const habit=(id='h1'):Habit=>({id,title:'Test',icon:'',color:'#abcdef',period:'Утро',type:'number',target:3,unit:'pages',entries:[],schedule:{type:'daily',days:[],startDate:'2026-03-01'},createdAt:'2026-03-01'})
const mark=(date:string,value:number,updatedAt='2026-03-26T14:00:00Z'):HabitEntry=>({date,value,completed:value>=3,updatedAt})
const base=():AppData=>({...emptyData(),habits:[habit()]})
const copy=<T>(v:T):T=>structuredClone(v)
afterEach(()=>vi.unstubAllGlobals())

describe('three-way merge',()=>{
 it('combines different dates of one habit, new habit, moods and independent settings',()=>{
  const b=base(),l=copy(b),r=copy(b)
  l.habits[0].entries.push(mark(date,3));r.habits[0].entries.push(mark('2026-03-27',1))
  l.habits.push(habit('h2'));l.moods[date]='🙂';r.moods['2026-03-27']='😊'
  l.settings.name='Demo';r.settings.theme='dark'
  const merged=mergeSnapshots(b,l,r)
  expect(merged.ok).toBe(true)
  if(merged.ok){
   expect(merged.data.habits.map(h=>h.id)).toEqual(['h1','h2'])
   expect(merged.data.habits[0].entries).toEqual([mark(date,3),mark('2026-03-27',1)])
   expect(merged.data.moods).toEqual({[date]:'🙂','2026-03-27':'😊'})
   expect(merged.data.settings).toMatchObject({name:'Demo',theme:'dark'})
  }
  expect(b.habits[0].entries).toEqual([])
 })
 it('same date different values conflict, same semantic mark with different clock may merge',()=>{
  const b=base(),l=copy(b),r=copy(b)
  l.habits[0].entries.push(mark(date,1));r.habits[0].entries.push(mark(date,2))
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'conflict'})
  r.habits[0].entries=[mark(date,1,'2026-03-26T15:00:00Z')]
  const merged=mergeSnapshots(b,l,r)
  expect(merged.ok&&merged.data.habits[0].entries[0]).toEqual(r.habits[0].entries[0])
 })
 it('deletion on one side preserves independent edits but deletion versus edit conflicts',()=>{
  const b=base();b.habits.push(habit('h2'));const l=copy(b),r=copy(b)
  l.habits=l.habits.filter(h=>h.id!=='h1')
  r.habits[1].entries.push(mark(date,2))
  const merged=mergeSnapshots(b,l,r);expect(merged.ok&&merged.data.habits.map(h=>h.id)).toEqual(['h2'])
  r.habits[0].title='Changed title'
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'conflict'})
 })
 it('entry removal versus edit and schedule/target changes versus marks conflict',()=>{
  const b=base();b.habits[0].entries=[mark(date,1)];const l=copy(b),r=copy(b)
  l.habits[0].entries=[];r.habits[0].entries=[mark(date,2)]
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'conflict'})
  l.habits[0].entries=copy(b.habits[0].entries);l.habits[0].target=5
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'conflict'})
 })
 it('schema-level freeze and goal reference invariants are not violated by independent records',()=>{
  const b=base(),l=copy(b),r=copy(b)
  l.habits[0].entries=[{...mark('2026-03-26',0),frozen:true}]
  r.habits[0].entries=[{...mark('2026-03-27',0),frozen:true}]
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'invalid'})
  l.habits=[];r.habits[0].entries=[];r.goals=[{id:'g1',title:'Goal',habitIds:['h1'],target:1,color:'#abcdef'}]
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'invalid'})
 })
 it('bound ancestor to exact revision and tolerate old v3 snapshots',()=>{
  const b={...base(),version:3 as const},l={...copy(b),version:4 as const},r=copy(b)
  l.settings.name='Local';r.settings.theme='dark'
  const result=mergeSnapshots(b,l,r);expect(result.ok&&result.data.version).toBe(4)
  expect(normalizeAncestor({revision:2,data:b},3)).toBeUndefined()
  expect(normalizeAncestor({revision:2,data:b},2)?.data.version).toBe(4)
  expect(sameSnapshot({a:1,b:2,optional:undefined},{b:2,a:1})).toBe(true)
 })
 it('new Studio entities combine independently, same nested entity and pauses versus marks conflict',()=>{
  const b=base(),l=copy(b),r=copy(b)
  const routine=(id:string)=>({id,title:'Routine '+id,period:'morning' as const,createdOn:'2026-03-01',steps:[{id:'step',title:'Tea',minutes:2,createdOn:'2026-03-01'}],logs:[]})
  const challenge=(id:string)=>({id,title:'Challenge '+id,startDate:'2026-03-20',days:7 as const,target:3,source:'manual' as const,dates:[]})
  const avoid=(id:string)=>({id,title:'Avoid '+id,createdAt:'2026-03-01',entries:[]})
  const review=(week:string)=>({id:'week-'+week,week,worked:'Good',hindered:'',next:'Next',updatedAt:'2026-03-26T14:00:00Z'})
  l.routines=[routine('a')];r.routines=[routine('b')]
  l.challenges=[challenge('a')];r.challenges=[challenge('b')]
  l.avoidHabits=[avoid('a')];r.avoidHabits=[avoid('b')]
  l.weeklyReviews=[review('2026-03-16')];r.weeklyReviews=[review('2026-03-23')]
  const merged=mergeSnapshots(b,l,r)
  expect(merged.ok).toBe(true)
  if(merged.ok)for(const field of ['routines','challenges','avoidHabits','weeklyReviews'] as const)expect(merged.data[field]).toHaveLength(2)
  b.routines=[routine('a')];l.routines=[{...routine('a'),title:'Local'}];r.routines=[{...routine('a'),title:'Remote'}]
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'conflict'})
  const x=base(),y=copy(x),z=copy(x)
  y.habits[0].pauses=[{startDate:date,endDate:date,reason:'rest'}]
  z.habits[0].entries=[mark(date,3)]
  expect(mergeSnapshots(x,y,z)).toEqual({ok:false,reason:'conflict'})
 })
 it('merged snapshot size limit prevents silent loss of independent records',()=>{
  const b=emptyData(),l=copy(b),r=copy(b)
  l.habits=Array.from({length:4000},(_,i)=>({...habit('l'+i),title:'x'.repeat(300)}))
  r.habits=Array.from({length:4000},(_,i)=>({...habit('r'+i),title:'y'.repeat(300)}))
  expect(new Blob([JSON.stringify(l)]).size).toBeLessThan(maxBackupBytes)
  expect(new Blob([JSON.stringify(r)]).size).toBeLessThan(maxBackupBytes)
  expect(mergeSnapshots(b,l,r)).toEqual({ok:false,reason:'size'})
 })
 it('legacy dirty disconnected snapshot uses manual review; no ancestor fabricated',()=>{
  const l=base(),r=copy(l);r.settings.name='Remote';l.settings.theme='dark'
  expect(reconcileRemote({key,revision:1,dirty:true},l,r,2).conflict).toBe(true)
  expect(reconcileRemote({key,revision:1,dirty:false},l,r,2).conflict).toBe(false)
 })
})

describe('encrypted revision race safety',()=>{
 it('fetches after a failed CAS and returns durable-first merged draft without writing it yet',async()=>{
  const b=base(),l=copy(b),r=copy(b),{aes}=await credentials(key)
  l.habits[0].entries=[mark(date,3)];r.habits[0].entries=[mark('2026-03-27',1)]
  const payload=await encrypt(aes,r,2)
  const fetch=vi.fn().mockResolvedValueOnce(new Response(null,{status:304})).mockResolvedValueOnce(new Response(null,{status:409})).mockResolvedValueOnce(Response.json({revision:2,payload}))
  vi.stubGlobal('fetch',fetch)
  const result=await synchronize({key,revision:1,dirty:true,ancestor:{revision:1,data:b}},l)
  expect(result).toMatchObject({revision:2,dirty:true,conflict:false,direction:'pull',merged:true,ancestor:{revision:2,data:r}})
  expect(result?.data.habits[0].entries).toHaveLength(2)
  expect(fetch.mock.calls.filter(call=>call[1].method==='PUT')).toHaveLength(1)
  expect(JSON.stringify(fetch.mock.calls)).not.toContain(key)
  expect(JSON.stringify(fetch.mock.calls)).not.toContain('Test')
 })
 it('new local edits while GET is in flight can be reconciled against same verified ancestor',()=>{
  const b=base(),l=copy(b),r=copy(b)
  l.habits[0].entries=[mark(date,3)]
  r.habits[0].entries=[mark('2026-03-27',1)]
  const c={key,revision:1,dirty:true,ancestor:{revision:1,data:b}}
  const initial=reconcileRemote(c,l,r,2)
  l.habits[0].entries.push(mark('2026-03-28',2))
  const newer=reconcileRemote(c,l,initial.ancestor.data,initial.revision)
  expect(newer.data.habits[0].entries.map(x=>x.date)).toEqual([date,'2026-03-27','2026-03-28'])
 })
 it('canonical encryption writes v4; old plaintext v3 decrypts/migrates; oversized source rejected',async()=>{
  const {aes}=await credentials(key);const old={...base(),version:3 as const}
  const iv=new Uint8Array(12),bytes=new TextEncoder()
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes.encode('2')},aes,bytes.encode(JSON.stringify(old)))
  const packed=new Uint8Array(12+cipher.byteLength);packed.set(iv);packed.set(new Uint8Array(cipher),12)
  const oldPayload=btoa(String.fromCharCode(...packed))
  expect((await decrypt(aes,oldPayload,2)).version).toBe(4)
  const payload=await encrypt(aes,old,3)
  const raw=Uint8Array.from(atob(payload),c=>c.charCodeAt(0))
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12),additionalData:bytes.encode('3')},aes,raw.slice(12))
  expect(JSON.parse(new TextDecoder().decode(plain)).version).toBe(4)
  const huge=base()
  huge.habits=Array.from({length:12000},(_,i)=>({...habit('h'+i),title:'x'.repeat(300)}))
  expect(new Blob([JSON.stringify(huge)]).size).toBeGreaterThan(maxBackupBytes)
  await expect(encrypt(aes,huge,4)).rejects.toThrow('3 МБ')
 })
})
