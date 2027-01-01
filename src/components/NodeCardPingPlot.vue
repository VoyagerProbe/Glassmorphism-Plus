<script setup lang="ts">
import type { timelineBands } from '@/utils/nodeCardPingCurve'
import type { PingRow, PingView } from '@/utils/nodeCardPingModes'
import { Icon } from '@iconify/vue'
import { computed, ref, useId } from 'vue'
import { pingCardIcons } from '@/constants/pingCardIcons'
import { timelineRuns, timelineStrokeRanges } from '@/utils/nodeCardPingCurve'
import { timelineScale } from '@/utils/nodeCardPingModes'
import NodeCardPingOutages from './NodeCardPingOutages.vue'

const props = defineProps<{
  row: PingRow
  mode: PingView
  ceiling: number
  active: number
  detail: number
  pinned: boolean
  primary: boolean
  bands?: ReturnType<typeof timelineBands>
  pinnedRun?: number
  duration: string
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
  const cell = props.row.details[props.detail] ?? props.row.buckets[cursor.value]
  return cell?.period ? `${cell.period.full}，${cell.detail}${props.duration}` : props.row.state || '—'
})

// SVG, cursor, keyboard and hit detection all use the projected row length.
const step = computed(() => 400 / count.value)
const columnPercent = computed(() => 100 / count.value)
const barWidth = computed(() => step.value * 0.74)
const plotTop = 7
const plotBottom = 43 - plotTop
const areaBottom = 43 * 35.65 / 36
const bandBounds = { y: 2, height: 39 } as const
const columns = computed(() => {
  const buckets = props.row.buckets
  const scale = timeline.value ? timelineScale(buckets) : null
  return buckets.map((cell, index) => ({
    index,
    mark: cell.mark,
    band: props.bands?.get(index),
    period: cell.period,
    left: edge(index),
    right: edge(index + 1),
    missing: cell.confirmedMissing,
    severity: cell.severity,
    center: `${(index + 0.5) * columnPercent.value}%`,
    x: step.value * (index + 0.5),
    y: scale && cell.latency !== null
      ? plotBottom - (cell.latency - scale.bottom) / scale.span * (plotBottom - plotTop)
      : null,
    bar: !timeline.value && cell.latency !== null ? cell.latency / props.ceiling * 25 : null,
  }))
})

const plot = ref<HTMLElement | null>(null)
const radius = computed(() => Math.min(2.3, step.value / 4))

function edge(index: number) {
  return 400 * index / count.value
}

// An empty title also blocks inherited browser tooltips over event bars.
// Keep the full breakdown in aria-valuetext and the trend's gap hint intact.
const plotTitle = computed(() => {
  if (!timeline.value)
    return ''
  return columns.value[cursor.value]?.mark === 'missing' ? description.value : undefined
})

const runs = computed(() => timelineRuns(columns.value))

const strokes = computed(() => timelineStrokeRanges(columns.value))

const outages = computed(() => columns.value.flatMap(({ index, left, band }) =>
  band?.state === 'outage' ? [{ start: index, left, right: edge(band.end) }] : [],
))

