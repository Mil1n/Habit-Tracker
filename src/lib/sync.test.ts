import { describe, expect, it, vi, afterEach } from 'vitest'
import { credentials, decrypt, encrypt, synchronize } from './sync'
import { emptyData } from './backup'

const key = '01'.repeat(32)
const connection = { key, revision: 0, dirty: true }
const data = emptyData()
data.settings.name = 'Лена'
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('encrypted offline snapshot', () => {
  it('authenticates both the content and its revision', async () => {
    const { aes, token } = await credentials(key)
    const payload = await encrypt(aes, data, 2)
    expect(token).not.toBe(key)
    expect(await decrypt(aes, payload, 2)).toEqual(data)
    expect(await encrypt(aes, data, 2)).not.toEqual(payload)
    await expect(decrypt(aes, payload, 3)).rejects.toThrow()
    await expect(decrypt((await credentials('02'.repeat(32))).aes, payload, 2)).rejects.toThrow()
  })
  it('keeps unsent changes for retry and only acknowledges a successful write', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(Response.json({ revision: 1 }))
    vi.stubGlobal('fetch', fetch)
    await expect(synchronize(connection, data)).rejects.toThrow('offline')
    expect(connection.dirty).toBe(true)
    expect(await synchronize(connection, data)).toMatchObject({ data, revision: 1, conflict: false, dirty: false, direction: 'push', ancestor: {revision: 1, data} })
    expect(JSON.stringify(fetch.mock.calls)).not.toContain(key)
    expect(JSON.stringify(fetch.mock.calls)).not.toContain(data.settings.name)
  })
  it('does not silently overwrite changes on a second device', async () => {
    const { aes } = await credentials(key)
    const payload = await encrypt(aes, data, 1)
    const fetch = vi.fn(async () => Response.json({ revision: 1, payload }))
    vi.stubGlobal('fetch', fetch)
    expect(await synchronize(connection, emptyData())).toMatchObject({ data, conflict: true })
    expect(await synchronize({ ...connection, dirty: false }, emptyData())).toMatchObject({
      data,
      conflict: false,
    })
    expect(await synchronize(connection, data)).toMatchObject({ data, conflict: false })
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})
