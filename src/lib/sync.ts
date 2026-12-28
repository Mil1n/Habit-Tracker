import { trackerSchema, type AppData } from '../types'
import { parseBackup, maxBackupBytes } from './backup'
import { mergeSnapshots, sameSnapshot } from './sync-merge'

export const canonicalData = (data: AppData): AppData => ({...trackerSchema.parse(data),version:4})

export interface Ancestor {
  revision: number
  data: AppData
}
export interface Connection {
  key: string
  revision: number
  dirty: boolean
  /** Last confirmed decrypted remote snapshot; only persisted locally. */
  ancestor?: Ancestor
  ancestorOmitted?: boolean
}
export interface SyncResult {
  data: AppData
  revision: number
  conflict: boolean
  dirty: boolean
  ancestor: Ancestor
  direction: 'pull' | 'push'
  merged?: boolean
}
export function normalizeAncestor(value: unknown, revision: number): Ancestor | undefined {
  try {
    if (!value || typeof value !== 'object') return undefined
    const raw = value as Ancestor
    if (raw.revision !== revision || !Number.isSafeInteger(revision) || revision < 1) return undefined
    const data = canonicalData(raw.data)
    if (new Blob([JSON.stringify(data)]).size > maxBackupBytes) return undefined
    return { revision, data }
  } catch { return undefined }
}

const bytes = new TextEncoder()
const hex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (n) => n.toString(16).padStart(2, '0')).join('')

export async function credentials(key: string) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Проверьте ключ устройства')
  if (!crypto.subtle) throw new Error('Для синхронизации нужен HTTPS или localhost')
  const token = hex(await crypto.subtle.digest('SHA-256', bytes.encode(key)))
  const aes = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(key.match(/../g)!, (pair) => parseInt(pair, 16)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  )
  return { token, aes }
}

export async function encrypt(aes: CryptoKey, data: AppData, revision: number) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = bytes.encode(JSON.stringify(canonicalData(data)))
  if (plain.length > maxBackupBytes) throw new Error('Для синхронизации нужно меньше 3 МБ данных')
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: bytes.encode(String(revision)) },
    aes,
    plain,
  )
  const packed = new Uint8Array(12 + cipher.byteLength)
  packed.set(iv)
  packed.set(new Uint8Array(cipher), 12)
  let binary = ''
  for (let i = 0; i < packed.length; i += 8192) binary += String.fromCharCode(...packed.subarray(i, i + 8192))
  return btoa(binary)
}
export async function decrypt(aes: CryptoKey, payload: string, revision: number) {
  if(typeof payload!=='string'||payload.length>Math.ceil((maxBackupBytes+28)/3)*4)throw new Error('Недопустимый размер ответа')
  const raw = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
  const result = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: bytes.encode(String(revision)) },
    aes,
    raw.slice(12),
  )
  return parseBackup(new TextDecoder().decode(result))
}

class RevisionChanged extends Error {}
async function request(token: string, params: RequestInit) {
  const response = await fetch('/api/sync', {
    ...params,
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + token, ...params.headers },
  })
  if (response.status === 401) throw new Error('Ключ не принят сервером')
  if (response.status === 409) throw new RevisionChanged('Сервер обновился. Повторите синхронизацию')
  if (response.status === 304) return null
  if (
    response.status === 503 ||
    response.status === 404 ||
    !response.headers.get('Content-Type')?.includes('application/json')
  )
    throw new Error('Синхронизация на сервере не настроена')
  if (!response.ok) throw new Error('Сервер недоступен')
  const message = await response.json()
  if (!Number.isSafeInteger(message?.revision) || message.revision < 0)
    throw new Error('Неверный ответ сервера')
  return message
}

/** Re-evaluate the freshly read remote snapshot against the newest local data.
 * The caller must persist this merged draft before attempting a later PUT. */
export function reconcileRemote(connection: Connection, local: AppData, incoming: AppData, revision: number): SyncResult {
  local=canonicalData(local)
  incoming=canonicalData(incoming)
  const ancestor = {revision,data:incoming}
  const common = {revision,ancestor,direction:'pull' as const}
  const same = sameSnapshot(local, incoming)
  if (same || (!connection.dirty && revision>connection.revision))
    return {...common,data:incoming,dirty:false,conflict:false}
  const base=normalizeAncestor(connection.ancestor,connection.revision)
  if(base){
    if(sameSnapshot(base.data,local))return {...common,data:incoming,dirty:false,conflict:false}
    const merged=mergeSnapshots(base.data,local,incoming)
    if(merged.ok)return {...common,data:merged.data,dirty:!sameSnapshot(merged.data,incoming),conflict:false,merged:true}
  }
  return {...common,data:incoming,dirty:true,conflict:true}
}

export async function synchronize(connection: Connection, data: AppData):Promise<SyncResult|null> {
  const { revision, dirty } = connection
  const { token, aes } = await credentials(connection.key)
  // A previous clean v3 connection without an ancestor verifies the snapshot
  // directly before creating a local baseline. Dirty legacy connections retain
  // their former conditional write/manual decision behavior.
  const establish=!dirty&&revision>0&&!connection.ancestorOmitted&&!normalizeAncestor(connection.ancestor,revision)
  for(let attempt=0;attempt<3;attempt++){
    const remote = await request(token, establish?{}:{ headers: { 'If-None-Match': '"' + revision + '"' } })
    if (remote) {
      if (remote.revision < revision || (!establish&&remote.revision===revision) || remote.revision<1)
        throw new Error('Проверьте версию хранилища на сервере')
      try {
        const incoming = await decrypt(aes, remote.payload, remote.revision)
        return reconcileRemote(connection,data,incoming,remote.revision)
      } catch {
        throw new Error('Не удалось проверить данные сервера. Локальная копия сохранена')
      }
    }
    if (!dirty) return null
    const normalized=canonicalData(data)
    const payload = await encrypt(aes, normalized, revision + 1)
    try{
      const saved = await request(token, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision, payload }),
      })
      if (saved?.revision !== revision + 1) throw new Error('Не удалось подтвердить запись')
      return { data:normalized, revision:revision+1,conflict:false,dirty:false,ancestor:{revision:revision+1,data:normalized},direction:'push' }
    } catch (e) {
      if(!(e instanceof RevisionChanged)||attempt===2)throw e
      // Read the latest remote data and merge or present a conflict. Never
      // retry a write using an incremented revision without reading first.
    }
  }
  return null
}
