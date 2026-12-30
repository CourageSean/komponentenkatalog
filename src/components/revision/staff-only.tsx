import type { Route } from 'next'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { type Actor, isStaff } from '@/catalog/model'
import { getActor } from '@/server/actor'

export async function StaffOnly({ path, children }: { path: string; children: (actor: Actor) => ReactNode }) {
  const actor = await getActor()
  if (!actor) redirect(`/anmelden?${new URLSearchParams({ weiter: path })}` as Route)
  if (!isStaff(actor)) {
    return <p className="mt-4">Dafür fehlt Ihrem Konto die Berechtigung.</p>
  }
  return children(actor)
}
