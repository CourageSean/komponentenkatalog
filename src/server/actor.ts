import 'server-only'
import { headers } from 'next/headers'
import { cache } from 'react'
import type { Actor } from '@/catalog/model'
import { auth } from './auth'

export const getActor = cache(async (): Promise<Actor | null> => {
  // has to come first: prerendering stops here, so the build needs neither env nor db
  const request = await headers()
  const session = await auth().api.getSession({ headers: request })
  if (!session) return null
  const { id, name, role } = session.user
  return { id, name, role }
})
