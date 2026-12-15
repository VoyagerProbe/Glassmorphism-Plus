import type { NodeCardPingSample } from '@/types/node-card-ping'
import type { CardWindow } from '@/utils/pingTime'
import type { MetricQueryResponse, MetricSeries } from '@/utils/rpc'
import { queryPingMetricSeriesBatch } from '@/services/metrics.service'
import { PING_LATENCY_METRIC, PING_LOSS_METRIC } from '@/utils/metricSeries'
import { normalizePingMetricSamples } from '@/utils/pingMetricSamples'
import { parsePingTimestampMs } from '@/utils/pingTime'

export interface CardRead {
  spec: CardWindow
  taskId: string
  key: string
  start: number
  cutoff: number
  current: () => boolean
  count: (batch: boolean, requests: number) => void
}

export interface CardHistory {
  start: number
  samples: NodeCardPingSample[]
  coarseInterval: boolean
  limited: boolean
  complete: boolean
  // Stronger than a successful transport, independent of slot occupancy.
  exactRange: boolean
}

function coarse(series: MetricSeries, step: number) {
  const interval = (series.interval_seconds ?? 0) * 1000
  return series.downsampled && (!interval || interval > step || step % interval !== 0
    || (series.downsample_algorithm && series.downsample_algorithm !== 'avg'))
}

// Fill markers establish coverage, never probe counts. Only accept
// raw observations or rollups that fit the selected slot grid.
export function parseCardHistory(read: CardRead, entityId: string, response: MetricQueryResponse): CardHistory {
  const { start, cutoff, spec, taskId } = read
  const end = parsePingTimestampMs(response.end)
  const first = parsePingTimestampMs(response.start)
  const fine = response.series.filter(item => !coarse(item, spec.step))
  const samples = normalizePingMetricSamples(fine, {
    entityId,
    taskId: taskId === 'all' ? undefined : taskId,
    start,
    end: cutoff,
    slotWidthMs: spec.step,
    signedPingAverage: true,
    strictWeights: true,
  })
  const coarseInterval = fine.length !== response.series.length && response.series.some((item) => {
    const width = (item.interval_seconds ?? 0) * 1000
    return item.downsampled && width > 0 && spec.step % width !== 0
  })
  const limited = fine.length < response.series.length || !first || first > start || !end || end < cutoff - 1000
    || fine.some((item) => {
      const width = (item.interval_seconds ?? 0) * 1000
      return (item.count > item.points.length)
        || (item.max_points && item.points.length >= item.max_points && width * item.points.length < cutoff - start)
        || item.points.some((p) => {
          const t = parsePingTimestampMs(p.time)
          return t === null || (item.downsampled && p.count !== 1 && t % spec.step + width > spec.step)
        })
    })
  const grid = new Set(samples.map(sample => Math.floor((sample.timestamp - start) / spec.step)))
  const complete = !limited && grid.size === Math.ceil((cutoff - start) / spec.step)
    && samples.every(s => !s.observed || (s.loss !== null && (s.latency !== null || s.loss === 1)))
  const exactRange = spec.mode === 'timeline' && !limited && first === start && end !== null && end >= cutoff
    && fine.every(item => !item.downsampled || (item.interval_seconds ?? 0) > 0)
    && samples.every(s => !s.observed || (s.totalCount > 0 && s.loss !== null && (s.latency !== null || s.loss === 1)))
  return { start, samples: samples.filter(sample => sample.observed), coarseInterval, limited, complete, exactRange }
}

