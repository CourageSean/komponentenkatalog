'use server'

import type { Route } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { env } from '@/env'
import { localPath } from '@/lib/links'
import { auth, OIDC_PROVIDER } from './auth'

// Password sign-in goes to /api/auth directly, better-auth only limits attempts there.
export async function signInWithProvider(form: FormData): Promise<void> {
  const { url } = await auth().api.signInSocial({
    body: { provider: OIDC_PROVIDER, callbackURL: localPath(form.get('weiter')) },
    headers: await headers(),
  })
  if (url) redirect(url as Route)
}

export async function signInWithTestAccount(form: FormData): Promise<void> {
  const password = env().DEMO_PASSWORD
  if (!password) return
  await auth().api.signInEmail({ body: { email: String(form.get('email')), password }, headers: await headers() })
  redirect(localPath(form.get('weiter')))
}

export async function signOut(): Promise<void> {
  await auth().api.signOut({ headers: await headers() })
}
