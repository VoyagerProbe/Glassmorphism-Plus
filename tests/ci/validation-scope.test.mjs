import assert from 'node:assert/strict'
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
