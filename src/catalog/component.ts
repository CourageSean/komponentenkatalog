import { desc, eq, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Transaction } from '../db/client'
import { category, component, manufacturer, procurement, revision, user } from '../db/schema'
import type { Actor } from './model'
import { specValues } from './search'

export type ComponentDetail = Awaited<ReturnType<typeof getComponents>>[number]

export async function getComponents(tx: Transaction, slugs: string[]) {
  if (slugs.length === 0) return []
  const rows = await tx
    .select({
      slug: component.slug,
      partNumber: component.partNumber,
      title: revision.title,
      summary: revision.summary,
      category: category.slug,
      manufacturer: manufacturer.name,
      internal: sql<boolean>`${component.visibility} = 'internal'`,
      revision: revision.number,
      publishedAt: revision.decidedAt,
      values: specValues(revision.id),
      procurement: {
        priceCents: procurement.priceCents,
        leadTimeWeeks: procurement.leadTimeWeeks,
        note: procurement.note,
      },
    })
    .from(component)
    .innerJoin(revision, eq(revision.id, component.publishedRevisionId))
    .innerJoin(category, eq(category.id, component.categoryId))
    .innerJoin(manufacturer, eq(manufacturer.id, component.manufacturerId))
    .leftJoin(procurement, eq(procurement.componentId, component.id))
    .where(inArray(component.slug, slugs))
  return slugs.flatMap((slug) => rows.find((row) => row.slug === slug) ?? [])
}

const reviewer = alias(user, 'reviewer')

export type RevisionSummary = Awaited<ReturnType<typeof getHistory>>[number]

export function getHistory(tx: Transaction, slug: string) {
  return tx
    .select({
      number: revision.number,
      status: revision.status,
      changeNote: revision.changeNote,
      author: user.name,
      reviewer: reviewer.name,
      decidedAt: revision.decidedAt,
    })
    .from(revision)
    .innerJoin(component, eq(component.id, revision.componentId))
    .innerJoin(user, eq(user.id, revision.authorId))
    .leftJoin(reviewer, eq(reviewer.id, revision.reviewerId))
    .where(eq(component.slug, slug))
    .orderBy(desc(revision.number))
}

export type NewComponent = {
  partNumber: string
  title: string
  category: string
  manufacturer: string
  internal: boolean
}

export async function createComponent(tx: Transaction, actor: Actor, input: NewComponent): Promise<string> {
  const slug = slugFor(input.manufacturer, input.partNumber)
  // drizzle would list all columns, catalog_app may only write some
  const { rows } = await tx.execute<{ id: number }>(sql`
    insert into catalog.component (slug, part_number, category_id, manufacturer_id, visibility, created_by)
    select ${slug}, ${input.partNumber}, category.id, maker.id,
           ${input.internal ? 'internal' : 'public'}::catalog.visibility, ${actor.id}
    from catalog.category category, catalog.manufacturer maker
    where category.slug = ${input.category} and maker.slug = ${input.manufacturer}
    returning id
  `)
  await tx.execute(sql`
    insert into catalog.revision (component_id, number, title, change_note, author_id)
    values (${rows[0]?.id}, 1, ${input.title}, 'Ersterfassung', ${actor.id})
  `)
  return slug
}

// part numbers are only unique per manufacturer
export function slugFor(manufacturer: string, partNumber: string): string {
  return `${manufacturer}-${slugify(partNumber)}`
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
