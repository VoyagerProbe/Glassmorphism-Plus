import type { NodeCardPingHistoryPoint, NodeCardPingPairSnapshot } from '@/types/node-card-ping'
import type { CardWindow } from '@/utils/pingTime'
import { combineTotals, readings } from '@/utils/cardProbeTotals'
import { formatDateTime } from '@/utils/helper'
import { classifyNodeCardLatency, latencyBucketSeverity } from '@/utils/nodeCardPingPresentation'
import { describePingTask, formatPingLoss } from '@/utils/pingTaskSummary'
import { createCardPingWindow, parsePingTimestampMs } from '@/utils/pingTime'

export type PingView = 'timeline' | 'events'
export type PingMark = 'ok' | 'minor' | 'major' | 'outage' | 'missing' | 'waiting'

export interface PingLane {
  key: string
  nodeUuid?: string
  createdAt?: number | null
  eventSession?: number
  intervalSeconds?: number
  name: string
  taskId?: number
  unavailable?: string
  vacant?: boolean
  snapshot?: NodeCardPingPairSnapshot

}

function timeLabel(ms: number, format = 'HH:mm') {
  return formatDateTime(new Date(ms), format)
}

interface Interval {
  start: number
  end: number
  label: string
  full: string
}

function metric(value: number | null | undefined, max = Infinity) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null
}

function latencyText(value: number | null, unavailable = false) {
  return unavailable ? '不可达' : value === null ? '—' : `${Math.round(value)} ms`
}

function markFor(loss: number | null, missing: boolean, unreachable: boolean): PingMark {
  if (unreachable)
    return 'outage'
  if (loss !== null && loss > 0)
    return loss >= 10 ? 'major' : 'minor'
  if (missing)
    return 'missing'
  return loss === null ? 'waiting' : 'ok'
}

// Color each reading independently. Full loss can coexist with a valid
// latency, and formatting a percentage must never promote it to an outage.
export function pingValueTones(unreachable: boolean, loss: number | null | undefined, missing = false) {
  return {
    latencyTone: missing ? 'gap' : unreachable ? 'outage' : undefined,
    lossTone: missing ? 'gap' : loss === 100 ? 'outage' : undefined,
  }
}

function projectBucket(period: Interval | undefined, point: NodeCardPingHistoryPoint | undefined, failed: boolean, eligible: boolean, missingLabel: string) {
  const loss = point?.lossState === 'data' ? metric(point.loss, 100) : null
  // Use the classic upper track's raw reading, including its sampling state
  // and timestamps. A missing latency and a loss percentage alone are not proof.
  const severity = point && latencyBucketSeverity(point, failed)
  const outage = severity === 'unreachable'
  const latency = !outage && point?.latencyState === 'data' ? metric(point.latency) : null
  // Project a whole-slot gap only after both tracks have settled. A partial
  // reading, a cold query or a pre-activation slot cannot establish absence.
  const confirmedMissing = eligible && !failed && !outage
    && point?.latencyState === 'confirmed-missing' && point.lossState === 'confirmed-missing'
  const peakLoss = point?.totals?.loss.high
  const mark = markFor(loss ?? (peakLoss && peakLoss > 0 ? peakLoss * 100 : null), confirmedMissing, outage)
  const observed = latency !== null || loss !== null
  const latencyLabel = confirmedMissing ? missingLabel : latencyText(latency, outage)
  const lossLabel = confirmedMissing ? missingLabel : formatPingLoss(loss)
  const detail = !observed
    ? failed ? '更新失败' : confirmedMissing ? missingLabel : '—'
    : `${lossLabel} · ${latencyLabel}`
  return {
    period,
    totals: point?.totals,
    latency,
    loss,
    observed,
    confirmedMissing,
    mark,
    severity,
    latencyLabel,
    lossLabel,
    detail,
    ...pingValueTones(outage, loss, confirmedMissing),
  }
}

