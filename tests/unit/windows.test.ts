import type { NodeCardPingSample } from '../../src/types/node-card-ping'
import { expect, test } from 'bun:test'
import { combineTotals, probeTotals, readings, recordProbe } from '../../src/utils/cardProbeTotals'
import { timelineBands } from '../../src/utils/nodeCardPingCurve'
import { matchesPingEvent } from '../../src/utils/nodeCardPingModes'
import { normalizePingMetricSamples } from '../../src/utils/pingMetricSamples'
import { pingLossDisplay } from '../../src/utils/pingTaskSummary'
import { cardWindow, createCardPingWindow, getPingTimeBucketIndex } from '../../src/utils/pingTime'

test('native hours, refresh edges and equal-count modes', () => {
  const now = Date.parse('2026-07-25T00:01:10+08:00')
  for (const raw of [null, undefined, false, true, '', '2.5', 1.1, '0', '2h', '4 小时x', '1.0', 13]) {
    expect(cardWindow('timeline', raw).hours).toBe(3)
    expect(cardWindow('events', raw).hours).toBe(6)
  }
  for (const [hours, minutes, count] of [[1, 2, 30], [2, 2, 60], [3, 3, 60], [4, 4, 60], [6, 5, 72]] as const) {
    const step = minutes * 60000
    for (const value of [hours, String(hours), `${hours} 小时`]) {
      const spec = cardWindow('timeline', value)
      expect(spec).toMatchObject({ mode: 'timeline', bucketCount: count, columns: count, groupSize: 1, step, hours })
      const range = createCardPingWindow(now, spec)!
      expect(range.end).toBe(Date.parse('2026-07-25T00:00:00+08:00') + step)
      expect(range.start).toBe(range.end - hours * 3600000)
      expect(range.cutoff).toBe(now)
      expect(getPingTimeBucketIndex(range.start + step - 1, range)).toBe(0)
      expect(getPingTimeBucketIndex(range.start + step, range)).toBe(1)
      expect(getPingTimeBucketIndex(range.end, range)).toBeNull()
      expect(createCardPingWindow(range.end, spec)!.start).toBe(range.start + step)
    }
  }
  for (const hours of [1, 4, 6, 8, 10]) {
    const spec = cardWindow('events', `${hours} 小时`)
    expect(spec).toMatchObject({ columns: 20, groupSize: hours, bucketCount: hours * 20, step: 180000, hours })
    expect(spec.columns * spec.groupSize).toBe(spec.bucketCount)
    const range = createCardPingWindow(now, spec)!
    expect(range.cutoff).toBe(now)
    expect(range.end - range.start).toBe(hours * 3600000)
    expect(getPingTimeBucketIndex(range.start - 1, range)).toBeNull()
    expect(getPingTimeBucketIndex(range.start, range)).toBe(0)
    expect(getPingTimeBucketIndex(range.end - 1, range)).toBe(hours * 20 - 1)
    expect(getPingTimeBucketIndex(range.end, range)).toBeNull()
    expect(createCardPingWindow(range.end, spec)!.end).toBe(range.end + spec.step)
  }
  const equal = [2, 3, 4].map(hours => cardWindow('timeline', hours))
  expect(equal.map(spec => spec.columns)).toEqual([60, 60, 60])
  expect(new Set(equal.map(spec => JSON.stringify(spec))).size).toBe(3)
  expect(createCardPingWindow(now, cardWindow('events', 1))).toEqual(createCardPingWindow(now, cardWindow('classic')))
  expect(cardWindow('events', 1)).not.toEqual(cardWindow('classic'))
  expect(cardWindow('classic', 12).bucketCount).toBe(20)
  expect(cardWindow('timeline', 8).hours).toBe(3)
  expect(cardWindow('events', 2).hours).toBe(6)
})

test('legacy 12-hour event settings resolve to the native ten-hour window only', () => {
  const current = cardWindow('events', '10 小时')
  expect(current).toMatchObject({ hours: 10, step: 180000, groupSize: 10, bucketCount: 200, columns: 20 })
  for (const old of [12, '12', '12小时', '12 小时']) {
    expect(cardWindow('events', old)).toEqual(current)
    expect(cardWindow('timeline', old).hours).toBe(3)
    expect(cardWindow('classic', old).hours).toBe(1)
  }
  for (const raw of [undefined, null, true, 2, 9, 11, 13, 10.5, '12h', '12.0', '10 小时x', '010', '012', '十二小时'])
    expect(cardWindow('events', raw).hours).toBe(6)
})

