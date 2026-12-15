import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
// Use the native Node runner, as in the Worker suite; no Vitest dependency.
// eslint-disable-next-line test/no-import-node-test
import { it } from 'node:test'
import { plan } from '../../scripts/validation-scope.mjs'

const files = (...paths) => paths.map(path => ({ path }))
const docs = ['README.md', 'CHANGELOG.md', 'docs/compatibility/check.md']
const config = '.github/workflows/quality.yml'
const strip = 'src/components/NodeCardPingTaskStrip.vue'

it('documentation, workflow changes and packaged previews are distinct', () => {
  assert.equal(plan(files(...docs)).build, false)
  assert.equal(plan(files(config)).config, true)
  assert.equal(plan(files(config)).build, false)
  assert.equal(plan(files('docs/preview.png')).build, true)
  assert.equal(plan(files('docs/preview.png')).grep, '')
})

it('local presentation + scripts + version + CI use one narrow Chromium filter', () => {
  const p = plan([
    ...files(strip, config, ...docs),
    { path: 'src/styles/main.css', before: '.node-card-ping-summary { gap: 2px; }', after: '.node-card-ping-summary { gap: 3px; }' },
    { path: 'package.json', before: '{"version":"1","scripts":{"lint":"old"}}', after: '{"version":"2","scripts":{"lint":"new"}}' },
    { path: 'komari-theme.json', before: '{"version":"1"}', after: '{"version":"2"}' },
  ])
  assert(p.config && p.build && !p.komari && !p.worker && !p.axis && !p.tooltip && !p.palette)
  assert.match('chromium release-2.8.3.spec.ts leading edge', new RegExp(p.grep))
  assert.doesNotMatch('chromium palette-editor.spec.ts', new RegExp(p.grep))
})

it('union includes old and new paths, shared CSS, handlers and backend inputs', () => {
  const mixed = plan(files(...docs, 'public/sw.js', 'src/components/PalettePanel.vue', 'src/utils/pingChartProjection.ts', 'src/utils/rpc.ts'))
  assert(mixed.worker && mixed.palette && mixed.axis && mixed.tooltip && mixed.komari)
  assert(plan([{ path: strip, before: '<button/>', after: '<button @click="tap"/>' }]).tooltip)
  assert(plan([{ path: 'src/styles/main.css', before: 'body {}', after: 'body { color: red; }' }]).palette)
  assert(plan(files('src/composables/usePingTooltipTouch.ts')).tooltip)
  assert(plan(files('src/utils/pingChartDisplayDomain.ts')).axis)
  assert(plan(files('src/services/palette-admin.service.ts')).palette)
  assert(plan(files('src/main.ts')).worker)
  assert(plan(files('vite.config.ts')).komari)
  assert(plan(files('new-build-input')).full)
  assert(plan([], 'full').full)
})

it('no publication or doc-only automatic rebuild trigger', () => {
  const read = name => readFileSync(`.github/workflows/${name}.yml`, 'utf8')
  const ci = read('quality')
  assert.match(ci, /workflow_dispatch:/)
  assert.doesNotMatch(ci, /paths-ignore:|^ {2}(?:release|workflow_run|tags):|continue-on-error:/m)
  assert.equal(ci.match(/run: bun run build\b/g)?.length, 1)
  assert.match(ci, /github\.event\.before/)
  assert.match(ci, /github\.event\.pull_request\.base\.sha/)
  assert.match(ci, /always\(\)/)
  assert.doesNotMatch(read('release-on-version-bump'), /bun run|^ {2}(?:push|release|workflow_run):/m)
})

it('runtime notes precede docs; executable tests target exactly their files', () => {
  const notes = plan(files(...docs, 'src/release-notes/v1.2.3.md'))
  assert(notes.build && !notes.full)
  for (const filter of [notes.grep, notes.webkit]) {
    assert.match('webkit-desktop version-notes.spec.ts body', new RegExp(filter))
    assert.doesNotMatch('chromium visual.spec.ts page', new RegExp(filter))
  }
  const spec = plan([{ path: 'tests/visual/old.spec.ts', deleted: true }, ...files('tests/visual/card-windows.spec.ts')])
  assert(spec.config && !spec.komari && !spec.palette && spec.build)
  for (const filter of [spec.grep, spec.webkit]) {
    assert.match('chromium card-windows.spec.ts clock', new RegExp(filter))
    assert.doesNotMatch('chromium old.spec.ts clock', new RegExp(filter))
    assert.doesNotMatch('chromium not-card-windows.spec.ts clock', new RegExp(filter))
  }
  assert.equal(plan(files('tests/unit/ping.test.ts')).grep, '')
  assert.equal(plan(files('src/components/VersionNotes.vue', 'vite.config.ts')).webkit, '.*')
  assert.equal(plan(files('unknown.path')).webkit, '.*')
  assert.equal(plan([], 'full').webkit, '.*')
  assert.match(plan(files('src/utils/nodeCardPingModes.ts')).webkit, /card-windows/)
  assert.equal(plan(files(...docs)).webkit, '')
  const versions = plan([{ path: 'tests/visual/release-2.7.2.spec.ts', deleted: true }, ...files('tests/visual/release-2.7.3.spec.ts', 'tests/visual/visual.spec.ts')])
  assert.equal(versions.grep, '.*')
  assert(versions.build && versions.config)
  assert.match('webkit-iphone release-2.7.3.spec.ts bars', new RegExp(versions.webkit))
  assert.match('webkit-desktop visual.spec.ts body', new RegExp(versions.webkit))
  assert.doesNotMatch('webkit-iphone release-2x7x3.spec.ts bars', new RegExp(versions.webkit))
  assert.doesNotMatch('webkit-iphone release-2.7.2.spec.ts bars', new RegExp(versions.webkit))
})

it('the actual validation-result rejects a failed, skipped, cancelled or absent selected lane', () => {
  const code = readFileSync('.github/workflows/quality.yml', 'utf8').split('node <<\'NODE\'').at(-1).split('\n          NODE')[0]
  assert.match(code, /jobs\[job\]\.result/)
  const jobs = {
    'lint-and-build': { result: 'success', outputs: { build: 'true', grep: 'version-notes', webkit: 'version-notes' } },
    'screenshots': { result: 'success' },
    'webkit-extended': { result: 'success' },
  }
  for (const name of ['official-linux', 'linux-original-worker', 'webkit-tooltip', 'webkit-ping-axis', 'palette-desktop', 'palette-iphone', 'webkit-palette'])
    jobs[name] = { result: 'skipped' }
  function status() {
    return spawnSync(process.execPath, ['-'], { input: code, env: { RESULTS: JSON.stringify(jobs) } }).status
  }
  assert.equal(status(), 0)
  for (const result of ['failure', 'cancelled', 'skipped']) {
    jobs['webkit-extended'] = { result }
    assert.equal(status(), 1)
  }
  delete jobs['webkit-extended']
  assert.equal(status(), 1)
})
