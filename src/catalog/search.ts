import { type SQL, sql } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import type { Transaction } from '../db/client'
import type { CatalogFilter } from './filter'
import { type Dictionary, type Parameter, parametersFor, type SpecValues } from './model'
import { type Requirement, requirementType } from './requirement'

export const PAGE_SIZE = 25

export type ListItem = {
  slug: string
  partNumber: string
  title: string
  manufacturer: string
  category: string
  internal: boolean
  values: SpecValues
}

export type SearchResult = {
  total: number
  items: ListItem[]
  // hits if this one requirement were dropped
  without: Record<string, number>
}

export type Facets = {
  manufacturers: Record<string, number>
  options: Record<string, Record<string, number>>
  extents: Record<string, { from: number; to: number }>
}

// Counts the requirements a part misses, 0 means hit. A part that only misses the bandwidth still
// counts next to the bandwidth filter, so one query is enough for the numbers next to all filters.
function matches(filter: CatalogFilter, dictionary: Dictionary) {
  const parameters = parametersFor(dictionary, filter.category)
  const category = dictionary.categories.find(({ slug }) => slug === filter.category)
  const manufacturers = dictionary.manufacturers
    .filter(({ slug }) => filter.manufacturers.includes(slug))
    .map(({ id }) => id)

  const requirements = parameters.flatMap((parameter) => {
    const requirement = filter.requirements[parameter.key]
    if (!requirement) return []
    return [{ id: parameter.id, key: parameter.key, requirement, met: sql.identifier(`met_${parameter.key}`) }]
  })

  const conditions = [sql`c.published_revision_id is not null`]
  if (category) conditions.push(sql`c.category_id = ${category.id}`)
  if (filter.text) conditions.push(textMatches(filter.text))

  const checks = requirements.map(
    ({ id, requirement, met }) => sql`bool_or(v.parameter_id = ${id} and ${isMet(requirement)}) as ${met}`,
  )
  const missed = [sql`(not met_manufacturer)::int`, ...requirements.map(({ met }) => sql`(${met} is not true)::int`)]

  const cte = sql`
    with candidate as materialized (
      select c.id, c.slug, c.part_number, c.category_id, c.manufacturer_id, c.visibility,
             c.published_revision_id as revision_id,
             ${filter.text ? textRank(filter.text) : sql`0`} as rank,
             ${manufacturers.length > 0 ? sql`c.manufacturer_id in ${manufacturers}` : sql`true`} as met_manufacturer
      from catalog.component c
      where ${sql.join(conditions, sql` and `)}
    ),
    ${
      requirements.length > 0
        ? sql`checked as (
            select v.revision_id, ${sql.join(checks, sql`, `)}
            from catalog.revision_value v
            where v.parameter_id in ${requirements.map(({ id }) => id)}
            group by v.revision_id
          ),`
        : sql``
    }
    matched as materialized (
      select *, ${sql.join(missed, sql` + `)} as misses
      from candidate ${requirements.length > 0 ? sql`left join checked using (revision_id)` : sql``}
    )`

  return { cte, parameters, requirements }
}

function isMet(requirement: Requirement): SQL {
  switch (requirement.type) {
    case 'at_least':
      return sql`v.low >= ${requirement.value}`
    case 'at_most':
      return sql`v.high <= ${requirement.value}`
    case 'covers':
      return sql`v.low <= ${requirement.from} and v.high >= ${requirement.to}`
    case 'lies_in':
      return sql`(
        coalesce(v.typ, (v.low + v.high) / 2) between ${requirement.from} and ${requirement.to}
        or (v.low <= ${requirement.from} and v.high >= ${requirement.to})
      )`
    case 'one_of':
      return sql`v.option_key in ${requirement.options}`
  }
}

// like component.part_number_key
const partNumberKey = (text: string) =>
  text
    .toUpperCase()
    .replaceAll(',', '.')
    .replace(/(?<!\d)\.|\.(?!\d)|[^A-Z0-9.]/g, '')

function words(text: string): string[] {
  return text
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(\d)(nm|µm|um|[kmgt]hz|mw|dbm?)\b/gi, '$1 $2')
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean)
    .slice(0, 8)
}

