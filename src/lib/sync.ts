import { trackerSchema, type AppData } from '../types'
import { parseBackup, maxBackupBytes } from './backup'

export interface Connection {
  key: string
  revision: number
  dirty: boolean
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
  const plain = bytes.encode(JSON.stringify(data))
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
  const raw = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
  const result = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: bytes.encode(String(revision)) },
    aes,
    raw.slice(12),
  )
  return parseBackup(new TextDecoder().decode(result))
}

async function request(token: string, params: RequestInit) {
  const response = await fetch('/api/sync', {
    ...params,
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + token, ...params.headers },
  })
  if (response.status === 401) throw new Error('Ключ не принят сервером')
  if (response.status === 409) throw new Error('Сервер обновился. Повторите синхронизацию')
  if (response.status === 304) return null
  if (
    response.status === 503 ||
    response.status === 404 ||
    !response.headers.get('Content-Type')?.includes('application/json')
  )
    throw new Error('Синхронизация на сервере не настроена')
  if (!response.ok) throw new Error('Сервер недоступен')
  const message = await response.json()
  if (!Number.isSafeInteger(message.revision) || message.revision < 0)
    throw new Error('Неверный ответ сервера')
  return message
}

export async function synchronize(connection: Connection, data: AppData) {
  const { revision, dirty } = connection
  const { token, aes } = await credentials(connection.key)
  const remote = await request(token, { headers: { 'If-None-Match': '"' + revision + '"' } })
  if (remote) {
    if (remote.revision <= revision) throw new Error('Проверьте версию хранилища на сервере')
    try {
      const incoming = await decrypt(aes, remote.payload, remote.revision)
      const conflict = dirty && JSON.stringify(trackerSchema.parse(data)) !== JSON.stringify(incoming)
      return { data: incoming, revision: remote.revision as number, conflict }
    } catch {
      throw new Error('Не удалось проверить данные сервера. Локальная копия сохранена')
    }
  }
  if (!dirty) return null
  const payload = await encrypt(aes, data, revision + 1)
  const saved = await request(token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision, payload }),
  })
  if (saved?.revision !== revision + 1) throw new Error('Не удалось подтвердить запись')
  return { data, revision: revision + 1, conflict: false }
}
