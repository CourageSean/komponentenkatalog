import { randomBytes } from 'node:crypto'
import { Client } from 'pg'
import { runMigrations } from '../../scripts/migrate'
import { seed } from '../../scripts/seed'
import { connect, type Database } from '../../src/db/client'

export type TestDatabase = {
  app: Database
  owner: Client
  url: (role: 'catalog_owner' | 'catalog_app' | 'catalog_auth') => string
  drop: () => Promise<void>
}

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres'
const ROLES = ['catalog_owner', 'catalog_app', 'catalog_auth']

export async function createTestDatabase(options: { size: number; password?: string }): Promise<TestDatabase> {
  const name = `catalog_test_${randomBytes(5).toString('hex')}`
  const admin = new Client({ connectionString: ADMIN_URL })
  await admin.connect()
  for (const role of ROLES) {
    // test files run in parallel
    await admin.query(`do $$ begin create role ${role} login noinherit password '${role}';
      exception when duplicate_object or unique_violation then null; end $$`)
  }
  await admin.query(`create database ${name} owner catalog_owner`)

  const url = (role: string) => {
    const target = new URL(ADMIN_URL)
    target.username = role
    target.password = role
    target.pathname = `/${name}`
    return target.toString()
  }

  await runMigrations(url('catalog_owner'))
  await seed(url('catalog_owner'), options)

  const owner = new Client({ connectionString: url('catalog_owner') })
  await owner.connect()
  const app = connect(url('catalog_app'))

  return {
    app,
    owner,
    url,
    async drop() {
      await app.$client.end()
      await owner.end()
      await admin.query(`drop database ${name} with (force)`)
      await admin.end()
    },
  }
}
