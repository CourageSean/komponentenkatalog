const LINEAR_UNITS = {
  nm: { dimension: 'length', scale: 1e-9 },
  µm: { dimension: 'length', scale: 1e-6 },
  mm: { dimension: 'length', scale: 1e-3 },
  Hz: { dimension: 'frequency', scale: 1 },
  kHz: { dimension: 'frequency', scale: 1e3 },
  MHz: { dimension: 'frequency', scale: 1e6 },
  GHz: { dimension: 'frequency', scale: 1e9 },
  THz: { dimension: 'frequency', scale: 1e12 },
  µW: { dimension: 'power', scale: 1e-6 },
  mW: { dimension: 'power', scale: 1e-3 },
  W: { dimension: 'power', scale: 1 },
  pA: { dimension: 'current', scale: 1e-12 },
  nA: { dimension: 'current', scale: 1e-9 },
  µA: { dimension: 'current', scale: 1e-6 },
  mA: { dimension: 'current', scale: 1e-3 },
  A: { dimension: 'current', scale: 1 },
  mV: { dimension: 'voltage', scale: 1e-3 },
  V: { dimension: 'voltage', scale: 1 },
  'mA/W': { dimension: 'responsivity', scale: 1e-3 },
  'A/W': { dimension: 'responsivity', scale: 1 },
  dB: { dimension: 'ratio', scale: 1 },
  '°C': { dimension: 'temperature', scale: 1 },
  '': { dimension: 'count', scale: 1 },
} as const

const UNIT_NAMES = [...Object.keys(LINEAR_UNITS).filter(Boolean), 'dBm', 'K'] as const

const SPEED_OF_LIGHT = 299_792_458

// ITU-T, in nm
export const TELECOM_BANDS = [
  { name: 'O', from: 1260, to: 1360 },
  { name: 'E', from: 1360, to: 1460 },
  { name: 'S', from: 1460, to: 1530 },
  { name: 'C', from: 1530, to: 1565 },
  { name: 'L', from: 1565, to: 1625 },
  { name: 'U', from: 1625, to: 1675 },
] as const

export type ParseError =
  | { ok: false; reason: 'not_a_number' | 'unknown_unit' | 'wrong_unit' }
  // "1.550" is 1550 in German and 1.55 in English
  | { ok: false; reason: 'ambiguous'; readings: [string, string] }

export type Parsed<T> = { ok: true; value: T } | ParseError
export type Interval = { from: number; to: number }
export type Band = (typeof TELECOM_BANDS)[number]

export function findBand(text: string): Band | undefined {
  const name = /^([oesclu])(?:[\s-]?band)?$/i.exec(text.trim())?.[1]?.toUpperCase()
  return TELECOM_BANDS.find((band) => band.name === name)
}

type LinearUnit = keyof typeof LINEAR_UNITS

function isLinear(unit: string): unit is LinearUnit {
  return Object.hasOwn(LINEAR_UNITS, unit)
}

export function convert(value: number, from: string, to: string): number | null {
  if (from === to) return value
  if (from === 'dBm') return convert(10 ** (value / 10), 'mW', to)
  if (to === 'dBm') {
    const milliwatts = convert(value, from, 'mW')
    return milliwatts === null || milliwatts <= 0 ? null : 10 * Math.log10(milliwatts)
  }
  if (from === 'K') return convert(value - 273.15, '°C', to)
  if (!isLinear(from) || !isLinear(to)) return null

  const source = LINEAR_UNITS[from]
  const target = LINEAR_UNITS[to]
  if (source.dimension === target.dimension) return clean((value * source.scale) / target.scale)

  // optical frequency to vacuum wavelength
  if (source.dimension === 'frequency' && target.dimension === 'length' && value > 0) {
    return clean(SPEED_OF_LIGHT / (value * source.scale) / target.scale)
  }
  return null
}

function clean(value: number): number {
  return Number(value.toPrecision(12))
}

const NUMBER = String.raw`[-−+]?\s?\d[\d.,\s\u00a0\u202f]*`
const UNIT = UNIT_NAMES.toSorted((a, b) => b.length - a.length)
  .map((unit) => unit.replace('/', String.raw`\/`))
  .join('|')
const QUANTITY = new RegExp(`^(${NUMBER})(.*)$`, 'u')
const RANGE = new RegExp(`^(${NUMBER}?)\\s*(${UNIT})?\\s*(?:bis|–|—|-|\\.{2,3}|…)\\s*(${NUMBER})(.*)$`, 'u')

