import { z } from 'zod'

export const MAX_ROUTINES = 20
export const MAX_STEPS = 20
export const MAX_ROUTINE_LOGS = 1096
export const MAX_CHALLENGES = 50
export const CHALLENGE_DAYS = [7, 21, 30, 90] as const
const id = z.string().min(1).max(128)
const title = z.string().trim().min(1).max(100)
const date = z.iso.date().refine((s) => s >= '1900-01-01' && s <= '9998-12-31')
const unique = (values: string[]) => new Set(values).size === values.length
const step = z.object({ id, title, minutes: z.int().min(0).max(120), createdOn: date }).strict()
const routineLog = z.object({ date, stepIds: z.array(id).min(1).max(MAX_STEPS).refine(unique) }).strict()
export const routineSchema = z.object({
  id, title, period: z.enum(['morning','evening']), createdOn: date,
  steps: z.array(step).min(1).max(MAX_STEPS),
  logs: z.array(routineLog).max(MAX_ROUTINE_LOGS),
}).strict().refine(r => unique(r.steps.map(s=>s.id)) && unique(r.logs.map(l=>l.date)) &&
  r.steps.every(s=>s.createdOn>=r.createdOn) &&
  r.logs.every(l=>l.date>=r.createdOn && l.stepIds.every(id=>r.steps.some(s=>s.id===id&&s.createdOn<=l.date))))
export const routinesSchema = z.array(routineSchema).max(MAX_ROUTINES).refine(r=>unique(r.map(x=>x.id)))
const common = {
  id,title,startDate:date,days:z.union([z.literal(7),z.literal(21),z.literal(30),z.literal(90)]),
  target:z.int().min(1).max(90),
}
const elapsed=(start:string,end:string)=>(Date.parse(end)-Date.parse(start))/86400000
export const challengeSchema = z.discriminatedUnion('source',[
  z.object({...common,source:z.literal('manual'),dates:z.array(date).max(90).refine(unique)}).strict(),
  z.object({...common,source:z.literal('habit'),habitId:id}).strict(),
]).refine(c=>c.target<=c.days&&(c.source==='habit'||c.dates.every(d=>{const n=elapsed(c.startDate,d);return n>=0&&n<c.days})))
export const challengesSchema = z.array(challengeSchema).max(MAX_CHALLENGES).refine(c=>unique(c.map(x=>x.id)))
export type Routine=z.infer<typeof routineSchema>
export type RoutineStep=z.infer<typeof step>
export type Challenge=z.infer<typeof challengeSchema>
