import { sql } from 'drizzle-orm'
import type { Actor } from '../catalog/model'
import { appDatabase, type Database, type Transaction } from './client'

type Options = { write?: boolean; database?: Database }

export function withActor<T>(
  actor: Pick<Actor, 'id'> | null,
  run: (tx: Transaction) => Promise<T>,
  { write = false, database = appDatabase() }: Options = {},
): Promise<T> {
  return database.transaction(
    async (tx) => {
      // true: ends with the transaction, the connection goes back to the pool
      await tx.execute(sql`select set_config('app.user_id', ${actor?.id ?? ''}, true)`)
      return run(tx)
    },
    { accessMode: write ? 'read write' : 'read only' },
  )
}
