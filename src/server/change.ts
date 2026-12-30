import 'server-only'
import { redirect } from 'next/navigation'
import type { Actor } from '@/catalog/model'
import { withActor } from '@/db/actor'
import type { Transaction } from '@/db/client'
import { type RuleViolation, ruleViolation } from '@/db/errors'
import { getActor } from './actor'

const MESSAGES: Record<RuleViolation, string> = {
  conflict: 'Der Stand hat sich inzwischen geändert. Bitte laden Sie die Seite neu.',
  incomplete: 'Es fehlen noch Pflichtangaben.',
  forbidden: 'Dafür fehlt Ihrem Konto die Berechtigung.',
  own_revision: 'Eigene Überarbeitungen gibt jemand anderes frei.',
  already_open: 'An dieser Komponente wird schon gearbeitet.',
  duplicate_part_number: 'Diese Teilenummer gibt es bei diesem Hersteller schon.',
}

type Outcome<T> = { value: T; message?: never } | { value?: never; message: string }

export async function change<T>(run: (tx: Transaction, actor: Actor) => Promise<T>): Promise<Outcome<T>> {
  const actor = await getActor()
  if (!actor) redirect('/anmelden')
  try {
    return { value: await withActor(actor, (tx) => run(tx, actor), { write: true }) }
  } catch (error) {
    const violation = ruleViolation(error)
    if (!violation) throw error
    return { message: MESSAGES[violation] }
  }
}
