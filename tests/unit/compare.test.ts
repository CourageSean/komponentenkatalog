import { describe, expect, test } from 'bun:test'
import { changes, compare, mergeParameters } from '@/catalog/compare'
import type { Parameter, SpecValue } from '@/catalog/model'

const parameter = (
  key: string,
  preference: Parameter['preference'],
  kind: Parameter['kind'] = 'number',
): Parameter => ({
  id: key.length,
  key,
  label: key,
  kind,
  unit: '',
  preference,
  options: [],
})
const spec = (value: Partial<SpecValue>): SpecValue => ({
  min: null,
  typ: null,
  max: null,
  option: null,
  condition: null,
  ...value,
})

const bandwidth = parameter('bandwidth', 'higher')
const loss = parameter('loss', 'lower')
const wavelength = parameter('wavelength', 'none', 'range')

describe('compare', () => {
  test('uses limits, not typical values', () => {
    const parts = [spec({ min: 45, typ: 60 }), spec({ min: 50, typ: 52 }), spec({ typ: 70 })]
    const [row] = compare(
      [bandwidth],
      parts.map((bandwidth) => ({ bandwidth })),
    )
    expect(row?.best).toEqual([1])
  })

  test('no best value if conditions differ', () => {
    const parts = [spec({ min: 45, condition: 'bei −2 V' }), spec({ min: 50, condition: 'bei −3 V' })]
    const [row] = compare(
      [bandwidth],
      parts.map((bandwidth) => ({ bandwidth })),
    )
    expect(row).toMatchObject({ best: [], conditionsDiffer: true })
  })

  test('lower is better for losses', () => {
    const [row] = compare([loss], [{ loss: spec({ typ: 3, max: 4 }) }, { loss: spec({ typ: 3.5, max: 5 }) }])
    expect(row?.best).toEqual([0])
  })

  test('marks ties, but not if all are equal', () => {
    const [tie] = compare(
      [bandwidth],
      [{ bandwidth: spec({ min: 50 }) }, { bandwidth: spec({ min: 50 }) }, { bandwidth: spec({ min: 40 }) }],
    )
    expect(tie?.best).toEqual([0, 1])
    const [equal] = compare([bandwidth], [{ bandwidth: spec({ min: 50 }) }, { bandwidth: spec({ min: 50 }) }])
    expect(equal).toMatchObject({ best: [], differs: false })
  })

  test('no best value if only one part has one', () => {
    const [row] = compare([bandwidth], [{ bandwidth: spec({ min: 50 }) }, {}])
    expect(row).toMatchObject({ best: [], differs: true, cells: [spec({ min: 50 }), null] })
  })

  test('no best value without a preference', () => {
    const [row] = compare(
      [wavelength],
      [{ wavelength: spec({ min: 1260, max: 1360 }) }, { wavelength: spec({ min: 1528, max: 1568 }) }],
    )
    expect(row).toMatchObject({ best: [], differs: true })
  })

  test('skips parameters without values', () => {
    expect(compare([bandwidth, loss], [{ loss: spec({ max: 1 }) }, {}])).toHaveLength(1)
  })
})

test('mergeParameters', () => {
  expect(
    mergeParameters([
      [wavelength, bandwidth],
      [wavelength, loss],
    ]).map(({ key }) => key),
  ).toEqual(['wavelength', 'bandwidth', 'loss'])
})

test('changes', () => {
  const before = { bandwidth: spec({ typ: 40 }), wavelength: spec({ min: 1, max: 2 }) }
  const after = {
    loss: spec({ max: 3 }),
    wavelength: spec({ min: 1, max: 2, condition: '' }),
    bandwidth: spec({ typ: 45 }),
  }
  expect(changes([bandwidth, loss, wavelength], before, after)).toEqual([
    { parameter: bandwidth, before: spec({ typ: 40 }), after: spec({ typ: 45 }) },
    { parameter: loss, before: null, after: spec({ max: 3 }) },
  ])
})
