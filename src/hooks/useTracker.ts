import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { trackerSchema, type AppData, type Update } from '../types'
import { migrateLocal, emptyData, download } from '../lib/backup'
import { synchronize, type Connection } from '../lib/sync'

const key = 'better-state-v3'
const schema = z.object({
  data: trackerSchema,
  connection: z
    .object({ key: z.string().regex(/^[0-9a-f]{64}$/), revision: z.int().nonnegative(), dirty: z.boolean() })
    .optional(),
})
interface State {
  data: AppData
  connection?: Connection
}

function load() {
  try {
    const stored = localStorage.getItem(key)
    const state: State = stored ? schema.parse(JSON.parse(stored)) : { data: migrateLocal(localStorage) }
    return { state, blocked: false }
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
  const busy = useRef(false)
  const { data, connection } = snapshot.state

  const commit = useCallback((state: State) => {
    if (latest.current.blocked) return false
    try {
      localStorage.setItem(key, JSON.stringify(state))
      latest.current = { state, blocked: false }
      setSnapshot(latest.current)
      setError('')
      return true
    } catch {
      setError('Не удалось сохранить изменение. Проверьте свободное место и доступ к хранилищу.')
      return false
    }
  }, [])

  useEffect(() => {
    function refresh(e: StorageEvent) {
      if (e.key !== key && e.key !== null) return
      latest.current = load()
      setSnapshot(latest.current)
      setConflict(undefined)
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  const update: Update = useCallback(
    (change) => {
      const { data, connection } = latest.current.state
      return commit({ data: change(data), connection: connection && { ...connection, dirty: true } })
    },
    [commit],
  )

  const run = useCallback(async () => {
    const before = latest.current.state
    const c = before.connection
    if (!c || busy.current || conflict) return
    if (!navigator.onLine) {
      setStatus('Нет сети. Изменения сохранены на устройстве')
      return
    }
    busy.current = true
    try {
      const result = await synchronize(c, before.data)
      const now = latest.current.state
      if (now.connection?.key !== c.key || now.connection.revision !== c.revision) return
      if (result) {
        const changed = now.data !== before.data
        if (result.conflict || (changed && result.data !== before.data)) {
          setConflict({ ...result, key: c.key })
          setStatus('Нужно выбрать версию')
          return
        }
        if (
          !commit({
            data: changed ? now.data : result.data,
            connection: { ...c, revision: result.revision, dirty: changed },
          })
        )
          return
      }
      setStatus('Проверено в ' + new Date().toLocaleTimeString('ru'))
    } catch (e) {
      setStatus(
        e instanceof Error && e.name === 'Error' ? e.message : 'Связь прервана. Повторим автоматически',
      )
    } finally {
      busy.current = false
    }
  }, [commit, conflict])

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
    const connection = key ? { key, revision: 0, dirty: true } : undefined
    if (commit({ data: latest.current.state.data, connection })) {
      setConflict(undefined)
      setStatus(key ? 'Проверяем ключ…' : '')
    }
  }
  function resolve(choice: 'local' | 'remote') {
    const now = latest.current.state
    if (!conflict || now.connection?.key !== conflict.key) return
    const local = choice === 'local'
    download(JSON.stringify(local ? conflict.data : now.data), 'json', 'better-before-sync')
    if (
      commit({
        data: local ? now.data : conflict.data,
        connection: { key: conflict.key, revision: conflict.revision, dirty: local },
      })
    ) {
      setConflict(undefined)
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
