import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import * as fc from 'fast-check'
import { loadDictionary } from '@/catalog/dictionary'
import { type CatalogFilter, EMPTY_FILTER, parseFilter, readRequirement, toSearchParams } from '@/catalog/filter'
import { type Dictionary, parametersFor, type SpecValue, type SpecValues } from '@/catalog/model'
import { inBand, limitsOf, type Requirement, requirementType } from '@/catalog/requirement'
import { countFacets, type Facets, PAGE_SIZE, searchComponents, suggestComponents } from '@/catalog/search'
import { TELECOM_BANDS } from '@/catalog/units'
import { withActor } from '@/db/actor'
import { createTestDatabase, type TestDatabase } from './harness'

let database: TestDatabase
let dictionary: Dictionary
let parts: Part[]

type Part = { category: string; manufacturer: string; internal: boolean; values: SpecValues }

const search = (filter: CatalogFilter, actor: { id: string } | null = null) =>
  withActor(actor, (tx) => searchComponents(tx, filter, dictionary), { database: database.app })
const count = (filter: CatalogFilter, actor: { id: string } | null = null) =>
  withActor(actor, (tx) => countFacets(tx, filter, dictionary), { database: database.app })

beforeAll(async () => {
  database = await createTestDatabase({ size: 600 })
  dictionary = await withActor(null, loadDictionary, { database: database.app })
  const { rows } = await database.owner.query<Part>(`
    select category.slug as category, maker.slug as manufacturer, c.visibility = 'internal' as internal,
           jsonb_object_agg(p.key, jsonb_build_object('min', v.min, 'typ', v.typ, 'max', v.max, 'option', v.option_key)) as values
    from catalog.component c
    join catalog.category category on category.id = c.category_id
    join catalog.manufacturer maker on maker.id = c.manufacturer_id
    join catalog.revision_value v on v.revision_id = c.published_revision_id
    join catalog.parameter p on p.id = v.parameter_id
    group by c.id, category.slug, maker.slug`)
  parts = rows
})

afterAll(() => database.drop())

function satisfies(value: SpecValue | undefined, requirement: Requirement): boolean {
  if (!value) return false
  if (requirement.type === 'one_of') return value.option !== null && requirement.options.includes(value.option)

  const { low, high } = limitsOf(value)
  if (requirement.type === 'at_least') return low !== null && low >= requirement.value
  if (requirement.type === 'at_most') return high !== null && high <= requirement.value

  if (low === null || high === null) return false
  const { from, to } = requirement
  const nominal = value.typ ?? (low + high) / 2
  const covers = low <= from && high >= to
  return requirement.type === 'covers' ? covers : covers || (nominal >= from && nominal <= to)
}

// naive version of search.ts
function reference(filter: CatalogFilter, signedIn: boolean) {
  const parameters = parametersFor(dictionary, filter.category)
  const candidates = parts.filter(
    (part) => (signedIn || !part.internal) && (!filter.category || part.category === filter.category),
  )
  const byManufacturer = (part: Part) =>
    filter.manufacturers.length === 0 || filter.manufacturers.includes(part.manufacturer)
  const byParameter = (part: Part, except?: string) =>
    parameters.every(({ key }) => {
      const requirement = filter.requirements[key]
      return key === except || !requirement || satisfies(part.values[key], requirement)
    })

  const facets: Facets = { manufacturers: {}, options: {}, extents: {} }
  for (const part of candidates.filter((part) => byParameter(part))) {
    facets.manufacturers[part.manufacturer] = (facets.manufacturers[part.manufacturer] ?? 0) + 1
  }
  for (const parameter of parameters) {
    const { key } = parameter
    const values = candidates
      .filter((part) => byManufacturer(part) && byParameter(part, key))
      .flatMap((part) => part.values[key] ?? [])
    const type = requirementType(parameter)
    if (type === 'one_of') {
      const existing = new Set(candidates.flatMap((part) => part.values[key]?.option ?? []))
      if (existing.size === 0) continue
      facets.options[key] = Object.fromEntries(
        [...existing].map((option) => [option, values.filter((value) => value.option === option).length]),
      )
      continue
    }
    const lows = values.flatMap((value) => limitsOf(value).low ?? [])
    const highs = values.flatMap((value) => limitsOf(value).high ?? [])
    const from = Math.min(...(type === 'at_most' ? highs : lows))
    const to = Math.max(...(type === 'at_least' ? lows : highs))
    if (Number.isFinite(from) && Number.isFinite(to)) facets.extents[key] = { from, to }
  }
  const without: Record<string, number> = {}
  for (const key of Object.keys(filter.requirements)) {
    without[key] = candidates.filter((part) => byManufacturer(part) && byParameter(part, key)).length
  }
  if (filter.manufacturers.length > 0) without.hersteller = candidates.filter((part) => byParameter(part)).length

  const total = candidates.filter((part) => byManufacturer(part) && byParameter(part)).length
  return { total, without, facets }
}

