// most parts work above 1250 nm, the range below gets 20 % of the width
const AXIS = [
  { nm: 750, position: 0 },
  { nm: 1250, position: 20 },
  { nm: 1680, position: 100 },
] as const

export const AXIS_BREAK = AXIS[1].position

export function positionOf(nm: number): number {
  const [start, middle, end] = AXIS
  const [low, high] = nm < middle.nm ? [start, middle] : [middle, end]
  const share = (Math.min(Math.max(nm, start.nm), end.nm) - low.nm) / (high.nm - low.nm)
  return low.position + share * (high.position - low.position)
}

export function spanOf({ from, to }: { from: number; to: number }) {
  const left = positionOf(from)
  return { left, width: positionOf(to) - left }
}
