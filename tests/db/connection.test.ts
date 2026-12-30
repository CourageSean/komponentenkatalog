import { afterAll, beforeAll, expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import { loadDictionary } from '@/catalog/dictionary'
import { withActor } from '@/db/actor'
import { createTestDatabase, type TestDatabase } from './harness'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ size: 10 })
})
afterAll(() => database.drop())

test('works again after the server has closed idle connections', async () => {
  const load = () => withActor(null, loadDictionary, { database: database.app })
  await Promise.all([load(), load(), load()])
  await database.app.execute(sql`
    select pg_terminate_backend(pid) from pg_stat_activity
    where usename = current_user and datname = current_database() and pid <> pg_backend_pid()
  `)
  await Bun.sleep(100)
  expect((await load()).categories).not.toBeEmpty()
})