const filters = fc.gen().map((g) => {
  const category = g(fc.constantFrom, null, ...dictionary.categories.map(({ slug }) => slug))
  const pool = parts.filter((part) => !category || part.category === category)
  const requirements: CatalogFilter['requirements'] = {}
  for (const parameter of parametersFor(dictionary, category)) {
    if (!g(fc.boolean)) continue
    const type = requirementType(parameter)
    const example = g(fc.constantFrom, ...pool).values[parameter.key]
    if (!example) continue
    const { low, high } = limitsOf(example)
    if (type === 'one_of' && example.option) {
      const second = g(fc.constantFrom, ...parameter.options.map(({ key }) => key))
      requirements[parameter.key] = { type, options: [...new Set([example.option, second])] }
    }
    if (parameter.unit === 'nm' && g(fc.boolean)) {
      requirements[parameter.key] = inBand(parameter, g(fc.constantFrom, ...TELECOM_BANDS))
      continue
    }
    if (type === 'at_least' && low !== null) requirements[parameter.key] = { type, value: low }
    if (type === 'at_most' && high !== null) requirements[parameter.key] = { type, value: high }
    if (type === 'lies_in' && low !== null && high !== null) requirements[parameter.key] = { type, from: low, to: high }
    if (type === 'covers' && low !== null && high !== null) {
      const middle = (low + high) / 2
      requirements[parameter.key] = {
        type,
        from: g(fc.constantFrom, low, middle),
        to: g(fc.constantFrom, middle, high),
      }
    }
  }
  const manufacturers = g(
    fc.subarray,
    dictionary.manufacturers.map(({ slug }) => slug),
    { maxLength: 4 },
  )
  return { ...EMPTY_FILTER, category, manufacturers, requirements }
})

describe('hits and facets', () => {
  test('match the naive version for random filters', async () => {
    await fc.assert(
      fc.asyncProperty(filters, fc.boolean(), async (filter, signedIn) => {
        const actor = signedIn ? { id: 'mira' } : null
        const expected = reference(filter, signedIn)
        const [found, counted] = await Promise.all([search(filter, actor), count(filter, actor)])
        expect(found.total).toBe(expected.total)
        expect(found.without).toEqual(expected.without)
        expect(found.items).toHaveLength(Math.min(PAGE_SIZE, expected.total))
        expect(counted).toEqual(expected.facets)
      }),
      { numRuns: 200 },
    )
  }, 60_000)

  test('filter to URL and back', () => {
    fc.assert(
      fc.property(filters, (filter) => {
        const query: Record<string, string[]> = {}
        for (const [key, value] of toSearchParams(filter)) query[key] = [...(query[key] ?? []), value]
        const parsed = parseFilter(query, dictionary)
        expect(parsed.problems).toEqual({})
        expect(toSearchParams(parsed.filter).toString()).toBe(toSearchParams(filter).toString())
      }),
    )
  })
})

describe('bands', () => {
  const titles = async (category: string, key: string, name: string, text = '') => {
    const parameter = dictionary.categories
      .find(({ slug }) => slug === category)
      ?.parameters.find((parameter) => parameter.key === key)
    const requirement = parameter && readRequirement(parameter, name)
    const { items } = await search({
      ...EMPTY_FILTER,
      text,
      category,
      requirements: { [key]: requirement as Requirement },
    })
    return items.map(({ title }) => title)
  }

  test.each(['O', 'S', 'C', 'L'])('amplifiers for the %s band', async (band) => {
    const found = await titles('verstaerker', 'wellenlaenge', `${band}-Band`)
    expect(found).not.toBeEmpty()
    for (const title of found) expect(title).toContain(`${band}-Band`)
  })

  test('lasers at 1530 nm belong to the C band only', async () => {
    expect(await titles('laserdioden', 'emissionswellenlaenge', 'C', '1530 nm')).not.toBeEmpty()
    expect(await titles('laserdioden', 'emissionswellenlaenge', 'S', '1530 nm')).toBeEmpty()
  })
})

