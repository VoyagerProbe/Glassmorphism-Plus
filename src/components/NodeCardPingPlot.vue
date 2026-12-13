<script setup lang="ts">
import type { PingRow, PingView } from '@/utils/nodeCardPingModes'
import { Icon } from '@iconify/vue'
import { computed, useId } from 'vue'
import { pingCardIcons } from '@/constants/pingCardIcons'
import { timelineScale } from '@/utils/nodeCardPingModes'

const props = defineProps<{
  row: PingRow
  mode: PingView
  ceiling: number
  active: number
  pinned: boolean
}>()

const emit = defineEmits<{
  inspect: [index: number]
  move: [index: number]
  toggle: [index: number]
}>()

const uid = useId()
const timeline = computed(() => props.mode === 'timeline')
const count = computed(() => props.row.buckets.length)
const cursor = computed(() => props.active < 0 ? count.value - 1 : props.active)
const description = computed(() => {
  const cell = props.row.buckets[cursor.value]
  return cell?.period ? `${cell.period.full}，${cell.detail}` : props.row.state || '—'
})

// SVG, cursor, keyboard and hit detection all use the projected row length.
const step = computed(() => 400 / count.value)
const columnPercent = computed(() => 100 / count.value)
const barWidth = computed(() => step.value * 0.74)
const plotTop = 7
const plotBottom = 43 - plotTop
const columns = computed(() => {
  const buckets = props.row.buckets
  const scale = timeline.value ? timelineScale(buckets) : null
  return buckets.map((cell, index) => ({
    index,
    mark: cell.mark,
    gap: timeline.value && cell.confirmedMissing,
    severity: cell.severity,
    center: `${(index + 0.5) * columnPercent.value}%`,
    x: step.value * (index + 0.5),
    y: scale && cell.latency !== null
      ? plotBottom - (cell.latency - scale.bottom) / scale.span * (plotBottom - plotTop)
      : null,
    bar: !timeline.value && cell.latency !== null ? cell.latency / props.ceiling * 25 : null,
  }))
})

// Use the same slot centers as the cursor but keep circles square even
// when the underlying SVG is stretched by the card.
const gapBands = computed(() => {
  const bands: { start: number, end: number }[] = []
  for (const { index, gap } of columns.value) {
    if (!gap)
      continue
    const last = bands.at(-1)
    if (last?.end === index)
      last.end++
    else
      bands.push({ start: index, end: index + 1 })
  }
  return bands
})

// Break the line AND the area at each unavailable observation.
const runs = computed(() => {
  const paths: { start: number, end: number, y: number, d: string }[] = []
  let current: typeof paths[number] | undefined
  for (const { x, y } of columns.value) {
    if (y === null) {
      current = undefined
    }
    else if (current) {
      current.d += ` L${x} ${y}`
      current.end = x
    }
    else {
      current = { start: x, end: x, y, d: `M${x} ${y}` }
      paths.push(current)
    }
  }
  // Extend only the outer caps of a continuous run to the plot edges.
  // Interior gaps and isolated samples stay at their real centers.
  const first = paths[0]
  if (first && first.start !== first.end && first.start === columns.value[0]?.x) {
    first.start = 1
    first.d = `M1 ${first.y} ${first.d.replace('M', 'L')}`
  }
  const last = paths.at(-1)
  if (last && last.start !== last.end && last.end === columns.value.at(-1)?.x) {
    last.end = 399
    last.d += ' H399'
  }
  return paths
})

function hit(event: MouseEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  if (rect.width <= 0)
    return undefined
  const position = (event.clientX - rect.left) / rect.width
  return Math.max(0, Math.min(count.value - 1, Math.floor(position * count.value)))
}

function onKey(event: KeyboardEvent) {
  const last = count.value - 1
  let i = cursor.value
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      i = Math.max(0, i - 1)
      break
    case 'ArrowRight':
    case 'ArrowUp':
      i = Math.min(last, i + 1)
      break
    case 'Home':
      i = 0
      break
    case 'End':
      i = last
      break
    case ' ':
    case 'Enter':
      event.preventDefault()
      if (!event.repeat)
        emit('toggle', i)
      return
    default:
      return
  }
  event.preventDefault()
  emit('move', i)
}

// Only a native click commits; pointer events never cancel vertical scrolling.
let start: { x: number, y: number } | null = null
let dragged = false
function begin(event: PointerEvent) {
  start = { x: event.clientX, y: event.clientY }
  dragged = !event.isPrimary
}

function cancel() {
  dragged = true
  start = null
}

function track(event: PointerEvent) {
  if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8)
    dragged = true
  if (event.pointerType === 'mouse' && !event.buttons) {
    const index = hit(event)
    if (index !== undefined)
      emit('inspect', index)
  }
}

function select(event: MouseEvent) {
  if (event.detail && dragged)
    return
  const index = event.detail ? hit(event) : cursor.value
  if (index !== undefined)
    emit('toggle', index)
}
</script>

