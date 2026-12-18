<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import { computed, ref, useId } from 'vue'

const props = defineProps<{
  spans: { start: number, left: number, right: number }[]
  pinnedRun?: number
}>()

// Cancel the non-uniform SVG projection so circles stay round at every density.
const uid = useId()
const layer = ref<SVGGElement>()
const width = ref(400)
const height = ref(36)
useResizeObserver(() => layer.value?.ownerSVGElement?.parentElement, ([entry]) => {
  if (entry?.contentRect.width && entry.contentRect.height) {
    width.value = entry.contentRect.width
    height.value = entry.contentRect.height
  }
})

// A single compound path per span, with a local grid even for a single column.
function dotGrid(width: number, height: number) {
  const cols = Math.max(1, Math.floor(width / 5.6))
  const rows = height > 18 ? 4 : 2
  const dx = width / cols
  const dy = height / rows
  const r = Math.min(1.13, 0.245 * dx, 0.23 * dy)
  const arc = `a${r} ${r} 0 1 0`
  const circle = `${arc} ${2 * r} 0${arc} ${-2 * r} 0Z`
  let d = ''
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++)
      d += `M${(col + 0.5) * dx - r} ${(row + 0.5) * dy}${circle}`
  }
  return d
}

const inset = computed(() => height.value / 8)
const blockHeight = computed(() => height.value * 0.75)
const blocks = computed(() => props.spans.map((span) => {
  const left = span.left * width.value / 400
  const size = span.right * width.value / 400 - left
  return {
    start: span.start,
    left,
    size,
    corner: Math.min(0.26 * size, 0.13 * blockHeight.value, 3.3),
    dots: dotGrid(size, blockHeight.value),
  }
}))
</script>

<template>
  <g ref="layer" :transform="`scale(${400 / width} ${43 / height})`" pointer-events="none">
    <defs>
      <linearGradient :id="`${uid}-base`" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="var(--trend-dots)" stop-opacity=".10" />
        <stop offset=".5" stop-color="var(--trend-dots)" stop-opacity=".14" />
        <stop offset="1" stop-color="var(--trend-dots)" stop-opacity=".08" />
      </linearGradient>
    </defs>
    <g v-for="b in blocks" :key="b.start" :transform="`translate(${b.left} 0)`">
      <rect
        data-band="outage" :y="inset" :width="b.size" :height="blockHeight"
        :rx="b.corner" :fill="`url(#${uid}-base)`"
      />
      <path :transform="`translate(0 ${inset})`" :d="b.dots" fill="var(--trend-dots)" fill-opacity=".89" />
      <rect
        v-if="b.start === pinnedRun" class="outage-outline"
        x="-1.2" :width="b.size + 2.4" y="0.65" :height="height - 1.3"
        rx="2" stroke="var(--wave)" stroke-width="1.15" fill="none"
      />
    </g>
  </g>
</template>
