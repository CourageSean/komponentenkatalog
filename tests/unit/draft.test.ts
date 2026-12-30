import { describe, expect, test } from 'bun:test'
import { readDraft } from '@/catalog/draft'
import type { CategoryParameter } from '@/catalog/model'

const parameter = (key: string, rest: Partial<CategoryParameter> = {}): CategoryParameter => ({
  id: 1,
  key,
  label: key,
  kind: 'number',
  unit: '',
  preference: 'higher',
  options: [],
  required: false,
  highlighted: false,
  ...rest,
})

const PARAMETERS = [
  parameter('bandbreite', { unit: 'GHz', required: true }),
  parameter('wellenlaenge', { unit: 'nm', kind: 'range' }),
  parameter('bauform', { kind: 'option', options: [{ key: 'chip', label: 'Chip' }] }),
]

function read(fields: Record<string, string>, options?: { complete: boolean }) {
  const form = new FormData()
  for (const [name, value] of Object.entries({ title: 'Photodiode', ...fields })) form.set(name, value)
  return readDraft(form, PARAMETERS, options)
}

describe('readDraft', () => {
  test('reads numbers, units, options and conditions', () => {
    const { input, problems } = read({
      'bandbreite.min': '0,06 THz',
      'bandbreite.typ': '67',
      'bandbreite.condition': ' bei −2 V ',
      'wellenlaenge.min': '1,26 µm',
      'wellenlaenge.max': '1620',
      'bauform.option': 'chip',
    })
    expect(problems).toEqual({})
    expect(input.values).toEqual({
      bandbreite: { min: 60, typ: 67, max: null, option: null, condition: 'bei −2 V' },
      wellenlaenge: { min: 1260, typ: null, max: 1620, option: null, condition: null },
      bauform: { min: null, typ: null, max: null, option: 'chip', condition: null },
    })
  })

  test('skips empty lines', () => {
    expect(read({ 'bandbreite.min': '', 'bandbreite.condition': ' ' })).toMatchObject({
      input: { values: {} },
      problems: {},
    })
  })

  test('reports conditions without a value', () => {
    expect(read({ 'bandbreite.condition': 'bei −2 V' }).problems).toHaveProperty(['bandbreite.min'])
    expect(read({ 'bauform.condition': 'auf Anfrage' }).problems).toHaveProperty(['bauform.option'])
  })

  test('reports invalid fields', () => {
    const { problems } = read({ 'bandbreite.min': 'schnell', 'wellenlaenge.min': '1.550', 'wellenlaenge.max': '1600' })
    expect(Object.keys(problems)).toEqual(['bandbreite.min', 'wellenlaenge.min'])
    expect(problems['wellenlaenge.min']).toContain('1550 oder 1,55')
  })

  test('rejects min > max and open ranges', () => {
    expect(read({ 'bandbreite.min': '70', 'bandbreite.max': '60' }).problems).toHaveProperty(['bandbreite.min'])
    expect(read({ 'wellenlaenge.min': '1260' }).problems).toHaveProperty(['wellenlaenge.max'])
  })

  test('ignores unknown options', () => {
    expect(read({ 'bauform.option': 'holz' }).input.values).toEqual({})
  })

  test('checks required values only on submit', () => {
    expect(read({}).problems).toEqual({})
    expect(Object.keys(read({}, { complete: true }).problems)).toEqual(['changeNote', 'bandbreite.min'])
  })
})
