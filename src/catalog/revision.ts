import { and, eq, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Transaction } from '../db/client'
import { RuleError } from '../db/errors'
import { category, component, manufacturer, revision, revisionValue, user } from '../db/schema'
import type { Actor, Parameter, RevisionStatus, SpecValues } from './model'
import { specValues } from './search'

const COLUMNS = {
  slug: component.slug,
  partNumber: component.partNumber,
  number: revision.number,
  title: revision.title,
  status: revision.status,
  changeNote: revision.changeNote,
  author: { id: user.id, name: user.name },
  since: sql<Date>`coalesce(${revision.submittedAt}, ${revision.createdAt})`.mapWith(revision.createdAt),
  reviewComment: revision.reviewComment,
}

export type OpenRevision = Awaited<ReturnType<typeof listOpenRevisions>>[number]

export function listOpenRevisions(tx: Transaction) {
  return tx
    .select(COLUMNS)
    .from(revision)
    .innerJoin(component, eq(component.id, revision.componentId))
    .innerJoin(user, eq(user.id, revision.authorId))
    .where(inArray(revision.status, ['draft', 'in_review']))
    .orderBy(COLUMNS.since)
}

const reviewer = alias(user, 'reviewer')
const previous = alias(revision, 'previous')

// a Date only has milliseconds
const version = sql<string>`to_json(${revision.updatedAt}) #>> '{}'`

export type Revision = NonNullable<Awaited<ReturnType<typeof getRevision>>>
type Version = Pick<Revision, 'id' | 'updatedAt'>

export async function getRevision(tx: Transaction, slug: string, number: number) {
  const [found] = await tx
    .select({
      ...COLUMNS,
      id: revision.id,
      summary: revision.summary,
      category: category.slug,
      manufacturer: manufacturer.name,
      values: specValues(revision.id),
      updatedAt: version,
      decidedAt: revision.decidedAt,
      reviewer: { id: reviewer.id, name: reviewer.name },
      previous: { title: previous.title, summary: previous.summary, values: specValues(previous.id) },
    })
    .from(revision)
    .innerJoin(component, eq(component.id, revision.componentId))
    .innerJoin(category, eq(category.id, component.categoryId))
    .innerJoin(manufacturer, eq(manufacturer.id, component.manufacturerId))
    .innerJoin(user, eq(user.id, revision.authorId))
    .leftJoin(reviewer, eq(reviewer.id, revision.reviewerId))
    .leftJoin(
      previous,
      and(eq(previous.componentId, revision.componentId), eq(previous.number, sql`${revision.number} - 1`)),
    )
    .where(and(eq(component.slug, slug), eq(revision.number, number)))
  return found ?? null
}

export async function startRevision(tx: Transaction, actor: Actor, slug: string): Promise<number | null> {
  // drizzle would list all columns, catalog_app may only write some
  const { rows } = await tx.execute<{ id: number; number: number }>(sql`
    insert into catalog.revision (component_id, number, title, summary, author_id)
    select c.id, (select max(number) + 1 from catalog.revision where component_id = c.id), r.title, r.summary, ${actor.id}
    from catalog.component c
    join catalog.revision r on r.id = c.published_revision_id
    where c.slug = ${slug}
    returning id, number
  `)
  const [draft] = rows
  if (!draft) return null

  await tx.execute(sql`
    insert into catalog.revision_value (revision_id, parameter_id, min, typ, max, option_key, condition)
    select ${draft.id}, v.parameter_id, v.min, v.typ, v.max, v.option_key, v.condition
    from catalog.revision_value v
    join catalog.component c on c.published_revision_id = v.revision_id
    where c.slug = ${slug}
  `)
  return draft.number
}

export type DraftInput = { title: string; summary: string; changeNote: string; values: SpecValues }

export async function saveDraft(
  tx: Transaction,
  draft: Version,
  input: DraftInput,
  parameters: Parameter[],
): Promise<void> {
  const updated = await tx
    .update(revision)
    .set({ title: input.title, summary: input.summary, changeNote: input.changeNote, updatedAt: sql`now()` })
    .where(and(eq(revision.id, draft.id), eq(version, draft.updatedAt)))
    .returning({ id: revision.id })
  // changed in another tab, or not my draft
  if (updated.length === 0) throw new RuleError('conflict')

  await tx.delete(revisionValue).where(eq(revisionValue.revisionId, draft.id))
  const rows = parameters.flatMap(({ id, key }) => {
    const value = input.values[key]
    if (!value) return []
    const { option, ...rest } = value
    return [{ revisionId: draft.id, parameterId: id, optionKey: option, ...rest }]
  })
  if (rows.length > 0) await tx.insert(revisionValue).values(rows)
}

export async function discardDraft(tx: Transaction, id: number): Promise<void> {
  await tx.execute(sql`select catalog.discard_revision(${id})`)
}

export async function submitRevision(tx: Transaction, id: number): Promise<void> {
  await tx.execute(sql`select catalog.submit_revision(${id})`)
}

export async function publishRevision(tx: Transaction, { id, updatedAt }: Version): Promise<void> {
  await tx.execute(sql`select catalog.publish_revision(${id}, ${updatedAt})`)
}

export async function returnRevision(tx: Transaction, { id, updatedAt }: Version, comment: string): Promise<void> {
  await tx.execute(sql`select catalog.return_revision(${id}, ${updatedAt}, ${comment})`)
}

export const STATUS_LABELS: Record<RevisionStatus, string> = {
  draft: 'Entwurf',
  in_review: 'Wartet auf Freigabe',
  published: 'Veröffentlicht',
  superseded: 'Abgelöst',
}