// The bucket start is not evidence of a measurement. Both metrics must have
// observations in this target; an actual loss is actionable even on its own.
function currentSample(point: NodeCardPingHistoryPoint | undefined, period: Interval, failed: boolean) {
  const inside = (value: string | null) => {
    const time = parsePingTimestampMs(value)
    return time !== null && time >= period.start && time < period.end
  }
  if (point) {
    const loss = point.lossState === 'data' && inside(point.lossSampleTime) ? metric(point.loss, 100) : null
    if (loss !== null && loss > 0)
      return 'incident'
    if (failed)
      return 'failed'
    if (point.latencyState === 'confirmed-missing' || point.lossState === 'confirmed-missing')
      return 'missing'
    if (loss === 0 && point.latencyState === 'data' && inside(point.latencySampleTime) && metric(point.latency) !== null)
      return 'normal'
  }
  return failed ? 'failed' : 'waiting'
}

type Bucket = ReturnType<typeof projectBucket>
export type PingEvent = Bucket & { period: Interval, id: string, index: number, name: string }

export type PingSelection = Interval & { detail: boolean }

// Match absolute times: one overview can cover several records, even across midnight.
export function matchesPingEvent(selection: PingSelection | null, period: Interval | undefined) {
  if (!selection || !period || !(selection.start < selection.end && period.start < period.end))
    return false
  if (selection.detail)
    return period.start === selection.start && period.end === selection.end
  return period.start >= selection.start && period.end <= selection.end
}

function spanPeriod(first: Interval, last: Interval) {
  return {
    start: first.start,
    end: last.end,
    label: `${first.label.split('–')[0]}–${last.label.split('–')[1]}`,
    full: `${first.full.split(' 至 ')[0]} 至 ${last.full.split(' 至 ')[1]}`,
  }
}

// A marker describes an incident *within* the column, not its duration.
// Only uniform evidence across all three-minute cells fills a whole well.
export function overview(cells: Bucket[]): Bucket {
  const first = cells[0]!
  if (cells.length === 1)
    return first
  const period = spanPeriod(first.period!, cells.at(-1)!.period!)
  const totals = combineTotals(cells)
  const { latency, loss } = readings(totals)
  const missing = cells.every(cell => cell.confirmedMissing)
  const outage = cells.every(cell => cell.mark === 'outage')
  const priority: PingMark[] = ['outage', 'major', 'minor', 'missing']
  const mark = priority.find(kind => cells.some(cell => cell.mark === kind))
    ?? (cells.every(cell => cell.mark === 'ok') ? 'ok' : 'waiting')
  const latencyLabel = missing ? first.latencyLabel : latencyText(latency, outage)
  const lossLabel = missing ? first.lossLabel : formatPingLoss(loss)
  const detail = [
    `${lossLabel} · ${latencyLabel}`,
    ...cells.map(cell => `${cell.period!.full}：${cell.detail}`),
  ].join('\n')
  return {
    period,
    totals,
    latency,
    loss,
    latencyLabel,
    lossLabel,
    mark,
    detail,
    observed: cells.some(cell => cell.observed),
    confirmedMissing: missing,
    severity: outage ? 'unreachable' : classifyNodeCardLatency(latency),
    ...pingValueTones(outage, loss, missing),
  }
}

interface EventWindow {
  since: number
  revision: number
  confirmed: Map<number, Bucket>
  records: PingEvent[]
}

