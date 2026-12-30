import type { Parameter, SpecValue } from './model'

export type SpecColumn = keyof SpecValue

export const fieldName = (parameter: Pick<Parameter, 'key'>, column: SpecColumn) => `${parameter.key}.${column}`

const LIMITS = ['min', 'typ', 'max'] as const

export const columnsOf = ({ kind }: Pick<Parameter, 'kind'>): readonly (typeof LIMITS)[number][] =>
  kind === 'option' ? [] : kind === 'range' ? ['min', 'max'] : LIMITS
