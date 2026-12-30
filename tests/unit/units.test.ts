import { describe, expect, test } from 'bun:test'
import * as fc from 'fast-check'
import { convert, findBand, formatNumber, parseInterval, parseNumber, parseQuantity } from '@/catalog/units'

const value = <T>(result: { ok: true; value: T } | { ok: false }) => (result.ok ? result.value : result)

describe('parseNumber', () => {
  test.each([
    ['1550', 1550],
    ['0,85', 0.85],
    ['0.85', 0.85],
    ['1 550,5', 1550.5],
    ['1.550,5', 1550.5],
    ['1,550.5', 1550.5],
    ['1.234.567', 1234567],
    ['−40', -40],
    ['-3,5', -3.5],
    ['+85', 85],
  ])('reads %p', (text, expected) => {
    expect(value(parseNumber(text))).toBe(expected)
  })

  test('returns both readings of 1.550', () => {
    expect(parseNumber('1.550')).toEqual({ ok: false, reason: 'ambiguous', readings: ['1550', '1,55'] })
    expect(value(parseNumber('0.550'))).toBe(0.55)
  })

  test.each(['', 'abc', '1,2,x', '--5', '5e3'])('rejects %p', (text) => {
    expect(parseNumber(text).ok).toBe(false)
  })

  test('parses the output of formatNumber', () => {
    fc.assert(
      fc.property(fc.double({ min: -1e5, max: 1e5, noNaN: true, noDefaultInfinity: true }), (number) => {
        const rounded = Number(number.toPrecision(6))
        fc.pre(Math.abs(rounded) >= 1e-4 || rounded === 0)
        expect(value(parseNumber(formatNumber(rounded)))).toBeCloseTo(rounded, 9)
      }),
    )
  })
})

describe('parseQuantity', () => {
  test.each([
    ['1,55 µm', 'nm', 1550],
    ['1.55um', 'nm', 1550],
    ['0,05 THz', 'GHz', 50],
    ['50', 'GHz', 50],
    ['50 ghz', 'GHz', 50],
    ['5 mw', 'mW', 5],
    ['100 mhz', 'GHz', 0.1],
    ['13 dBm', 'mW', 19.9526],
    ['20 mW', 'dBm', 13.0103],
    ['300 K', '°C', 26.85],
    ['850 mA/W', 'A/W', 0.85],
  ])('converts %p to %s', (text, unit, expected) => {
    expect(value(parseQuantity(text, unit))).toBeCloseTo(expected, 3)
  })

  test('converts optical frequency to wavelength', () => {
    expect(value(parseQuantity('193,4 THz', 'nm'))).toBe(1550.116)
  })

  test('keeps all digits of a number in the stored unit', () => {
    expect(value(parseQuantity('1550,11612 nm', 'nm'))).toBe(1550.11612)
    expect(formatNumber(1550.11612)).toBe('1550,11612')
  })

  test('wrong and unknown units', () => {
    expect(parseQuantity('5 V', 'GHz')).toEqual({ ok: false, reason: 'wrong_unit' })
    expect(parseQuantity('5 bananas', 'GHz')).toEqual({ ok: false, reason: 'unknown_unit' })
    expect(parseQuantity('5 MW', 'mW')).toEqual({ ok: false, reason: 'unknown_unit' })
    expect(parseQuantity('100 mHz', 'GHz')).toEqual({ ok: false, reason: 'unknown_unit' })
    expect(parseQuantity('16 dB', '')).toEqual({ ok: false, reason: 'wrong_unit' })
  })

  test('round trip', () => {
    const pairs = [
      ['nm', 'µm'],
      ['GHz', 'kHz'],
      ['mW', 'dBm'],
      ['nA', 'mA'],
    ] as const
    fc.assert(
      fc.property(fc.constantFrom(...pairs), fc.double({ min: 1e-3, max: 1e4, noNaN: true }), ([a, b], number) => {
        const there = convert(number, a, b) as number
        const back = convert(there, b, a) as number
        expect(Math.abs(back - number) / number).toBeLessThan(1e-9)
      }),
    )
  })
})

test('findBand', () => {
  expect(['C-Band', 'c', 'c band', ' L '].map((text) => findBand(text)?.name)).toEqual(['C', 'C', 'C', 'L'])
  expect(['', 'X-Band', '1550', 'C-Band 1550'].map(findBand)).toEqual([undefined, undefined, undefined, undefined])
})

describe('parseInterval', () => {
  test.each([
    ['1530-1565', { from: 1530, to: 1565 }],
    ['1530 bis 1565 nm', { from: 1530, to: 1565 }],
    ['1,53 – 1,565 µm', { from: 1530, to: 1565 }],
    ['1550', { from: 1550, to: 1550 }],
  ])('reads %p', (text, expected) => {
    expect(value(parseInterval(text, 'nm'))).toEqual(expected)
  })

  test('swaps the ends of frequency ranges', () => {
    const interval = value(parseInterval('191,3 bis 196,1 THz', 'nm')) as { from: number; to: number }
    expect(interval.from).toBeCloseTo(1528.77, 2)
    expect(interval.to).toBeCloseTo(1567.13, 2)
  })

  test('negative temperatures', () => {
    expect(value(parseInterval('-40 bis 85 °C', '°C'))).toEqual({ from: -40, to: 85 })
    expect(value(parseInterval('-40 bis +85 °C', '°C'))).toEqual({ from: -40, to: 85 })
    expect(value(parseInterval('−40–85', '°C'))).toEqual({ from: -40, to: 85 })
    expect(value(parseInterval('-5', '°C'))).toEqual({ from: -5, to: -5 })
  })

  test('stays fast with long input', () => {
    for (const text of [`1${' '.repeat(50_000)}x`, '1 '.repeat(50_000)]) {
      expect(parseInterval(text, 'nm').ok).toBe(false)
    }
  })
})
