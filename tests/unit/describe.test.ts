import { describe, expect, test } from 'bun:test'
import { describeRequirement, describeValue } from '@/catalog/describe'
import type { Parameter, SpecValue } from '@/catalog/model'

const parameter = (rest: Partial<Parameter>): Parameter => ({
  id: 1,
  key: 'x',
  label: 'Kennwert',
  kind: 'number',
  unit: '',
  preference: 'higher',
  options: [],
  ...rest,
})
const value = (rest: Partial<SpecValue>): SpecValue => ({
  min: null,
  typ: null,
  max: null,
  option: null,
  condition: null,
  ...rest,
})

describe('describe', () => {
  const bandwidth = parameter({ unit: 'GHz' })
  const emission = parameter({ unit: 'nm', preference: 'none' })
  const temperature = parameter({ unit: '°C', kind: 'range', preference: 'none' })
  const channels = parameter({ preference: 'none' })
  const design = parameter({ kind: 'option', options: [{ key: 'to', label: 'TO-Gehäuse' }] })

  test.each([
    [bandwidth, { min: 60, typ: 67 }, 'min. 60, typ. 67 GHz'],
    [bandwidth, { typ: 67 }, 'typ. 67 GHz'],
    [emission, { min: 1548.62, typ: 1550.12, max: 1551.62 }, '1550,12 ± 1,5 nm'],
    [emission, { min: 1548, typ: 1550, max: 1553 }, '1548 bis 1553 nm'],
    [temperature, { min: -40, max: 85 }, '−40 bis 85 °C'],
    [channels, { typ: 40 }, '40'],
    [design, { option: 'to' }, 'TO-Gehäuse'],
  ] as const)('%#: %p', (parameter, stated, expected) => {
    expect(describeValue(parameter, value(stated)).replaceAll('\u00a0', ' ')).toBe(expected)
  })

  test('requirements', () => {
    const read = (...args: Parameters<typeof describeRequirement>) =>
      describeRequirement(...args).replaceAll('\u00a0', ' ')
    expect(read(bandwidth, { type: 'at_least', value: 50 })).toBe('Kennwert: mindestens 50 GHz')
    expect(read(emission, { type: 'lies_in', from: 1530, to: 1565 })).toBe('Kennwert: 1530 bis 1565 nm')
    expect(read(emission, { type: 'lies_in', from: 1530, to: 1565, band: 'C' })).toBe('Kennwert: C-Band')
    expect(read(design, { type: 'one_of', options: ['to'] })).toBe('Kennwert: TO-Gehäuse')
  })
})
