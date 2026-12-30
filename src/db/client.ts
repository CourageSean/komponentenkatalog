import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { env } from '../env'
import * as schema from './schema'

export type Database = ReturnType<typeof connect>
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

export function connect(connectionString: string, max = 10) {
  const settings = {
    jit: 'off',
    statement_timeout: '10s',
    // the default 0.6 misses "elbfoton"
    'pg_trgm.word_similarity_threshold': '0.42',
  }
  const options = Object.entries(settings)
    .map(([name, value]) => `-c ${name}=${value}`)
    .join(' ')
  const pool = new Pool({ connectionString, max, options })
  // without a listener, a lost idle connection ends the process
  pool.on('error', (error) => console.error('Lost a database connection:', error.message))
  return drizzle({ client: pool, schema, casing: 'snake_case' })
}

// survives hot reload
const pools = globalThis as unknown as { catalogApp?: Database; catalogAuth?: Database }

export function appDatabase(): Database {
  pools.catalogApp ??= connect(env().DATABASE_APP_URL)
  return pools.catalogApp
}

export function authDatabase(): Database {
  pools.catalogAuth ??= connect(env().DATABASE_AUTH_URL, 5)
  return pools.catalogAuth
}
