import { type Dictionary, isSlug, type Parameter, parametersFor } from './model'
import { inBand, type Requirement, requirementType } from './requirement'
import { describeParseError, findBand, formatInterval, formatNumber, parseInterval, parseQuantity } from './units'

export type CatalogFilter = {
  text: string
  category: string | null
  manufacturers: string[]
  requirements: Record<string, Requirement>
  sort: string | null
  page: number
}

export type FilterProblem = { input: string; message: string }

export type ParsedFilter = {
  filter: CatalogFilter
  problems: Record<string, FilterProblem>
}

export type Query = Record<string, string | string[] | undefined>

export const EMPTY_FILTER: CatalogFilter = {
  text: '',
  category: null,
  manufacturers: [],
  requirements: {},
  sort: null,
  page: 1,
}

export const MAX_COMPARED = 4

// PostgreSQL has no \0 in texts
const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.replaceAll('\0', '').trim().slice(0, 120) ?? ''
const many = (value: string | string[] | undefined) => [...new Set([value ?? []].flat().filter(Boolean))].toSorted()

export function parseFilter(query: Query, dictionary: Dictionary): ParsedFilter {
  const category = dictionary.categories.find(({ slug }) => slug === one(query.kategorie))?.slug ?? null
  const parameters = parametersFor(dictionary, category)
  const known = new Set(dictionary.manufacturers.map(({ slug }) => slug))

  const requirements: CatalogFilter['requirements'] = {}
  const problems: ParsedFilter['problems'] = {}

  for (const parameter of parameters) {
    const result = readRequirement(parameter, query[parameter.key])
    if (result && 'message' in result) problems[parameter.key] = result
    else if (result) requirements[parameter.key] = result
  }

  const text = one(query.q)
  const sort = one(query.sortierung)
  const page = Number(one(query.seite))

  return {
    problems,
    filter: {
      text: /[\p{L}\p{N}]/u.test(text) ? text : '',
      category,
      manufacturers: many(query.hersteller).filter((slug) => known.has(slug)),
      requirements,
      sort: isSortable(parameters, sort) ? sort : null,
      page: Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1,
    },
  }
}

export function readRequirement(
  parameter: Parameter,
  raw: string | string[] | undefined,
): Requirement | FilterProblem | null {
  const type = requirementType(parameter)
  if (type === 'one_of') {
    const options = many(raw).filter((key) => parameter.options.some((option) => option.key === key))
    return options.length > 0 ? { type, options } : null
  }

  const input = one(raw)
  if (!input) return null

  if (type === 'covers' || type === 'lies_in') {
    const band = parameter.unit === 'nm' && findBand(input)
    if (band) return inBand(parameter, band)
    const interval = parseInterval(input, parameter.unit)
    return interval.ok ? { type, ...interval.value } : { input, message: describeParseError(interval, parameter.unit) }
  }
  const quantity = parseQuantity(input, parameter.unit)
  return quantity.ok
    ? { type, value: quantity.value }
    : { input, message: describeParseError(quantity, parameter.unit) }
}

export function isSortable(parameters: Parameter[], key: string): boolean {
  return parameters.some((parameter) => parameter.key === key && parameter.kind === 'number')
}

export function toSearchParams(filter: CatalogFilter, compared: string[] = []): URLSearchParams {
  const params = new URLSearchParams()
  if (filter.category) params.set('kategorie', filter.category)
  if (filter.text) params.set('q', filter.text)
  for (const slug of filter.manufacturers.toSorted()) params.append('hersteller', slug)
  for (const key of Object.keys(filter.requirements).toSorted()) {
    const requirement = filter.requirements[key] as Requirement
    if (requirement.type === 'one_of') for (const option of requirement.options.toSorted()) params.append(key, option)
    else params.set(key, typedValue(requirement))
  }
  if (filter.sort) params.set('sortierung', filter.sort)
  if (filter.page > 1) params.set('seite', String(filter.page))
  for (const slug of compared) params.append('teil', slug)
  return params
}

// misspelled names and values, or a requirement that belongs to another category
export function findUnused(query: Query, filter: CatalogFilter): string[] {
  const used = toSearchParams(filter, readCompared(query))
  if (one(query.seite) === '1') used.set('seite', '1')
  return Object.keys(query).filter((key) => many(query[key]).length > used.getAll(key).length)
}

export function typedValue(requirement: Exclude<Requirement, { type: 'one_of' }>): string {
  if (!('from' in requirement)) return formatNumber(requirement.value)
  return requirement.band ? `${requirement.band}-Band` : formatInterval(requirement, '')
}

export function inCategory(filter: CatalogFilter, category: string | null, dictionary: Dictionary): CatalogFilter {
  const parameters = parametersFor(dictionary, category)
  const known = parameters.map(({ key }) => key)
  return {
    ...filter,
    category,
    requirements: Object.fromEntries(Object.entries(filter.requirements).filter(([key]) => known.includes(key))),
    sort: filter.sort && isSortable(parameters, filter.sort) ? filter.sort : null,
    page: 1,
  }
}

export function readCompared(query: Query): string[] {
  const slugs = [query.teil ?? []].flat().filter(isSlug)
  return [...new Set(slugs)].slice(0, MAX_COMPARED)
}