function textMatches(text: string): SQL {
  const conditions = words(text).map((word) => {
    // typos only in words, 70 GHz is not 7 GHz
    if (!/^\p{L}{4,}$/u.test(word)) return wordMatches(word, sql`c`)

    // and only in unknown words, "Halbleiterverstärker" should not find "Faserverstärker"
    return sql`(
      ${wordMatches(word, sql`c`)}
      or (not (select exists (select from catalog.component known where ${wordMatches(word, sql`known`)}))
          and ${word}::text <% c.search_text)
    )`
  })
  return conditions.length > 0 ? sql.join(conditions, sql` and `) : sql`true`
}

function wordMatches(word: string, component: SQL): SQL {
  const lexemes = sql`plainto_tsquery('german', ${word})`
  // numnode = 0: stop words
  const alternatives = [sql`numnode(${lexemes}) = 0`, sql`${component}.search @@ ${lexemes}`]
  if (/\p{L}/u.test(word)) {
    alternatives.push(sql`${component}.search @@ to_tsquery('simple', ${`'${word.replaceAll("'", '')}':*`})`)
  }
  const key = partNumberKey(word)
  if (key.length >= 3) alternatives.push(sql`${component}.part_number_key like ${`%${key}%`}`)
  return sql`(${sql.join(alternatives, sql` or `)})`
}

function textRank(text: string): SQL {
  const key = partNumberKey(text)
  return sql`(
    (c.part_number_key = ${key})::int * 10
    + ts_rank(c.search, websearch_to_tsquery('german', ${text})) * 4
    + word_similarity(${text}, c.search_text)
  )`
}

export async function searchComponents(
  tx: Transaction,
  filter: CatalogFilter,
  dictionary: Dictionary,
): Promise<SearchResult> {
  const { cte, parameters, requirements } = matches(filter, dictionary)
  const sortBy = parameters.find(({ key }) => key === filter.sort)
  const without = requirements.map(
    ({ key, met }) => sql`${key}::text, count(*) filter (where misses = (${met} is not true)::int)`,
  )
  if (filter.manufacturers.length > 0) {
    without.push(sql`'hersteller', count(*) filter (where misses = (not met_manufacturer)::int)`)
  }

  const { rows } = await tx.execute<SearchResult>(sql`
    ${cte},
    page as (
      select m.*, r.title, row_number() over (order by ${ordering(sortBy, filter)}) as position
      from matched m
      join catalog.revision r on r.id = m.revision_id
      ${sortBy ? sql`left join catalog.revision_value s on s.revision_id = m.revision_id and s.parameter_id = ${sortBy.id}` : sql``}
      where m.misses = 0
      order by position
      limit ${PAGE_SIZE} offset ${(filter.page - 1) * PAGE_SIZE}
    )
    select
      (count(*) filter (where misses = 0))::int as total,
      jsonb_build_object(${sql.join(without, sql`, `)}) as without,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'slug', page.slug,
          'partNumber', page.part_number,
          'title', page.title,
          'manufacturer', maker.name,
          'category', category.slug,
          'internal', page.visibility = 'internal',
          'values', ${specValues(sql`page.revision_id`)}
        ) order by page.position)
        from page
        join catalog.manufacturer maker on maker.id = page.manufacturer_id
        join catalog.category category on category.id = page.category_id
      ), '[]') as items
    from matched
  `)
  return rows[0] as SearchResult
}

// long aliases because the outer query uses p and v itself
export function specValues(revisionId: SQL | AnyPgColumn): SQL<SpecValues> {
  return sql<SpecValues>`(
    select coalesce(jsonb_object_agg(spec_parameter.key, jsonb_build_object(
      'min', spec.min, 'typ', spec.typ, 'max', spec.max, 'option', spec.option_key, 'condition', spec.condition
    )), '{}')
    from catalog.revision_value spec
    join catalog.parameter spec_parameter on spec_parameter.id = spec.parameter_id
    where spec.revision_id = ${revisionId}
  )`
}

function ordering(sortBy: Parameter | undefined, { text, category }: CatalogFilter): SQL {
  const byName = sql`r.title collate catalog.natural_order, m.part_number collate catalog.natural_order`
  if (sortBy) {
    const best = { higher: sql`s.low desc`, lower: sql`s.high asc`, none: sql`s.low asc` }[sortBy.preference]
    return sql`${best} nulls last, ${byName}`
  }
  if (text) return sql`m.rank desc, ${byName}`
  return category ? byName : sql`r.decided_at desc, ${byName}`
}

export async function countFacets(tx: Transaction, filter: CatalogFilter, dictionary: Dictionary): Promise<Facets> {
  const { cte, parameters, requirements } = matches(filter, dictionary)
  const ownMiss =
    requirements.length > 0
      ? sql`case v.parameter_id ${sql.join(
          requirements.map(({ id, met }) => sql`when ${id} then (m.${met} is not true)::int`),
          sql` `,
        )} else 0 end`
      : sql`0`
  const counted = sql`filter (where m.misses = ${ownMiss})`

  type Row = {
    manufacturer_id: number | null
    parameter_id: number | null
    option_key: string | null
    parts: number
    least_low: number | null
    most_low: number | null
    least_high: number | null
    most_high: number | null
  }
  const { rows } = await tx.execute<Row>(sql`
    ${cte}
    select m.manufacturer_id, null::smallint as parameter_id, null::text as option_key, count(*)::int as parts,
           null::float8 as least_low, null::float8 as most_low, null::float8 as least_high, null::float8 as most_high
    from matched m
    where m.misses = (not m.met_manufacturer)::int
    group by m.manufacturer_id
    union all
    select null, v.parameter_id, v.option_key, (count(*) ${counted})::int,
           min(v.low) ${counted}, max(v.low) ${counted}, min(v.high) ${counted}, max(v.high) ${counted}
    from matched m
    join catalog.revision_value v on v.revision_id = m.revision_id
    where v.parameter_id in ${parameters.map(({ id }) => id)}
    group by v.parameter_id, v.option_key
  `)

  const facets: Facets = { manufacturers: {}, options: {}, extents: {} }
  for (const row of rows) {
    if (row.manufacturer_id !== null) {
      const maker = dictionary.manufacturers.find(({ id }) => id === row.manufacturer_id)
      if (maker) facets.manufacturers[maker.slug] = row.parts
      continue
    }
    const parameter = parameters.find(({ id }) => id === row.parameter_id)
    if (!parameter) continue
    if (row.option_key !== null) {
      facets.options[parameter.key] = { ...facets.options[parameter.key], [row.option_key]: row.parts }
      continue
    }
    const type = requirementType(parameter)
    const from = type === 'at_most' ? row.least_high : row.least_low
    const to = type === 'at_least' ? row.most_low : row.most_high
    if (from !== null && to !== null) facets.extents[parameter.key] = { from, to }
  }
  return facets
}

export async function countByCategory(tx: Transaction, text: string): Promise<Record<string, number>> {
  const { rows } = await tx.execute<{ slug: string; parts: number }>(sql`
    select category.slug, count(*)::int as parts
    from catalog.component c
    join catalog.category category on category.id = c.category_id
    where c.published_revision_id is not null ${text ? sql`and ${textMatches(text)}` : sql``}
    group by category.slug
  `)
  return Object.fromEntries(rows.map(({ slug, parts }) => [slug, parts]))
}

export type Suggestion = { slug: string; partNumber: string; title: string; manufacturer: string }

export async function suggestComponents(tx: Transaction, text: string, limit = 8): Promise<Suggestion[]> {
  const { rows } = await tx.execute<Suggestion>(sql`
    select c.slug, c.part_number as "partNumber", r.title, maker.name as manufacturer
    from catalog.component c
    join catalog.revision r on r.id = c.published_revision_id
    join catalog.manufacturer maker on maker.id = c.manufacturer_id
    where ${textMatches(text)}
    order by ${textRank(text)} desc, c.part_number collate catalog.natural_order
    limit ${limit}
  `)
  return rows
}
