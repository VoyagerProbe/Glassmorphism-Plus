import type { Ref } from 'vue'
import type { projectPingLanes } from '@/utils/nodeCardPingModes'
import { computed, onDeactivated, ref, watch } from 'vue'

type Monitor = ReturnType<typeof projectPingLanes>
type BucketId = Pick<Monitor['periods'][number], 'start' | 'end'>

export function usePingCursor(root: Ref<HTMLElement | null>, model: Ref<Monitor>, identity: () => string) {
  const pinned = ref<BucketId | null>(null)
  const hover = ref<BucketId | null>(null)
  const index = computed(() => {
    const cursor = pinned.value ?? hover.value
    return cursor ? model.value.periods.findIndex(p => p.start === cursor.start && p.end === cursor.end) : -1
  })
  function clear() {
    pinned.value = null
    hover.value = null
  }
  function inspect(i: number) {
    if (!pinned.value && index.value !== i)
      hover.value = model.value.periods[i] ?? null
  }
  function toggle(i: number) {
    const release = pinned.value && index.value === i
    hover.value = null
    pinned.value = release ? null : model.value.periods[i] ?? null
  }
  function move(i: number) {
    if (pinned.value)
      pinned.value = model.value.periods[i] ?? null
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
      if (root.value && !event.composedPath().includes(root.value))
        clear()
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape')
        clear()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape, true)
    onCleanup(() => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape, true)
    })
  })
  return { index, pinned, clear, inspect, toggle, move }
}
