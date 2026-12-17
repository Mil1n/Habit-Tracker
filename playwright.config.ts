import { defineConfig } from '@playwright/test'
import { createHash } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = 'http://127.0.0.1:4189'
const token = createHash('sha256').update('1'.repeat(64)).digest('hex')
process.env.BETTER_E2E_DIR ??= mkdtempSync(join(tmpdir(), 'better-test-'))
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: url,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    timezoneId: 'Europe/Berlin',
  },
  webServer: {
    command: 'node server/index.mjs',
    url,
    env: {
      PORT: '4189',
      HOST: '127.0.0.1',
      BETTER_DATA_DIR: process.env.BETTER_E2E_DIR,
      BETTER_SYNC_TOKENS: token,
    },
  },
})
