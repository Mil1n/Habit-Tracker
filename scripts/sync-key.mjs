import { randomBytes, createHash } from 'node:crypto'

const key = randomBytes(32).toString('hex')
console.log('Ключ устройств (сохраните в менеджере паролей):', key)
console.log('Для сервера: BETTER_SYNC_TOKENS=' + createHash('sha256').update(key).digest('hex'))
