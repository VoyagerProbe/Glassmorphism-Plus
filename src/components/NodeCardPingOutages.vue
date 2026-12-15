<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import { computed, ref, shallowRef } from 'vue'

const props = defineProps<{
  spans: { start: number, left: number, right: number, label: string }[]
  pinnedRun?: number
}>()

// Cancel the plot's non-uniform viewBox stretch for this layer only. Measure
// real SVG text (including after a font change), never the number of digits.
const layer = ref<SVGGElement>()
const labels = ref<SVGTextElement[]>([])
const width = ref(400)
const height = ref(36)
const lengths = shallowRef(new Map<string, number>())
useResizeObserver(() => [layer.value?.ownerSVGElement?.parentElement, ...labels.value], (entries) => {
  for (const { target, contentRect } of entries) {
    if (target === layer.value?.ownerSVGElement?.parentElement && contentRect.width && contentRect.height) {
      width.value = contentRect.width
      height.value = contentRect.height
    }
  }
  lengths.value = new Map(labels.value.map(el => [el.textContent ?? '', el.getComputedTextLength()]))
})

const brackets = computed(() => {
  const bottom = height.value - 5
  let occupied = 0
  return props.spans.map((span) => {
    const left = span.left * width.value / 400
    const right = span.right * width.value / 400
    const size = right - left
    // The tint stays on the exact half-open edges. Only the strokes have
    // padding, in CSS pixels, including when the frame meets the plot edge.
    const pinned = span.start === props.pinnedRun
    const frameLeft = Math.max(0.65, left - 1.6)
    const frameRight = Math.min(width.value - 0.65, right + 1.6)
    const compact = size < 9
    const stroke = compact ? Math.min(1.2, size * 0.22) : 1.65
    const pad = compact ? Math.min(0.7, size * 0.1) : 1.35
    const clearance = compact ? 0.95 + stroke / 2 : 2.2
    const a = Math.max(left + pad, frameLeft + clearance)
    const b = Math.min(right - pad, frameRight - clearance)
    const lip = Math.min((b - a) * 0.24, 3)
    const length = lengths.value.get(span.label) ?? 0
    const half = length / 2 + 2 // Room for the text outline and edge rounding.
    const inside = size > 32 && b - a >= 2 * half + stroke
    const top = inside ? 5 : 14
    const cap = pinned && !inside ? 16 : top
    const x = Math.max(half, Math.min(width.value - half, (left + right) / 2))
    const show = length > 0 && x - half >= occupied && x + half <= width.value
    if (show)
      occupied = x + half
    return {
      key: `${span.left}:${span.label}`,
      left,
      size,
      top,
      height: bottom - top,
      frame: pinned ? { x: frameLeft, y: cap - 3, width: frameRight - frameLeft, height: bottom - cap + 6 } : null,
      stroke,
      d: compact
        ? `M${a} ${cap}V${bottom} M${b} ${cap}V${bottom}`
        : `M${a + lip} ${cap}H${a}V${bottom}h${lip} M${b - lip} ${cap}H${b}V${bottom}h-${lip}`,
      label: span.label,
      x,
      y: inside ? height.value / 2 + 4 : 11,
      show,
    }
  })
})
</script>

<template>
  <g ref="layer" :transform="`scale(${400 / width} ${43 / height})`" color="var(--outage)" pointer-events="none">
    <g v-for="b in brackets" :key="b.key">
      <rect v-if="b.frame" v-bind="b.frame" class="outage-outline" rx="2" stroke="var(--wave)" stroke-width="1.15" fill="none" />
      <rect data-band="outage" :x="b.left" :y="b.top" :width="b.size" :height="b.height" fill="currentColor" fill-opacity=".07" />
      <path :d="b.d" stroke="currentColor" fill="none" :stroke-width="b.stroke" stroke-linecap="round" stroke-linejoin="round" />
      <text
        ref="labels" :x="b.x" :y="b.y" :visibility="b.show ? 'visible' : 'hidden'"
        text-anchor="middle" font-size="11" font-weight="700" fill="currentColor"
        stroke="var(--panel)" stroke-width="2.5" paint-order="stroke fill"
      >
        {{ b.label }}
      </text>
    </g>
  </g>
</template>
