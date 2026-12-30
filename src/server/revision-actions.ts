'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createComponent } from '@/catalog/component'
import { readDraft } from '@/catalog/draft'
import * as revisions from '@/catalog/revision'
import type { Transaction } from '@/db/client'
import { RuleError } from '@/db/errors'
import { getDictionary } from './catalog'
import { change } from './change'

export type FormState = {
  message?: string | undefined
  problems?: Record<string, string>
  // React resets the form after an action
  entered?: Record<string, string>
  savedAt?: Date
}

const enteredIn = (form: FormData) =>
  Object.fromEntries([...form].flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : [])))

export async function startRevision(slug: string): Promise<FormState> {
  const { value: number, message } = await change((tx, actor) => revisions.startRevision(tx, actor, slug))
  if (number) redirect(`/redaktion/${slug}/${number}`)
  return { message: message ?? 'Diese Komponente gibt es nicht mehr.' }
}

async function getRevision(tx: Transaction, slug: string, number: number) {
  const revision = await revisions.getRevision(tx, slug, number)
  if (!revision) throw new RuleError('conflict')
  return revision
}

export async function saveRevision(slug: string, number: number, _: FormState, form: FormData): Promise<FormState> {
  const { categories } = await getDictionary()
  const submit = form.get('intent') === 'submit'

  const { value: problems, message } = await change(async (tx) => {
    const { id, category } = await getRevision(tx, slug, number)
    const parameters = categories.find(({ slug }) => slug === category)?.parameters ?? []
    const { input, problems } = readDraft(form, parameters, { complete: submit })
    if (Object.keys(problems).length > 0) return problems

    await revisions.saveDraft(tx, { id, updatedAt: String(form.get('updatedAt')) }, input, parameters)
    if (submit) await revisions.submitRevision(tx, id)
    return null
  })

  if (message || problems) return { message, problems: problems ?? {}, entered: enteredIn(form) }
  refresh()
  return { savedAt: new Date() }
}

export async function discardRevision(slug: string, number: number): Promise<FormState> {
  const { message } = await change(async (tx) => {
    const { id } = await getRevision(tx, slug, number)
    await revisions.discardDraft(tx, id)
  })
  if (message) return { message }
  redirect('/redaktion')
}

export async function decideRevision(slug: string, number: number, _: FormState, form: FormData): Promise<FormState> {
  const publish = form.get('decision') === 'publish'
  const comment = String(form.get('comment') ?? '').trim()
  if (!publish && !comment) return { problems: { comment: 'Bitte einen Grund angeben.' } }

  const { message } = await change(async (tx) => {
    const { id } = await getRevision(tx, slug, number)
    const seen = { id, updatedAt: String(form.get('updatedAt')) }
    if (publish) await revisions.publishRevision(tx, seen)
    else await revisions.returnRevision(tx, seen, comment)
  })
  if (message) return { message, entered: enteredIn(form) }
  refresh()
  return {}
}

const newPart = z.object({
  partNumber: z
    .string()
    .trim()
    .max(60, 'Höchstens 60 Zeichen.')
    .regex(/[a-z0-9]/i, 'Bitte die Teilenummer eingeben.'),
  title: z.string().trim().min(3, 'Bitte eine Bezeichnung eingeben.').max(160, 'Höchstens 160 Zeichen.'),
  category: z.string().min(1, 'Bitte auswählen.'),
  manufacturer: z.string().min(1, 'Bitte auswählen.'),
  internal: z.literal('on').optional(),
})

export async function addPart(_: FormState, form: FormData): Promise<FormState> {
  const entered = enteredIn(form)
  const { data: part, error } = newPart.safeParse(entered)
  if (!part) {
    return {
      entered,
      problems: Object.fromEntries(error.issues.map(({ path, message }) => [String(path[0]), message])),
    }
  }
  const { value: slug, message } = await change((tx, actor) =>
    createComponent(tx, actor, { ...part, internal: part.internal === 'on' }),
  )
  if (slug) redirect(`/redaktion/${slug}/1`)
  return { message, entered }
}
