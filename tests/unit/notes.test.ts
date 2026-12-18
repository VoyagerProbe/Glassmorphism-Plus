import { readFileSync } from 'node:fs'
import { expect, test } from 'bun:test'
import { cardWindow } from '../../src/utils/pingTime'
import { parseNotes } from '../../src/utils/releaseNotes'

const { version, configuration } = JSON.parse(readFileSync('komari-theme.json', 'utf8'))
const notes = readFileSync(`src/release-notes/v${version}.md`, 'utf8')
const previous = notes.match(/compare\/v([\d.]+)\.\.\.v/u)![1]!

test('only the current reviewed Markdown subset can be shipped', () => {
  expect(parseNotes(notes, version, previous).at(-1)?.kind).toBe('comparison')
  for (const bad of [
    '',
    notes.replace('Plus v', 'Plus other v'),
    notes.replace('.zip', '.invalid'),
    notes.replace('https://', 'javascript:'),
    notes.replace('/compare/', '/other/'),
    ...['<script>unsafe</script>', '[go](data:text/html,x)', '![img](file:path)', '#### unsupported', '**unbalanced']
      .map(line => notes.replace('[完整变更记录]', `${line}\n[完整变更记录]`)),
  ]) {
    expect(() => parseNotes(bad, version, previous)).toThrow()
  }
})

test('the Ping table matches all configured windows, defaults and real display widths', () => {
  // The full table remains in the release that introduced the time settings.
  const archive = readFileSync('src/release-notes/v3.1.1.md', 'utf8')
  const tables = parseNotes(archive, '3.1.1', '3.1.0').filter(block => block.kind === 'table')
  expect(tables).toHaveLength(1)
  const table = tables[0]!
  expect(table.headers).toEqual(['展示模式', '回看时长', '基础统计间隔', '每个 Bucket 覆盖时间', '展示数量'])

  const rows: string[][] = []
  for (const [mode, label, unit, key] of [
    ['classic', '传统模式', '格', ''],
    ['timeline', '延迟趋势', '点', 'nodeCardPingTrendHours'],
    ['events', '事件表', '柱', 'nodeCardPingEventHours'],
  ] as const) {
    const setting = configuration.data.find((item: { key?: string }) => item.key === key)
    const options: string[] = key ? setting.options.split(',') : ['1 小时']
    for (const option of options) {
      const { hours, step, groupSize, columns } = cardWindow(mode, option)
      expect(option).toBe(`${hours} 小时`)
      const isDefault = key && option === setting.default
      if (isDefault)
        expect(hours).toBe(cardWindow(mode).hours)
      rows.push([
        label,
        isDefault ? `${option}（默认）` : option,
        `${step / 60000} 分钟`,
        `${groupSize * step / 60000} 分钟`,
        `${columns} ${unit}`,
      ])
    }
  }
  expect(rows).toHaveLength(11)
  expect(table.rows).toEqual(rows)
  expect(parseNotes(archive.replaceAll('\n', '\r\n'), '3.1.1', '3.1.0').filter(block => block.kind === 'table')).toEqual(tables)
})

test('notes reject malformed or non-text table cells rather than hiding content', () => {
  const withTable = (value: string) => notes.replace('[完整变更记录]', `${value}\n\n[完整变更记录]`)
  const start = '| A | B |\n| --- | --- |'
  for (const invalid of [
    '| A | B |',
    start,
    '| A | B |\n| --- |\n| 1 | 2 |',
    '| A | B |\n| --- | broken |\n| 1 | 2 |',
    ...['| 1 |', '| 1 | 2', '| 1 | 2 | 3 |', '| | 2 |', '| <b> | 2 |', '| **1** | 2 |', '| 1 | [x](url) |', '| 1 | javascript:alert(1) |']
      .map(row => `${start}\n${row}`),
  ]) {
    expect(() => parseNotes(withTable(invalid), version, previous)).toThrow()
  }
})
