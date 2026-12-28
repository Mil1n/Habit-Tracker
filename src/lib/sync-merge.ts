import { trackerSchema, type AppData } from '../types'
import { maxBackupBytes } from './backup'

const absent = Symbol('absent')
type Value = unknown | typeof absent
type Dict = Record<string, unknown>
class MergeConflict extends Error {}
const object = (value: unknown): value is Dict => !!value && typeof value === 'object' && !Array.isArray(value)
const own = (value: Dict, key: string): Value => Object.hasOwn(value,key)&&value[key]!==undefined ? value[key] : absent

// JSON equality without depending on object key order. Arrays remain ordered.
export function sameSnapshot(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => sameSnapshot(v, b[i]))
  if (!object(a) || !object(b)) return false
  const keys = Object.keys(a).filter(k=>a[k]!==undefined)
  return keys.length === Object.keys(b).filter(k=>b[k]!==undefined).length && keys.every(k => Object.hasOwn(b,k) && sameSnapshot(a[k],b[k]))
}

function choose(base: Value, local: Value, remote: Value): Value {
  if (sameSnapshot(local, remote)) return local
  if (sameSnapshot(local, base)) return remote
  if (sameSnapshot(remote, base)) return local
  throw new MergeConflict()
}
function dictionary(base: Dict, local: Dict, remote: Dict): Dict {
  const result: Dict = Object.create(null)
  for (const key of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])) {
    const value = choose(own(base,key),own(local,key),own(remote,key))
    if (value !== absent) result[key] = value
  }
  return result
}
function records(value: unknown[], key: string) {
  const map = new Map<string,Dict>()
  for (const record of value) {
    if (!object(record) || typeof record[key] !== 'string' || !record[key] || map.has(record[key])) throw new MergeConflict()
    map.set(record[key] as string,record)
  }
  return map
}
const keysOf = (map: Map<string,Dict>) => [...map.keys()]
function keyed(
  base: unknown[], local: unknown[], remote: unknown[], key: string,
  mergeRecord?: (base: Dict, local: Dict, remote: Dict) => Dict,
  chronological = false, allowConcurrentCreate = false,
) {
  const b=records(base,key),l=records(local,key),r=records(remote,key),merged=new Map<string,unknown>()
  for (const id of new Set([...keysOf(b),...keysOf(l),...keysOf(r)])) {
    const x=b.get(id)??absent,y=l.get(id)??absent,z=r.get(id)??absent
    let value:Value
    try { value=choose(x,y,z) }
    catch {
      // Creation with the same id but different contents, or deletion versus
      // any independent edit, requires a manual decision. Never resurrect it.
      if (!mergeRecord || y===absent || z===absent || (x===absent&&!allowConcurrentCreate)) throw new MergeConflict()
      value=mergeRecord(x===absent?{}:x,y,z)
    }
    if(value!==absent)merged.set(id,value)
  }
  if(chronological)return [...merged.keys()].sort().map(id=>merged.get(id))
  // Preserve actual order changes when one side reordered common records.
  // Concurrent incompatible order changes are not silently discarded.
  const common=(id:string)=>b.has(id)&&l.has(id)&&r.has(id)&&merged.has(id)
  const baseOrder=keysOf(b).filter(common),localOrder=keysOf(l).filter(common),remoteOrder=keysOf(r).filter(common)
  const localReorder=!sameSnapshot(baseOrder,localOrder),remoteReorder=!sameSnapshot(baseOrder,remoteOrder)
  if(localReorder&&remoteReorder&&!sameSnapshot(localOrder,remoteOrder))throw new MergeConflict()
  const preferRemote=remoteReorder&&!localReorder
  const ordered=[...new Set([...(preferRemote?keysOf(r):keysOf(l)),...(preferRemote?keysOf(l):keysOf(r)),...keysOf(b)])]
  return ordered.filter(id=>merged.has(id)).map(id=>merged.get(id))
}

function entry(base: Dict, local: Dict, remote: Dict): Dict {
  const {updatedAt: lt,...lv}=local,{updatedAt: rt,...rv}=remote
  // Same actual mark made independently can share one observation. We never
  // arbitrate differing values, freezes or deletion by timestamp.
  if(!sameSnapshot(lv,rv))throw new MergeConflict()
  if(typeof lt!=='string'||typeof rt!=='string')throw new MergeConflict()
  return Date.parse(lt)>=Date.parse(rt)?local:remote
}
function habit(base: Dict, local: Dict, remote: Dict): Dict {
  const {entries: be,...bm}=base,{entries: le,...lm}=local,{entries: re,...rm}=remote
  if(!Array.isArray(be)||!Array.isArray(le)||!Array.isArray(re))throw new MergeConflict()
  const affectsEntries=(meta:Dict)=>['type','target','unit','schedule','archived','archivedOn','pauses'].some(k=>!sameSnapshot(own(meta,k),own(bm,k)))
  // A changed target/schedule/archive/pause can change whether another mark
  // was valid. Preserve both versions for review instead of guessing.
  if((affectsEntries(lm)&&!sameSnapshot(be,re))||(affectsEntries(rm)&&!sameSnapshot(be,le)))throw new MergeConflict()
  const meta=choose(bm,lm,rm)
  if(!object(meta))throw new MergeConflict()
  return {...meta,entries:keyed(be,le,re,'date',entry,true,true)}
}
function optionalArray(base: Value, local: Value, remote: Value): Value {
  try{return choose(base,local,remote)} catch{/* try independent additions/edits */}
  if(!Array.isArray(local)||!Array.isArray(remote)||(base!==absent&&!Array.isArray(base)))throw new MergeConflict()
  const b=base===absent?[]:base as unknown[]
  const all=[...b,...local,...remote]
  const key=['id','date','weekStart','week'].find(k=>all.every(v=>object(v)&&typeof v[k]==='string'&&v[k]))
  if(!key)throw new MergeConflict()
  return keyed(b,local,remote,key)
}

export type MergeResult={ok:true;data:AppData}|{ok:false;reason:'conflict'|'invalid'|'size'}
export function mergeSnapshots(base:AppData, local:AppData, remote:AppData):MergeResult {
  try {
    // Normalize through the current schema, including optional newer fields
    // and old v3 snapshots. Invalid ancestors cannot authorize any merge.
    const b={...trackerSchema.parse(base),version:4 as const},l={...trackerSchema.parse(local),version:4 as const},r={...trackerSchema.parse(remote),version:4 as const}
    const result:Dict=Object.create(null)
    for(const key of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])) {
      const bv=own(b,key),lv=own(l,key),rv=own(r,key)
      let value:Value
      if(key==='habits')value=keyed(b.habits,l.habits,r.habits,'id',habit)
      else if(key==='goals')value=keyed(b.goals,l.goals,r.goals,'id')
      else if(key==='moods')value=dictionary(b.moods,l.moods,r.moods)
      else if(key==='settings')value=dictionary(b.settings,l.settings,r.settings)
      else if(['routines','challenges','avoidHabits','weeklyReviews'].includes(key))value=optionalArray(bv,lv,rv)
      else value=choose(bv,lv,rv)
      if(value!==absent)result[key]=value
    }
    const checked=trackerSchema.safeParse(result)
    if(!checked.success)return {ok:false,reason:'invalid'}
    if(new Blob([JSON.stringify(checked.data)]).size>maxBackupBytes)return {ok:false,reason:'size'}
    return {ok:true,data:checked.data}
  } catch(e) {return {ok:false,reason:e instanceof MergeConflict?'conflict':'invalid'}}
}
