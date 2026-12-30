import 'server-only'
import { os } from '@orpc/server'
import { z } from 'zod'
import type { ComponentDetail } from '@/catalog/component'
import { type FilterProblem, findUnused, parseFilter } from '@/catalog/filter'
import type { SpecValue } from '@/catalog/model'
import type { ListItem, Suggestion } from '@/catalog/search'
import { findComponent, findHits, findSuggestions, getDictionary } from './catalog'

const specValue = z.object({
  min: z.number().nullable(),
  typ: z.number().nullable(),
  max: z.number().nullable(),
  option: z.string().nullable(),
  condition: z.string().nullable(),
}) satisfies z.ZodType<SpecValue>

const listItem = z.object({
  slug: z.string(),
  partNumber: z.string(),
  title: z.string(),
  manufacturer: z.string(),
  category: z.string(),
  internal: z.boolean(),
  values: z.record(z.string(), specValue).describe('Kennwerte in der Einheit, die /kategorien nennt'),
}) satisfies z.ZodType<ListItem>

const detail = listItem.extend({
  summary: z.string(),
  revision: z.number().int(),
  publishedAt: z.date().nullable(),
}) satisfies z.ZodType<Omit<ComponentDetail, 'procurement'>>

const suggestion = z.object({
  slug: z.string(),
  partNumber: z.string(),
  title: z.string(),
  manufacturer: z.string(),
}) satisfies z.ZodType<Suggestion>

const category = z.object({
  slug: z.string(),
  name: z.string(),
  parameters: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      kind: z.enum(['number', 'range', 'option']),
      unit: z.string(),
      options: z.array(z.object({ key: z.string(), label: z.string() })),
    }),
  ),
})

const problem = z.object({ input: z.string(), message: z.string() }) satisfies z.ZodType<FilterProblem>

const oneOrMany = z.union([z.string(), z.array(z.string())])

const search = z
  .object({
    kategorie: z.string().optional().describe('slug aus /kategorien'),
    q: z.string().optional().describe('Suchtext'),
    hersteller: oneOrMany.optional().describe('slug aus /hersteller, auch mehrfach'),
    sortierung: z.string().optional().describe('key eines Kennwerts'),
    seite: z.string().optional().describe('beginnt bei 1, 25 Komponenten pro Seite'),
  })
  .catchall(oneOrMany)

export const router = {
  categories: os
    .route({ method: 'GET', path: '/kategorien', summary: 'Kategorien mit ihren Kennwerten und Einheiten' })
    .output(z.array(category))
    .handler(async () => (await getDictionary()).categories),

  manufacturers: os
    .route({ method: 'GET', path: '/hersteller', summary: 'Hersteller' })
    .output(z.array(z.object({ slug: z.string(), name: z.string() })))
    .handler(async () => (await getDictionary()).manufacturers),

  components: {
    search: os
      .route({
        method: 'GET',
        path: '/komponenten',
        summary: 'Komponenten suchen',
        description:
          'Versteht dieselben Parameter wie die Adresse einer Trefferliste im Browser. Dazu gehört jeder Kennwert der ' +
          'Kategorie unter seinem key, zum Beispiel `kategorie=modulatoren&bandbreite=50 GHz&wellenlaenge=C-Band`.',
      })
      .errors({ BAD_REQUEST: { message: 'Ein Parameter ist nicht lesbar.', data: z.record(z.string(), problem) } })
      .input(search)
      .output(z.object({ total: z.number().int(), page: z.number().int(), items: z.array(listItem) }))
      .handler(async ({ input, errors }) => {
        const { filter, problems } = parseFilter(input, await getDictionary())
        for (const key of findUnused(input, filter)) {
          problems[key] ??= { input: String(input[key]), message: 'Unbekannt. Kennwerte gehören zu einer Kategorie.' }
        }
        if (Object.keys(problems).length > 0) throw errors.BAD_REQUEST({ data: problems })
        const { total, items } = await findHits(filter)
        return { total, page: filter.page, items }
      }),

    get: os
      .route({ method: 'GET', path: '/komponenten/{slug}', summary: 'Eine Komponente mit allen Kennwerten' })
      .errors({ NOT_FOUND: { message: 'Diese Komponente gibt es nicht.' } })
      .input(z.object({ slug: z.string() }))
      .output(detail)
      .handler(async ({ input, errors }) => {
        const component = await findComponent(input.slug)
        if (!component) throw errors.NOT_FOUND()
        return component
      }),

    suggest: os
      .route({ method: 'GET', path: '/vorschlaege', summary: 'Vorschläge während der Eingabe' })
      .input(
        z.object({
          text: z
            .string()
            .trim()
            .min(2)
            .max(120)
            .regex(/^[^\0]*$/),
        }),
      )
      .output(z.array(suggestion))
      .handler(({ input }) => findSuggestions(input.text)),
  },
}
