<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import { computed, ref, useId } from 'vue'

const props = defineProps<{
  spans: { start: number, left: number, right: number }[]
  band: { y: number, height: number }
  pinnedRun?: number
}>()

// Measure the plot in CSS pixels. Only the overlay can extend into the lane padding.
const uid = useId()
const layer = ref<HTMLDivElement>()
const width = ref(400)
const height = ref(36)
useResizeObserver(() => layer.value?.parentElement, ([entry]) => {
  if (entry?.contentRect.width && entry.contentRect.height) {
    width.value = entry.contentRect.width
    height.value = entry.contentRect.height
  }
})

// A single compound path per span, with a local grid even for a single column.
function dotGrid(width: number, height: number, originalHeight: number) {
  const cols = Math.max(1, Math.floor(width / 5.6))
  const rows = 5
  const dx = width / cols
  const dy = height / rows
  // Preserve the original dot size independently of the new row spacing.
  const originalStep = originalHeight / (originalHeight > 18 ? 4 : 2)
  const r = Math.min(1.13, 0.245 * dx, 0.23 * originalStep, dy / 2)
  const arc = `a${r} ${r} 0 1 0`
  const circle = `${arc} ${2 * r} 0${arc} ${-2 * r} 0Z`
  let d = ''
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++)
      d += `M${(col + 0.5) * dx - r} ${(row + 0.5) * dy}${circle}`
  }
  return d
}

// Project the same 400 × 43 band as the gap pattern, keeping the dots circular.
const scaleY = computed(() => height.value / 43)
const inset = computed(() => props.band.y * scaleY.value)
const originalHeight = computed(() => height.value * 0.75)
const blockHeight = computed(() => props.band.height * scaleY.value)
const frameGap = 1.2
const frameTop = computed(() => inset.value - frameGap)
const frameBottom = computed(() => inset.value + blockHeight.value + frameGap)
// Keep the existing stroke clearance on both ends without rounding the band position.
const bleed = computed(() => props.pinnedRun == null ? 0 : Math.max(0, Math.ceil(0.65 - frameTop.value)))
const blocks = computed(() => props.spans.map((span) => {
  const left = span.left * width.value / 400
  const size = span.right * width.value / 400 - left
  return {
    start: span.start,
    left,
    size,
    corner: Math.min(0.26 * size, 0.13 * originalHeight.value, 3.3),
    dots: dotGrid(size, blockHeight.value, originalHeight.value),
  }
}))
</script>

<template>
  <div
    ref="layer" aria-hidden="true" style="position: absolute"
    :style="{ inset: `${-bleed}px 0` }"
  >
    <svg focusable="false" pointer-events="none">
      <defs>
        <linearGradient :id="`${uid}-base`" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="var(--trend-dots)" stop-opacity=".10" />
          <stop offset=".5" stop-color="var(--trend-dots)" stop-opacity=".14" />
          <stop offset="1" stop-color="var(--trend-dots)" stop-opacity=".08" />
        </linearGradient>
      </defs>
      <g v-for="b in blocks" :key="b.start" :transform="`translate(${b.left} ${bleed})`">
        <rect
          data-band="outage" :y="inset" :width="b.size" :height="blockHeight"
          :rx="b.corner" :fill="`url(#${uid}-base)`"
        />
        <path :transform="`translate(0 ${inset})`" :d="b.dots" fill="var(--trend-outage-dot)" stroke="none" />
        <rect
          v-if="b.start === pinnedRun" class="outage-outline"
          :x="-frameGap" :width="b.size + 2 * frameGap" :y="frameTop" :height="frameBottom - frameTop"
          rx="2" stroke="var(--wave)" stroke-width="1.15" fill="none"
        />
      </g>
    </svg>
  </div>
</template>