// A loading cell is not a correction. Carry both good and bad readings by
// their absolute slot start, never by their position in the moving chart.
function eventWindow(lane: PingLane, buckets: Bucket[], now: number, prior?: EventWindow): EventWindow {
  const snapshot = lane.snapshot
  const revision = snapshot?.fetchedAt ?? 0
  const failed = !!snapshot?.error || snapshot?.status === 'error'
  const replace = !failed && snapshot?.authoritative && revision > (prior?.revision ?? 0)
  const first = buckets.find(bucket => bucket.observed)?.period?.start
  const since = Math.max(lane.createdAt ?? 0, Math.min(first ?? now, prior?.since ?? now))
  const confirmed = new Map<number, Bucket>()
  const records: PingEvent[] = []
  for (const [index, bucket] of buckets.entries()) {
    const { period, mark } = bucket
    if (!period || period.start > now || period.end <= (lane.createdAt ?? 0))
      continue
    const previous = replace ? undefined : prior?.confirmed.get(period.start)
    const incident = mark === 'outage' || mark === 'major' || mark === 'minor'
    const missing = bucket.confirmedMissing && snapshot?.canConfirmMissing
      && period.start >= Math.max(since, snapshot.coverageStart ?? 0) && period.end <= now
    const normal = mark === 'ok' && bucket.latency !== null && bucket.loss === 0
    const newer = !previous || (!failed && revision >= (prior?.revision ?? 0))
    let reading: Bucket
    if (newer && (incident || missing || normal)) {
      reading = bucket
    }
    else if (previous?.period?.end === period.end) {
      reading = { ...previous, period }
      buckets[index] = reading
    }
    else {
      continue
    }
    confirmed.set(period.start, reading)
    if (reading.mark !== 'ok') {
      const id = JSON.stringify([lane.nodeUuid, lane.taskId, period.start])
      records.push({ ...reading, period, id, name: lane.name, index })
    }
  }
  return { since, confirmed, revision: Math.max(prior?.revision ?? 0, failed ? 0 : revision), records }
}

function isCollecting(lane: PingLane, target: Interval, now: number, point?: NodeCardPingHistoryPoint) {
  const snapshot = lane.snapshot
  if (!snapshot || snapshot.taskIntervalMs <= 0
    || snapshot.nodeUuid !== lane.nodeUuid || snapshot.taskId !== String(lane.taskId ?? 'all')
    || (lane.createdAt ?? 0) > now || now < target.start || now >= target.end) {
    return false
  }
  if (snapshot.status === 'pending' && snapshot.windowEnd === target.end && !snapshot.history.length)
    return true
  if (!snapshot.canConfirmMissing || !snapshot.fetchedAt)
    return false
  // During a single clock rollover the same scheduled pair is still due,
  // but the previous last point can never settle the new target.
  if (snapshot.windowEnd === target.start)
    return snapshot.fetchedAt >= target.start - (target.end - target.start)
  return snapshot.windowEnd === target.end && point?.latencyState === 'pending' && point.lossState === 'pending'
}

