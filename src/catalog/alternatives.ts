import { type CatalogFilter, EMPTY_FILTER } from './filter'
import type { Category, SpecValues } from './model'
import { limitsOf, requirementType } from './requirement'

export function atLeastAsGoodAs(values: SpecValues, { slug, parameters }: Category): CatalogFilter {
  const requirements: CatalogFilter['requirements'] = {}
  for (const parameter of parameters) {
    const value = values[parameter.key]
    if (!value) continue
    const { low, high } = limitsOf(value)
    const type = requirementType(parameter)
    if (type === 'one_of' && value.option) requirements[parameter.key] = { type, options: [value.option] }
    if (type === 'at_least' && low !== null) requirements[parameter.key] = { type, value: low }
    if (type === 'at_most' && high !== null) requirements[parameter.key] = { type, value: high }
    if ((type === 'covers' || type === 'lies_in') && low !== null && high !== null) {
      requirements[parameter.key] = { type, from: low, to: high }
    }
  }
  return { ...EMPTY_FILTER, category: slug, requirements }
}
