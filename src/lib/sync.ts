export interface SyncMutation { id:string; entity:'habit'|'entry'|'goal'|'settings'; action:'upsert'|'delete'; payload:unknown; createdAt:string }
const KEY='better-sync-queue';
export const readQueue=():SyncMutation[]=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return[]}};
export const enqueue=(mutation:Omit<SyncMutation,'id'|'createdAt'>)=>{const item={...mutation,id:crypto.randomUUID(),createdAt:new Date().toISOString()};localStorage.setItem(KEY,JSON.stringify([...readQueue(),item]));return item};
export async function flushQueue(send:(items:SyncMutation[])=>Promise<string[]>){const pending=readQueue();if(!pending.length)return 0;const accepted=await send(pending);localStorage.setItem(KEY,JSON.stringify(pending.filter(item=>!accepted.includes(item.id))));return accepted.length}
