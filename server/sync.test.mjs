import { createServer } from 'node:http'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { syncHandler } from './sync.mjs'

const token = 'a'.repeat(64)
const server = createServer(syncHandler(token + ',' + 'b'.repeat(64), ':memory:'))
let url
beforeAll(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + server.address().port + '/api/sync'
})
afterAll(() => server.close())
const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
const put = (revision) =>
  fetch(url, { method: 'PUT', headers, body: JSON.stringify({ revision, payload: 'x'.repeat(80) }) })
it('requires a valid token, isolates users and rejects stale writes', async () => {
  expect((await fetch(url)).status).toBe(401)
  expect((await fetch(url, { headers: { Authorization: 'Bearer ' + 'c'.repeat(64) } })).status).toBe(401)
  expect((await put(0)).status).toBe(200)
  expect((await put(0)).status).toBe(409)
  expect(await (await fetch(url, { headers })).json()).toEqual({ revision: 1, payload: 'x'.repeat(80) })
  expect((await fetch(url, { headers: { ...headers, 'If-None-Match': '"1"' } })).status).toBe(304)
  expect(await (await fetch(url, { headers: { Authorization: 'Bearer ' + 'b'.repeat(64) } })).json()).toEqual(
    { revision: 0, payload: null },
  )
})
