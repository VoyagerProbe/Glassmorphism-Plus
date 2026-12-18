import type { Ref } from 'vue'
import type { PingSelection, projectPingLanes } from '@/utils/nodeCardPingModes'
import { computed, onDeactivated, ref, watch } from 'vue'

type Monitor = ReturnType<typeof projectPingLanes>

export function usePingCursor(root: Ref<HTMLElement | null>, model: Ref<Monitor>, identity: () => string) {
  const pinned = ref<(PingSelection & { source?: string }) | null>(null)
  const hover = ref<PingSelection | null>(null)
  const cursor = computed(() => pinned.value ?? hover.value)
  const index = computed(() => {
    const p = cursor.value
    if (!p || p.start < (model.value.periods[0]?.start ?? Infinity) || p.end > (model.value.periods.at(-1)?.end ?? 0))
      return -1
    const center = (p.start + p.end) / 2
    return model.value.columns.findIndex(column => column.start <= center && column.end > center)
  })
  const detailIndex = computed(() => cursor.value?.detail
    ? model.value.periods.findIndex(p => p.start === cursor.value?.start)
    : -1)

  function target(i: number, detail: boolean, source?: string) {
    const period = (detail ? model.value.periods : model.value.columns)[i]
    return period ? { ...period, detail, source } : null
  }
  function clear() {
    pinned.value = null
    hover.value = null
  }
  function inspect(i: number, detail = false) {
    if (!pinned.value)
      hover.value = target(i, detail)
  }
  function toggle(i: number, detail = false, source?: string) {
    const next = target(i, detail, source)
    const release = pinned.value && next && pinned.value.start === next.start
      && pinned.value.end === next.end && pinned.value.detail === detail && pinned.value.source === source
    hover.value = null
    pinned.value = release ? null : next
  }
  function move(i: number, source?: string) {
    if (pinned.value)
      pinned.value = target(i, false, source)
    else
      inspect(i)
  }
  watch(identity, clear)
  watch(index, (i) => {
    if (i < 0)
      clear()
  })
  onDeactivated(clear)

  // Only the pinned card needs outside input. Dispose on unpin, route
  // deactivation or unmount, even if a snapshot expires during navigation.
  watch(() => !!pinned.value, (active, _, onCleanup) => {
    if (!active)
      return
    function outside(event: Event) {
      if (document.querySelector('[data-version-notes]') || event.composedPath().some(el => el instanceof Element && el.hasAttribute('data-notes-trigger')))
        return
      if (root.value && !event.composedPath().includes(root.value))
        clear()
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.querySelector('[data-version-notes]'))
        clear()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape, true)
    onCleanup(() => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape, true)
    })
  })
  return { index, detailIndex, cursor, pinned, clear, inspect, toggle, move }
}