// Split only suspect long reads. The coordinator already bounds chunk size
// and concurrency; each pass below is one serial batch, never one per bar.
async function readSegment(read: CardRead, ids: readonly string[], start: number, cutoff: number) {
  const result = new Map<string, CardHistory>()
  if (!ids.length || start >= cutoff || !read.current())
    return result
  const batch = await queryPingMetricSeriesBatch({
    entityIds: ids,
    taskId: read.taskId,
    scope: { suffix: read.key, current: read.current, stage: () => {} },
    query: {
      metric_keys: [PING_LATENCY_METRIC, PING_LOSS_METRIC],
      hours: Math.ceil((cutoff - start) / 3_600_000),
      start: new Date(start).toISOString(),
      end: new Date(cutoff).toISOString(),
      downsample: true,
      // The server's adaptive fill can replace interval_seconds with
      // the observed probe cadence. Build empty slots locally instead.
      fill_empty: false,
      max_points: Math.ceil((cutoff - start) / 60_000),
      aggregation: 'avg',
    },
  }).catch(() => null)
  if (!batch || !read.current())
    return result
  read.count(batch.transport === 'batch', batch.requestCount)
  for (const id of ids) {
    const response = batch.valuesByEntityId.get(id)
    if (response)
      result.set(id, parseCardHistory({ ...read, start, cutoff }, id, response))
  }
  return result
}

// Verify the left edge independently of the first visible probe. One
// bounded, task-grouped read; return identities only, never anchor samples.
export async function trendAnchors(
  read: CardRead,
  series: ReadonlyMap<string, CardHistory>,
  bindings: ReadonlyMap<string, number>,
) {
  const anchors = new Set<string>()
  if (read.spec.mode !== 'timeline' || read.taskId === 'all' || !bindings.size)
    return anchors
  const { start, spec: { step } } = read
  const gaps = new Map<string, number>()
  for (const id of bindings.keys()) {
    const data = series.get(id)
    if (!data?.exactRange || data.start !== start || data.limited)
      continue
    const first = data.samples[0]?.timestamp ?? read.cutoff
    if (first >= start + step)
      gaps.set(id, Math.floor(first / step) * step)
  }
  if (!gaps.size)
    return anchors
  // Overlap the suspect prefix (at most one hour). A narrower query can
  // expose clipping even when the initial response echoed both bounds.
  const hour = 3_600_000
  const until = Math.min(start + hour, Math.max(...gaps.values()))
  const prior = await readSegment(read, [...gaps.keys()], start - hour, until)
  for (const [id, history] of prior) {
    if (!history.exactRange)
      continue
    const recovered = history.samples.filter(s => s.timestamp >= start && s.timestamp < gaps.get(id)!)
    if (recovered.length) {
      // Disjoint, previously empty visible slots only. The conflicting
      // response cannot certify any earlier absence.
      const visible = series.get(id)!
      visible.samples = [...recovered, ...visible.samples]
      visible.complete = false
      visible.exactRange = false
      continue
    }
    // One stray point, a fill marker or a different assignment does not
    // establish an active series. A shutdown can start before the window.
    const earlier = history.samples.filter(s => s.timestamp < start && s.timestamp >= bindings.get(id)!)
    if (earlier.length >= 2)
      anchors.add(id)
  }
  return anchors
}

// Never add a re-read rollup to the same task's original probes. Keep
// other tasks and real observations outside the repaired slots, even when
// one of the subqueries failed, returned fills, or hit a coarser tier.
function overlay(base: CardHistory, part: CardHistory, step: number) {
  if (!part.samples.length)
    return
  const key = (s: NodeCardPingSample) => `${s.taskId}:${Math.floor(s.timestamp / step)}`
  const updated = new Set(part.samples.map(key))
  base.samples = [...base.samples.filter(s => !updated.has(key(s))), ...part.samples]
    .sort((a, b) => a.timestamp - b.timestamp)
}

