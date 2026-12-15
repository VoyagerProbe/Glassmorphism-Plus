import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

// Playwright matches the complete test title, including its spec name.
// One union, so overlapping scopes never execute the same test twice.
const filters = {
  notes: 'version-notes\\.spec',
  windows: 'card-windows\\.spec',
  cards: 'release-2\\.8\\.3\\.spec|Ping headers and fixed buckets stable|100 percent loss shows one explicit|task and bucket tooltips use the info-only portal',
  palette: 'palette-.*\\.spec',
  tooltip: 'tooltip\\.spec|ping-placement\\.spec|info-only portal',
  axis: 'ping-axis-layout\\.spec|ping-readability\\.spec|ping-placement\\.spec|ping-clock\\.spec',
  bindings: 'ping-v[23]\\.spec|node-card per-node ping task bindings',
  startup: 'startup\\.spec|visitor-icon-navigation\\.spec',
  ui: 'visual\\.spec.*(?:NodeCard|home|homepage|layout|mobile|desktop|detail)|release-2\\.8\\.3\\.spec',
}

const patterns = {
  units: /^tests\/unit\//,
  notes: /^src\/(?:release-notes\/.*\.md|components\/(?:Footer|VersionNotes)\.vue|utils\/releaseNotes\.ts)$/,
  windows: /^src\/(?:services\/cardSeries|utils\/cardProbeTotals|composables\/usePingCursor)\.ts$/,
  spec: /^tests\/visual\/([\w-]+)\.spec\.ts$/,
  versionSpec: /^tests\/visual\/(release-\d+\.\d+\.\d+)\.spec\.ts$/,
  stripStyles: /^ *(?:\.dark )?\.node-card-ping-(?:marker|trend-label|task-(?:name|header|identity)|summary)[^\n{},]*\{[^{}]*\}\s*/gm,
  qaCommand: /^(?:test:|lint(?:$|:))/,
  docs: /^(?:[^/]+\.md|docs\/.*\.md|src\/AGENTS\.md)$/,
  config: /^(?:\.github\/|tests\/ci\/|scripts\/(?:validation-scope|audit-release|verify-package)\.|eslint\.config\.|\.gitignore$)/,
  cards: /^src\/components\/(?:NodeCardPingTaskStrip|PingMetricMarker|NodeCardPingGroup)\.vue$/,
  handlers: /@(?:touch|mouse|pointer|scroll|click)|DataTooltip/,
  installerInputs: /^(?:LICENSE|docs\/preview\.png)$/,
  workerTests: /^tests\/service-worker\//,
  backendTests: /^tests\/compatibility\//,
  packaging: /^(?:vite\.config|scripts\/(?:prepare-release|release-paths|sync-komari-admin)|bun\.lock|tsconfig|\.gitattributes)/,
  worker: /^public\/sw\.js$|service[-_]?worker|cache[-_]?migration/i,
  startup: /^(?:index\.html|src\/(?:App\.vue|main\.ts|router\/|utils\/init\.ts)|public\/admin-app\/)/,
  core: /^(?:src\/(?:stores|services\/(?:auth|cache|request|metrics|history)|utils\/(?:api|rpc|metricSeries))|src\/constants\/(?:cache|request))/,
  save: /theme-settings-save|node-card-ping-binding|palette-admin/i,
  tooltip: /tooltip|\/Header\.vue/i,
  palette: /palette|themeColors/i,
  chart: /PingChart|ping[-_]?axis|ping[-_]?placement|ping[-_]?readability|ping[-_]?clock|echarts|PingMonitorDialog|MetricSeriesChart|useChartTheme/i,
  history: /PingMetric|PingHistory|PingTime|ping-refresh|^src\/services\/.*ping/i,
  bindings: /NodePing|NodeCardPing|MultiPing|ping-v[23]/i,
  shared: /^src\/components\/ui\/|^src\/views\/|^src\/styles\//,
  ui: /^src\/components\/.*\.vue$|^public\/images\//,
  browserConfig: /^playwright.*\.config\.ts$/,
  configComment: /^\/\*\*(?:(?!\*\/)[\s\S])*\*\/\n(?=export default defineConfig)/m,
  visualTests: /^tests\/visual\//,
  commit: /^[0-9a-f]{40}$/,
  emptyRef: /^0+$/,
  compareContents: /^(?:package\.json|komari-theme\.json|playwright.*\.config\.ts|src\/styles\/main\.css|src\/components\/(?:NodeCardPingTaskStrip|NodeCardPingGroup|PingMetricMarker)\.vue)$/,
  changed: /^[+-]/,
  workerCode: /serviceWorker|\/sw\.js|workbox|caches\.(?:open|delete)|import\.meta\.env\.BASE_URL/i,
  backendCode: /\/api\/|\.rpc\.|requireLoginPermission|theme_settings/,
}

