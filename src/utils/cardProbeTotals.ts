import type { NodeCardPingSample } from '@/types/node-card-ping'

// Do not turn a missing rollup count into one probe. A single known
// reading (or identical readings) still has a meaningful value.
function measure() {
  return { sum: 0, weight: 0, unknown: false, low: Infinity, high: -Infinity }
}

type Measure = ReturnType<typeof measure>

export function probeTotals() {
  return { latency: measure(), loss: measure() }
}

export type ProbeTotals = ReturnType<typeof probeTotals>

function observe(metric: Measure, value: number | null, count: number) {
  if (value === null)
    return
  metric.low = Math.min(metric.low, value)
  metric.high = Math.max(metric.high, value)
  if (count > 0) {
    metric.sum += value * count
    metric.weight += count
  }
  else {
    metric.unknown = true
  }
}

export function recordProbe(totals: ProbeTotals, sample: NodeCardPingSample) {
  const count = sample.totalCount
  observe(totals.loss, sample.loss, count)
  observe(totals.latency, sample.latency, sample.loss === null
    ? count === 1 ? 1 : 0
    : count * (1 - sample.loss))
}

export function combineTotals(points: readonly { totals?: ProbeTotals }[]) {
  const totals = probeTotals()
  for (const { totals: source } of points) {
    if (!source)
      continue
    for (const key of ['latency', 'loss'] as const) {
      const target = totals[key]
      const from = source[key]
      target.sum += from.sum
      target.weight += from.weight
      target.unknown ||= from.unknown
      target.low = Math.min(target.low, from.low)
      target.high = Math.max(target.high, from.high)
    }
  }
  return totals
}

function mean(metric: Measure) {
  if (metric.low === metric.high)
    return metric.low
  return !metric.unknown && metric.weight > 0 ? metric.sum / metric.weight : null
}

export function readings(totals: ProbeTotals) {
  const ratio = mean(totals.loss)
  return { latency: mean(totals.latency), loss: ratio === null ? null : ratio * 100 }
}
