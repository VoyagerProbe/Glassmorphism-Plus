interface Point {
  x: number
  y: number
}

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
  const start = leftCap ? 1 : first.x
  const end = rightCap ? 399 : last.x
  let d = `M${start} ${first.y}`
  if (leftCap)
    d += ` L${first.x} ${first.y}`

  if (points.length === 2) {
    d += ` L${last.x} ${last.y}`
  }
  else if (points.length > 2) {
    // Equal-width time slots: slopes are SVG units per slot. Horizontal caps
    // clamp only their own tangent; a gap never contributes a neighbouring slope.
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
  if (rightCap)
    d += ' H399'
  return { start, end, y: first.y, d }
}

export function timelineRuns(columns: readonly { x: number, y: number | null }[]) {
  const segments: Point[][] = []
  let current: Point[] | undefined
  for (const { x, y } of columns) {
    if (y === null) {
      current = undefined
      continue
    }
    if (!current) {
      current = []
      segments.push(current)
    }
    current.push({ x, y })
  }
  return segments.map(points => trace(
    points,
    points.length > 1 && points[0]!.x === columns[0]!.x,
    points.length > 1 && points.at(-1)!.x === columns.at(-1)!.x,
  ))
}
