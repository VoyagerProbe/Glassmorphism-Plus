import type { PingView } from '@/utils/nodeCardPingModes'
import { createSharedComposable, useEventListener, useMutationObserver } from '@vueuse/core'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { CACHE_CONFIG } from '@/constants/cache'
import { createCardPingWindow } from '@/utils/pingTime'

export type CardPingMode = 'classic' | PingView

// The native Komari select stores the option text, not a separate value.
// Keep the internal enum stable so old site settings and tab choices agree.
export function parseCardPingMode(value: unknown): CardPingMode {
  const mode = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (['双轨时间轴', '雙軌時間軸', '延迟趋势', '延遲趨勢', 'latency trend', 'timeline'].includes(mode))
    return 'timeline'
  return mode === '事件表' || mode === 'events' ? 'events' : 'classic'
}

const traditionalTitle = /^zh-(?:Hant|TW|HK|MO)(?:-|$)/i
const englishLocale = /^en(?:[-_]|$)/i
const instanceSuffix = /\/instance\/[^/]+\/?$/
const indexSuffix = /\/index\.html$/
const trailingSlash = /\/$/
const traditionalChinese = /^zh[-_](?:Hant|TW|HK|MO)(?:[-_]|$)/i

// All visible cards share the page's language and a single lang observer.
// The store and index.html both default to zh-CN. An explicit page locale
// takes precedence over that default, never the browser's preferred language.
export const usePingCardLabels = createSharedComposable((readLanguage: () => string) => {
  const page = document.documentElement
  const initial = readLanguage()
  const language = ref(initial === 'zh-CN' && page.lang ? page.lang : initial)
  watch(readLanguage, (next) => {
    language.value = next
  })
  useMutationObserver(page, () => {
    language.value = page.lang || readLanguage()
  }, { attributes: true, attributeFilter: ['lang'] })

  // The event table retains its previous, independent title selection.
  const traditional = [page.lang, navigator.language].some(lang => traditionalTitle.test(lang))
  return computed(() => {
    const locale = language.value.trim()
    if (traditionalChinese.test(locale))
      return { traditional, trend: '延遲趨勢', healthy: '無異常', waiting: '等待採樣', missing: '无采样' }
    if (englishLocale.test(locale))
      return { traditional, trend: 'Latency Trend', healthy: 'No anomalies', waiting: 'Waiting', missing: 'No data' }
    return { traditional, trend: '延迟趋势', healthy: '无异常', waiting: '等待采样', missing: '无采样' }
  })
})

// One display clock for the whole page. A rollover is not a fetch: only
// the coordinator decides when to collect the next sample.
export const usePingDisplayClock = createSharedComposable(() => {
  const now = ref(Date.now())
  const { trendBucketCount, historyBucketCount } = CACHE_CONFIG.nodePingSummary
  let timer: number | undefined
  function align() {
    window.clearTimeout(timer)
    now.value = Date.now()
    const next = Math.min(...[trendBucketCount, historyBucketCount].map(count =>
      createCardPingWindow(now.value, 1, count)!.end))
    timer = window.setTimeout(align, next - now.value)
  }
  align()
  useEventListener(document, 'visibilitychange', align)
  useEventListener(window, 'pageshow', align)
  onScopeDispose(() => window.clearTimeout(timer))
  return now
})

function preferenceKey() {
  // sessionStorage already isolates origins. Keep the installation prefix
  // but never include a detail ID, search parameters or the active filter.
  const base = window.location.pathname.replace(instanceSuffix, '/').replace(indexSuffix, '/')
  return `glassmorphism-plus:ping-mode:v1:${base.replace(trailingSlash, '') || '/'}`
}

export function useNodeCardPingMode(readDefault: () => CardPingMode | undefined) {
  const site = ref<CardPingMode>()
  const choice = ref<CardPingMode>()
  const nodeCardPingDisplayMode = computed(() => choice.value ?? site.value ?? 'classic')

  function selectNodeCardPingMode(mode: CardPingMode) {
    choice.value = mode === site.value ? undefined : mode
    if (!site.value)
      return
    try {
      if (choice.value)
        window.sessionStorage.setItem(preferenceKey(), `${site.value}:${choice.value}`)
      else
        window.sessionStorage.removeItem(preferenceKey())
    }
    catch {
      // The in-memory preference remains usable when storage is unavailable.
    }
  }

  watch(readDefault, (next) => {
    if (!next || next === site.value)
      return
    const first = !site.value
    site.value = next
    if (!first || choice.value) {
      // Only a selection explicitly made before initial settings can be pending.
      selectNodeCardPingMode(first && choice.value ? choice.value : next)
      return
    }
    try {
      const saved = window.sessionStorage.getItem(preferenceKey())
      if (!saved)
        return
      const [base, mode, extra] = saved.split(':')
      if (base === next && extra === undefined && (mode === 'classic' || mode === 'timeline' || mode === 'events'))
        choice.value = mode
      else
        window.sessionStorage.removeItem(preferenceKey())
    }
    catch {
      // A failed read must not overwrite the stored choice.
    }
  }, { immediate: true, flush: 'sync' })

  return { nodeCardPingDisplayMode, selectNodeCardPingMode }
}
