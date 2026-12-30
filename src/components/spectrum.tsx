import { cn } from 'cn'
import { AXIS_BREAK, positionOf, spanOf } from '@/catalog/spectrum'
import { type Interval, TELECOM_BANDS } from '@/catalog/units'

const EDGES = [...new Set(TELECOM_BANDS.flatMap(({ from, to }) => [from, to]))]

// as background, so it fills table cells
const GRID = {
  backgroundImage: EDGES.map(() => 'linear-gradient(var(--color-border), var(--color-border))').join(),
  backgroundPosition: EDGES.map((nm) => `${positionOf(nm)}% 0`).join(),
  backgroundSize: '1px 100%',
  backgroundRepeat: 'no-repeat',
}

const at = ({ left, width }: { left: number; width: number }) => ({ left: `${left}%`, width: `${width}%` })

export function SpectrumScale({ wanted, className }: { wanted?: Interval | undefined; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('relative h-7 font-medium text-muted-foreground text-xs', className)}>
      {wanted && <span className="absolute inset-y-0 min-w-1 bg-highlight" style={at(spanOf(wanted))} />}
      <span className="absolute bottom-1 -translate-x-1/2" style={{ left: `${positionOf(850)}%` }}>
        850
      </span>
      {TELECOM_BANDS.map(({ name, from, to }) => (
        <span key={name} className="absolute bottom-1 text-center" style={at(spanOf({ from, to }))}>
          {name}
        </span>
      ))}
    </div>
  )
}

export function SpectrumTicks() {
  return (
    <div aria-hidden="true" className="relative hidden h-6 text-muted-foreground text-xs md:block">
      {EDGES.map((nm) => (
        <span key={nm} className="absolute top-1 -translate-x-1/2" style={{ left: `${positionOf(nm)}%` }}>
          {nm}
        </span>
      ))}
    </div>
  )
}

export function SpectrumBar({
  range,
  wanted,
  className,
}: {
  range?: Interval | undefined
  wanted?: Interval | undefined
  className?: string
}) {
  return (
    <div aria-hidden="true" className={cn('relative h-full', className)} style={GRID}>
      {wanted && <span className="absolute inset-y-0 min-w-1 bg-highlight" style={at(spanOf(wanted))} />}
      {range && <span className="absolute top-1/2 h-2 min-w-1 -translate-y-1/2 bg-primary" style={at(spanOf(range))} />}
      <span
        className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 -skew-x-12 border-muted-foreground border-x bg-background"
        style={{ left: `${AXIS_BREAK}%` }}
      />
    </div>
  )
}