function projectLane(lane: PingLane, periods: Interval[], spec: CardWindow, online: boolean, missingLabel: string, eventTime?: number, prior?: EventWindow) {
  const { bucketCount: count, groupSize } = spec
  const data = lane.snapshot
  const current = describePingTask(lane.snapshot)
  const failed = !!lane.snapshot?.error || data?.status === 'error'
  const width = lane.snapshot && (lane.snapshot.windowEnd - lane.snapshot.windowStart) / count
  const lookup = new Map(data?.history.map(point => [Date.parse(point.time), point] as const))
  const canConfirm = !lane.unavailable && !lane.vacant && (!lane.snapshot || lane.snapshot.canConfirmMissing)
  const buckets = Array.from({ length: count }, (_, i) => {
    const period = periods[i]
    const point = period && (width === undefined || period.end - period.start === width)
      ? lookup.get(period.start)
      : undefined
    const eligible = canConfirm && !!period && period.start >= (lane.createdAt ?? 0)
    return projectBucket(period, point, failed, eligible, missingLabel)
  })
  const target = periods.at(-1)
  function sampleState() {
    if (!lane.nodeUuid || !target || lane.unavailable)
      return 'unbound'
    if (!online)
      return 'offline'
    const point = width === target.end - target.start ? lookup.get(target.start) : undefined
    if (!failed && lane.snapshot?.status === 'confirmed_missing' && lane.snapshot.windowEnd === target.end)
      return 'missing'
    return currentSample(point, target, failed)
  }
  const sample = sampleState()
  const events = eventTime !== undefined && lane.nodeUuid !== undefined && !lane.unavailable
    ? eventWindow(lane, buckets, eventTime, prior)
    : undefined
  const eventPending = sample === 'waiting' && eventTime !== undefined && !!target
    && !events?.confirmed.has(target.start) && width === target.end - target.start
    && isCollecting(lane, target, eventTime, lookup.get(target.start))
  const hasSamples = buckets.some(bucket => bucket.observed)
  const healthy = buckets.some(bucket => bucket.latency !== null && bucket.loss === 0)
    && !buckets.some(bucket => bucket.confirmedMissing || (bucket.loss ?? 0) > 0)
    && !failed
  const records = events?.records ?? buckets.flatMap((bucket, index) => {
    if (!bucket.period || !hasSamples || bucket.mark === 'ok' || bucket.mark === 'waiting' || bucket.mark === 'missing')
      return []
    return [{
      ...bucket,
      period: bucket.period,
      id: `${lane.key}:${bucket.period.start}:${bucket.period.end}`,
      name: lane.name,
      index,
    }]
  })

  // Use the plot's confirmed markers in window order, even during a refresh.
  // A gap belongs to the event log, not to the trend's incident recap.
  const incidents = records.filter(item => item.mark === 'outage' || item.mark === 'major' || item.mark === 'minor')
  const lossCount = incidents.length
  const latest = incidents.slice(-2)

  // Recompute over the visible half-open interval, even if the shared
  // clock has rolled forward while a refresh is still in flight.
  const sameWindow = !lane.snapshot || (lane.snapshot.windowStart === periods[0]?.start
    && lane.snapshot.windowEnd === periods.at(-1)?.end)
  const { loss: avgLoss, latency: avgLatency } = readings(combineTotals(buckets))
  // Inspect the complete grid, including any unresolved last period.
  const allMissing = sameWindow && !hasSamples && avgLatency === null && avgLoss === null
    && data?.status !== 'pending' && buckets.some(b => b.confirmedMissing)
    && buckets.every(b => b.confirmedMissing || (b.period && b.period.start < (lane.createdAt ?? 0)))
  const unreachable = avgLoss === 100 && avgLatency === null && hasSamples
    && buckets.every(cell => cell.mark === 'outage')
  const summary = {
    ...pingValueTones(unreachable, avgLoss, allMissing),
    mark: markFor(avgLoss, allMissing, unreachable),
    latencyLabel: allMissing ? missingLabel : latencyText(avgLatency, unreachable),
    lossLabel: allMissing ? missingLabel : formatPingLoss(avgLoss),
  }
  function stateLabel() {
    if (lane.unavailable)
      return lane.unavailable
    if (failed)
      return '更新失败'
    if (data?.stale || !sameWindow)
      return '数据稍旧'
    if (!data || data.status === 'pending')
      return null
    if (!hasSamples)
      return allMissing ? missingLabel : '暂无采样'
    return ''
  }
  const state = stateLabel()
  const hideStatus = !current.currentUnreachable && !failed
    && (current.status === 'pending' || (current.status === 'data' && sample === 'waiting'))
  return {
    ...lane,
    current,
    gapLabel: allMissing ? missingLabel : undefined,
    summary,
    spec,
    details: buckets,
    buckets: groupSize === 1
      ? buckets
      : Array.from({ length: spec.columns }, (_, i) => overview(buckets.slice(i * groupSize, (i + 1) * groupSize))),
    events,
    eventPending,
    records,
    latest,
    hideStatus,
    lossCount,
    healthy,
    state,
    sample,
  }
}

export type PingRow = ReturnType<typeof projectLane>

// Scale one visible lane, never the selected reading or the other lanes.
// The projection already rejects missing/invalid latency and keeps real zeroes.
export function timelineScale(buckets: PingRow['buckets']) {
  const values = buckets.flatMap(b => b.latency === null ? [] : [b.latency]).sort((a, b) => a - b)
  if (!values.length)
    return null
  const lo = values[0]!
  const hi = values.at(-1)!
  const mid = (values.length - 1) / 2
  const median = (values[Math.floor(mid)]! + values[Math.ceil(mid)]!) / 2
  const span = Math.max(20, 0.12 * median, 1.25 * (hi - lo))
  return { bottom: Math.max(0, (lo + hi - span) / 2), span }
}

