import 'server-only'
import { cacheLife } from 'next/cache'
import { cache } from 'react'
import { type ComponentDetail, getComponents, getHistory, type RevisionSummary } from '@/catalog/component'
import { loadDictionary } from '@/catalog/dictionary'
import type { CatalogFilter } from '@/catalog/filter'
import { type Dictionary, isSlug } from '@/catalog/model'
import { getRevision, listOpenRevisions } from '@/catalog/revision'
import { countByCategory, countFacets, searchComponents, suggestComponents } from '@/catalog/search'
import { withActor } from '@/db/actor'
import { getActor } from './actor'

// The cache is per container. Search results would be outdated on the other replicas after
// publishing, so only the dictionary is cached.
export async function getDictionary(): Promise<Dictionary> {
  'use cache'
  cacheLife('minutes')
  return withActor(null, loadDictionary)
}

export async function findHits(filter: CatalogFilter) {
  const [actor, dictionary] = await Promise.all([getActor(), getDictionary()])
  return withActor(actor, (tx) => searchComponents(tx, filter, dictionary))
}

export async function findFacets(filter: CatalogFilter) {
  const [actor, dictionary] = await Promise.all([getActor(), getDictionary()])
  return withActor(actor, (tx) => countFacets(tx, filter, dictionary))
}

export async function findCategoryCounts(text: string) {
  return withActor(await getActor(), (tx) => countByCategory(tx, text))
}

export async function findSuggestions(text: string) {
  return withActor(await getActor(), (tx) => suggestComponents(tx, text))
}

export async function findComponents(slugs: string[]): Promise<ComponentDetail[]> {
  const valid = slugs.filter(isSlug)
  if (valid.length === 0) return []
  return withActor(await getActor(), (tx) => getComponents(tx, valid))
}

export const findComponent = cache(async (slug: string) => (await findComponents([slug]))[0])

export async function findHistory(slug: string): Promise<RevisionSummary[]> {
  return withActor(await getActor(), (tx) => getHistory(tx, slug))
}

export async function findOpenRevisions() {
  return withActor(await getActor(), listOpenRevisions)
}

export const findRevision = cache(async (slug: string, number: number) =>
  isSlug(slug) ? withActor(await getActor(), (tx) => getRevision(tx, slug, number)) : null,
)