// Only these complete, flat rule blocks are private to the task strip.
// A change to any other shared CSS, including a surrounding at-rule, expands coverage.
function otherStyles(css) {
  return css.replace(patterns.stripStyles, '').trim()
}

function productFields(path, content) {
  const data = JSON.parse(content)
  delete data.version
  if (path === 'package.json') {
    for (const key of Object.keys(data.scripts ?? {})) {
      if (patterns.qaCommand.test(key))
        delete data.scripts[key]
    }
  }
  return JSON.stringify(data)
}

export function plan(changed, mode = 'auto') {
  const groups = new Set()
  const specs = new Set()
  const add = (...names) => names.forEach(name => groups.add(name))
  if (mode !== 'auto') {
    add(mode)
  }
  else {
    for (const { path, before, after, deleted } of changed) {
      if (patterns.units.test(path)) {
        add('quality')
        continue
      }
      if (patterns.notes.test(path)) {
        add('notes')
        continue
      }
      if (patterns.windows.test(path)) {
        add('windows', 'bindings', 'komari')
        continue
      }
      // Keep the existing Chromium sweep for versioned specs. WebKit also
      // needs the changed file; escape its literal version separators.
      const versionSpec = patterns.versionSpec.exec(path)
      if (versionSpec)
        add('visual')
      const spec = versionSpec ?? patterns.spec.exec(path)
      if (spec) {
        // Never interpolate an arbitrary file name into a regex or job output.
        if (deleted)
          add('quality', 'config')
        else
          specs.add(`(?:^|[ /\\\\])${spec[1].replaceAll('.', '\\.')}\\.spec\\.ts(?: |$)`)
        continue
      }
      if (patterns.docs.test(path))
        continue
      if (patterns.config.test(path)) {
        add('config')
        if (path.endsWith('verify-palette-projects.mjs'))
          add('palette')
        continue
      }
      if (path === 'package.json' || path === 'komari-theme.json') {
        if (!before || !after || productFields(path, before) !== productFields(path, after))
          add(path === 'package.json' ? 'full' : 'komari', 'palette', 'bindings', 'visual')
        else
          add('quality')
      }
      else if (path === 'src/styles/main.css') {
        const local = before && after && otherStyles(before) === otherStyles(after)
        if (local)
          add('cards')
        else
          add('visual', 'palette', 'axis', 'tooltip')
      }
      else if (patterns.cards.test(path)) {
        add('cards')
        const script = text => text?.split('</script>')[0]
        if (script(before) !== script(after) && !path.endsWith('/PingMetricMarker.vue'))
          add('bindings')
        if (patterns.handlers.test(changedLines(before, after)))
          add('tooltip')
      }
      else if (patterns.installerInputs.test(path)) {
        add('quality')
      }
      else if (patterns.workerTests.test(path)) {
        add('worker')
      }
      else if (patterns.backendTests.test(path)) {
        add('komari')
      }
      else if (patterns.packaging.test(path)) {
        add('full')
      }
      else if (patterns.worker.test(path)) {
        add('worker', 'startup')
      }
      else if (patterns.startup.test(path)) {
        add('worker', 'komari', 'visual', 'startup')
      }
      else if (patterns.core.test(path)) {
        add('komari', 'visual', 'axis', 'palette', 'tooltip')
      }
      else if (patterns.save.test(path)) {
        add('komari', 'palette', 'bindings')
      }
      else if (patterns.tooltip.test(path)) {
        add('tooltip')
      }
      else if (patterns.palette.test(path)) {
        add('palette')
      }
      else if (patterns.chart.test(path)) {
        add('axis', 'tooltip')
      }
      else if (patterns.history.test(path)) {
        add('axis', 'bindings', 'komari')
      }
      else if (patterns.bindings.test(path)) {
        add('bindings', 'cards')
      }
      else if (patterns.shared.test(path)) {
        add('visual', 'palette', 'axis', 'tooltip')
      }
      else if (patterns.ui.test(path)) {
        add('ui')
      }
      else if (patterns.browserConfig.test(path)) {
        const code = text => text?.replace(patterns.configComment, '')
        if (before && after && code(before) === code(after))
          add('config')
        else
          add('full')
      }
      else if (patterns.visualTests.test(path)) {
        add('visual')
      }
      else {
        add('full')
      }
    }
  }
  const full = groups.has('full')
  const selected = key => full || groups.has(key)
  if (groups.has('bindings'))
    add('windows')
  const webkit = full ? '.*' : [...specs, ...['notes', 'windows'].filter(selected).map(name => filters[name])].join('|')
  const grep = selected('visual') ? '.*' : [...specs, ...Array.from(groups, name => filters[name])].filter(Boolean).join('|')
  return {
    webkit,
    build: specs.size > 0 || [...groups].some(key => key !== 'config'),
    config: groups.has('config') || full,
    worker: selected('worker'),
    komari: selected('komari'),
    palette: selected('palette'),
    axis: selected('axis'),
    tooltip: selected('tooltip'),
    full,
    grep,
  }
}

