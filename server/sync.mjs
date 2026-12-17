import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'

const hash = (s) => createHash('sha256').update(s).digest('hex')
const limit = 5 * 1024 * 1024

export function syncHandler(tokens, filename) {
  const users = new Set(
    tokens
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-f0-9]{64}$/.test(s))
      .map(hash),
  )
  const db = users.size ? new DatabaseSync(filename) : null
  db?.exec(
    'CREATE TABLE IF NOT EXISTS vaults (user TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)',
  )
  const read = db?.prepare('SELECT revision, payload FROM vaults WHERE user=?')
  const write = db?.prepare(`
   INSERT INTO vaults(user,revision,payload) VALUES(?,?,?)
   ON CONFLICT(user) DO UPDATE SET revision=excluded.revision,payload=excluded.payload
   WHERE vaults.revision=excluded.revision-1
 `)
  return async function (req, res) {
    const send = (code, body) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    if (!db) return send(503)
    const bearer = req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)
    const user = bearer && hash(bearer[1])
    if (!user || !users.has(user)) return send(401)
    const current = read.get(user) ?? { revision: 0, payload: null }
    if (req.method === 'GET') {
      res.setHeader('ETag', '"' + current.revision + '"')
      if (req.headers['if-none-match'] === '"' + current.revision + '"') return send(304)
      return send(200, current)
    }
    if (req.method !== 'PUT') return send(405)
    if (req.headers['content-type'] !== 'application/json') return send(415)
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > limit) return send(413)
    }
    let input
    try {
      input = JSON.parse(body)
    } catch {
      return send(400)
    }
    if (
      !Number.isSafeInteger(input?.revision) ||
      typeof input.payload !== 'string' ||
      input.payload.length < 40 ||
      !/^[a-zA-Z0-9+/]+=*$/.test(input.payload)
    )
      return send(400)
    if (current.revision !== input.revision) return send(409)
    const revision = current.revision + 1
    if (!write.run(user, revision, input.payload).changes) return send(409)
    return send(200, { revision })
  }
}