// Komari chooses a shared rollup tier by query start, not just duration.
// A configured tier may end on either side of the usual 10h/1h probes.
// Narrow only a proven precision gap, in whole slots and in the same batch.
async function extendCoverage(read: CardRead, ids: string[], result: Map<string, CardHistory>, rejected: Map<string, CardHistory>[]) {
  const { step } = read.spec
  const end = Math.ceil(read.cutoff / step) * step
  let lower = read.start
  let upper = end
  const affected: string[] = []
  for (const id of ids) {
    const data = result.get(id)!
    const until = data.limited ? end : data.start
    const coarsePart = rejected.find(parts => parts.get(id)?.coarseInterval)?.get(id)
    if (!coarsePart || coarsePart.start + step >= until)
      continue
    lower = Math.max(lower, coarsePart.start)
    upper = Math.min(upper, until)
    affected.push(id)
  }
  if (!affected.length)
    return

  // Check the boundary first (normally one small read). At most eight
  // more bisections cover all 200 details of the longest event window.
  for (let pass = 0; pass < 9 && upper - lower > step && read.current(); pass++) {
    const mid = pass === 0 ? upper - step : lower + Math.floor((upper - lower) / (2 * step)) * step
    const batch = await readSegment(read, affected, mid, Math.min(upper, read.cutoff))
    const parts = [...batch.values()]
    if (parts.some(part => part.coarseInterval)) {
      lower = mid
      continue
    }
    if (parts.every(part => part.limited))
      break
    for (const [id, part] of batch) {
      const data = result.get(id)!
      if (part.limited || (data.limited ? end : data.start) !== upper)
        continue
      overlay(data, part, step)
      data.start = mid
      data.limited = false
    }
    upper = mid
  }
}

export async function loadCardSeries(read: CardRead, ids: readonly string[]) {
  const { start, cutoff, spec: { step } } = read
  const result = await readSegment(read, ids, start, cutoff)
  const hour = 3_600_000
  // A one-hour card can also straddle a configured tier. Keep short
  // overlapping refreshes on the existing single-read path.
  const shortTier = cutoff - start >= hour - step && [...result.values()].some(data => data.coarseInterval)
  if ((cutoff - start <= hour && !shortTier) || !read.current())
    return result

  // Some servers keep the original bounds (even fill markers) when the
  // earliest real records are clipped. Check that prefix once, not on
  // normal rolling refreshes. A new task can legitimately start late.
  const split = start + Math.floor(Math.ceil((cutoff - start) / step) / 2) * step
  const pending = ids.filter((id) => {
    const data = result.get(id)
    if (!data)
      return false
    if (data.limited)
      return true
    // For an unbound node one complete task must not mask another
    // task's clipped history. The samples are ordered by timestamp.
    const seen = new Set<string>()
    for (const sample of data.samples) {
      if (!seen.has(sample.taskId) && sample.timestamp >= start + hour)
        return true
      seen.add(sample.taskId)
    }
    return false
  })
  if (!pending.length)
    return result
  const left = await readSegment(read, pending, start, split)
  const right = await readSegment(read, pending.filter(id => result.get(id)!.limited), split, cutoff)

  // Older Komari tiers can choose the precision for a whole query from
  // its start. Probe the finer part of a rejected half, without assuming
  // a fixed retention limit or converting a five-minute rollup to 3min.
  const end = (Math.floor(cutoff / step) + 1) * step
  const seam = end - 10 * hour
  const near = end - hour
  const middle = seam > start && seam < split
    ? await readSegment(read, pending.filter(id => left.get(id)?.limited), seam, split)
    : new Map<string, CardHistory>()
  const tail = near > split
    ? await readSegment(read, pending.filter(id => right.get(id)?.limited), near, cutoff)
    : new Map<string, CardHistory>()

  for (const id of pending) {
    const data = result.get(id)!
    const first = left.get(id)
    const last = right.get(id)
    const inner = middle.get(id)
    const recent = tail.get(id)
    for (const part of [first, last, inner, recent]) {
      if (part && (!part.limited || data.limited))
        overlay(data, part, step)
    }
    if (!data.limited) {
      data.complete = data.complete && !!first?.complete
      data.exactRange = data.exactRange && !!first?.exactRange
      continue
    }
    // Only a contiguous, sufficiently precise suffix can confirm gaps.
    // An unresolved prefix must not prevent a later waiting/settled state.
    if (last && !last.limited) {
      data.start = first && !first.limited ? start : inner && !inner.limited ? seam : split
      data.complete = !!first?.complete && last.complete
      data.limited = false
    }
    else if (recent && !recent.limited) {
      data.start = near
      data.complete = false
      data.limited = false
    }
  }
  await extendCoverage(read, pending, result, [tail, right, middle, left])
  return result
}