function changedLines(a = '', b = '') {
  const oldLines = new Set(a.split('\n'))
  const newLines = new Set(b.split('\n'))
  return [...oldLines, ...newLines].filter(line => !oldLines.has(line) || !newLines.has(line)).join('\n')
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
}

function diff(base, head) {
  if (![base, head].every(sha => patterns.commit.test(sha) && !patterns.emptyRef.test(sha)))
    throw new Error('Missing commit range')
  // Both sides of renames become independent paths, including deletions.
  const paths = git('diff', '--no-renames', '--name-only', '-z', base, head, '--').split('\0').filter(Boolean)
  const removed = new Set(git('diff', '--no-renames', '--diff-filter=D', '--name-only', '-z', base, head, '--').split('\0'))
  return paths.map((path) => {
    if (removed.has(path))
      return { path, deleted: true }
    if (!patterns.compareContents.test(path))
      return { path }
    const read = rev => git('show', `${rev}:${path}`)
    return { path, before: read(base), after: read(head) }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BASE_SHA, GITHUB_SHA, GITHUB_OUTPUT, MODE } = process.env
  let result
  if (MODE && MODE !== 'auto') {
    if (!['full', 'quality', 'worker', 'komari', 'cards', 'palette', 'axis', 'tooltip', 'notes', 'windows'].includes(MODE))
      throw new Error('Unknown scope')
    result = plan([], MODE)
  }
  else {
    try {
      // For PRs GITHUB_SHA is the tested merge, not merely the last head commit.
      const base = BASE_SHA || process.argv[2]
      const head = GITHUB_SHA || git('rev-parse', 'HEAD').trim()
      const changes = diff(base, head)
      const patch = git('diff', '--no-renames', '--unified=0', base, head, '--', 'src', 'public', 'index.html')
      const lines = patch.split('\n').filter(line => patterns.changed.test(line))
      if (lines.some(line => patterns.workerCode.test(line)))
        changes.push({ path: 'public/sw.js' })
      if (lines.some(line => patterns.backendCode.test(line)))
        changes.push({ path: 'src/utils/api.ts' })
      result = plan(changes)
    }
    catch {
      console.warn('Unverifiable base or changed input: require expanded checks')
      result = plan([], 'full')
    }
  }
  console.log(JSON.stringify(result))
  if (GITHUB_OUTPUT) {
    for (const [key, value] of Object.entries(result))
      appendFileSync(GITHUB_OUTPUT, `${key}=${value}\n`)
  }
}
