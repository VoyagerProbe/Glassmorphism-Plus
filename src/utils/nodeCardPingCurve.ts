import type { PingRow } from '@/utils/nodeCardPingModes'

interface Column {
  left: number
  x: number
  right: number
  y: number | null
  period: { start: number, end: number } | undefined
}

type Point = Column & { y: number }

// One-sided PCHIP slope at a free end, limited to the first interval's direction.
function endSlope(first: number, next: number) {
  const slope = (3 * first - next) / 2
  if (first * slope <= 0)
    return 0
  return Math.sign(first) * Math.min(Math.abs(slope), 3 * Math.abs(first))
}

function trace(points: Point[], leftCap: boolean, rightCap: boolean) {
  const first = points[0]!
  const last = points.at(-1)!
  // Extend only the paint, not the samples or the original centre tangents.
  const start = first.left
  const end = last.right
  let d = `M${start} ${first.y} H${first.x}`

  if (points.length === 2) {
    d += ` L${last.x} ${last.y}`
  }
  else if (points.length > 2) {
    // Keep the original window-edge clamps and one-sided slopes at gaps.
    const delta = points.slice(1).map((p, i) => p.y - points[i]!.y)
    let slope = leftCap ? 0 : endSlope(delta[0]!, delta[1]!)
    for (const [i, rise] of delta.entries()) {
      const a = points[i]!
      const b = points[i + 1]!
      const next = delta[i + 1]
      const dx = (b.x - a.x) / 3
      let tangent = 0
      if (next === undefined) {
        if (!rightCap)
          tangent = endSlope(rise, delta[i - 1]!)
      }
      else if (rise * next > 0) {
        tangent = 2 * rise * next / (rise + next)
      }
      d += ` C${a.x + dx} ${a.y + slope / 3} ${b.x - dx} ${b.y - tangent / 3} ${b.x} ${b.y}`
      slope = tangent
    }
  }
  d += ` H${end}`
  return { start, end, d }
}

export function timelineRuns(columns: readonly Column[]) {
  const segments: Point[][] = []
  let current: Point[] | undefined
  for (const column of columns) {
    const { period, y } = column
    if (!period || period.end <= period.start || y === null || !Number.isFinite(y)) {
      current = undefined
      continue
    }
    if (!current || current.at(-1)?.period?.end !== period.start) {
      current = []
      segments.push(current)
    }
    current.push({ ...column, y })
  }
  return segments.map(points => trace(
    points,
    points.length > 1 && points[0]!.x === columns[0]!.x,
    points.length > 1 && points.at(-1)!.x === columns.at(-1)!.x,
  ))
}

type TrendSlot = Pick<PingRow['buckets'][number], 'mark' | 'latency' | 'loss' | 'confirmedMissing' | 'observed' | 'severity'> & {
  period: { start: number, end: number } | undefined
}

function background(slot: TrendSlot, waitingNow: boolean) {
  // A mark can also come from a peak with no usable mean. Recolour only
  // measured partial loss on the curve, including points at zero latency.
  if (slot.mark === 'minor' || slot.mark === 'major')
    return slot.latency !== null && slot.loss !== null && slot.loss > 0 && slot.loss < 100 && slot.severity !== 'error' ? 'loss' : undefined
  if (slot.mark === 'outage')
    return 'outage'
  if (slot.confirmedMissing)
    return 'missing'
  if (slot.mark === 'waiting' && !slot.observed && (slot.severity === 'waiting' || waitingNow))
    return 'waiting'
  return undefined
}

// Only the first slot paints a run. Its end is exclusive, just like the
// cursor's time range. Never join across an unpainted slot or a time gap.
export function timelineBands(slots: readonly TrendSlot[], waiting: boolean) {
  interface Band { state: 'loss' | 'outage' | 'missing' | 'waiting', end: number }
  const bands = new Map<number, Band>()
  let last: Band | undefined
  for (const [index, slot] of slots.entries()) {
    const state = background(slot, waiting && index === slots.length - 1)
    if (!state || !slot.period || slot.period.end <= slot.period.start)
      continue
    if (last?.state === state && last.end === index && slots[index - 1]?.period?.end === slot.period.start) {
      last.end = index + 1
    }
    else {
      last = { state, end: index + 1 }
      bands.set(index, last)
    }
  }
  return bands
}

// Reuse the projected loss runs. These ranges partition the stroke, never
// the samples: a colour boundary must not become a new PCHIP endpoint.
export function timelineStrokeRanges(columns: readonly {
  band?: { state: string, end: number }
  mark: TrendSlot['mark']
  severity: TrendSlot['severity']
  y: number | null
}[]) {
  interface Span { start: number, end: number }
  const normal: Span[] = []
  const loss: Span[] = []
  const isolated: Span[] = []
  let next = 0
  for (const [start, { band }] of columns.entries()) {
    if (band?.state !== 'loss')
      continue
    if (next < start)
      normal.push({ start: next, end: start })
    const { end } = band
    const single = end === start + 1 && [-2, -1, 1, 2].every((offset) => {
      const neighbor = columns[start + offset]
      return !neighbor || (neighbor.mark === 'ok' && neighbor.y !== null && neighbor.severity !== 'error')
    })
    const spans = single ? isolated : loss
    spans.push({ start, end })
    next = end
  }
  if (next < columns.length)
    normal.push({ start: next, end: columns.length })
  return [
    { kind: 'normal', spans: normal },
    { kind: 'loss', spans: loss },
    { kind: 'isolated', spans: isolated },
  ].filter(layer => layer.spans.length)
}
