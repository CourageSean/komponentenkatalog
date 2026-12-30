import type { Parameter, Preference, SpecValue, SpecValues } from './model'

export type ComparisonRow = {
  parameter: Parameter
  cells: (SpecValue | null)[]
  differs: boolean
  best: number[]
  conditionsDiffer: boolean
}

export function compare(parameters: Parameter[], parts: SpecValues[]): ComparisonRow[] {
  return parameters.flatMap((parameter) => {
    const cells = parts.map((values) => values[parameter.key] ?? null)
    const stated = cells.filter((cell) => cell !== null)
    if (stated.length === 0) return []

    const conditionsDiffer = stated.some(({ condition }) => condition !== stated[0]?.condition)
    return [
      {
        parameter,
        cells,
        differs: cells.some((cell) => !sameValue(cell, cells[0] ?? null)),
        best: conditionsDiffer ? [] : findBest(cells, parameter.preference),
        conditionsDiffer,
      },
    ]
  })
}

export function mergeParameters(lists: Parameter[][]): Parameter[] {
  return [...new Map(lists.flat().map((parameter) => [parameter.id, parameter])).values()]
}

// typical values are not guaranteed, so they can't win
function findBest(cells: (SpecValue | null)[], preference: Preference): number[] {
  if (preference === 'none') return []
  const limits = cells.map((cell) => (preference === 'higher' ? cell?.min : cell?.max) ?? null)
  const known = limits.filter((limit) => limit !== null)
  if (known.length < 2) return []

  const top = preference === 'higher' ? Math.max(...known) : Math.min(...known)
  const best = limits.flatMap((limit, index) => (limit === top ? [index] : []))
  return best.length === known.length ? [] : best
}

export function sameValue(a: SpecValue | null, b: SpecValue | null): boolean {
  if (a === null || b === null) return a === b
  return (
    a.min === b.min &&
    a.typ === b.typ &&
    a.max === b.max &&
    a.option === b.option &&
    (a.condition ?? '') === (b.condition ?? '')
  )
}

export type Change = { parameter: Parameter; before: SpecValue | null; after: SpecValue | null }

export function changes(parameters: Parameter[], before: SpecValues, after: SpecValues): Change[] {
  return parameters
    .map((parameter) => ({ parameter, before: before[parameter.key] ?? null, after: after[parameter.key] ?? null }))
    .filter(({ before, after }) => !sameValue(before, after))
}
