import type { Locator } from '@playwright/test'
import type { PingRpcTimelineEntry } from './fixtures/komari'
import { expect, test } from '@playwright/test'
import { installKomariFixture, PRIMARY_NODE_UUID } from './fixtures/komari'

const clockNow = '2026-07-25T00:11:40+08:00'
const end = Date.parse('2026-07-25T00:12:00+08:00')
const config = JSON.stringify({ schemaVersion: 3, global: { threeNetworkEnabled: true, taskIds: [101, 202, 303] }, nodes: {} })
const card = `[data-node-card-uuid="${PRIMARY_NODE_UUID}"] .ping-monitor`
const bound = { hideEarth: true, nodeCount: 1, clockNow, nodeCardPingDisplayConfigV3: config }

function hhmm(time: number) {
  return new Date(time + 8 * 3600000).toISOString().slice(11, 16)
}

// Check the rendered fill independently of the selection attribute. A hovered
// row outside a pinned interval must not get the generic button background.
async function expectLog(monitor: Locator, highlighted: boolean[], detailPinned = false) {
  const rows = monitor.locator('button.log-line')
  await expect(rows).toHaveCount(highlighted.length)
  const actual = await rows.evaluateAll(buttons => buttons.map((row) => {
    const fill = getComputedStyle(row).backgroundColor
    return {
      highlighted: row.getAttribute('data-highlighted') === 'true',
      pressed: row.getAttribute('aria-pressed'),
      painted: fill !== getComputedStyle(row.parentElement!).backgroundColor,
    }
  }))
  expect(actual).toEqual(highlighted.map(hit => ({
    highlighted: hit,
    pressed: String(hit && detailPinned),
    painted: hit,
  })))
}

function samples(count: number, allLost = false, step = 180000, until = end) {
  return [101, 202, 303].flatMap(taskId => Array.from({ length: count }, (_, i) => {
    const lost = allLost || (i === 2 && taskId === 202)
    return {
      taskId,
      time: new Date(until - (count - i) * step).toISOString(),
      latency: lost ? -1 : taskId === 101 ? 10 + i : 20 + i % 7,
      latencyCount: 3,
      loss: lost ? 1 : 0,
      lossCount: 3,
    }
  }))
}

for (const [mode, hoursList] of [['延迟趋势', [1, 2, 3, 4, 6]], ['事件表', [1, 4, 6, 8, 10]]] as const) {
  const trend = mode === '延迟趋势'
  for (const [i, hours] of hoursList.entries()) {
    test(`${mode} ${hours}h: request, real slots, ticks and cursor`, async ({ page, isMobile }) => {
      const step = trend ? [2, 2, 3, 4, 5][i]! * 60000 : 180000
      const count = trend ? [30, 60, 60, 60, 72][i]! : hours * 20
      const columns = trend ? count : 20
      const until = step === 300000 ? end + 180000 : end
      const start = until - hours * 3600000
      const now = until - 20000
      await page.setViewportSize({ width: isMobile ? (i % 2 ? 390 : 320) : (i % 2 ? 1366 : 820), height: 900 })
      const fixture = await installKomariFixture(page, {
        ...bound,
        clockNow: new Date(now).toISOString(),
        dark: Boolean(i % 2),
        nodeCardSize: (['mini', 'compact', 'comfortable', 'large'] as const)[i % 4],
        nodeCardPingDisplayMode: mode,
        nodeCardPingTrendHours: trend ? `${hours} 小时` : '4 小时',
        nodeCardPingEventHours: trend ? '6 小时' : hours,
        nodeCardPingFixture: { thirdSharedTask: true, metricSamples: samples(count, false, step, until) },
      })
      await page.goto('/')
      const monitor = page.locator(card)
      const lane = monitor.locator('[data-task="202"]')
      const plot = lane.getByRole('slider')
      await expect(monitor.locator('.range')).toContainText(`${hours} 小时`)
      await expect(plot).toHaveAttribute('aria-valuemax', String(columns))
      await expect(lane.locator('.ping-plot g[data-mark]')).toHaveCount(columns)
      await expect(lane.locator('.ping-plot g[data-mark="outage"]')).toHaveCount(1)
      if (trend) {
        await expect(plot.locator('[data-band="outage"]')).toHaveCount(1)
        await expect(plot.locator('svg text')).toHaveCount(0)
        await expect(plot.locator('[data-band="outage"] + path')).toHaveCount(1)
        await plot.press('Home')
        await plot.press('ArrowRight')
        await plot.press('ArrowRight')
        await expect(lane.locator('.latency .metric-value')).toHaveText('不可达')
        await plot.press('Enter')
        await expectPinnedMinutes(lane, step / 60000)
        await plot.press('Escape')
        await expect(lane.locator('.latency .metric-value')).not.toHaveText(/\dm$/)
        await expect(monitor.locator('.loss-recap, .recap-item')).toHaveCount(0)
        for (const task of await monitor.locator('.lane').all()) {
          expect(await task.evaluate(lane => getComputedStyle(lane).gridTemplateRows.split(' ').length)).toBe(2)
        }
      }
      else {
        await expect(plot.locator('[data-band]')).toHaveCount(0)
      }
      const query = fixture.timeline.find(item => item.method === 'public:queryMetrics'
        && (item.params.tags as { task_id?: string })?.task_id === '202')!.params
      expect(Date.parse(String(query.start))).toBe(start)
      expect(Date.parse(String(query.end))).toBe(now)
      expect(query.fill_empty).toBe(false)
      expect(query.hours).toBe(hours)
      expect(query.max_points).toBe(hours * 60)
      await expect(monitor.locator('.ticks span').first()).toHaveText(hhmm(start))
      await expect(monitor.locator('.ticks span').last()).toHaveText(hhmm(until))
      const firstLane = monitor.locator('[data-task="101"]')
      const clean = firstLane.getByRole('slider')
      await expect(clean.locator('g[data-mark="ok"]')).toHaveCount(columns)
      if (!trend)
        await expect(clean.locator('rect[data-latency]')).toHaveCount(20)
      // Exercise the real projection, not just the grid's arithmetic.
      // Every detail has a distinct latency and an absolute timestamp.
      await clean.press('Home')
      const stride = trend ? 1 : hours
      for (let bar = 0; bar < columns; bar++) {
        if (bar > 0)
          await clean.press('ArrowRight')
        const from = start + bar * stride * step
        await expect(monitor.locator('.range')).toContainText(`${hhmm(from)}–${hhmm(from + stride * step)}`)
        const expected = 10 + bar * stride + (stride - 1) / 2
        await expect(firstLane.locator('.number.latency')).toContainText(`${Math.round(expected)} ms`)
        if (!trend && (bar <= 3 || bar === columns - 1))
          await expectLog(monitor, [bar === Math.floor(2 / hours)])
        if (stride > 1) {
          const details = (await clean.getAttribute('aria-valuetext'))!.split('\n').slice(1)
          expect(details).toHaveLength(stride)
          for (let j = 0; j < stride; j++) {
            expect(details[j]).toContain(`${hhmm(from + j * step)} 至`)
            expect(details[j]).toContain(`· ${10 + bar * stride + j} ms`)
          }
        }
      }
      await expect(clean).toHaveAttribute('aria-valuenow', String(columns))
      await plot.press('Home')
      await plot.press('Enter')
      await expect(monitor.locator('.range')).toHaveAttribute('title', /2026-07-24/)
      if (!trend) {
        await expectLog(monitor, [hours > 2])
        await expect(plot).toHaveAttribute('title', '')
        await expect(plot.locator('svg title, [title]:not([title=""])')).toHaveCount(0)
        await expect(plot).toHaveAttribute('aria-valuetext', /2026-07-24/)
      }
      if (!trend && hours === 6) {
        await expect(lane.locator('.number.loss')).toContainText('16.7%')
        await expect(lane.locator('.outage-well')).toHaveCount(0)
        const record = monitor.locator('button.log-line')
        await expect(record).toHaveCount(1)
        await record.click()
        await expectLog(monitor, [true], true)
        await expect(monitor.locator('.range')).toContainText('18:18–18:21')
        await expect(lane.locator('.number.latency')).toContainText('不可达')
        await expect(lane.locator('.number.loss')).toContainText('100%')
        await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
        await monitor.locator('.unlock').click()
        await expectLog(monitor, [false])

        // The first column aggregates six real slots. Show only inline
        // readings visually, without losing its detailed accessible text.
        const position = await plot.evaluate(el => ({ x: el.clientWidth / 40, y: el.clientHeight / 2 }))
        if (!isMobile) {
          await lane.locator('.line-title').hover()
          await expect(page.locator('.node-card-ping-line-tooltip')).toBeVisible()
          await plot.hover({ position })
          await expect(page.locator('.node-card-ping-line-tooltip')).toHaveCount(0)
          await expect(monitor.locator('.cursor')).toHaveCount(3)
          await expect(monitor.locator('.range')).toContainText('18:12–18:30')
          await expect(lane.locator('.number.latency')).toContainText('23 ms')
          await expect(lane.locator('.number.loss')).toContainText('16.7%')
        }
        const selectBar = () => isMobile ? plot.tap({ position }) : plot.click({ position })
        await selectBar()
        await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
        await expect(plot).toHaveAttribute('title', '')
        await expect(plot).toHaveAttribute('aria-valuetext', /18:18 至 2026-07-24 18:21：100% · 不可达/)
        await expect(monitor.locator('.range')).toContainText('18:12–18:30')
        await selectBar()
        await expect(monitor.locator('.cursor.pinned')).toHaveCount(0)
        await expectLog(monitor, [false])
      }
    })
  }
}

