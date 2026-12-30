import type { Parameter, SpecValue } from './model'
import type { Requirement } from './requirement'
import { formatInterval, formatNumber, formatQuantity } from './units'

// "min. 60, typ. 67 GHz", "1550,12 ± 1,5 nm", "Chip auf Träger"
export function describeValue(parameter: Parameter, value: SpecValue, unit = parameter.unit): string {
  const { min, typ, max, option } = value
  if (parameter.kind === 'option') return parameter.options.find(({ key }) => key === option)?.label ?? ''

  const isRange = parameter.kind === 'range'
  if (isRange || parameter.preference === 'none') {
    if (typ !== null && min === null && max === null) return formatQuantity(typ, unit)
    if (min !== null && max !== null) {
      const tolerance = formatNumber(max - (typ ?? min))
      const isSymmetric = typ !== null && tolerance === formatNumber(typ - min)
      return isSymmetric
        ? `${formatNumber(typ)} ± ${formatQuantity(Number(tolerance.replace(',', '.')), unit)}`
        : formatInterval({ from: min, to: max }, unit)
    }
  }

  const stated = Object.entries({ 'min.': min, 'typ.': typ, 'max.': max })
    .flatMap(([label, limit]) => (limit === null ? [] : [`${label} ${formatNumber(limit)}`]))
    .join(', ')
  return unit ? `${stated}\u00a0${unit}` : stated
}

export const RELATIONS: Record<Requirement['type'], string> = {
  at_least: 'mindestens',
  at_most: 'höchstens',
  covers: 'deckt ab',
  lies_in: 'liegt bei',
  one_of: '',
}

export function describeRequirement(parameter: Parameter, requirement: Requirement): string {
  const { label, options, unit } = parameter
  if (requirement.type === 'one_of') {
    const chosen = options.filter(({ key }) => requirement.options.includes(key))
    return `${label}: ${chosen.map((option) => option.label).join(' oder ')}`
  }
  if ('value' in requirement) {
    return `${label}: ${RELATIONS[requirement.type]} ${formatQuantity(requirement.value, unit)}`
  }
  return `${label}: ${requirement.band ? `${requirement.band}-Band` : formatInterval(requirement, unit)}`
}