<template>
  <div
    class="ping-plot"
    :class="{ bars: !timeline }"
    role="slider"
    :tabindex="row.unavailable ? -1 : 0"
    :aria-disabled="!!row.unavailable"
    :aria-label="`${row.name} 延迟及丢包，左右键查看，回车固定，Esc 退出`"
    :aria-valuemin="1"
    :aria-valuemax="count"
    :aria-valuenow="cursor + 1"
    :aria-valuetext="description"
    :title="columns[cursor]?.mark === 'missing' ? description : undefined"
    @pointerdown="begin"
    @pointerenter="track"
    @pointermove="track"
    @pointerup="start = null"
    @pointercancel="cancel"
    @pointerleave="emit('inspect', -1)"
    @blur="emit('inspect', -1)"
    @keydown="onKey"
    @click.stop="select"
  >
    <svg v-memo="[columns, timeline]" aria-hidden="true" focusable="false" viewBox="0 0 400 43" preserveAspectRatio="none">
      <defs>
        <clipPath v-if="!timeline" :id="`${uid}-well`">
          <rect :width="barWidth" height="26" rx="3" />
        </clipPath>
        <linearGradient v-if="timeline" :id="`${uid}-fade`" x1="0" x2="0" y1="0" y2="1">
          <stop stop-color="var(--wave)" stop-opacity=".26" />
          <stop offset="1" stop-color="var(--wave)" stop-opacity=".015" />
        </linearGradient>
        <pattern v-if="!timeline" :id="`${uid}-gap`" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="var(--no-sample)" fill-opacity=".13" />
          <path
            d="M-1 1L1 -1M0 6L6 0M5 7L7 5" stroke="var(--no-sample)"
            stroke-opacity=".88" stroke-width="1.1" vector-effect="non-scaling-stroke"
          />
        </pattern>
      </defs>
      <g v-for="c in columns" :key="c.index" :data-mark="c.mark">
        <template v-if="timeline">
          <rect
            v-if="c.mark === 'outage' || c.mark === 'major' || c.mark === 'minor'"
            :x="c.x - step * 0.45" y="1" :width="step * 0.9" height="41" rx="3"
            fill="var(--mark)" opacity=".13"
          />
        </template>
        <template v-else>
          <rect
            v-if="c.severity === 'unreachable'" class="outage-well"
            :transform="`translate(${c.x - barWidth / 2} 13)`"
            :width="barWidth" height="26" rx="3" :clip-path="`url(#${uid}-well)`"
            vector-effect="non-scaling-stroke"
          />
          <rect
            v-else :x="c.x - barWidth / 2" y="13" :width="barWidth" height="26" rx="3"
            :fill="c.mark === 'missing' ? `url(#${uid}-gap)` : 'var(--rail)'"
            :opacity="c.mark === 'missing' ? 1 : 0.6"
          />
          <rect
            v-if="c.bar !== null" :data-latency="c.severity"
            :x="c.x - barWidth / 2" :y="38 - c.bar" :width="barWidth" :height="c.bar + 1" rx="2"
          />
        </template>
      </g>
      <template v-if="timeline">
        <g v-for="run in runs" :key="run.start">
          <circle v-if="run.start === run.end" :cx="run.start" :cy="run.y" r="2.3" fill="var(--wave)" />
          <template v-else>
            <path :d="`${run.d} L${run.end} 43 H${run.start} Z`" :fill="`url(#${uid}-fade)`" />
            <path :d="run.d" class="wave" vector-effect="non-scaling-stroke" />
          </template>
        </g>
      </template>
    </svg>
    <span
      v-for="band in gapBands" :key="band.start" aria-hidden="true" class="trend-gap-band"
      :style="{ left: `${band.start * columnPercent}%`, width: `${(band.end - band.start) * columnPercent}%` }"
    />
    <span
      v-if="active >= 0" aria-hidden="true" class="cursor"
      :class="{ pinned, 'over-outage': !timeline && columns[active]?.mark === 'outage' }"
      :style="{ left: `${active * columnPercent}%`, width: `${columnPercent}%` }"
    />
    <template v-for="c in columns" :key="c.index">
      <svg
        v-if="c.gap" class="trend-gap" :class="{ selected: active === c.index }"
        aria-hidden="true" focusable="false" viewBox="0 0 8 8"
        :style="{ left: c.center, maxWidth: `${columnPercent * 0.86}%` }"
      >
        <circle cx="4" cy="4" r="3" fill="var(--panel)" />
        <path d="M2.7 4h2.6" stroke-linecap="round" />
      </svg>
      <Icon
        v-else-if="c.mark === 'outage'"
        :icon="pingCardIcons.barOutage"
        :class="timeline ? 'trend-outage' : 'bar-outage'" :data-mark="c.mark" aria-hidden="true" focusable="false"
        :style="{ left: c.center, maxWidth: `${columnPercent}%` }"
      />
      <i
        v-else-if="c.mark === 'minor' || c.mark === 'major' || (!timeline && c.mark === 'missing')"
        aria-hidden="true" class="symbol" :data-mark="c.mark"
        :style="{ left: c.center, top: timeline ? `${(c.y ?? 21.5) / 43 * 100}%` : '14%' }"
      />
    </template>
  </div>
</template>