test('twenty bars partition every real detail exactly once across midnight', () => {
  const end = Date.parse('2026-07-25T05:27:00+08:00')
  for (const hours of [1, 4, 6, 8, 10]) {
    const spec = cardWindow('events', hours)
    const range = createCardPingWindow(end - 1, spec)!
    const seen: number[] = []
    for (let bar = 0; bar < spec.columns; bar++) {
      for (let i = 0; i < spec.groupSize; i++) {
        const j = bar * hours + i
        expect(getPingTimeBucketIndex(range.start + j * 180000, range)).toBe(j)
        expect(getPingTimeBucketIndex(range.start + (j + 1) * 180000 - 1, range)).toBe(j)
        expect(Math.floor(j / spec.groupSize)).toBe(bar)
        seen.push(j)
      }
    }
    expect(seen).toEqual(Array.from({ length: 20 * hours }, (_, i) => i))
    expect(range.end).toBe(end)
  }
})

test('event highlighting uses contained periods for bars and exact times for details', () => {
  const origin = Date.parse('2026-07-24T23:51:00+08:00')
  // Identical labels on purpose: only absolute timestamps can disambiguate days.
  const span = (slot: number, count = 1) => ({
    start: origin + slot * 180000,
    end: origin + (slot + count) * 180000,
    label: '',
    full: '',
  })
  for (const hours of [1, 4, 6, 8, 10]) {
    const records = Array.from({ length: 20 * hours }, (_, i) => span(i))
    for (let i = 0; i < 20; i++) {
      const column = { ...span(i * hours, hours), detail: false }
      const hits = records.filter(period => matchesPingEvent(column, period))
      expect(hits).toEqual(records.slice(i * hours, (i + 1) * hours))
    }
  }
  const bar = { ...span(0, 10), detail: false }
  const detail = { ...span(3), detail: true }
  const rows = [span(10), span(9), span(3), span(3), span(0), span(-1)]
  expect(rows.filter(p => matchesPingEvent(bar, p))).toEqual(rows.slice(1, 5))
  expect(rows.filter(p => matchesPingEvent(detail, p))).toEqual(rows.slice(2, 4))
  expect(matchesPingEvent(detail, span(3, 0.5))).toBe(false)
  expect(matchesPingEvent(null, span(0))).toBe(false)
  expect(matchesPingEvent(bar, undefined)).toBe(false)
  expect(matchesPingEvent({ ...bar, end: bar.start }, span(0))).toBe(false)
  for (const record of [span(-0.5), span(9.5), span(2, 0), span(4, -1), span(480)])
    expect(matchesPingEvent(bar, record)).toBe(false)
})

function slot(latency: number | null, loss: number, totalCount: number) {
  const totals = probeTotals()
  recordProbe(totals, { latency, loss, totalCount } as NodeCardPingSample)
  return { totals }
}

test('weighted probes, unknown counts and partial outages', () => {
  const ok = slot(0, 0, 8)
  const outage = slot(null, 1, 8)
  const bar = readings(combineTotals([ok, ok, outage, ok, ok, ok]))
  expect(bar.latency).toBe(0)
  expect(bar.loss).toBeCloseTo(16.7, 1)
  expect(readings(outage.totals).loss).toBe(100)
  expect(readings(combineTotals([ok, slot(60, 0.5, 4)]))).toEqual({ latency: 12, loss: 100 * (2 / 12) })
  expect(readings(combineTotals([ok, slot(60, 0.5, 0)]))).toEqual({ latency: null, loss: null })
  expect(readings(slot(30, 0.9995, 2000).totals).loss).toBeLessThan(100)
  expect(readings(slot(0, 1, 2).totals).latency).toBe(0)
})

test('coarse records are not split, signed mean is recovered once, equal times deduplicate', () => {
  const time = '2026-07-25T12:00:00Z'
  const series = ['ping.latency_ms', 'ping.loss'].map((metric_key, i) => ({
    metric_key,
    entity_id: 'example',
    tags: { task_id: '1' },
    downsampled: true,
    count: 1,
    interval_seconds: 60,
    points: [{ time, value: i ? 0.5 : 9.5, count: 2 }],
  }))
  const options = { slotWidthMs: 180000, signedPingAverage: true, strictWeights: true }
  const result = normalizePingMetricSamples([...series, ...series], options)
  expect(result).toHaveLength(1)
  expect(result[0]).toMatchObject({ latency: 20, loss: 0.5, totalCount: 2 })
  expect(normalizePingMetricSamples(series.map(s => ({ ...s, interval_seconds: 300 })), options)).toHaveLength(0)
})

