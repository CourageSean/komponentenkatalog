export type ParameterKind = 'number' | 'range' | 'option'
export type Preference = 'higher' | 'lower' | 'none'

export type Parameter = {
  id: number
  key: string
  label: string
  kind: ParameterKind
  unit: string
  preference: Preference
  options: { key: string; label: string }[]
}

export type CategoryParameter = Parameter & { required: boolean; highlighted: boolean }

export type Category = {
  id: number
  slug: string
  name: string
  singular: string
  parameters: CategoryParameter[]
}

export type Manufacturer = { id: number; slug: string; name: string }

export type Dictionary = { categories: Category[]; manufacturers: Manufacturer[] }

export type SpecValue = {
  min: number | null
  typ: number | null
  max: number | null
  option: string | null
  condition: string | null
}

export type SpecValues = Record<string, SpecValue>

export type Role = 'reader' | 'editor' | 'reviewer'
export type Actor = { id: string; name: string; role: Role }

export type RevisionStatus = 'draft' | 'in_review' | 'published' | 'superseded'

export const isSlug = (text: string) => /^[a-z0-9-]{1,120}$/.test(text)

export function commonParameters({ categories }: Dictionary): Parameter[] {
  const [first, ...rest] = categories
  if (!first) return []
  return first.parameters.filter(({ id }) =>
    rest.every((category) => category.parameters.some((other) => other.id === id)),
  )
}

export function parametersFor(dictionary: Dictionary, category: string | null): Parameter[] {
  if (!category) return commonParameters(dictionary)
  return dictionary.categories.find(({ slug }) => slug === category)?.parameters ?? []
}

export function spectralParameter<P extends Parameter>(parameters: P[]): P | undefined {
  return parameters.find(({ unit }) => unit === 'nm')
}

export function isStaff(actor: Actor | null): boolean {
  return actor?.role === 'editor' || actor?.role === 'reviewer'
}