test('an event column links multiple records but selecting one keeps its three-minute reading', async ({ page, isMobile }) => {
  const until = Date.parse('2026-07-25T06:09:00+08:00')
  const metricSamples = samples(120, false, 180000, until).map((row, i) => {
    const slot = i % 120
    const lost = row.taskId !== 202 ? 0 : slot === 79 ? 2 : slot === 78 || slot === 7 ? 1 : 0
    return { ...row, latency: (20 * (3 - lost) - lost) / 3, loss: lost / 3 }
  })
  await installKomariFixture(page, {
    ...bound,
    clockNow: new Date(until - 20000).toISOString(),
    nodeCardPingDisplayMode: '事件表',
    nodeCardPingEventHours: 6,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const plot = monitor.locator('[data-task="101"]').getByRole('slider')
  const loss = monitor.locator('[data-task="202"] .number.loss')
  const records = monitor.locator('button.log-line')
  const range = monitor.locator('.range')
  await expect(monitor.locator('.totals')).toHaveText('3 个时段 · 3 条记录')
  const position = await plot.evaluate(el => ({ x: 13.5 * el.clientWidth / 20, y: el.clientHeight / 2 }))
  if (!isMobile) {
    await plot.hover({ position })
    await expect(range).toContainText('04:03–04:21')
    await expect(loss).toHaveText('16.7%')
    await expect(monitor.locator('.cursor:not(.pinned)')).toHaveCount(3)
    await expectLog(monitor, [true, true, false])
    await monitor.locator('.report-title strong').hover()
    await expectLog(monitor, [false, false, false])
    await records.last().hover()
    await expect(range).toContainText('00:30–00:33')
    await expect(plot).toHaveAttribute('aria-valuenow', '2')
    await expectLog(monitor, [false, false, true])
  }
  if (isMobile)
    await plot.tap({ position })
  else
    await plot.click({ position })
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
  if (!isMobile) {
    await plot.hover({ position: { ...position, x: 2 } })
    await records.last().hover()
  }
  await expect(range).toContainText('04:03–04:21')
  await expect(loss).toHaveText('16.7%')
  await expectLog(monitor, [true, true, false])
  for (const [row, label, value] of [[1, '04:03–04:06', '33.3%'], [0, '04:06–04:09', '66.7%']] as const) {
    if (isMobile)
      await records.nth(row).tap()
    else
      await records.nth(row).click()
    await expect(range).toContainText(label)
    await expect(loss).toHaveText(value)
    await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
    await expect(plot).toHaveAttribute('aria-valuenow', '14')
    await expectLog(monitor, [row === 0, row === 1, false], true)
  }
  if (isMobile)
    await monitor.locator('.unlock').tap()
  else
    await page.keyboard.press('Escape')
  await expect(monitor.locator('.cursor')).toHaveCount(0)
  await expectLog(monitor, [false, false, false])
})

for (const [hours, slots, bar, label, expectedLoss] of [
  [6, [1, 33], 5, '01:45–02:03', '5.6%'],
  [1, [11, 12], 11, '05:48–05:51', '100%'],
] as const) {
  test(`event ${hours}h: an interior incident and an adjacent boundary never share a highlight`, async ({ page }) => {
    const until = Date.parse('2026-07-25T06:15:00+08:00')
    const count = hours * 20
    const incidentSlots: readonly number[] = slots
    const metricSamples = samples(count, false, 180000, until).map((row, i) => {
      const incident = row.taskId === 202 && incidentSlots.includes(i % count)
      const loss = incident ? hours === 1 ? 1 : 1 / 3 : 0
      return { ...row, latency: 20 - 21 * loss, loss }
    })
    await installKomariFixture(page, {
      ...bound,
      clockNow: new Date(until - 20000).toISOString(),
      nodeCardPingDisplayMode: '事件表',
      nodeCardPingEventHours: hours,
      nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const lane = monitor.locator('[data-task="202"]')
    const plot = lane.getByRole('slider')
    await expect(monitor.locator('.totals')).toHaveText('2 个时段 · 2 条记录')
    await plot.press('Home')
    for (let i = 0; i < bar; i++)
      await plot.press('ArrowRight')
    await expect(monitor.locator('.range')).toContainText(label)
    await expect(lane.locator('.number.loss')).toHaveText(expectedLoss)
    await expectLog(monitor, [hours === 6, hours === 1])
    await plot.press('Enter')
    await expectLog(monitor, [hours === 6, hours === 1])
    if (hours === 1) {
      await plot.press('ArrowRight')
      await expectLog(monitor, [true, false])
    }
    else {
      await monitor.locator('button.log-line').first().click()
      await expect(monitor.locator('.range')).toContainText('01:54–01:57')
      await expect(lane.locator('.number.loss')).toHaveText('33.3%')
      await expectLog(monitor, [true, false], true)
    }
  })
}

test('maximum event history keeps only the current page mounted', async ({ page }) => {
  await installKomariFixture(page, {
    ...bound,
    nodeCardPingDisplayMode: '事件表',
    nodeCardPingEventHours: '12 小时',
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples: samples(200, true) },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  await expect(monitor.locator('.totals')).toHaveText('200 个时段 · 600 条记录')
  await expect(monitor.locator('button.log-line')).toHaveCount(3)
  const plot = monitor.getByRole('slider').first()
  await plot.press('End')
  await plot.press('Enter')
  await expectLog(monitor, [true, true, true])
  await monitor.getByRole('button', { name: '下一页' }).click()
  await expect(monitor.locator('.pager span')).toHaveText('2 / 200')
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
  await expectLog(monitor, [true, true, true])
  await monitor.getByRole('button', { name: '上一页' }).click()
  await monitor.getByRole('button', { name: '下一页' }).evaluate((button) => {
    for (let i = 1; i < 200; i++)
      (button as HTMLButtonElement).click()
  })
  await expect(monitor.locator('.pager span')).toHaveText('200 / 200')
  await expectLog(monitor, [false, false, false])
  await plot.press('Home')
  await expectLog(monitor, [true, true, true])
  await plot.press('Enter')
  await expectLog(monitor, [false, false, false])
  await expect(monitor.locator('button.log-line')).toHaveCount(3)
  await expect(monitor.locator('button.log-line').first()).toContainText('14:12–14:15')
  await expect(monitor.getByRole('button', { name: '下一页' })).toBeDisabled()
})

test('aggregate remains distinct and bad settings fall back independently', async ({ page }) => {
  await installKomariFixture(page, {
    ...bound,
    nodeCardPingDisplayConfigV3: undefined,
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: '6h',
    nodeCardPingEventHours: false,
    nodeCardPingFixture: { metricSamples: samples(60) },
  })
  await page.goto('/')
  await expect(page.locator(card).getByRole('slider')).toHaveAttribute('aria-valuemax', '60')
  await expect(page.locator(card).locator('.wave').first()).toBeVisible()
})

test('switching durations rejects a late trend response and clears selection', async ({ page }) => {
  const fixture = await installKomariFixture(page, {
    ...bound,
    preserveStorageOnReload: true,
    nodeCardPingDisplayMode: '事件表',
    nodeCardPingTrendHours: '4 小时',
    nodeCardPingFixture: {
      thirdSharedTask: true,
      metricSamples: samples(120),
      metricQueryDelayMsByHours: { 4: 500 },
    },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const slider = monitor.getByRole('slider').first()
  await expect(slider).toHaveAttribute('aria-valuemax', '20')
  await slider.press('Home')
  await slider.press('Enter')
  await page.getByRole('button', { name: '延迟趋势', exact: true }).click()
  await expect(slider).toHaveAttribute('aria-valuemax', '60')
  await expect(monitor.locator('.unlock')).toHaveCount(0)
  await page.getByRole('button', { name: '事件表', exact: true }).click()
  await fixture.waitForPingRefreshSettled()
  await expect(slider).toHaveAttribute('aria-valuemax', '20')
  await expect(monitor.locator('.range')).toContainText('6 小时')
  await page.getByRole('button', { name: '传统卡片视图', exact: true }).click()
  await expect(page.locator(`[data-node-card-uuid="${PRIMARY_NODE_UUID}"] [data-node-ping-bars="latency"]`).first().locator('[data-node-ping-bar]')).toHaveCount(20)
  await page.reload()
  await expect(page.getByRole('button', { name: '传统卡片视图', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(fixture.getThemeSaveCount()).toBe(0)
})

test('trend groups all real minute readings and keeps the absolute selection across rollover', async ({ page }) => {
  const minute = (beforeEnd: number, latency: number, count: number) => ({
    taskId: 202,
    time: new Date(end - beforeEnd * 60000).toISOString(),
    latency,
    latencyCount: count,
    loss: latency < 0 ? 1 : 0,
    lossCount: count,
  })
  const metricSamples = samples(60).filter(row => row.taskId !== 202 || Date.parse(row.time) < end - 360000)
  // 00:06–00:09: five successes, one failure; 00:09 belongs to the next slot.
  metricSamples.push(minute(6, 10, 2), minute(5, -1, 1), minute(4, 30, 3), minute(3, 81, 1))
  const fixture = await installKomariFixture(page, {
    ...bound,
    fakeTimers: true,
    synchronizedPingClock: true,
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: 3,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const lane = monitor.locator('[data-task="202"]')
  const plot = lane.getByRole('slider')
  await expect(plot.locator('g[data-mark="major"]')).toHaveCount(1)
  await plot.press('End')
  await expect(lane.locator('.number.latency .metric-value')).toHaveText('81 ms')
  await plot.press('ArrowLeft')
  await plot.press('Enter')
  await expect(monitor.locator('.range')).toContainText('00:06–00:09')
  await expect(lane.locator('.number.latency .metric-value')).toHaveText('22 ms')
  await expect(lane.locator('.number.loss .metric-value')).toHaveText('16.7%')
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
  await fixture.fastForwardSynchronizedPingClock(20000)
  await fixture.waitForPingRefreshSettled()
  await expect(monitor.locator('.ticks span').last()).toHaveText('00:15')
  await expect(monitor.locator('.range')).toContainText('00:06–00:09')
  await expect(plot).toHaveAttribute('aria-valuenow', '58')
  await expect(lane.locator('.number.latency .metric-value')).toHaveText('22 ms')
})

test('different one-hour grids keep mode and task identities separate', async ({ page }) => {
  const fixture = await installKomariFixture(page, {
    ...bound,
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: 1,
    nodeCardPingEventHours: 1,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples: samples(20) },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const lane = monitor.locator('[data-task="202"]')
  await expect(lane.getByRole('slider')).toHaveAttribute('aria-valuemax', '30')
  await expect(lane.locator('.wave').first()).toBeVisible()
  await lane.getByRole('slider').press('Home')
  await lane.getByRole('slider').press('Enter')
  await expect(lane.locator('.number.latency .metric-value')).toHaveText('20 ms')
  fixture.setNodeCardPingFixture({
    metricSamples: samples(20).map(row => ({ ...row, latency: row.taskId === 202 ? 66 : 44, loss: 0 })),
  })
  await page.getByRole('button', { name: '事件表', exact: true }).click()
  await expect(monitor).toHaveAttribute('data-view', 'events')
  await expect(monitor.locator('.unlock')).toHaveCount(0)
  await expect(lane.getByRole('slider')).toHaveAttribute('aria-valuemax', '20')
  await expect(lane.locator('.number.latency .metric-value')).toHaveText('66 ms')
  await expect(monitor.locator('[data-task="101"] .number.latency')).toHaveText('44 ms')
  await expect(monitor.locator('button.log-line')).toHaveCount(0)
})

const overnightEnd = Date.parse('2026-07-25T05:27:00+08:00')
const overnight = {
  ...bound,
  clockNow: new Date(overnightEnd - 20000).toISOString(),
  nodeCardPingDisplayMode: '事件表',
  nodeCardPingEventHours: '10 小时',
} as const

// Subscribing starts the cold read. A pending pair also requests one
// follow-up read: 18 minutes of overlap plus the open three-minute slot.
// Check the entire sequence, including the exact bounds of that refresh.
function expectOvernightReads(reads: PingRpcTimelineEntry[], historyMinutes: number[]) {
  const cutoff = overnightEnd - 20000
  const first = overnightEnd - historyMinutes[0]! * 60000
  const middle = overnightEnd - 300 * 60000
  const spans = historyMinutes.map((points, i) => [
    i === 2 ? middle : first,
    i === 1 ? middle : cutoff,
    points,
  ])
  spans.push([overnightEnd - 21 * 60000, cutoff, 21])
  expect(reads.map(({ params }) => [
    Date.parse(String(params.start)),
    Date.parse(String(params.end)),
    params.max_points,
  ])).toEqual(spans)
}

function history() {
  return samples(200, false, 180000, overnightEnd).map((row, index) => {
    const slot = index % 200
    const lost = row.taskId === 202 && [59, 62, 69].includes(slot)
    return { ...row, latency: lost ? -1 : 10 + slot, loss: lost ? 1 : 0 }
  })
}

test('ten-hour upgrade: minute records, half-hour boundary and original three-minute pin', async ({ page }) => {
  const start = Date.parse('2026-07-24T19:27:00+08:00')
  const metricSamples = [101, 202, 303].flatMap(taskId => Array.from({ length: 600 }, (_, i) => {
    const lost = taskId === 202 && i >= 27 && i < 30
    return {
      taskId,
      time: new Date(start + i * 60000).toISOString(),
      latency: lost ? -1 : i < 30 ? 20 : 80,
      latencyCount: 2,
      loss: lost ? 1 : 0,
      lossCount: 2,
    }
  }))
  const fixture = await installKomariFixture(page, {
    ...overnight,
    preserveStorageOnReload: true,
    nodeCardPingEventHours: '12小时',
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const lane = monitor.locator('[data-task="202"]')
  const plot = lane.getByRole('slider')
  await expect(monitor.locator('.range')).toContainText('19:27–05:27 · 10 小时')
  await expect(monitor.locator('rect[data-latency]')).toHaveCount(60)
  const query = fixture.timeline.find(item => item.method === 'public:queryMetrics'
    && (item.params.tags as { task_id?: string })?.task_id === '202')!.params
  expect(query).toMatchObject({ hours: 10, max_points: 600, start: new Date(start).toISOString(), end: overnight.clockNow })
  await plot.press('Home')
  await expect(monitor.locator('.range')).toContainText('19:27–19:57')
  await expect(lane.locator('.number.loss')).toHaveText('10.0%')
  await expect(lane.locator('.number.latency')).toHaveText('20 ms')
  await plot.press('ArrowRight')
  await expect(monitor.locator('.range')).toContainText('19:57–20:27')
  await expect(lane.locator('.number.latency')).toHaveText('80 ms')
  await expect(lane.locator('.number.loss')).toHaveText('0.0%')
  await plot.press('End')
  await expect(monitor.locator('.range')).toContainText('04:57–05:27')
  await monitor.locator('button.log-line').filter({ hasText: '19:54–19:57' }).click()
  await expect(monitor.locator('.range')).toContainText('19:54–19:57')
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
  await expect(lane.locator('.number.loss')).toHaveText('100%')
  await expect(lane.locator('.number.latency')).toHaveText('不可达')
  await expect(monitor.locator('[data-task="101"] .number.latency')).toHaveText('20 ms')
  expect(fixture.getThemeSaveCount()).toBe(0)
  expect(fixture.getSavedThemeSettings().nodeCardPingEventHours).toBe('12小时')
  fixture.setThemeSetting('nodeCardPingEventHours', '10 小时')
  await page.reload()
  await expect(monitor.locator('.range')).toContainText('19:27–05:27 · 10 小时')
  await expect(monitor.locator('rect[data-latency]')).toHaveCount(60)
  await expect(monitor.locator('.unlock')).toHaveCount(0)
})

for (const single of [true, false]) {
  test(`early data repairs preserve task identity: ${single ? 'one bound task' : 'aggregate'}`, async ({ page }) => {
    const all = history().filter(row => row.taskId !== 303).map(row => ({ ...row, latency: row.taskId === 101 ? 0 : 100, loss: 0 }))
    const clipped = all.filter(row => row.taskId === 101 || Date.parse(row.time) >= overnightEnd - 8 * 3600000)
    const fixture = await installKomariFixture(page, {
      ...overnight,
      nodeCardPingDisplayConfigV3: single
        ? JSON.stringify({ schemaVersion: 3, global: { threeNetworkEnabled: false, taskIds: [202, null, null] }, nodes: {} })
        : undefined,
      nodeCardPingFixture: { metricSamples: all, metricRangeSamples: [{ minHours: 8.1, intervalSeconds: 60, samples: clipped }] },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const slider = monitor.getByRole('slider')
    await expect(slider.locator('g[data-mark="ok"]')).toHaveCount(20)
    await slider.press('Home')
    await expect(monitor.locator('.number.latency')).toHaveText(single ? '100 ms' : '50 ms')
    await fixture.waitForPingRefreshSettled()
    const queries = fixture.timeline.filter(item => item.method === 'public:queryMetrics' && item.params.fill_empty === false)
    expectOvernightReads(queries, [600, 300])
    for (const query of queries)
      expect((query.params.tags as { task_id?: string })?.task_id).toBe(single ? '202' : undefined)
  })
}

test('pinned overview matches visible incidents by absolute time across midnight, paging and refresh', async ({ page }) => {
  const until = Date.parse('2026-07-25T05:21:00+08:00')
  const metricSamples = samples(200, false, 180000, until).map((row, i) => {
    const lost = row.taskId === 202 && [89, 91, 93, 94, 99, 100].includes(i % 200)
    return { ...row, latency: lost ? -1 : 20, loss: lost ? 1 : 0 }
  })
  const fixture = await installKomariFixture(page, {
    ...overnight,
    clockNow: new Date(until - 20000).toISOString(),
    fakeTimers: true,
    synchronizedPingClock: true,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const plot = monitor.getByRole('slider').first()
  await expect(monitor.locator('.totals')).toHaveText('6 个时段 · 6 条记录')
  await plot.press('Home')
  for (let i = 0; i < 9; i++)
    await plot.press('ArrowRight')
  await plot.press('Enter')
  await expect(monitor.locator('.range')).toContainText('23:51–00:21')
  await expectLog(monitor, [false, true, true])
  await monitor.getByRole('button', { name: '下一页' }).click()
  await expectLog(monitor, [true, true, false])
  await fixture.fastForwardSynchronizedPingClock(21000)
  await fixture.waitForPingRefreshSettled()
  await expect(monitor.locator('.ticks span').last()).toHaveText('05:24')
  await expect(monitor.locator('.range')).toContainText('23:51–00:21')
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
  await expectLog(monitor, [true, true, false])
  await monitor.getByRole('button', { name: '上一页' }).click()
  await expectLog(monitor, [false, true, true])
  await page.mouse.click(1, 1)
  await expect(monitor.locator('.cursor')).toHaveCount(0)
  await expectLog(monitor, [false, false, false])
})

test('first outage, closed gaps and an open final period are not interchangeable', async ({ page }) => {
  const metricSamples = history().filter((row, i) => row.taskId !== 202 || ![25, 26, 199].includes(i % 200))
  const first = metricSamples.find(row => row.taskId === 202)!
  first.latency = -1
  first.loss = 1
  await installKomariFixture(page, {
    ...overnight,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const plot = monitor.locator('[data-task="202"]').getByRole('slider')
  await expect(monitor.locator('.totals')).toHaveText('6 个时段 · 6 条记录')
  await expect(plot.locator('g[data-mark]').first()).toHaveAttribute('data-mark', 'outage')
  await expect(plot.locator('g[data-mark]').last()).toHaveAttribute('data-mark', 'waiting')
  await plot.press('End')
  await expect(plot).toHaveAttribute('aria-valuetext', /05:24 至 .*05:27：—$/)
  await monitor.getByRole('button', { name: '下一页' }).click()
  await expect(monitor.locator('button.log-line').last()).toContainText('19:27–19:30')
  await expect(monitor.locator('button.log-line').filter({ hasText: '无采样' })).toHaveCount(2)
  await plot.press('Home')
  await expectLog(monitor, [false, false, true])
  await plot.press('ArrowRight')
  await expectLog(monitor, [false, false, false])
  await plot.press('ArrowRight')
  await expectLog(monitor, [true, true, false])
  await monitor.locator('button.log-line').first().focus()
  await expectLog(monitor, [true, false, false])
})

test('overnight incidents in adjacent and shared columns remain independently selectable', async ({ page }) => {
  await installKomariFixture(page, {
    ...overnight,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples: history() },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const plot = monitor.locator('[data-task="202"]').getByRole('slider')
  await expect(monitor.locator('.totals')).toHaveText('3 个时段 · 3 条记录')
  await expect(plot.locator('g[data-mark="outage"]')).toHaveCount(2)
  await expect(plot.locator('rect[data-latency]')).toHaveCount(20)
  await plot.press('Home')
  await expect(monitor.locator('.range')).toContainText('19:27–19:57')
  await plot.press('End')
  await expect(monitor.locator('.range')).toContainText('04:57–05:27')
  for (const [period, bar, value] of [['22:54–22:57', 7, 79], ['22:33–22:36', 7, 72], ['22:24–22:27', 6, 69]] as const) {
    await monitor.locator('button.log-line').filter({ hasText: period }).click()
    await expect(monitor.locator('.range')).toContainText(period)
    await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
    await expect(plot).toHaveAttribute('aria-valuenow', String(bar))
    await expect(monitor.locator('[data-task="202"] .number.loss')).toHaveText('100%')
    await expect(monitor.locator('[data-task="101"] .number.latency')).toHaveText(`${value} ms`)
  }
})

test('request crossing the 600-minute precision edge cannot move the clock backwards', async ({ page }) => {
  const full = history()
  const received = overnightEnd + 1000
  const fixture = await installKomariFixture(page, {
    ...overnight,
    fakeTimers: true,
    synchronizedPingClock: true,
    nodeCardPingFixture: {
      thirdSharedTask: true,
      metricSamples: full,
      metricRangeSamples: [{
        before: received - 600 * 60000,
        intervalSeconds: 300,
        samples: full.map(row => ({ ...row, latency: 999 })),
      }],
    },
  })
  const resume = fixture.pausePingResponses()
  try {
    const oldRequest = page.waitForRequest((req) => {
      if (req.method() !== 'POST' || !req.url().endsWith('/rpc2'))
        return false
      const data = req.postDataJSON()
      return data.method === 'public:queryMetrics' && data.params.max_points === 600
    })
    await page.goto('/')
    await oldRequest
    await fixture.fastForwardSynchronizedPingClock(21000)
  }
  finally {
    resume()
  }
  await fixture.waitForPingRefreshSettled()
  const monitor = page.locator(card)
  await expect(monitor.locator('.range')).toContainText('19:30–05:30 · 10 小时')
  const plot = monitor.locator('[data-task="101"]').getByRole('slider')
  await expect(plot.locator('rect[data-latency]')).toHaveCount(20)
  expect(fixture.timeline.some(q => q.params.max_points === 600 && q.responseAt === received
    && Date.parse(String(q.params.start)) === overnightEnd - 600 * 60000)).toBe(true)
  await plot.press('Home')
  await expect(plot).toHaveAttribute('aria-valuetext', /19:30 至 .*19:33：0\.0% · 11 ms/)
  await plot.press('End')
  await expect(plot).toHaveAttribute('aria-valuetext', /05:27 至 .*05:30：—$/)
  await expect(monitor.locator('.totals')).toHaveText('3 个时段 · 3 条记录')
})

for (const hours of [9, 9.75, 10, 12]) {
  test(`10h history: use every precise slot when the minute tier lasts ${hours} hours`, async ({ page }) => {
    const full = history()
    const fixture = await installKomariFixture(page, {
      ...overnight,
      nodeCardPingFixture: {
        thirdSharedTask: true,
        metricSamples: full,
        metricRangeSamples: [{
          before: overnightEnd - hours * 3600000,
          intervalSeconds: 300,
          samples: full.map(row => ({ ...row, latency: 999 })),
        }],
      },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const lane = monitor.locator('[data-task="101"]')
    await expect(monitor.locator('.totals')).toHaveText('3 个时段 · 3 条记录')
    await expect(lane.locator('rect[data-latency]')).toHaveCount(Math.ceil(Math.min(hours, 10) * 2))
    const plot = lane.getByRole('slider')
    await plot.press('Home')
    const details = []
    for (let i = 0; i < 20; i++) {
      details.push(...(await plot.getAttribute('aria-valuetext'))!.split('\n').slice(1))
      if (i < 19)
        await plot.press('ArrowRight')
    }
    expect(details).toHaveLength(200)
    const offset = Math.max(0, 10 - hours) * 20
    expect(details.slice(0, offset).every(text => text.endsWith('：—'))).toBe(true)
    for (let i = offset; i < 200; i++)
      expect(details[i]).toContain(`· ${10 + i} ms`)
    const reads = fixture.timeline.filter(item => item.method === 'public:queryMetrics'
      && (item.params.tags as { task_id?: string })?.task_id === '101')
    expect(reads.filter(item => Date.parse(String(item.params.start)) < overnightEnd - 3600000).length).toBeLessThanOrEqual(13)
  })
}

for (const source of ['clipped', 'coarse', 'retention'] as const) {
  test(`10h history: distinguish ${source} from a confirmed empty slot`, async ({ page }) => {
    const full = history()
    const recent = full.filter(row => Date.parse(row.time) >= overnightEnd - 8 * 3600000)
    const retained = source === 'retention'
    const fixture = await installKomariFixture(page, {
      ...overnight,
      fakeTimers: true,
      synchronizedPingClock: true,
      pingRecordPreserveTime: retained ? 8 : 720,
      nodeCardPingFixture: {
        thirdSharedTask: true,
        metricSamples: retained ? recent : full,
        metricRangeSamples: [{
          minHours: 8.1,
          intervalSeconds: source === 'coarse' ? 300 : 60,
          samples: source === 'coarse' ? full.map(row => ({ ...row, latency: 999 })) : recent,
        }],
      },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const plot = monitor.locator('[data-task="101"]').getByRole('slider')
    await expect(monitor.locator('.totals')).toHaveText('3 个时段 · 3 条记录')
    await expect(monitor.locator('rect[data-latency]')).toHaveCount(3 * (retained ? 16 : 20))
    await expect(monitor.locator('g[data-mark="missing"]')).toHaveCount(0)
    const reads = () => fixture.timeline.filter(item => item.method === 'public:queryMetrics'
      && (item.params.tags as { task_id?: string })?.task_id === '101')
    await fixture.waitForPingRefreshSettled()
    const initial = reads()
    expectOvernightReads(initial, retained ? [480] : source === 'coarse' ? [600, 300, 300] : [600, 300])
    const first = overnightEnd - (retained ? 8 : 10) * 3600000
    expect(Date.parse(String(initial[0]!.params.start))).toBe(first)
    if (!retained) {
      expect(Date.parse(String(initial[1]!.params.start))).toBe(first)
      expect(Date.parse(String(initial[1]!.params.end))).toBe(overnightEnd - 5 * 3600000)
    }
    await plot.press('Home')
    await expect(plot).toHaveAttribute('aria-valuetext', retained ? /19:27.*：—/ : /19:27[^：\r\n]*：.*· 10 ms/)
    if (retained) {
      for (let i = 0; i < 4; i++) {
        await expect(plot.locator('g[data-mark]').nth(i).locator('rect[data-latency]')).toHaveCount(0)
        await plot.press('ArrowRight')
      }
      const fifth = (await plot.getAttribute('aria-valuetext'))!.split('\n').slice(1)
      expect(fifth).toHaveLength(10)
      expect(fifth.filter(text => text.endsWith('：—'))).toHaveLength(0)
      expect(fifth[0]).toContain('21:27 至')
      expect(fifth[0]).toContain('· 50 ms')
    }
    await plot.press('End')
    await plot.press('Enter')
    await fixture.fastForwardSynchronizedPingClock(20000)
    await fixture.waitForPingRefreshSettled()
    await expect(monitor.locator('.ticks span').last()).toHaveText('05:30')
    await expect(monitor.locator('.range')).toContainText('04:57–05:27')
    await fixture.fastForwardSynchronizedPingClock(90000)
    await fixture.waitForPingRefreshSettled()
    const warm = reads().slice(initial.length)
    expect(warm.length).toBeGreaterThan(0)
    for (const read of warm) {
      const start = Date.parse(String(read.params.start))
      expect(start % 180000).toBe(0)
      expect(start).toBeGreaterThanOrEqual(overnightEnd - 24 * 60000)
    }
  })
}

test('equal 60-point trends change step, range and readings with the setting', async ({ page }) => {
  const fixture = await installKomariFixture(page, {
    ...bound,
    preserveStorageOnReload: true,
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingFixture: { thirdSharedTask: true },
  })
  for (const hours of [2, 3, 4, 2]) {
    const step = hours * 60000
    fixture.setThemeSetting('nodeCardPingTrendHours', hours)
    fixture.setNodeCardPingFixture({ metricSamples: samples(60, false, step).map(row => ({ ...row, latency: hours * 10, loss: 0 })) })
    await page.goto('/')
    const monitor = page.locator(card)
    const plot = monitor.getByRole('slider').first()
    await expect(plot).toHaveAttribute('aria-valuemax', '60')
    await expect(monitor.locator('.range')).toContainText(`${hours} 小时`)
    await expect(monitor.locator('.unlock')).toHaveCount(0)
    await expect(plot.locator('g[data-mark="ok"]')).toHaveCount(60)
    await plot.press('End')
    await plot.press('Enter')
    await expect(monitor.locator('.range')).toContainText(`${hhmm(end - step)}–00:12`)
    await expect(monitor.locator('.number.latency .metric-value').first()).toHaveText(`${hours * 10} ms`)
  }
})

// Keep each real viewport transition and all nine positions. A touch
// project should report the failing width independently of earlier taps.
const trendWidths = [
  { from: undefined, width: 1366 },
  { from: 1366, width: 390 },
  { from: 390, width: 320 },
]
for (const { dark, from, width } of [false, true].flatMap(dark => trendWidths.map(view => ({ ...view, dark })))) {
  test(`six-hour background spans, colours and per-slot input (dark=${dark}, width=${width})`, async ({ page, isMobile }) => {
    if (from)
      await page.setViewportSize({ width: from, height: 900 })
    const until = end + 180000
    const metricSamples = samples(72, false, 300000, until).flatMap((row, i) => {
      const slot = i % 72
      if (slot === 44 || slot === 45)
        return []
      const lost = [0, 32, 33, 71].includes(slot)
      const partial = (slot >= 30 && slot <= 38) || slot === 55
      return [{ ...row, latency: lost ? -1 : partial ? 9.5 : 20, loss: lost ? 1 : partial ? 0.5 : 0, latencyCount: 2, lossCount: 2 }]
    })
    await installKomariFixture(page, {
      ...bound,
      dark,
      clockNow: new Date(until - 20000).toISOString(),
      nodeCardPingDisplayMode: '延迟趋势',
      nodeCardPingTrendHours: 6,
      nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const lane = monitor.locator('[data-task="202"]')
    const plot = lane.getByRole('slider')
    await expect(plot.locator('g[data-mark]')).toHaveCount(72)
    await expect(plot.locator('g[data-mark="outage"]')).toHaveCount(4)
    await expect(plot.locator('g[data-mark="missing"]')).toHaveCount(2)
    await expect(plot.locator('g[data-mark="major"]')).toHaveCount(8)
    await expect(monitor.locator('.loss-recap, .recap-item')).toHaveCount(0)
    await expect(plot.locator('radialGradient, ellipse, [data-band="loss"], [id$="-glow"]')).toHaveCount(0)
    const ink = {
      loss: dark ? 'rgb(255, 145, 104)' : 'rgb(192, 65, 12)',
      outage: dark ? 'rgb(255, 77, 85)' : 'rgb(140, 9, 33)',
      missing: dark ? 'rgb(255, 144, 156)' : 'rgb(181, 41, 67)',
      dots: dark ? 'rgb(185, 204, 217)' : 'rgb(65, 95, 121)',
      area: dark ? 'rgb(87, 202, 255)' : 'rgb(40, 159, 206)',
    }
    const segments = [
      ['outage', 0, 1],
      ['outage', 32, 34],
      ['missing', 44, 46],
      ['outage', 71, 72],
    ] as const
    const patterns = await monitor.locator('.ping-plot pattern').evaluateAll(list => list.map(p => p.id))
    expect(new Set(patterns).size).toBe(3)
    const pattern = plot.locator('pattern')
    await expect(pattern).toHaveAttribute('width', '6')
    await expect(pattern).toHaveAttribute('height', '6')
    await expect(pattern.locator('rect')).toHaveCSS('fill', ink.missing)
    await expect(pattern.locator('rect')).toHaveCSS('fill-opacity', '0.13')
    await expect(pattern.locator('path')).toHaveCSS('stroke', ink.missing)
    await expect(pattern.locator('path')).toHaveCSS('stroke-opacity', '0.88')
    await expect(pattern.locator('path')).toHaveAttribute('stroke-width', '1.1')
    const reference = `#${await pattern.getAttribute('id')}`
    const paths = (kind: string) => plot.locator(`[data-stroke="${kind}"] .wave`)
    const trace = (kind: string) => paths(kind).evaluateAll(list => list.map(el => el.getAttribute('d')))
    const normal = await trace('normal')
    expect(normal.length).toBe(3)
    await expect(paths('normal').first()).not.toHaveCSS('stroke', 'rgb(255, 0, 0)')
    const ranges = {
      normal: [[0, 30], [32, 34], [39, 55], [56, 72]],
      loss: [[30, 32], [34, 39]],
      isolated: [[55, 56]],
    }
    for (const [kind, spans] of Object.entries(ranges)) {
      const clip = plot.locator(`clipPath[id$="-${kind}"]`)
      await expect(plot.locator(`[data-stroke="${kind}"]`)).toHaveAttribute('clip-path', `url(#${await clip.getAttribute('id')})`)
      const limits = await clip.locator('rect').evaluateAll(rects => rects.map((r) => {
        const x = Number(r.getAttribute('x'))
        return [x, x + Number(r.getAttribute('width'))].map(v => Math.round(v * 72 / 400))
      }))
      expect(limits).toEqual(spans)
      expect(await trace(kind)).toEqual(normal)
      const stroke = paths(kind).first()
      if (kind !== 'normal')
        await expect(stroke).toHaveCSS('stroke', 'rgb(255, 0, 0)')
      await expect(stroke).toHaveCSS('stroke-width', '1.55px')
      await expect(stroke).toHaveAttribute('vector-effect', 'non-scaling-stroke')
    }
    const ids = await monitor.locator('.ping-plot defs [id]').evaluateAll(items => items.map(el => el.id))
    expect(new Set(ids).size).toBe(ids.length)
    const blocks = plot.locator('[data-band="outage"]')
    await expect(blocks).toHaveCount(3)
    await expect(plot.locator('svg text')).toHaveCount(0)
    const base = plot.locator('linearGradient[id$="-base"]')
    const fade = plot.locator('linearGradient[id$="-fade"]')
    const stops = (ramp: Locator) => ramp.locator('stop').evaluateAll(list => list.map(el =>
      [Number(el.getAttribute('offset')), Number(el.getAttribute('stop-opacity')), getComputedStyle(el).stopColor]))
    expect(await stops(base)).toEqual([[0, 0.10, ink.dots], [0.5, 0.14, ink.dots], [1, 0.08, ink.dots]])
    expect(await stops(fade)).toEqual([[0, 0.38, ink.area], [0.32, 0.27, ink.area], [0.74, 0.115, ink.area], [1, 0.012, ink.area]])
    const area = plot.locator('svg > path[fill]')
    await expect(area).toHaveCount(3)
    for (const [i, [left, right]] of ([[1, 32], [34, 44], [46, 71]] as const).entries()) {
      const x = 400 * left / 72
      expect(normal[i]).toMatch(`M${x} `)
      expect(normal[i]?.endsWith(` H${400 * right / 72}`)).toBe(true)
      await expect(area.nth(i)).toHaveAttribute('fill', `url(#${await fade.getAttribute('id')})`)
      await expect(area.nth(i)).toHaveAttribute('d', `${normal[i]} V${43 * 35.65 / 36} H${x} Z`)
    }
    const dots = plot.locator('[data-band="outage"] + path')
    await expect(dots).toHaveCount(3)
    const backing = `#${await base.getAttribute('id')}`
    await test.step(`resize to ${width}px and inspect every marked transition`, async () => {
      await page.setViewportSize({ width, height: 900 })
      await plot.scrollIntoViewIfNeeded()
      await expect.poll(() => blocks.nth(1).evaluate(el =>
        Math.abs(el.getBoundingClientRect().width * 36 - el.closest('svg')!.getBoundingClientRect().width))).toBeLessThan(0.01)
      for (const dot of await dots.all()) {
        await expect(dot).toHaveCSS('fill', dark ? 'rgb(255, 170, 54)' : 'rgb(181, 109, 0)')
        await expect(dot).toHaveCSS('stroke', 'none')
        await expect(dot).toHaveCSS('fill-opacity', '1')
        await expect(dot).toHaveCSS('pointer-events', 'none')
        await expect.poll(() => dot.evaluate((el) => {
          const bounds = el.previousElementSibling!.getBoundingClientRect()
          const host = el.closest('.ping-plot')!
          const track = host.getBoundingClientRect()
          const missing = host.querySelector('[data-band="missing"]')!.getBoundingClientRect()
          const grid = el.getBoundingClientRect()
          const cols = Math.max(1, Math.floor(bounds.width / 5.6))
          const rows = 5
          const points = el.getAttribute('d')!.split('M').length - 1
          const dx = bounds.width / cols
          const dy = bounds.height / rows
          const original = track.height * 0.75
          const originalStep = original / (original > 18 ? 4 : 2)
          const diameter = 2 * Math.min(1.13, 0.245 * dx, 0.23 * originalStep, dy / 2)
          return Math.max(
            Math.abs(points - cols * rows),
            Math.abs(missing.top - track.top - track.height * 2 / 43),
            Math.abs(missing.bottom - track.top - track.height * 41 / 43),
            Math.abs(bounds.top - missing.top),
            Math.abs(bounds.bottom - missing.bottom),
            Math.abs(grid.width - bounds.width + dx - diameter),
            Math.abs(grid.height - bounds.height + dy - diameter),
            Math.abs(grid.left + grid.right - bounds.left - bounds.right),
            Math.abs(grid.top + grid.bottom - bounds.top - bounds.bottom),
          )
        })).toBeLessThan(0.05)
      }
      const paint = await plot.evaluate((el) => {
        const bounds = el.getBoundingClientRect()
        return Array.from(el.querySelectorAll('[data-band]'), (item) => {
          const r = item.getBoundingClientRect()
          const css = getComputedStyle(item)
          return {
            state: item.getAttribute('data-band'),
            left: (r.left - bounds.left) * 72 / bounds.width,
            right: (r.right - bounds.left) * 72 / bounds.width,
            fill: css.fill,
            alpha: Number(css.fillOpacity),
            hit: css.pointerEvents,
          }
        }).sort((a, b) => a.left - b.left)
      })
      expect(paint).toHaveLength(segments.length)
      for (const [i, [state, start, end]] of segments.entries()) {
        const item = paint[i]!
        expect(item).toMatchObject({ state, hit: 'none' })
        if (state === 'missing')
          expect(item.fill).toContain(reference)
        else
          expect(item.fill).toContain(backing)
        expect(item.alpha).toBe(1)
        expect(item.left).toBeCloseTo(start, 2)
        expect(item.right).toBeCloseTo(end, 2)
      }
      // Scroll and establish actionability through Playwright once. On
      // touch, verify the same stable surface and hit point before each
      // subsequent native tap, without re-scrolling an unchanged plot.
      const surface = await plot.boundingBox()
      expect(surface).not.toBeNull()
      for (const [slot, state, value] of [
        [0, 'outage', '不可达'],
        [30, 'loss', '50.0%'],
        [32, 'outage', '不可达'],
        [33, 'outage', '不可达'],
        [34, 'loss', '50.0%'],
        [44, 'missing', '无采样'],
        [45, 'missing', '无采样'],
        [55, 'loss', '50.0%'],
        [71, 'outage', '不可达'],
      ] as const) {
        const position = await plot.evaluate((el, i) => ({ x: (i + 0.5) * el.clientWidth / 72, y: el.clientHeight / 2 }), slot)
        if (isMobile && slot !== 0) {
          await expect(plot).toBeVisible()
          await expect(plot).toBeEnabled()
          const box = await plot.boundingBox()
          expect(box).toEqual(surface)
          const x = box!.x + position.x
          const y = box!.y + position.y
          expect(await plot.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), { x, y })).toBe(true)
          await page.touchscreen.tap(x, y)
        }
        else if (isMobile) {
          await plot.tap({ position })
        }
        else {
          await plot.hover({ position })
        }
        await expect(plot).toHaveAttribute('aria-valuenow', String(slot + 1))
        await expect(monitor.locator('.cursor')).toHaveCount(3)
        expect(await plot.getAttribute('aria-valuetext')).toContain(value)
        await expect(lane.locator('.loss .metric-value')).toHaveCSS('color', ink[state])
        if (slot === 32) {
          const [title] = await readings(lane.locator('.latency .metric-value'))
          expect(title!.color).toBe(ink.outage)
          expect(title!.text).toBe(isMobile ? '不可达 10m' : '不可达')
          for (const record of await readings(blocks.or(dots)))
            expect(record.opacity).toBe(title!.opacity)
        }
        await expect(plot.locator('circle, .symbol, .trend-gap, .trend-outage, .bar-outage')).toHaveCount(0)
        const selected = await plot.locator('.cursor').evaluate((el) => {
          const extent = el.parentElement!.getBoundingClientRect()
          const box = el.getBoundingClientRect()
          return (box.left + box.width / 2 - extent.left) * 72 / extent.width
        })
        expect(selected).toBeCloseTo(slot + 0.5, 1)
      }
      await plot.press('Home')
      await expect(plot).toHaveAttribute('aria-valuenow', '1')
      await plot.press('End')
      await expect(plot).toHaveAttribute('aria-valuenow', '72')
      await plot.press('Escape')
    })
  })
}

// A single set of paired minute probes, independent of the active grid.
// Offset zero is 07:45. A different client really tries and fails at those times.
const trendEnd = Date.parse('2026-07-25T10:45:00+08:00')
const edge = trendEnd - 180 * 60000
const peer = '00000000-0000-4000-8000-000000000002'
const trendOptions = {
  ...bound,
  nodeCardPingDisplayMode: '延迟趋势',
  nodeCardPingTrendHours: 3,
  clockNow: new Date(trendEnd - 20000).toISOString(),
  preserveStorageOnReload: true,
} as const

function minuteHistory(startGap = 0, recovery = 51) {
  return [101, 202, 303].flatMap(taskId => Array.from({ length: 360 }, (_, i) => {
    const m = i - 180
    const stopped = (m >= startGap && m < recovery) || (m >= 159 && m < 175)
    const sample = { taskId, time: new Date(edge + m * 60000 + 30000).toISOString(), latencyCount: 1, lossCount: 1 }
    const failed = taskId === 303 && m === 115
    const latency = taskId === 101 ? 17 : taskId === 202 ? 6 : 15
    return [
      { ...sample, client: peer, loss: stopped ? 1 : 0, latency: stopped ? -1 : 5 },
      ...(stopped ? [] : [{ ...sample, client: PRIMARY_NODE_UUID, latency: failed ? -1 : latency, loss: failed ? 1 : 0 }]),
    ]
  }).flat())
}

test('cold leading gap, independent failed probes and overlapping trend windows', async ({ page }) => {
  const fixture = await installKomariFixture(page, {
    ...trendOptions,
    nodeCount: 2,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples: minuteHistory() },
  })
  const monitor = page.locator(card)
  const first = monitor.getByRole('slider').first()
  for (const hours of [3, 6, 3]) {
    const before = fixture.timeline.length
    fixture.setThemeSetting('nodeCardPingTrendHours', hours)
    await page.goto('/')
    await expect(monitor.locator('.range')).toContainText(hours === 3 ? '07:45–10:45' : '04:45–10:45')
    const expected: [number, number][] = hours === 3 ? [[0, 17], [53, 58]] : [[36, 46], [68, 71]]
    const count = hours === 3 ? 60 : 72
    for (const id of [101, 202, 303]) {
      const plot = monitor.locator(`[data-task="${id}"]`).getByRole('slider')
      await expect(plot.locator('[data-band="missing"]')).toHaveCount(2)
      const marks = await plot.locator('g[data-mark]').evaluateAll(items => items.map(item => item.getAttribute('data-mark')))
      expect(marks).toHaveLength(count)
      for (const [i, mark] of marks.entries()) {
        const missing = expected.some(([from, until]) => i >= from && i < until)
        const mixed = id === 303 && i === (hours === 3 ? 38 : 59)
        expect(mark).toBe(missing ? 'missing' : mixed ? 'major' : 'ok')
      }
      const gaps = await plot.locator('[data-band="missing"]').evaluateAll((items, count) => items.map((item) => {
        const x = Number(item.getAttribute('x'))
        return [x, x + Number(item.getAttribute('width'))].map(v => Math.round(v * count / 400))
      }), count)
      expect(gaps).toEqual(expected)
      await expect(plot.locator('[data-stroke="normal"] .wave')).toHaveCount(hours === 3 ? 2 : 3)
      if (id === 303)
        await expect(plot.locator('[data-stroke="isolated"] .wave')).toHaveCount(hours === 3 ? 2 : 3)
    }
    const checks = fixture.timeline.slice(before).filter(item =>
      item.method === 'public:queryMetrics' && Date.parse(String(item.params.start)) === edge - 3600000)
    expect(checks).toHaveLength(hours === 3 ? 3 : 0)
    if (hours === 3) {
      await first.press('Home')
      await first.press('Enter')
      await expect(monitor.locator('.range')).toContainText('07:45–07:48')
      await expect(monitor.locator('.number .metric-value')).toHaveText(Array.from<string>({ length: 6 }).fill('无采样'))
      await expect(monitor.locator('.outage-outline')).toHaveCount(0)
      for (let i = 0; i < 17; i++)
        await first.press('ArrowRight')
      await expect(monitor.locator('.range')).toContainText('08:36–08:39')
      await expect(monitor.locator('.latency .metric-value')).toHaveText(['17 ms', '6 ms', '15 ms'])
      await first.press('Escape')
      const remote = page.locator(`[data-node-card-uuid="${peer}"] .ping-monitor [data-task="101"]`)
      await remote.scrollIntoViewIfNeeded()
      await expect(remote.locator('[data-band="outage"]')).toHaveCount(2)
      const slider = remote.getByRole('slider')
      await slider.press('Home')
      await slider.press('Enter')
      await expectPinnedMinutes(remote, 51)
      await slider.press('End')
      await slider.press('ArrowLeft')
      await slider.press('ArrowLeft')
      await expectPinnedMinutes(remote, 15)
      await slider.press('ArrowRight')
      await expect(remote.locator('.loss .metric-value')).toHaveText('33.3%')
      await expect(remote.locator('.latency .metric-value')).toHaveText('5 ms')
      await slider.press('Escape')
    }
    else {
      const lane = monitor.locator('[data-task="303"]')
      const slider = lane.getByRole('slider')
      await slider.press('End')
      for (let i = 0; i < 12; i++)
        await slider.press('ArrowLeft')
      await expect(monitor.locator('.range')).toContainText('09:40–09:45')
      await expect(lane.locator('.loss .metric-value')).toHaveText('20.0%')
      await slider.press('Escape')
    }
  }
})

test('a gap already in progress, a zero on recovery, no probes at all, and a still-open tail', async ({ page }) => {
  const metricSamples = minuteHistory(-30)
    .filter(s => s.client === PRIMARY_NODE_UUID)
    .filter((s) => {
      const time = Date.parse(s.time)
      if (s.taskId === 202)
        return time < edge
      if (s.taskId === 303)
        return time >= edge // New binding: no probe before the first visible result.
      return time < trendEnd - 180000
    })
    .map(s => s.taskId === 101 && Date.parse(s.time) >= edge && Date.parse(s.time) < edge + 3600000
      ? { ...s, latency: 0 }
      : s)
  await installKomariFixture(page, {
    ...trendOptions,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples, legacy: 'selected-empty' },
  })
  await page.goto('/')
  const lane = (id: number) => page.locator(card).locator(`[data-task="${id}"]`)
  const marks = (id: number) => lane(id).locator('g[data-mark]')
  await expect(marks(101).first()).toHaveAttribute('data-mark', 'missing')
  await expect(marks(101).last()).toHaveAttribute('data-mark', 'waiting')
  await expect(lane(202).locator('g[data-mark="missing"]')).toHaveCount(59)
  await expect(marks(202).last()).toHaveAttribute('data-mark', 'waiting')
  await expect(lane(202).locator('.wave, [data-band="outage"]')).toHaveCount(0)
  await expect(marks(303).nth(17)).toHaveAttribute('data-mark', 'ok')
  await expect(marks(303).first()).toHaveAttribute('data-mark', 'waiting')
  const slider = lane(101).getByRole('slider')
  await slider.press('Home')
  await slider.press('Enter')
  for (let i = 0; i < 17; i++)
    await slider.press('ArrowRight')
  await expect(lane(101).locator('.latency .metric-value')).toHaveText('0 ms')
  await expect(lane(202).locator('.latency .metric-value')).toHaveText('无采样')
  await expect(lane(303).locator('.latency .metric-value')).toHaveText('15 ms')
})

test('a single earlier record, a failed read or a missing task in the lookback cannot confirm absence', async ({ page }) => {
  const metricSamples = minuteHistory().filter(s => s.client === PRIMARY_NODE_UUID
    && (s.taskId !== 101 || Date.parse(s.time) >= edge - 60000))
  const fixture = await installKomariFixture(page, {
    ...trendOptions,
    nodeCardPingFixture: {
      thirdSharedTask: true,
      metricSamples,
      metricErrorWhenTaggedTaskIds: [202],
      legacy: 'error',
      metricRangeSamples: [
        { before: edge, intervalSeconds: 60, samples: metricSamples.filter(s => s.taskId === 101) },
      ],
    },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  await expect(monitor.locator('[data-task="101"] g[data-mark]').nth(17)).toHaveAttribute('data-mark', 'ok')
  await expect(monitor.locator('[data-task="303"] g[data-mark]').nth(17)).toHaveAttribute('data-mark', 'ok')
  await fixture.waitForPingRefreshSettled()
  for (const id of [101, 202, 303]) {
    const marks = monitor.locator(`[data-task="${id}"] g[data-mark]`)
    await expect(marks.first()).toHaveAttribute('data-mark', 'waiting')
  }
})

for (const source of ['retention cut', 'coarse anchor'] as const) {
  test(`trend: ${source} leaves the left edge unknown`, async ({ page }) => {
    const metricSamples = minuteHistory()
    const fixture = await installKomariFixture(page, {
      ...trendOptions,
      pingRecordPreserveTime: source === 'retention cut' ? 2 : 720,
      nodeCardPingFixture: {
        thirdSharedTask: true,
        metricSamples,
        metricRangeSamples: [{ before: edge, intervalSeconds: 300, samples: metricSamples }],
      },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const plot = monitor.getByRole('slider').first()
    await expect(plot.locator('g[data-mark]').nth(20)).toHaveAttribute('data-mark', 'ok')
    await expect(plot.locator('g[data-mark]').first()).toHaveAttribute('data-mark', 'waiting')
    await expect(plot.locator('g[data-mark]').nth(53)).toHaveAttribute('data-mark', 'missing')
    const lookedBack = fixture.timeline.some(item => item.method === 'public:queryMetrics' && Date.parse(String(item.params.start)) < edge)
    expect(lookedBack).toBe(source === 'coarse anchor')
  })
}

for (const [hours, minutes, count] of [[1, 2, 30], [2, 2, 60], [3, 3, 60], [4, 4, 60], [6, 5, 72]] as const) {
  test(`trend ${hours}h: the first closed gap uses its own grid across midnight`, async ({ page }) => {
    const step = minutes * 60000
    const until = Date.parse('2026-07-25T00:00:00+08:00') + step
    const start = until - count * step
    const metricSamples = samples(count + 2, false, step, until)
      .filter(s => Date.parse(s.time) < start || Date.parse(s.time) >= start + 2 * step)
    await installKomariFixture(page, {
      ...trendOptions,
      clockNow: new Date(until - 20000).toISOString(),
      nodeCardPingTrendHours: hours,
      nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const plot = monitor.getByRole('slider').first()
    const marks = plot.locator('g[data-mark]')
    await expect(marks).toHaveCount(count)
    await expect(marks.nth(0)).toHaveAttribute('data-mark', 'missing')
    await expect(marks.nth(1)).toHaveAttribute('data-mark', 'missing')
    await expect(marks.nth(2)).toHaveAttribute('data-mark', 'ok')
    await expect(plot.locator('[data-band="missing"]')).toHaveCount(1)
    await plot.press('Home')
    await expect(monitor.locator('.range')).toContainText(`${hhmm(start)}–${hhmm(start + step)}`)
  })
}

// A lane also contains a clock, waveform and info icon with fill="none".
// Match only direct area children and validate every continuous run.
async function expectTrendAreas(lane: Locator, count: number, spans: [number, number][]) {
  const svg = lane.getByRole('slider').locator(':scope > svg')
  await expect(svg).toHaveCount(1)
  await expect(svg).toHaveAttribute('viewBox', '0 0 400 43')
  const fade = svg.locator(':scope > defs > linearGradient[id$="-fade"]')
  await expect(fade).toHaveCount(1)
  const id = await fade.getAttribute('id')
  expect(id).toBeTruthy()
  expect(await fade.evaluate(el => document.getElementById(el.id) === el)).toBe(true)
  await expect(fade.locator('stop')).toHaveCount(4)
  const areas = svg.locator(':scope > path[fill]')
  await expect(areas).toHaveCount(spans.length)
  const strokes = svg.locator(':scope > g[data-stroke]')
  if (!spans.length) {
    await expect(svg.locator('.wave, text')).toHaveCount(0)
    return areas
  }
  expect(await strokes.count()).toBeGreaterThan(0)
  for (const layer of await strokes.all()) {
    const paths = layer.locator('path.wave')
    await expect(paths).toHaveCount(spans.length)
    for (const [i, [start, end]] of spans.entries()) {
      const d = await paths.nth(i).getAttribute('d')
      const left = 400 * start / count
      expect(d).toBeTruthy()
      expect(d?.startsWith(`M${left} `)).toBe(true)
      expect(d?.endsWith(` H${400 * end / count}`)).toBe(true)
      await expect(areas.nth(i)).toHaveAttribute('fill', `url(#${id})`)
      await expect(areas.nth(i)).toHaveAttribute('d', `${d} V${43 * 35.65 / 36} H${left} Z`)
    }
  }
  return areas
}

async function expectPinnedMinutes(lane: Locator, minutes: number) {
  const label = lane.locator('.latency .metric-value')
  const plot = lane.getByRole('slider')
  await expect(label).toHaveText(`不可达 ${minutes}m`)
  await expect(label).toHaveCSS('white-space', 'nowrap')
  await expect(label).toHaveCSS('text-shadow', 'none')
  await expect(label).toHaveCSS('-webkit-text-stroke-width', '0px')
  await expect(label).toHaveCSS('filter', 'none')
  await expect(lane.locator('.loss .metric-value')).toHaveText('100%')
  await expect(plot.locator('svg text')).toHaveCount(0)
  expect(await plot.getAttribute('aria-valuetext')).toContain(`不可达 ${minutes}m`)
  await expect.poll(() => label.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const row = el.closest('.lane')!
    const bounds = row.getBoundingClientRect()
    const loss = row.querySelector('.loss')!.getBoundingClientRect()
    const percentage = row.querySelector('.loss .metric-value')!
    const icon = row.querySelector('.latency svg')!.getBoundingClientRect()
    const info = row.querySelector('.node-card-ping-info-trigger')!.getBoundingClientRect()
    return getComputedStyle(el).color === getComputedStyle(percentage).color
      && box.left >= bounds.left && icon.right <= box.left && box.right <= loss.left
      && loss.right <= info.left && info.right <= bounds.right && el.scrollWidth <= el.clientWidth + 1
      && Math.abs(box.top + box.bottom - loss.top - loss.bottom) < 2
  })).toBe(true)
  return expectOutagePin(plot)
}

async function expectOutagePin(plot: Locator) {
  const frame = plot.locator('.outage-outline')
  await expect(frame).toHaveCount(1)
  await expect(plot.locator('.cursor.pinned')).toHaveCSS('box-shadow', 'none')
  await expect.poll(() => frame.evaluate((el) => {
    const bounds = el.closest('svg')!.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const block = el.parentElement!.querySelector('[data-band="outage"]')!
    const ink = block.getBoundingClientRect()
    const lane = el.closest('.lane')!.getBoundingClientRect()
    // Both elements are on the layer that cancels the SVG's X/Y scaling.
    const half = Number.parseFloat(getComputedStyle(el).strokeWidth) / 2
    const pen = Number.parseFloat(getComputedStyle(block).strokeWidth) / 2
    return Math.min(
      box.left - lane.left - half,
      lane.right - box.right - half,
      box.top - bounds.top - half,
      bounds.bottom - box.bottom - half,
      ink.left - box.left - pen - half,
      box.right - ink.right - pen - half,
      ink.top - box.top - pen - half,
      box.bottom - ink.bottom - pen - half,
    )
  })).toBeGreaterThan(0)
  await expect(frame).toHaveCSS('pointer-events', 'none')
  return frame.boundingBox()
}

test('one outage outline spans the run on its own lane while the cursor stays on the selected cell', async ({ page, isMobile }) => {
  const until = Date.parse('2026-07-25T09:36:00+08:00')
  const metricSamples = samples(30, false, 120000, until).flatMap((row, i) => {
    const index = i % 30
    const inRun = index >= 24 && index < 29
    if (row.taskId === 202 && inRun)
      return []
    const loss = row.taskId === 303 && inRun ? 1 : row.taskId === 101 && index === 27 ? 0.5 : 0
    return [{ ...row, latency: 149 * (1 - loss) - loss, loss, latencyCount: 2, lossCount: 2 }]
  })
  await installKomariFixture(page, {
    ...bound,
    clockNow: new Date(until - 20000).toISOString(),
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: 1,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const lane = monitor.locator('[data-task="303"]')
  const plot = lane.getByRole('slider')
  await expect(plot.locator('[data-band="outage"] + path')).toHaveCount(1)
  await expect(plot.locator('svg text')).toHaveCount(0)
  const other = monitor.locator('[data-task="101"]')
  await expect(other.locator('[data-stroke="isolated"] .wave')).toHaveCSS('stroke', 'rgb(255, 0, 0)')
  const position = await plot.evaluate(el => ({ x: el.clientWidth * 28.5 / 30, y: el.clientHeight / 2 }))
  if (!isMobile) {
    await plot.hover({ position })
    await expect(lane.locator('.latency .metric-value')).toHaveText('不可达')
    await expect(monitor.locator('.outage-outline')).toHaveCount(0)
  }
  if (isMobile)
    await plot.tap({ position })
  else
    await plot.click({ position })
  await expect(monitor.locator('.range')).toContainText('09:32–09:34')
  await expect(monitor.locator('.outage-outline')).toHaveCount(1)
  const box = await expectOutagePin(plot)
  for (const index of [28, 27, 26, 25, 24]) {
    if (index !== 28)
      await plot.press('ArrowLeft')
    if (index === 27) {
      await expect(monitor.locator('.range')).toContainText('09:30–09:32')
      await expect(other.locator('.loss .metric-value')).toHaveText('50.0%')
    }
    await expect(plot).toHaveAttribute('aria-valuenow', String(index + 1))
    await expect(monitor.locator('[data-task="202"] .loss .metric-value')).toHaveText('无采样')
    await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
    expect(await expectPinnedMinutes(lane, 10)).toEqual(box)
    const center = await plot.locator('.cursor').evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const plot = el.parentElement!.getBoundingClientRect()
      return (rect.left + rect.width / 2 - plot.left) * 30 / plot.width
    })
    expect(center).toBeCloseTo(index + 0.5, 1)
  }
  await plot.press('End')
  await expect(monitor.locator('.outage-outline')).toHaveCount(0)
  await expect(plot.locator('.cursor.pinned')).not.toHaveCSS('box-shadow', 'none')
  await plot.click({ position })
  await expectOutagePin(plot)
  await plot.click({ position })
  await expect(monitor.locator('.cursor.pinned, .outage-outline')).toHaveCount(0)
})

test('trend stroke clips follow measured loss and pinned outage durations fit narrow headers', async ({ page }) => {
  const until = end + 180000
  const metricSamples = samples(72, false, 300000, until).map((row, i) => {
    const slot = i % 72
    // One lane has a short interruption; a different one straddles midnight.
    const outage = row.taskId === 303 ? slot >= 61 && slot < 71 : row.taskId === 202 && [1, 3].includes(slot)
    const partial = row.taskId === 101 && (slot === 0 || slot === 71)
    const ms = slot === 0 ? 0 : slot === 36 ? 82 : 20
    const loss = outage ? 1 : partial ? 0.025 : 0
    return { ...row, latency: ms * (1 - loss) - loss, loss, latencyCount: 40, lossCount: 40 }
  })
  await installKomariFixture(page, {
    ...bound,
    clockNow: new Date(until - 20000).toISOString(),
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: 6,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const clips = monitor.locator('[data-task="101"] clipPath[id$="-isolated"] rect')
  await expect(clips).toHaveCount(2)
  await expect(clips.first()).toHaveAttribute('x', '0')
  expect(Number(await clips.last().getAttribute('x'))).toBeCloseTo(71 * 400 / 72, 4)
  const short = monitor.locator('[data-task="202"] [data-band="outage"]')
  const long = monitor.locator('[data-task="303"] [data-band="outage"]')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 850 })
    await expect(short).toHaveCount(2)
    await expect(short.first()).toHaveCSS('fill-opacity', '1')
    await expect(monitor.locator('.ping-plot svg text')).toHaveCount(0)
    await expect(long).toBeVisible()
    const shortLane = monitor.locator('[data-task="202"]')
    const longLane = monitor.locator('[data-task="303"]')
    const shortPlot = shortLane.getByRole('slider')
    await shortPlot.press('Home')
    await shortPlot.press('ArrowRight')
    await shortPlot.press('Enter')
    await expectPinnedMinutes(shortLane, 5)
    await expect(short.first().locator('..').locator('path')).toHaveCount(1)
    await shortPlot.press('End')
    await shortPlot.press('ArrowLeft')
    await expect(longLane.locator('.latency .metric-value')).toHaveText('不可达')
    await expect(monitor.locator('.outage-outline')).toHaveCount(0)
    await longLane.getByRole('slider').press('Enter')
    await expectPinnedMinutes(longLane, 50)
    await expect(long.locator('..').locator('path')).toHaveCount(1)
    await expect(long).toHaveCSS('stroke', 'none')
    await shortPlot.press('Escape')
  }
  await monitor.locator('[data-task="101"]').getByRole('slider').press('Home')
  await expect(monitor.locator('[data-task="101"] .latency .metric-value')).toHaveText('0 ms')
  await expect(monitor.locator('[data-task="101"] .loss .metric-value')).toHaveText('2.5%')
})

test('dense trend strokes preserve separate times, line breaks and per-cell targets', async ({ page }) => {
  const until = Date.parse('2026-07-25T07:20:00+08:00')
  // Thirteen pairs, one further pair and eight individual incidents.
  const dense = new Set([40, 42, 44, 46, 49, 50, 52, 60, 67, 69])
  for (let i = 0; i < 39; i += 3) {
    dense.add(i)
    dense.add(i + 1)
  }
  const known = new Map([[49, 175], [50, 171], [67, 174], [69, 175]])
  const metricSamples = samples(72, false, 300000, until).flatMap((row, i) => {
    const slot = i % 72
    if (row.taskId === 303 && [19, 71].includes(slot))
      return []
    const outage = row.taskId === 101 ? slot === 18 : row.taskId === 303 && [16, 18].includes(slot)
    const partial = row.taskId === 101 ? slot === 17 : row.taskId === 202 && dense.has(slot)
    const fraction = row.taskId === 101 ? 0.4 : 0.2
    const loss = outage ? 1 : partial ? fraction : 0
    const mean = row.taskId === 303 && slot === 17 ? 0 : known.get(slot) ?? 160
    // The server's signed rollup includes -1 for failed probes.
    return [{ ...row, latency: mean * (1 - loss) - loss, loss, latencyCount: 5, lossCount: 5 }]
  })
  await installKomariFixture(page, {
    ...bound,
    clockNow: new Date(until - 20000).toISOString(),
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: 6,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const lane = monitor.locator('[data-task="202"]')
  const plot = lane.getByRole('slider')
  await expect(plot.locator('g[data-mark="major"]')).toHaveCount(36)
  await expect(plot.locator('clipPath:is([id$="-isolated"], [id$="-loss"]) rect')).toHaveCount(22)
  const strong = plot.locator('clipPath[id$="-isolated"] rect')
  await expect(strong).toHaveCount(1)
  expect(Number(await strong.getAttribute('x'))).toBeCloseTo(60 * 400 / 72, 4)
  await expect(plot.locator('clipPath[id$="-loss"] rect')).toHaveCount(21)
  await expect(lane.locator('.loss-count')).toContainText('36')
  const other = monitor.locator('[data-task="303"]')
  await expect(other.locator('[data-band="missing"]')).toHaveCount(1)
  await expect(other.locator('[data-band="waiting"]')).toHaveCount(1)
  const isolated = other.locator('[data-stroke="normal"] path.wave').nth(1)
  const left = 400 * 17 / 72
  const single = `M${left} 36 H${400 / 72 * 17.5} H100`
  await expect(isolated).toHaveAttribute('d', single)
  const areas = await expectTrendAreas(other, 72, [[0, 16], [17, 18], [20, 71]])
  await expect(areas.nth(1)).toHaveAttribute('d', `${single} V${43 * 35.65 / 36} H${left} Z`)
  const span = await isolated.evaluate(el => (el as SVGPathElement).getTotalLength())
  expect(span).toBeCloseTo(400 / 72, 4)

  await plot.press('Home')
  await plot.press('Enter')
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
  const first = monitor.locator('[data-task="101"]')
  for (let i = 0; i < 72; i++) {
    if (i)
      await plot.press('ArrowRight')
    await expect(plot).toHaveAttribute('aria-valuenow', String(i + 1))
    if (i === 17) {
      await expect(first.locator('.latency .metric-value')).toHaveText('160 ms')
      await expect(first.locator('.loss .metric-value')).toHaveText('40.0%')
      await expect(other.locator('.latency .metric-value')).toHaveText('0 ms')
    }
    if (i === 18)
      await expect(first.locator('.latency .metric-value')).toHaveText('不可达')
    if (known.has(i)) {
      await expect(lane.locator('.latency .metric-value')).toHaveText(`${known.get(i)} ms`)
      await expect(lane.locator('.loss .metric-value')).toHaveText('20.0%')
    }
    if (i === 68) {
      await expect(plot.locator('g[data-mark]').nth(i)).toHaveAttribute('data-mark', 'ok')
      await expect(lane.locator('.loss .metric-value')).toHaveText('0.0%')
    }
  }
  await plot.press('Escape')
  const select = async (slot: number) => {
    const position = await plot.evaluate((el, i) => ({ x: (i + 0.5) * el.clientWidth / 72, y: el.clientHeight / 2 }), slot)
    await plot.click({ position })
  }
  await select(67)
  await expect(monitor.locator('.range')).toContainText('06:55–07:00')
  await select(69)
  await expect(monitor.locator('.range')).toContainText('07:05–07:10')
  await select(69)
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(0)
})

function readings(targets: Locator) {
  return targets.evaluateAll(nodes => nodes.map((el) => {
    const css = getComputedStyle(el)
    let opacity = 1
    for (let node: Element | null = el; node; node = node.parentElement)
      opacity *= Number(getComputedStyle(node).opacity)
    return { text: el.textContent?.trim(), color: css.color, fill: css.webkitTextFillColor, opacity }
  }))
}

test('adjacent outage and gap match the event readings after a live theme switch', async ({ page }) => {
  const metricSamples = samples(60).flatMap((row, i) => {
    if (row.taskId !== 202)
      return [row]
    const slot = i % 60
    if (slot === 57)
      return []
    return [{ ...row, latency: slot === 56 ? -1 : 24, loss: slot === 56 ? 1 : 0 }]
  })
  await installKomariFixture(page, {
    ...bound,
    dark: false,
    nodeCardPingDisplayMode: '事件表',
    nodeCardPingEventHours: 1,
    nodeCardPingTrendHours: 3,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const lane = monitor.locator('[data-task="202"]')
  const plot = lane.getByRole('slider')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const reference = async () => {
    const outage = monitor.locator('button.log-line[data-mark="outage"] > :nth-child(n+3)')
    const gap = monitor.locator('button.log-line[data-mark="missing"] > :nth-child(n+3)')
    await expect(outage).toHaveText(['不可达', '100%'])
    await expect(gap).toHaveText(['无采样', '无采样'])
    return { outage: await readings(outage), gap: await readings(gap) }
  }
  const light = await reference()
  await button('深色模式').click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  const dark = await reference()
  expect(dark.outage[0]!.color).not.toBe(light.outage[0]!.color)
  expect(dark.gap[0]!.color).not.toBe(light.gap[0]!.color)

  await button('延迟趋势').click()
  await expect(lane.locator('.recap-item')).toHaveCount(0)
  const metrics = lane.locator('.number .metric-value')
  for (const expected of [dark, light]) {
    if (expected === light)
      await button('浅色模式').click()
    await expect(plot.locator('[data-band="outage"]')).toHaveCount(1)
    await plot.press('End')
    for (let i = 0; i < 3; i++)
      await plot.press('ArrowLeft')
    await plot.press('Enter')
    await expect(plot).toHaveAttribute('aria-valuenow', '57')
    await expectPinnedMinutes(lane, 3)
    await expect.poll(() => readings(metrics)).toEqual([
      { ...expected.outage[0], text: '不可达 3m' },
      expected.outage[1],
    ])
    await plot.press('ArrowRight')
    await expect(plot).toHaveAttribute('aria-valuenow', '58')
    await expect.poll(() => readings(metrics)).toEqual(expected.gap)
    await plot.press('Escape')
  }
})

// Task 101 loses 15,000 of 600,000 probes in four slots (2.5% overall).
// Keep the event table's two reference values on its first page.
for (const [dark, colorVisionFriendly] of [[false, false], [true, false], [false, true], [true, true]] as const) {
  test(`trend percentages use event colours (dark=${dark}, accessible=${colorVisionFriendly})`, async ({ page, isMobile }) => {
    const losses = new Map([
      [101, new Map([[0, 8000], [1, 2750], [57, 250], [59, 4000]])],
      [202, new Map([[54, 999], [55, 1000]])],
      [303, new Map([[56, 1540], [58, 1020]])],
    ])
    const metricSamples = samples(60).map((row, i) => {
      const loss = (losses.get(row.taskId)?.get(i % 60) ?? 0) / 10000
      return { ...row, latency: 24 * (1 - loss) - loss, loss, latencyCount: 10000, lossCount: 10000 }
    })
    await installKomariFixture(page, {
      ...bound,
      dark,
      colorVisionFriendly,
      nodeCardPingDisplayMode: '事件表',
      nodeCardPingEventHours: 1,
      nodeCardPingTrendHours: 3,
      nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const log = monitor.locator('button.log-line strong')
    await expect(log).toHaveText(['40.0%', '10.2%', '2.5%'])
    const [high, major, minor] = await readings(log)
    expect(high!.color).toBe(major!.color)
    expect(major!.color).not.toBe(minor!.color)
    await page.getByRole('button', { name: '延迟趋势', exact: true }).click()
    const lane = monitor.locator('[data-task="101"]')
    const plot = lane.getByRole('slider')
    const metric = lane.locator('.loss .metric-value')
    const value = (task: number) => monitor.locator(`[data-task="${task}"] .loss .metric-value`)
    await expect.poll(() => readings(metric)).toEqual([minor])
    await expect(monitor.locator('.recap-item')).toHaveCount(0)
    await plot.press('End')
    for (const [slot, task, reading] of [
      [59, 101, high],
      [58, 303, major],
      [57, 101, minor],
      [56, 303, { ...major, text: '15.4%' }],
      [55, 202, { ...minor, text: '10.0%' }],
      [54, 202, { ...minor, text: '<10%' }],
    ] as const) {
      if (slot !== 59)
        await plot.press('ArrowLeft')
      await expect.poll(() => readings(value(task))).toEqual([reading])
    }
    await plot.press('Home')
    await expect(metric).toHaveText('80.0%')
    await expect(metric).toHaveCSS('color', dark ? 'rgb(255, 77, 85)' : 'rgb(140, 9, 33)')
    await expect(lane.locator('.latency .metric-value')).toHaveText('24 ms')
    await plot.press('Escape')

    const position = await plot.evaluate(el => ({ x: el.clientWidth * 59.5 / 60, y: el.clientHeight / 2 }))
    if (isMobile) {
      await plot.tap({ position })
    }
    else {
      await plot.hover({ position })
      await expect.poll(() => readings(metric)).toEqual([high])
      await plot.click({ position })
      await page.mouse.move(1, 1)
    }
    await expect(plot.locator('.cursor.pinned')).toHaveCount(1)
    await expect.poll(() => readings(metric)).toEqual([high])
    await monitor.locator('.unlock').click()
    await expect.poll(() => readings(metric)).toEqual([minor])
  })
}

for (const hours of [6, 10]) {
  test(`event ${hours}h: weighted ink is independent of the worst symbol, pin and page`, async ({ page, isMobile }) => {
    const count = hours * 20
    const metricSamples = samples(count).map((row, index) => {
      const offset = count - (index % count)
      // The last column contains 1/16, 5/18 and 1/18. In the 10h view
      // one whole failed cell out of ten gives exactly 10.0%, not 100%.
      const probes = hours === 6 && row.taskId === 101 && offset === 1 ? 1 : 3
      const failed = offset === 1 ? (hours === 10 || row.taskId !== 303 ? probes : 1) : hours === 6 && offset === 2 && row.taskId === 202 ? 2 : 0
      const loss = failed / probes
      const ms = row.taskId === 101 ? 182 : row.taskId === 202 ? 178 : 189
      return { ...row, latency: ms * (1 - loss) - loss, loss, latencyCount: probes, lossCount: probes }
    })
    await installKomariFixture(page, {
      ...bound,
      dark: true,
      nodeCardPingDisplayMode: '事件表',
      nodeCardPingEventHours: hours,
      nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const plot = monitor.getByRole('slider').first()
    const metrics = monitor.locator('.loss .metric-value')
    const yellow = 'rgb(255, 197, 101)'
    const orange = 'rgb(255, 145, 104)'
    const red = 'rgb(255, 77, 85)'
    const ink = (text: string, color: string) => ({ text, color, fill: color, opacity: 1 })
    const expected = hours === 6
      ? [ink('6.3%', yellow), ink('27.8%', orange), ink('5.6%', yellow)]
      : Array.from({ length: 3 }).fill(ink('10.0%', yellow))
    const entries = monitor.locator('button.log-line')
    await expect(entries).toHaveCount(3)
    const initial = await readings(metrics)
    const position = await plot.evaluate(el => ({ x: el.clientWidth * 19.5 / 20, y: el.clientHeight / 2 }))
    if (isMobile) {
      await plot.tap({ position })
    }
    else {
      await plot.hover({ position })
      await expect.poll(() => readings(metrics)).toEqual(expected)
      await plot.click({ position })
      await page.mouse.move(1, 1)
    }
    await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
    await expect.poll(() => readings(metrics)).toEqual(expected)
    await expect(monitor.locator('.latency .metric-value')).toHaveText(['182 ms', '178 ms', '189 ms'])
    await expectLog(monitor, [true, true, true])
    await expect.poll(() => readings(entries.first().locator('strong'))).toEqual([ink('100%', red)])
    if (isMobile)
      await entries.first().tap()
    else
      await entries.first().click()
    await expect(monitor.locator('.latency .metric-value').first()).toHaveText('不可达')
    await expect.poll(() => readings(metrics.first())).toEqual([ink('100%', red)])
    await plot.press('End')
    await expect.poll(() => readings(metrics)).toEqual(expected)
    if (hours === 6) {
      await monitor.getByRole('button', { name: '下一页' }).click()
      await expectLog(monitor, [true])
      await expect.poll(() => readings(entries.locator('strong'))).toEqual([ink('66.7%', orange)])
    }
    await plot.press('Escape')
    await expect.poll(() => readings(metrics)).toEqual(initial)
  })
}

test('a 70% reading still has latency, neighbouring 12m and 30m outages keep separate frames', async ({ page }) => {
  const metricSamples = samples(60).map((row, i) => {
    const slot = i % 60
    const loss = row.taskId === 101 ? (slot < 4 || slot >= 50 ? 1 : 0) : row.taskId === 202 ? 0.7 : 0
    return { ...row, latency: 20 * (1 - loss) - loss, latencyCount: 20, loss, lossCount: 20 }
  })
  await installKomariFixture(page, {
    ...bound,
    dark: false,
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: 3,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const plot = monitor.getByRole('slider').first()
  const peerLine = monitor.locator('[data-task="202"]')
  const source = monitor.locator('[data-task="101"]')
  await expect(plot.locator('[data-band="outage"]')).toHaveCount(2)
  await expect(plot.locator('svg text')).toHaveCount(0)
  await expect(peerLine.locator('[data-band="outage"]')).toHaveCount(0)
  await expect(peerLine.locator('[data-stroke="loss"] .wave')).toHaveCSS('stroke', 'rgb(255, 0, 0)')
  await plot.press('Home')
  await plot.press('Enter')
  for (const key of ['Home', 'ArrowRight', 'End', 'ArrowLeft']) {
    await plot.press(key)
    await expectPinnedMinutes(source, key === 'Home' || key === 'ArrowRight' ? 12 : 30)
    await expect(peerLine.locator('.latency .metric-value')).toHaveText('20 ms')
    await expect(peerLine.locator('.loss .metric-value')).toHaveText('70.0%')
    await expect(peerLine.locator('.loss .metric-value')).toHaveCSS('color', 'rgb(140, 9, 33)')
    await expect(peerLine.locator('.outage-outline')).toHaveCount(0)
  }
})

test('only the pin source owns the duration and outline at a shared time', async ({ page, isMobile }) => {
  const metricSamples = samples(60).flatMap((row, i) => {
    const slot = i % 60
    if (row.taskId === 303 && slot >= 35 && slot < 40)
      return []
    const down = row.taskId === 202
      || (row.taskId === 101 ? [0, 2, 4, 5, 6].includes(slot) : slot >= 31 && slot < 35)
    const loss = down ? 1 : row.taskId === 101 && slot === 1 ? 0.5 : 0
    return [{ ...row, latency: 20 * (1 - loss) - loss, loss, latencyCount: 2, lossCount: 2 }]
  })
  await installKomariFixture(page, {
    ...bound,
    nodeCardPingDisplayMode: '延迟趋势',
    nodeCardPingTrendHours: 3,
    nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
  })
  await page.goto('/')
  const monitor = page.locator(card)
  const lane = (id: number) => monitor.locator(`[data-task="${id}"]`)
  const first = lane(101)
  const full = lane(202)
  const last = lane(303)
  const label = (row: Locator) => row.locator('.latency .metric-value')
  const pick = async (row: Locator, i: number) => {
    const plot = row.getByRole('slider')
    const position = await plot.evaluate((el, i) => ({
      x: (i + 0.5) * el.getBoundingClientRect().width / 60,
      y: el.clientHeight / 2,
    }), i)
    if (isMobile)
      await plot.tap({ position })
    else
      await plot.click({ position })
    await expect(plot).toHaveAttribute('aria-valuenow', String(i + 1))
    await expect(monitor.locator('.cursor.pinned')).toHaveCount(3)
  }
  await expect(label(full)).toHaveText('不可达')
  await expect(full.locator('.loss .metric-value')).toHaveText('100%')
  await expectTrendAreas(full, 60, [])
  await expect(full.locator('[data-band="outage"] + path')).toHaveCount(1)
  const areas = await expectTrendAreas(first, 60, [[1, 2], [3, 4], [7, 60]])
  const red = first.getByRole('slider').locator('[data-stroke="loss"] .wave').nth(0)
  const d = await red.getAttribute('d')
  // Only 20 ms succeeds in this fixture: the minimum 20 ms axis is
  // 10..30. Its midpoint lies between SVG y=7 and y=36, not CSS pixels.
  const expectedY = 36 - (20 - 10) / 20 * (36 - 7)
  expect(d).toBe(`M${400 / 60} ${expectedY} H10 H${800 / 60}`)
  await expect(areas.nth(0)).toHaveAttribute('d', `${d} V${43 * 35.65 / 36} H${400 / 60} Z`)
  await pick(first, 0)
  await expectPinnedMinutes(first, 3)
  let box: Awaited<ReturnType<typeof expectOutagePin>> = null
  for (const slot of [4, 5, 6]) {
    await pick(first, slot)
    const current = await expectPinnedMinutes(first, 9)
    if (box)
      expect(current).toEqual(box)
    box = current
    await expect(monitor.locator('.outage-outline')).toHaveCount(1)
    await expect(label(full)).toHaveText('不可达')
    await expect(full.locator('.loss .metric-value')).toHaveText('100%')
    const from = end - (60 - slot) * 180000
    await expect(monitor.locator('.range')).toContainText(`${hhmm(from)}–${hhmm(from + 180000)}`)
  }
  await pick(full, 6)
  await expectPinnedMinutes(full, 180)
  await expect(label(first)).toHaveText('不可达')
  await expect(first.locator('.outage-outline')).toHaveCount(0)
  await pick(last, 34)
  await expectPinnedMinutes(last, 12)
  await expect(label(full)).toHaveText('不可达')
  await pick(last, 35)
  await expect(label(last)).toHaveText('无采样')
  await expect(monitor.locator('.outage-outline')).toHaveCount(0)
  await last.getByRole('slider').press('Escape')
  await expect(monitor.locator('.cursor.pinned')).toHaveCount(0)
  await expect(label(full)).toHaveText('不可达')
})

// Measure glyphs, not just flex boxes: an unclipped parent may still push
// the last character of the legend behind the card's rounded edge.
async function expectTrendHeader(monitor: Locator, pinned: boolean) {
  const head = monitor.locator('.monitor-head')
  const legend = head.locator('.monitor-legend > span')
  await expect(legend.locator('.sr-only')).toHaveText(['延迟', '丢包'])
  await expect(legend).toHaveText([pinned ? '延迟时段延迟' : '延迟平均延迟', '丢包丢包率'])
  await expect(head.locator('.unlock')).toHaveCount(pinned ? 1 : 0)
  await expect(head.locator('.cursor-label')).toHaveCount(pinned ? 1 : 0)
  if (pinned)
    await expect(head.locator('.cursor-label')).toHaveText('已固定')
  await expect.poll(() => head.evaluate(async (header) => {
    await document.fonts.ready
    const issues: string[] = []
    const frame = header.getBoundingClientRect()
    const parts = Array.from(header.querySelectorAll('.range, .unlock, .monitor-legend > span'))
    if (document.documentElement.scrollWidth > window.innerWidth)
      issues.push('page')
    for (const [index, part] of parts.entries()) {
      const box = part.getBoundingClientRect()
      if (!box.width || !box.height || box.left < frame.left - 0.1 || box.right > frame.right + 0.1)
        issues.push(`item ${index} outside header`)
      for (const other of parts.slice(0, index)) {
        const b = other.getBoundingClientRect()
        if (Math.min(b.right, box.right) > Math.max(b.left, box.left) && Math.min(b.bottom, box.bottom) > Math.max(b.top, box.top))
          issues.push(`overlap ${index}`)
      }
      const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        if (!node.textContent?.trim() || node.parentElement?.closest('svg, .sr-only'))
          continue
        const range = document.createRange()
        range.selectNodeContents(node)
        const ink = range.getBoundingClientRect()
        if (!ink.width || ink.left < frame.left - 0.1 || ink.right > frame.right + 0.1)
          issues.push(`text ${node.textContent}`)
        for (let parent = node.parentElement; parent; parent = parent.parentElement) {
          const css = getComputedStyle(parent)
          const bounds = parent.getBoundingClientRect()
          if (css.overflowX !== 'visible' && (ink.left < bounds.left || ink.right > bounds.right))
            issues.push(`clipped ${node.textContent}`)
        }
      }
    }
    return issues
  })).toEqual([])
}

const headerCases = [
  ...[320, 360, 375, 390, 414, 1366].flatMap(width => [true, false].map(dark => ({
    width,
    dark,
    size: 'large' as const,
    triple: dark,
  }))),
  ...(['mini', 'compact', 'comfortable'] as const).map(size => ({ width: 320, dark: false, size, triple: true })),
]
for (const { width, dark, size, triple } of headerCases) {
  test(`trend header: ${width} ${size} dark=${dark} triple=${triple}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 880 })
    const metricSamples = samples(60).map((r, i) => {
      const down = !triple || r.taskId === 202 || i % 60 < 3
      return { ...r, latency: down ? -1 : 20, loss: down ? 1 : 0 }
    })
    await installKomariFixture(page, {
      ...bound,
      dark,
      nodeCardSize: size,
      nodeCardPingDisplayConfigV3: JSON.stringify({ schemaVersion: 3, global: { threeNetworkEnabled: triple, taskIds: [101, 202, 303] }, nodes: {} }),
      nodeCardPingDisplayMode: '延迟趋势',
      nodeCardPingTrendHours: 3,
      nodeCardPingFixture: { thirdSharedTask: true, metricSamples },
    })
    await page.goto('/')
    const monitor = page.locator(card)
    const lanes = monitor.locator('.lane')
    await expect(lanes).toHaveCount(triple ? 3 : 1)
    const lane = lanes.first()
    const plot = lane.getByRole('slider')
    await expect(plot.locator('[data-band="outage"]')).toHaveCount(1)
    await expectTrendHeader(monitor, false)
    await plot.press('Home')
    await plot.press('Enter')
    await expectPinnedMinutes(lane, triple ? 9 : 180)
    await expectTrendHeader(monitor, true)
    if (size === 'large' && (width === 320 || width === 390)) {
      await monitor.scrollIntoViewIfNeeded()
      const rect = await monitor.boundingBox()
      const clip = { x: 0, y: Math.max(0, rect!.y - 3), width, height: rect!.height + 6 }
      await info.attach('pinned-header', { body: await page.screenshot({ clip, animations: 'disabled' }), contentType: 'image/png' })
    }
    await plot.press('Escape')
    await expect(lane.locator('.outage-outline')).toHaveCount(0)
    await expectTrendHeader(monitor, false)
  })
}
