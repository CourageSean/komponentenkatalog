import 'server-only'
import { sql } from 'drizzle-orm'
import { appDatabase, authDatabase } from '@/db/client'

export async function databaseAnswers(): Promise<boolean> {
  const check = sql`select 1`
  const results = await Promise.allSettled([appDatabase().execute(check), authDatabase().execute(check)])
  return results.every(({ status }) => status === 'fulfilled')
}
