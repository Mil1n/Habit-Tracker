import {beforeEach,describe,expect,it,vi} from 'vitest';
import {enqueue,flushQueue,readQueue} from './sync';
const memory=new Map<string,string>();
beforeEach(()=>{memory.clear();vi.stubGlobal('localStorage',{getItem:(k:string)=>memory.get(k)||null,setItem:(k:string,v:string)=>memory.set(k,v)});vi.stubGlobal('crypto',{randomUUID:()=>String(memory.size+1)})});
describe('offline mutation queue',()=>{it('keeps failed mutations and removes acknowledged ones',async()=>{const first=enqueue({entity:'habit',action:'upsert',payload:{id:'1'}});enqueue({entity:'goal',action:'delete',payload:{id:'2'}});expect(await flushQueue(async()=>[first.id])).toBe(1);expect(readQueue()).toHaveLength(1)})});