function eventConclusion(rows: PingRow[]) {
  // The log renders records first. Its empty state describes the known
  // hour, independently of which of the three latest samples are due.
  if (rows.some(row => row.records.length))
    return ''
  if (rows.some(row => row.sample === 'failed' || row.unavailable === '更新失败'))
    return '更新失败'
  const blocked = rows.find(row => row.unavailable && !row.vacant && row.unavailable !== '加载中')
  if (blocked?.unavailable)
    return blocked.unavailable
  if (rows.some(row => row.sample === 'offline'))
    return '离线'
  if (!rows.some(row => row.nodeUuid))
    return rows.find(row => row.vacant)?.unavailable ?? ''
  return rows.some(row => row.events?.confirmed.size) ? 'healthy' : ''
}

// Cards share one formatted time axis. It contains no readings, session
// information or node identifiers, and holds at most one window per view.
const axes = new Map<CardWindow['mode'], {
  start: number
  end: number
  step: number
  groupSize: number
  periods: Interval[]
  columns: Interval[]
  ticks: string[]
  rangeTitle: string
  rangeLabel?: string
}>()

function axis(now: number, spec: CardWindow) {
  const { bucketCount: count, groupSize } = spec
  const window = createCardPingWindow(now, spec)
  const cached = axes.get(spec.mode)
  if (cached && window && cached.start === window.start && cached.end === window.end
    && cached.step === spec.step && cached.groupSize === groupSize) {
    return cached
  }
  const periods: Interval[] = []
  const ticks: string[] = []
  let rangeLabel: string | undefined
  let rangeTitle = ''
  if (window) {
    const { start, end } = window
    const width = (end - start) / count
    const edges = Array.from({ length: count + 1 }, (_, i) => {
      const ms = Math.trunc(start + width * i)
      const full = timeLabel(ms, width % 60000 ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD HH:mm')
      return { ms, full, label: full.slice(11) }
    })
    const span = (a: typeof edges[number], b: typeof edges[number]) => ({
      start: a.ms,
      end: b.ms,
      label: `${a.label}–${b.label}`,
      full: `${a.full} 至 ${b.full}`,
    })
    // Quarters are time positions, not necessarily bucket boundaries.
    for (let i = 0; i <= 4; i++)
      ticks.push(timeLabel(start + (end - start) * i / 4, width % 60000 ? 'HH:mm:ss' : 'HH:mm'))
    for (const [i, edge] of edges.entries()) {
      const next = edges[i + 1]
      if (next)
        periods.push(span(edge, next))
    }
    const range = span(edges[0]!, edges[count]!)
    rangeLabel = `${range.label} · ${spec.hours} 小时`
    rangeTitle = range.full
  }
  const columns = groupSize === 1
    ? periods
    : periods.filter((_, i) => i % groupSize === 0).map((p, i) => spanPeriod(p, periods[(i + 1) * groupSize - 1]!))
  const result = { step: spec.step, groupSize, start: window?.start ?? 0, end: window?.end ?? 0, periods, columns, ticks, rangeTitle, rangeLabel }
  if (window)
    axes.set(spec.mode, result)
  return result
}

export function projectPingLanes(lanes: PingLane[], spec: CardWindow, now: number, online: boolean, previous: PingRow[] = [], missingLabel = '无采样') {
  const { mode, bucketCount: count } = spec
  function previousLane(lane: PingLane) {
    const row = previous.find(item => item.key === lane.key && item.nodeUuid === lane.nodeUuid && item.taskId === lane.taskId)
    if (!row || row.spec.mode !== mode || row.spec.hours !== spec.hours
      || row.spec.step !== spec.step || row.spec.groupSize !== spec.groupSize) {
      return undefined
    }
    if (lane.unavailable || row.eventSession !== lane.eventSession || row.createdAt !== lane.createdAt
      || row.intervalSeconds !== lane.intervalSeconds
      || (lane.snapshot && row.snapshot && row.snapshot.taskIntervalMs !== lane.snapshot.taskIntervalMs)) {
      return undefined
    }
    return row
  }
  // An offscreen card may still hold the other mode's previous snapshot.
  // Never reinterpret its slot starts as samples of this projection.
  const compatible = lanes.map((lane) => {
    if (lane.snapshot && (lane.snapshot.spec?.mode !== mode || lane.snapshot.spec.hours !== spec.hours
      || lane.snapshot.spec.step !== spec.step || lane.snapshot.spec.groupSize !== spec.groupSize
      || lane.snapshot.nodeUuid !== lane.nodeUuid
      || lane.snapshot.taskId !== String(lane.taskId ?? 'all') || lane.unavailable)) {
      return { ...lane, snapshot: undefined }
    }
    const history = lane.snapshot?.history
    if (history?.length && history.length !== count)
      return { ...lane, snapshot: undefined }
    // Release/re-subscribe may straddle a request. Ignore a late result
    // only for this exact node, binding and query width; never join by name.
    const next = lane.snapshot
    const prior = previousLane(lane)?.snapshot
    const resubscribing = next?.status === 'pending' && !next.fetchedAt && !next.history.length
    if ((!next || resubscribing) && mode === 'events' && !lane.unavailable && prior?.history.length === count
      && prior.nodeUuid === lane.nodeUuid && prior.taskId === String(lane.taskId ?? 'all')) {
      return { ...lane, snapshot: prior }
    }
    if (next && prior && prior.nodeUuid === next.nodeUuid && prior.taskId === next.taskId
      && prior.history.length === count && prior.windowEnd - prior.windowStart === next.windowEnd - next.windowStart
      && (mode === 'events'
        ? prior.windowEnd > next.windowEnd || (prior.windowEnd === next.windowEnd && next.fetchedAt > 0 && prior.fetchedAt > next.fetchedAt)
        : prior.fetchedAt > next.fetchedAt && prior.windowEnd >= next.windowEnd)) {
      return { ...lane, snapshot: prior }
    }
    return lane
  })
  // Shift immediately at the same half-open boundary as the coordinator.
  // A late snapshot can fill overlapping history, never the new last slot.
  const grid = axis(now, spec)
  const { periods, columns, ticks, rangeLabel } = grid
  let rangeTitle = grid.rangeTitle
  const rows = compatible.map((lane, i) => {
    const prior = previousLane(lane)
    const row = projectLane(lane, periods, spec, online, missingLabel, mode === 'events' ? now : undefined, prior?.events)
    // Retained history is useful for the log, not proof of live sampling.
    if (!lanes[i]?.snapshot && mode === 'events' && lane.snapshot)
      return { ...row, eventPending: false, sample: 'waiting' as const }
    return row
  })
  const peak = Math.max(0, ...rows.flatMap(row => row.buckets.map(b => b.latency ?? 0)))
  const ceiling = Math.max(100, Math.ceil(peak / 20) * 20)
  const emptyState = eventConclusion(rows)
  const notes = new Set(rows.map(row => row.snapshot?.coverageNote).filter(Boolean))
  if (notes.size)
    rangeTitle += `；${[...notes].join('；')}`
  return { rows, periods, columns, ceiling, ticks, rangeTitle, rangeLabel: rangeLabel ?? (rows[0]?.state || '—'), emptyState }
}

// Stable sort preserves configured lane order for simultaneous incidents.
export function pingEvents(rows: PingRow[]) {
  const unique = new Map<string, PingEvent>()
  for (const row of rows) {
    for (const item of row.records)
      unique.set(item.id, item)
  }
  const items = [...unique.values()].sort((a, b) => b.period.start - a.period.start)
  return { items, periods: new Set(items.map(item => item.period.start)).size }
}
