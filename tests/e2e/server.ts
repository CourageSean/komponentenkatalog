import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createTestDatabase } from '../db/harness'
import { CLIENT, ISSUER, startIdentityProvider } from './identity-provider'

const url = 'http://localhost:3100'
const password = 'test-passwort'
const database = await createTestDatabase({ size: 900, password })
const identityProvider = startIdentityProvider(url)

const server = spawn('node', ['.next/standalone/server.js'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: '3100',
    HOSTNAME: 'localhost',
    DATABASE_APP_URL: database.url('catalog_app'),
    DATABASE_AUTH_URL: database.url('catalog_auth'),
    BETTER_AUTH_URL: url,
    BETTER_AUTH_SECRET: randomBytes(32).toString('base64'),
    DEMO_PASSWORD: password,
    OIDC_ISSUER: ISSUER,
    OIDC_CLIENT_ID: CLIENT.id,
    OIDC_CLIENT_SECRET: CLIENT.secret,
  },
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.kill(signal))
server.on('exit', async (code) => {
  identityProvider.close()
  await database.drop()
  process.exit(code ?? 0)
})
