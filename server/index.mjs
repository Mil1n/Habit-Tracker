import { createServer } from 'node:http'
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { syncHandler } from './sync.mjs'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}
const assets = new Map(
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && Object.hasOwn(mime, extname(f.name)))
    .map((f) => {
      const file = join(f.parentPath, f.name)
      return ['/' + file.slice(root.length).replaceAll('\\', '/'), readFileSync(file)]
    }),
)
const dir = process.env.BETTER_DATA_DIR || '.better'
const tokens = process.env.BETTER_SYNC_TOKENS || ''
if (tokens) mkdirSync(dir, { recursive: true, mode: 0o700 })
const sync = syncHandler(tokens, join(dir, 'sync.sqlite'))
const port = Number(process.env.PORT || 4173)
const host = process.env.HOST || '127.0.0.1'
createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  )
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (path === '/api/sync') return await sync(req, res)
    const file = path === '/' ? '/index.html' : path
    if (!assets.has(file) || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Cache-Control': file.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
    })
    res.end(assets.get(file))
  } catch {
    if (!res.headersSent) res.writeHead(500)
    res.end()
  }
}).listen(port, host, () => console.log('better. http://' + host + ':' + port))
