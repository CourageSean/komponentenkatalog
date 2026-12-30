import { describe, expect, test } from 'bun:test'
import * as fc from 'fast-check'
import { positionOf, spanOf } from '@/catalog/spectrum'

describe('wavelength axis', () => {
  test('is monotonic', () => {
    expect([750, 1250, 1680].map(positionOf)).toEqual([0, 20, 100])
    fc.assert(
      fc.property(fc.integer({ min: 700, max: 1700 }), (nm) => {
        const step = positionOf(nm + 1) - positionOf(nm)
        expect(step).toBeGreaterThanOrEqual(0)
        expect(step).toBeLessThan(0.2)
      }),
    )
  })

  test('clamps at both ends', () => {
    expect(spanOf({ from: 400, to: 2000 })).toEqual({ left: 0, width: 100 })
  })
})