const overOutage = computed(() => timeline.value && columns.value[props.active]?.mark === 'outage')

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
    ref="plot"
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
    :title="plotTitle"
    @pointerdown="begin"
    @pointerenter="track"
    @pointermove="track"
    @pointerup="start = null"
    @pointercancel="cancel"
    @pointerleave="emit('inspect', -1)"
    @focus="!timeline && plot?.matches(':focus-visible') && emit('inspect', cursor)"
    @blur="emit('inspect', -1)"
    @keydown="onKey"
    @click.stop="select"
  >
    <svg v-memo="[columns, timeline, pinnedRun]" aria-hidden="true" focusable="false" viewBox="0 0 400 43" preserveAspectRatio="none">
      <defs>
        <clipPath v-if="!timeline" :id="`${uid}-well`">
          <rect :width="barWidth" height="26" rx="3" />
        </clipPath>
        <linearGradient v-if="timeline" :id="`${uid}-fade`" gradientUnits="objectBoundingBox" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="var(--trend-area)" stop-opacity=".38" />
          <stop offset=".32" stop-color="var(--trend-area)" stop-opacity=".27" />
          <stop offset=".74" stop-color="var(--trend-area)" stop-opacity=".115" />
          <stop offset="1" stop-color="var(--trend-area)" stop-opacity=".012" />
        </linearGradient>
        <template v-if="timeline && strokes.length > 1">
          <clipPath v-for="layer in strokes" :id="`${uid}-${layer.kind}`" :key="layer.kind">
            <rect
              v-for="span in layer.spans" :key="span.start"
              :x="edge(span.start)" :width="edge(span.end) - edge(span.start)" height="43"
            />
          </clipPath>
        </template>
        <pattern :id="`${uid}-gap`" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="var(--no-sample)" fill-opacity=".13" />
          <path
            d="M-1 1L1 -1M0 6L6 0M5 7L7 5" stroke="var(--no-sample)"
            stroke-opacity=".88" stroke-width="1.1" vector-effect="non-scaling-stroke"
          />
        </pattern>
      </defs>
      <g v-for="c in columns" :key="c.index" :data-mark="c.mark">
        <rect
          v-if="c.band?.state === 'waiting' || c.band?.state === 'missing'"
          :data-band="c.band.state" :class="{ 'whole-window': c.index === 0 && c.band.end === count }"
          :x="edge(c.index)" :width="edge(c.band.end) - edge(c.index)" :y="bandBounds.y" :height="bandBounds.height" :rx="radius"
          :fill="c.band.state === 'missing' ? `url(#${uid}-gap)` : undefined"
        />
        <template v-else-if="!timeline">
          <rect
            v-if="c.severity === 'unreachable'" class="outage-well"
            :transform="`translate(${c.x - barWidth / 2} 13)`"
            :width="barWidth" height="26" rx="3" :clip-path="`url(#${uid}-well)`"
            vector-effect="non-scaling-stroke"
          />
          <rect
            v-else :x="c.x - barWidth / 2" y="13" :width="barWidth" height="26" rx="3"
            :fill="c.missing ? `url(#${uid}-gap)` : 'var(--rail)'"
            :opacity="c.missing ? 1 : 0.6"
          />
          <rect
            v-if="c.bar !== null" :data-latency="c.severity"
            :x="c.x - barWidth / 2" :y="38 - c.bar" :width="barWidth" :height="c.bar + 1" rx="2"
          />
        </template>
      </g>
      <template v-if="timeline">
        <path
          v-for="run in runs" :key="run.start"
          :d="`${run.d} V${areaBottom} H${run.start} Z`" :fill="`url(#${uid}-fade)`"
        />
        <g
          v-for="layer in strokes" :key="layer.kind" :data-stroke="layer.kind"
          :clip-path="strokes.length > 1 ? `url(#${uid}-${layer.kind})` : undefined"
        >
          <path v-for="run in runs" :key="run.start" :d="run.d" class="wave" vector-effect="non-scaling-stroke" />
        </g>
      </template>
    </svg>
    <NodeCardPingOutages v-if="timeline && outages.length" :spans="outages" :band="bandBounds" :pinned-run="pinnedRun" />
    <span
      v-if="active >= 0" aria-hidden="true" class="cursor"
      :class="{ pinned, 'linked': pinned && !primary, 'outage-guide': overOutage, 'over-outage': !timeline && columns[active]?.mark === 'outage' }"
      :style="{ left: `${active * columnPercent}%`, width: `${columnPercent}%` }"
    />
    <template v-if="!timeline">
      <template v-for="c in columns" :key="c.index">
        <Icon
          v-if="c.mark === 'outage'"
          :icon="pingCardIcons.barOutage"
          class="bar-outage" :data-mark="c.mark" aria-hidden="true" focusable="false"
          :style="{ left: c.center, maxWidth: `${columnPercent}%` }"
        />
        <i
          v-else-if="c.mark === 'minor' || c.mark === 'major' || c.mark === 'missing'"
          aria-hidden="true" class="symbol" :data-mark="c.mark"
          :style="{ left: c.center, top: '14%' }"
        />
      </template>
    </template>
  </div>
</template>