describe('sorting', () => {
  test('best value first, missing values last', async () => {
    const losses = (await search({ ...EMPTY_FILTER, category: 'modulatoren', sort: 'einfuegedaempfung' })).items.map(
      ({ values }) => limitsOf(values.einfuegedaempfung ?? { min: null, typ: null, max: null }).high,
    )
    expect(losses).toEqual(losses.toSorted((a, b) => (a ?? Number.POSITIVE_INFINITY) - (b ?? Number.POSITIVE_INFINITY)))

    const everything = await Promise.all(
      [1, 2, 3, 4, 5, 6].map((page) => search({ ...EMPTY_FILTER, category: 'laserdioden', sort: 'seitenmoden', page })),
    )
    const stated = everything.flatMap(({ items }) => items).map(({ values }) => values.seitenmoden !== undefined)
    expect(stated.indexOf(false)).toBeGreaterThan(0)
    expect(stated.lastIndexOf(true)).toBeLessThan(stated.indexOf(false))
  })

  test('highest limit first where more is better', async () => {
    const { items } = await search({ ...EMPTY_FILTER, category: 'photodetektoren', sort: 'bandbreite' })
    const limits = items.map(({ values }) => values.bandbreite?.min ?? values.bandbreite?.typ ?? 0)
    expect(limits).toEqual(limits.toSorted((a, b) => b - a))
    expect(new Set(limits).size).toBeGreaterThan(1)
  })

  test('7 GHz before 70 GHz', async () => {
    const { items } = await search({ ...EMPTY_FILTER, category: 'photodetektoren' })
    const titles = items.map(({ title }) => title)
    expect(titles).toEqual(titles.toSorted(new Intl.Collator('de', { numeric: true }).compare))
    expect(titles).not.toEqual(titles.toSorted())
  })
})

describe('text search', () => {
  const titles = async (text: string) => (await search({ ...EMPTY_FILTER, text })).items.map(({ title }) => title)

  test('finds inflections and prefixes', async () => {
    expect(await titles('Photodioden')).not.toBeEmpty()
    expect(await titles('photod')).toEqual(await titles('Photod'))
    for (const title of await titles('modulatoren indiumphosphid')) expect(title).toMatch(/modulator.*Indiumphosphid/i)
  })

  test('finds elbphoton for elbfoton', async () => {
    expect((await search({ ...EMPTY_FILTER, text: 'elbfoton' })).total).toBe(
      (await search({ ...EMPTY_FILTER, text: 'elbphoton' })).total,
    )
  })

  test('no fuzzy matches for known words', async () => {
    for (const title of await titles('Halbleiterverstärker')) expect(title).toStartWith('Halbleiterverstärker')
  })

  test('numbers have to match exactly', async () => {
    for (const text of ['photodiode 70GHz', 'photodiode 5 GHz', 'photodiode 2,5 GHz', 'photodiode 2.5 GHz']) {
      const number = /[\d.,]+/.exec(text)?.[0].replace('.', ',')
      const found = await titles(text)
      expect(found).not.toBeEmpty()
      for (const title of found) expect(title).toMatch(new RegExp(`(^| )${number} GHz`))
    }
  })

  test('finds categories, materials and packages', async () => {
    const total = async (text: string) => (await search({ ...EMPTY_FILTER, text })).total
    const count = (test: (part: Part) => boolean) => parts.filter((part) => !part.internal && test(part)).length
    expect(await total('Butterfly')).toBe(count(({ values }) => values.bauform?.option === 'butterfly'))
    expect(await total('LNOI')).toBe(count(({ values }) => values.plattform?.option === 'lnoi'))
    expect(await total('Optische Verstärker')).toBe(count(({ category }) => category === 'verstaerker'))
  })

  test('finds part numbers in any spelling', async () => {
    const { rows } = await database.owner.query(
      `select part_number, slug from catalog.component where visibility = 'public' order by id limit 1`,
    )
    const variants = [rows[0].part_number, rows[0].part_number.toLowerCase(), rows[0].part_number.replaceAll('-', '')]
    for (const variant of variants) {
      const [first] = await withActor(null, (tx) => suggestComponents(tx, variant), { database: database.app })
      expect(first?.slug).toBe(rows[0].slug)
    }
  })

  test.each(["o'neil", "'; drop table catalog.component; --", ':* & |', '\\', '%_%'])(
    'does not fail on %p',
    async (text) => {
      await search({ ...EMPTY_FILTER, text })
    },
  )
})
