import type { Parameter, SpecValue } from './model'
import type { Band, Interval } from './units'

type Range = Interval & { band?: Band['name'] }

export type Requirement =
  | { type: 'at_least'; value: number }
  | { type: 'at_most'; value: number }
  // the whole range, e.g. an operating temperature
  | ({ type: 'covers' } & Range)
  // the nominal value lies in it, e.g. a laser line
  | ({ type: 'lies_in' } & Range)
  | { type: 'one_of'; options: string[] }

export function requirementType({ kind, preference }: Pick<Parameter, 'kind' | 'preference'>): Requirement['type'] {
  if (kind === 'option') return 'one_of'
  if (kind === 'range') return 'covers'
  return ({ higher: 'at_least', lower: 'at_most', none: 'lies_in' } as const)[preference]
}

export function inBand({ kind }: Pick<Parameter, 'kind'>, { name, from, to }: Band): Requirement {
  if (kind !== 'range') return { type: 'lies_in', from, to, band: name }
  // amplifiers for the L band end at 1610 nm and not at 1625, so its middle has to do
  const middle = (from + to) / 2
  return { type: 'covers', from: middle, to: middle, band: name }
}

// some datasheets only state typical values
export function limitsOf({ min, typ, max }: Pick<SpecValue, 'min' | 'typ' | 'max'>) {
  return { low: min ?? typ, high: max ?? typ }
}

export function intervalOf(value: SpecValue | undefined): Interval | undefined {
  if (!value) return undefined
  const { low, high } = limitsOf(value)
  return low !== null && high !== null ? { from: low, to: high } : undefined
}
