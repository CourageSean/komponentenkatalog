import type { Metadata } from 'next'
import { Suspense } from 'react'
import { SignInForm } from '@/components/sign-in-form'
import { Button } from '@/components/ui/button'
import { env } from '@/env'
import { localPath } from '@/lib/links'
import { signInWithProvider, signInWithTestAccount } from '@/server/session-actions'

export const metadata: Metadata = { title: 'Anmelden' }

const TEST_ACCOUNTS = [
  { email: 'lesen@example.org', name: 'Mira Scholz', role: 'Lesen' },
  { email: 'redaktion@example.org', name: 'Lea Brandt', role: 'Redaktion' },
  { email: 'freigabe@example.org', name: 'Jonas Weber', role: 'Freigabe' },
]

export default function SignInPage({ searchParams }: PageProps<'/anmelden'>) {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="font-bold text-3xl tracking-tight [font-stretch:112%]">Anmelden</h1>
      <Suspense fallback={<div aria-hidden="true" className="h-96" />}>
        <SignIn searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function SignIn({ searchParams }: Pick<PageProps<'/anmelden'>, 'searchParams'>) {
  const target = localPath((await searchParams).weiter)
  const { OIDC_ISSUER, DEMO_PASSWORD } = env()

  return (
    <>
      {DEMO_PASSWORD && (
        <section className="mt-6">
          <h2 className="font-semibold">Testkonten</h2>
          <ul className="mt-3 divide-y border-y">
            {TEST_ACCOUNTS.map(({ email, name, role }) => (
              <li key={email}>
                <form action={signInWithTestAccount} className="flex items-center gap-4 py-3">
                  <input type="hidden" name="weiter" value={target} />
                  <input type="hidden" name="email" value={email} />
                  <span className="flex-1 text-sm">
                    <span className="font-medium">{name}</span>
                    <span className="block text-muted-foreground">{role}</span>
                  </span>
                  <Button variant="outline" size="sm" aria-label={`Als ${name} anmelden`}>
                    Anmelden
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      {OIDC_ISSUER && (
        <form action={signInWithProvider} className="mt-6">
          <input type="hidden" name="weiter" value={target} />
          <Button className="w-full">Mit Institutskonto anmelden</Button>
        </form>
      )}
      <SignInForm target={target} />
    </>
  )
}
