'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const PROBLEMS: Record<number, string> = {
  400: 'E-Mail-Adresse oder Passwort stimmt nicht.',
  401: 'E-Mail-Adresse oder Passwort stimmt nicht.',
  429: 'Zu viele Versuche. Bitte warten Sie eine Minute.',
}

export function SignInForm({ target }: { target: Route }) {
  const router = useRouter()
  const [state, signIn, isPending] = useActionState(async (_: unknown, form: FormData) => {
    const email = String(form.get('email'))
    const response = await fetch('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: form.get('password') }),
    }).catch(() => null)
    if (response?.ok) {
      router.push(target)
      router.refresh()
      return null
    }
    return { email, message: PROBLEMS[response?.status ?? 0] ?? 'Die Anmeldung ist gerade nicht möglich.' }
  }, null)

  return (
    <form action={signIn} className="mt-8 space-y-4">
      <div>
        <Label htmlFor="email">E-Mail-Adresse</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={state?.email}
          className="mt-1.5"
        />
      </div>
      <div>
        <Label htmlFor="password">Passwort</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1.5"
        />
      </div>
      {state && (
        <p role="alert" className="text-destructive text-sm">
          {state.message}
        </p>
      )}
      <Button disabled={isPending}>Anmelden</Button>
    </form>
  )
}
