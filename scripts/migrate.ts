import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'

export async function runMigrations(connectionString: string): Promise<void> {
  const client = new Client({ connectionString })
  await client.connect()
  try {
    // in case two deployments start at once
    await client.query("select pg_advisory_lock(hashtext('komponentenkatalog.migrations'))")
    await migrate(drizzle({ client }), { migrationsFolder: `${import.meta.dir}/../drizzle` })
  } finally {
    await client.end()
  }
}

if (import.meta.main) {
  const url = process.env.DATABASE_OWNER_URL
  if (!url) throw new Error('DATABASE_OWNER_URL is not set')
  await runMigrations(url)
  console.info('Migrations are up to date.')
}
