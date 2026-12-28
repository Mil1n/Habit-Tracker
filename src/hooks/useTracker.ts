import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { trackerSchema, type AppData, type Update } from '../types'
import { migrateLocal, emptyData, download } from '../lib/backup'
import { canonicalData, normalizeAncestor, reconcileRemote, synchronize, type Connection } from '../lib/sync'
import { sameSnapshot } from '../lib/sync-merge'

const key = 'better-state-v3' // existing browser key; v4 data remains readable by the updated app
const schema = z.object({
  data: trackerSchema,
  connection: z
    .object({ key: z.string().regex(/^[0-9a-f]{64}$/), revision: z.int().nonnegative(), dirty: z.boolean(), ancestor:z.unknown().optional(),ancestorOmitted:z.boolean().optional() })
    .optional(),
})
interface State {
  data: AppData
  connection?: Connection
}

function load() {
  try {
    const stored = localStorage.getItem(key)
    if(!stored)return {state:{data:canonicalData(migrateLocal(localStorage))} as State,blocked:false}
    const parsed=schema.parse(JSON.parse(stored))
    const c=parsed.connection
    const state:State={data:canonicalData(parsed.data),connection:c&&{key:c.key,revision:c.revision,dirty:c.dirty,ancestor:normalizeAncestor(c.ancestor,c.revision),ancestorOmitted:c.ancestorOmitted}}
    return {state,blocked:false}
  } catch {
    return { state: { data: emptyData() } as State, blocked: true }
  }
}

interface Conflict {
  data: AppData
  revision: number
  key: string
}
export function useTracker() {
  const [snapshot, setSnapshot] = useState(load)
  const latest = useRef(snapshot)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [conflict, setConflict] = useState<Conflict>()
  const pendingConflict=useRef<Conflict|undefined>(undefined)
  const busy = useRef(false)
  const generation=useRef(0)
  const { data, connection } = snapshot.state
  const markConflict=useCallback((value?:Conflict)=>{
    pendingConflict.current=value
    setConflict(value)
  },[])

  const commit = useCallback((state: State) => {
    if (latest.current.blocked) return false
    try {
      state={...state,data:canonicalData(state.data)}
      try { localStorage.setItem(key, JSON.stringify(state)) }
      catch (failed) {
        // A 3 MB snapshot may fit while two copies exceed the browser quota.
        // Save the newest personal data, sacrificing ONLY the optional baseline.
        if(!state.connection?.ancestor)throw failed
        const {ancestor: _ancestor,...connectionWithoutAncestor}=state.connection
        state={...state,connection:{...connectionWithoutAncestor,ancestorOmitted:true}}
        localStorage.setItem(key,JSON.stringify(state))
      }
      latest.current = { state, blocked: false }
      setSnapshot(latest.current)
      setError('')
      return true
    } catch {
      setError('Не удалось сохранить изменение. Проверьте свободное место и доступ к хранилищу.')
      return false
    }
  }, [])

  const refreshLocal=useCallback(()=>{
    // Storage events may not have arrived yet when a network response settles.
    // Read the latest durable value before applying a synchronization result.
    const stored=load()
    if(stored.blocked!==latest.current.blocked||!sameSnapshot(stored.state,latest.current.state)){
      latest.current=stored
      setSnapshot(stored)
    }
    return stored
  },[])
  useEffect(() => {
    function refresh(e: StorageEvent) {
      if (e.key !== key && e.key !== null) return
      generation.current++
      refreshLocal()
      markConflict(undefined)
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [refreshLocal,markConflict])

  const update: Update = useCallback(
    (change) => {
      refreshLocal()
      const { data, connection } = latest.current.state
      return commit({ data: change(data), connection: connection && { ...connection, dirty: true } })
    },
    [commit,refreshLocal],
  )

  const run = useCallback(async () => {
    if(busy.current||pendingConflict.current)return
    refreshLocal()
    const before = latest.current.state
    const c = before.connection
    if (!c || latest.current.blocked) return
    if (!navigator.onLine) {
      setStatus('Нет сети. Изменения сохранены на устройстве')
      return
    }
    const epoch=generation.current
    busy.current = true
    try {
      let result = await synchronize(c, before.data)
      const now = refreshLocal().state
      if (generation.current!==epoch || latest.current.blocked || now.connection?.key !== c.key || now.connection.revision !== c.revision) return
      if (result) {
        const changed = !sameSnapshot(now.data,before.data)
        if(result.direction==='pull'&&changed){
          // Reconcile AGAIN with the newest local data rather than applying a
          // stale draft calculated before the user finished an edit.
          result=reconcileRemote({...c,dirty:true},now.data,result.ancestor.data,result.revision)
        }
        if (result.conflict) {
          markConflict({data:result.ancestor.data,revision:result.revision,key:c.key})
          setStatus('Нужно выбрать версию')
          return
        }
        const queued=result.direction==='push'&&changed
        if (
          !commit({
            data: queued ? now.data : result.data,
            connection: { key:c.key, revision: result.revision, dirty: queued||result.dirty,ancestor:result.ancestor },
          })
        )
          return
        if(result.merged&&result.dirty){
          setStatus('Независимые изменения объединены; ожидают отправки')
          return
        }
      }
      setStatus('Проверено в ' + new Date().toLocaleTimeString('ru'))
    } catch (e) {
      if(generation.current===epoch)setStatus(
        e instanceof Error && e.name === 'Error' ? e.message : 'Связь прервана. Повторим автоматически',
      )
    } finally {
      busy.current = false
    }
  }, [commit,refreshLocal,markConflict])

  useEffect(() => {
    if (!connection) return
    const timer = setTimeout(run, 500)
    const poll = setInterval(run, 30000)
    window.addEventListener('online', run)
    window.addEventListener('focus', run)
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
      window.removeEventListener('online', run)
      window.removeEventListener('focus', run)
    }
  }, [connection, run])

  function connect(key?: string) {
    refreshLocal()
    const connection = key ? { key, revision: 0, dirty: true } : undefined
    if (commit({ data: latest.current.state.data, connection })) {
      generation.current++
      markConflict(undefined)
      setStatus(key ? 'Проверяем ключ…' : '')
    }
  }
  function resolve(choice: 'local' | 'remote') {
    const now = refreshLocal().state
    const current=pendingConflict.current
    if (!current || now.connection?.key !== current.key || now.connection.revision>current.revision) return
    const local = choice === 'local'
    try{download(JSON.stringify(local ? current.data : now.data), 'json', 'better-before-sync')}
    catch{setStatus('Не удалось подготовить резервную копию. Данные не изменены');return}
    if (
      commit({
        data: local ? now.data : current.data,
        connection: { key: current.key, revision: current.revision, dirty: local,ancestor:{revision:current.revision,data:current.data} },
      })
    ) {
      generation.current++
      markConflict(undefined)
      setStatus(local ? 'Ожидает отправки' : 'Загружена версия сервера')
    }
  }
  return {
    data,
    update,
    error,
    blocked: snapshot.blocked,
    sync: { connection, status, run, conflict, connect, resolve },
  }
}
export type SyncControls = ReturnType<typeof useTracker>['sync']
