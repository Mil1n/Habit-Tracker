import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const template = readFileSync('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(template)
const urls = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => (f.parentPath + '/' + f.name).replaceAll('\\', '/').slice('dist'.length))
  .sort()
for (const path of urls) hash.update(path).update(readFileSync('dist' + path))
const prefix =
  'const CACHE="better-shell-' +
  hash.digest('hex').slice(0, 16) +
  '";\nconst ASSETS=' +
  JSON.stringify(urls) +
  ';\n'
writeFileSync('dist/sw.js', prefix + template)