test('trend paint joins touching slots only; absence and partial readings are not incidents', () => {
  const start = Date.parse('2026-07-25T23:55:00+08:00')
  const period = (i: number) => ({ start: start + i * 300000, end: start + (i + 1) * 300000 })
  const loss = { mark: 'minor', severity: 'excellent', latency: 0, loss: 2.5, observed: true, confirmedMissing: false } as const
  const empty = { mark: 'waiting', severity: 'waiting', latency: null, loss: null, observed: false, confirmedMissing: false } as const
  const cells = [
    { ...loss, period: period(0) },
    { ...loss, mark: 'major', loss: 10, period: period(1) },
    { ...loss, period: period(3) },
    { ...loss, mark: 'ok', loss: 0, period: period(4) },
    { ...loss, period: period(5) },
    { ...loss, mark: 'outage', severity: 'unreachable', latency: null, loss: 100, period: period(6) },
    { ...empty, mark: 'missing', severity: 'no-sample', confirmedMissing: true, period: period(7) },
    { ...empty, period: period(8) },
    { ...empty, severity: 'excellent', observed: true, period: period(9) },
    { ...empty, severity: 'error', period: period(10) },
    { ...empty, period: undefined },
    { ...empty, severity: undefined, period: period(12) },
  ] as const
  const bands = timelineBands(cells, true)
  expect([...bands]).toEqual([
    [0, { state: 'loss', end: 2 }],
    [2, { state: 'loss', end: 3 }],
    [4, { state: 'loss', end: 5 }],
    [5, { state: 'outage', end: 6 }],
    [6, { state: 'missing', end: 7 }],
    [7, { state: 'waiting', end: 8 }],
    [11, { state: 'waiting', end: 12 }],
  ])
  expect(timelineBands(cells, false).has(11)).toBe(false)
  expect(timelineBands([], false).size).toBe(0)
  const partial = { ...loss, mark: 'major', latency: 23, loss: 40 } as const
  const mixed = [
    loss,
    { ...partial, latency: null },
    partial,
    { ...partial, loss: null },
    { ...partial, loss: 100 },
    { ...partial, severity: 'error' },
    partial,
  ] as const
  expect([...timelineBands(mixed.map((slot, i) => ({ ...slot, period: period(i) })), false)]).toEqual([
    [0, { state: 'loss', end: 1 }],
    [2, { state: 'loss', end: 3 }],
    [6, { state: 'loss', end: 7 }],
  ])
  for (const sample of [cells[0], cells[5], cells[6], cells[7]]) {
    const full = Array.from({ length: 72 }, (_, i) => ({ ...sample, period: period(i) }))
    const spans = timelineBands(full, true)
    expect(spans.size).toBe(1)
    expect(spans.get(0)?.end).toBe(72)
  }
})

test('loss ink follows the displayed decimal without classifying availability', () => {
  for (const [value, lossLabel, lossInk] of [
    [0, '0.0%', undefined],
    [0.001, '<0.1%', 'yellow'],
    [0.1, '0.1%', 'yellow'],
    [3.9, '3.9%', 'yellow'],
    [100 / 18, '5.6%', 'yellow'],
    [100 / 16, '6.3%', 'yellow'],
    [7.5, '7.5%', 'yellow'],
    [9.9, '9.9%', 'yellow'],
    [9.99, '<10%', 'yellow'],
    [10, '10.0%', 'yellow'],
    [10.049, '10.0%', 'yellow'],
    [10.051, '10.1%', 'orange'],
    [10.1, '10.1%', 'orange'],
    [500 / 18, '27.8%', 'orange'],
    [69.9, '69.9%', 'orange'],
    [69.949, '69.9%', 'orange'],
    [69.951, '70.0%', 'red'],
    [70, '70.0%', 'red'],
    [99.9, '99.9%', 'red'],
    [99.99, '>99.9%', 'red'],
    [100, '100%', 'red'],
  ] as const) {
    expect(pingLossDisplay(value)).toEqual({ lossLabel, lossInk })
  }
  for (const value of [null, undefined, -0.1, 101, Number.NaN, Infinity])
    expect(pingLossDisplay(value)).toEqual({ lossLabel: '—' })
})
