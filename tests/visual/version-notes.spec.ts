import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { installKomariFixture } from './fixtures/komari'

const { version } = JSON.parse(readFileSync('komari-theme.json', 'utf8'))
const markdown = readFileSync(`src/release-notes/v${version}.md`, 'utf8')
const lines = markdown.split(/\r?\n/u).filter(Boolean)
const comparison = lines.at(-1)!.match(/\((https:\/\/[^)]+)\)/u)![1]!

test('embedded notes stay offline, ordered, selectable and modal', async ({ page, context, isMobile }) => {
  await installKomariFixture(page, { hideEarth: true, nodeCount: 1, dark: !isMobile })
  await page.setViewportSize(isMobile ? { width: 320, height: 560 } : { width: 1366, height: 800 })
  await page.goto('/')
  await expect(page.locator('.node-card')).toHaveCount(1)
  const url = page.url()
  const trigger = page.locator('footer [data-notes-trigger]')
  const panel = page.getByRole('dialog').filter({ has: page.locator('[data-version-notes]') })
  const body = panel.locator('[data-app-dialog-body]')
  await expect(panel).toHaveCount(0)
  await trigger.scrollIntoViewIfNeeded()
  await trigger.focus()
  await page.evaluate(() => document.fonts.ready)
  const scroll = await page.evaluate(() => scrollY)
  const resources: string[] = []
  page.on('request', (request) => {
    if (!['xhr', 'fetch', 'websocket'].includes(request.resourceType()) || /github|release-notes/iu.test(request.url()))
      resources.push(request.resourceType())
  })
  await context.setOffline(true)
  for (const close of ['escape', 'button', 'overlay']) {
    if (isMobile)
      await trigger.tap()
    else
      await trigger.press('Enter')
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('heading').first()).toContainText(`v${version}`)
    await expect(body.locator('a,iframe,img,script')).toHaveCount(0)
    const rendered = await body.locator('h2,h3,li,blockquote,p,tr').allTextContents()
    expect(rendered.map(text => text.replace(/\s/gu, ''))).toEqual(lines.filter(line => !line.startsWith('| ---')).map(line => line
      .replaceAll('|', '')
      .replace(/^(?:#{2,3}|-|>) /u, '')
      .replaceAll('**', '')
      .replace(/\[(.+)\]\(.+\)/u, `$1${comparison}`)
      .replace(/\s/gu, '')))
    expect(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollTop === 0)).toBe(true)
    await page.keyboard.press('Tab')
    expect(await panel.evaluate(el => el.contains(document.activeElement))).toBe(true)
    await expect(body.getByRole('table')).toHaveCount(0)
    const link = body.getByText(comparison, { exact: true })
    await link.scrollIntoViewIfNeeded()
    await expect(link).toBeInViewport()
    if (close === 'escape')
      await page.keyboard.press('Escape')
    else if (close === 'button')
      await panel.getByRole('button', { name: '关闭' }).click()
    else
      await page.mouse.click(4, 4)
    await expect(panel).toHaveCount(0)
    await expect(trigger).toBeFocused()
    expect(page.url()).toBe(url)
    expect(context.pages()).toHaveLength(1)
    expect(await page.evaluate(() => scrollY)).toBeCloseTo(scroll, 0)
  }
  expect(resources).toEqual([])
})

// Exercise the original 11-row table in a separate, local-only fixture.
// The current-release test above must always use the untouched bundle.
test('archived Ping table remains readable and scrolls only inside its own region', async ({ page, isMobile, baseURL }) => {
  const historical = readFileSync('src/release-notes/v3.1.1.md', 'utf8').split(/\r?\n/u).filter(line => line.startsWith('|'))
  const tableRows = historical.filter(line => !line.startsWith('| ---'))
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()))
  await installKomariFixture(page, { hideEarth: true, nodeCount: 1, dark: !isMobile })
  await page.setViewportSize(isMobile ? { width: 320, height: 560 } : { width: 1366, height: 800 })
  await page.route(`${baseURL}/assets/*.js`, async (route) => {
    const response = await route.fetch()
    const script = await response.text()
    const body = script.replace(/(\\n|\n)\[完整变更记录\]\(/u, (match, newline: string) =>
      newline + historical.join(newline) + newline + match)
    await route.fulfill({ response, body })
  })
  await page.goto('/')
  await page.locator('footer [data-notes-trigger]').click()
  const panel = page.getByRole('dialog').filter({ has: page.locator('[data-version-notes]') })
  const body = panel.locator('[data-app-dialog-body]')
  const viewport = body.getByRole('region', { name: '统计时间对照表' })
  const table = viewport.getByRole('table')
  await expect(table.getByRole('columnheader')).toHaveCount(5)
  await expect(table.getByRole('cell')).toHaveCount(55)
  expect(await table.locator('tr').evaluateAll(rows =>
    rows.map(row => Array.from(row.cells, cell => cell.textContent?.trim())))).toEqual(tableRows)
  await viewport.focus()
  await expect(viewport).toBeFocused()
  const geometry = await viewport.evaluate((el) => {
    const cells = Array.from(el.querySelectorAll('th,td'))
    return {
      width: el.clientWidth,
      content: el.scrollWidth,
      fits: cells.every(cell => cell.scrollWidth <= cell.clientWidth + 1),
      size: getComputedStyle(cells[0]!).fontSize,
    }
  })
  expect(geometry.fits).toBe(true)
  expect(Number.parseFloat(geometry.size)).toBeGreaterThanOrEqual(14)
  if (isMobile)
    expect(geometry.content).toBeGreaterThan(geometry.width)
  else
    expect(geometry.content).toBeLessThanOrEqual(geometry.width + 1)
  await expect(table.getByRole('columnheader').first()).toBeInViewport()
  await test.info().attach('notes-table', { body: await panel.screenshot(), contentType: 'image/png' })
  if (isMobile) {
    await viewport.evaluate((el) => {
      el.scrollLeft = el.scrollWidth
    })
    expect(await viewport.evaluate(el => el.scrollLeft)).toBeGreaterThan(0)
  }
  await expect(table.getByRole('columnheader').last()).toBeInViewport()
  expect(await panel.evaluate(el => [el, document.documentElement].every(node =>
    node.scrollWidth <= node.clientWidth + 1 && node.scrollLeft === 0))).toBe(true)
  expect(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollLeft === 0)).toBe(true)
})