export function parseNumber(text: string): Parsed<number> {
  const compact = text
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace('−', '-')
    .replace(/^\+/, '')
  if (!/^-?\d+(?:[.,]\d+)*$/.test(compact)) return { ok: false, reason: 'not_a_number' }

  const separators = compact.match(/[.,]/g) ?? []
  const kinds = new Set(separators)

  if (separators.length === 1 && separators[0] === '.') {
    const thousands = /^(-?[1-9]\d{0,2})\.(\d{3})$/.exec(compact)
    if (thousands) {
      const [, head, tail] = thousands
      return {
        ok: false,
        reason: 'ambiguous',
        readings: [`${head}${tail}`, `${head},${tail?.replace(/0+$/, '') || '0'}`],
      }
    }
  }

  let normalised = compact
  if (kinds.size === 2) {
    // "1.550,5" and "1,550.5"
    const decimal = separators.at(-1) as string
    const grouping = decimal === ',' ? '.' : ','
    normalised = compact.replaceAll(grouping, '').replace(decimal, '.')
  } else if (separators.length > 1) {
    normalised = compact.replace(/[.,]/g, '')
  } else {
    normalised = compact.replace(',', '.')
  }

  const value = Number(normalised)
  return Number.isFinite(value) ? { ok: true, value } : { ok: false, reason: 'not_a_number' }
}

function normaliseUnit(text: string): string {
  const unit = text
    .trim()
    .replace(/\u03bc/g, 'µ')
    .replace(/^u(?=[mWA]$)/, 'µ')
    .replace(/^°?c$/i, '°C')
  // "ghz" is clear, but "MW" is not "mW" and "mHz" not "MHz"
  const ignoresCase = (name: string) =>
    name.toLowerCase() === unit.toLowerCase() && (name[0] === unit[0] || unit === unit.toLowerCase())
  return UNIT_NAMES.find((name) => name === unit) ?? UNIT_NAMES.find(ignoresCase) ?? unit
}

export function parseQuantity(text: string, storedUnit: string): Parsed<number> {
  const match = QUANTITY.exec(text.trim())
  if (!match) return { ok: false, reason: 'not_a_number' }

  const number = parseNumber(match[1] ?? '')
  if (!number.ok) return number

  const unit = normaliseUnit(match[2] ?? '')
  if (unit === '' || unit === storedUnit) return number
  if (!UNIT_NAMES.some((name) => name === unit)) return { ok: false, reason: 'unknown_unit' }

  const value = convert(number.value, unit, storedUnit)
  if (value === null) return { ok: false, reason: 'wrong_unit' }
  // 193.4 THz = 1550.116 nm, as in the ITU grid
  return { ok: true, value: Number(value.toPrecision(7)) }
}

export function parseInterval(text: string, storedUnit: string): Parsed<Interval> {
  // RANGE backtracks on long runs of spaces
  const trimmed = text.trim().replace(/\s+/g, ' ')
  const range = RANGE.exec(trimmed)
  if (range) {
    const unit = range[4]?.trim() || range[2] || ''
    const from = parseQuantity(`${range[1]} ${range[2] ?? unit}`, storedUnit)
    const to = parseQuantity(`${range[3]} ${unit}`, storedUnit)
    if (!from.ok) return from
    if (!to.ok) return to
    // THz and nm run in opposite directions
    return { ok: true, value: { from: Math.min(from.value, to.value), to: Math.max(from.value, to.value) } }
  }

  const single = parseQuantity(trimmed, storedUnit)
  return single.ok ? { ok: true, value: { from: single.value, to: single.value } } : single
}

const GERMAN = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 10, useGrouping: false })

export function formatNumber(value: number): string {
  return GERMAN.format(value).replace('-', '−')
}

export function formatQuantity(value: number, unit: string): string {
  return unit ? `${formatNumber(value)}\u00a0${unit}` : formatNumber(value)
}

export function formatInterval({ from, to }: Interval, unit: string): string {
  return from === to ? formatQuantity(from, unit) : `${formatNumber(from)} bis ${formatQuantity(to, unit)}`
}

export function describeParseError(error: ParseError, unit: string): string {
  switch (error.reason) {
    case 'ambiguous':
      return `Bitte ${error.readings[0]} oder ${error.readings[1]} schreiben.`
    case 'unknown_unit':
    case 'wrong_unit':
      return unit ? `Bitte in ${unit} angeben.` : 'Bitte ohne Einheit angeben.'
    case 'not_a_number':
      return 'Bitte eine Zahl eingeben.'
  }
}
