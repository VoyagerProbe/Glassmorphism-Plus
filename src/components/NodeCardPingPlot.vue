<script setup lang="ts">
import type { PingRow, PingView } from '@/utils/nodeCardPingModes'
import { Icon } from '@iconify/vue'
import { computed, ref, useId } from 'vue'
import { pingCardIcons } from '@/constants/pingCardIcons'
import { timelineBands, timelineRuns } from '@/utils/nodeCardPingCurve'
import { timelineScale } from '@/utils/nodeCardPingModes'
import NodeCardPingOutages from './NodeCardPingOutages.vue'

const props = defineProps<{
  row: PingRow
  mode: PingView
  ceiling: number
  active: number
  detail: number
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
  const cell = props.row.details[props.detail] ?? props.row.buckets[cursor.value]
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
  const bands = timeline.value ? timelineBands(buckets, props.row.sample === 'waiting') : null
  return buckets.map((cell, index) => ({
    index,
    mark: cell.mark,
    band: bands?.get(index),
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

// Keep the same 400 × 43 projection as the waveform. The light offsets are
// defined relative to a 36px-tall plot, not to a particular card density.
const unitY = 43 / 36
const glows = computed(() => {
  const losses = columns.value.filter(c => c.band?.state === 'loss')
  return losses.map(({ index, band }, i) => {
    const end = band!.end
    const left = edge(index)
    const width = edge(end) - left
    const ys = columns.value.slice(index, end).map(c => c.y!)
    const high = Math.min(...ys)
    const low = Math.max(...ys)
    // A single normal cell between runs separates their clips, not their intensity.
    const isolated = end === index + 1
      && (losses[i - 1]?.band?.end ?? -Infinity) < index - 1
      && (losses[i + 1]?.index ?? Infinity) > index + 2
    return {
      clip: `${uid}-light-${index}`,
      left,
      width,
      isolated,
      top: Math.max(unitY, high - 5.8 * unitY),
      cy: (high + low) / 2 + 1.5 * unitY,
      ry: (low - high) / 2 + (isolated ? 7 : 6) * unitY,
    }
  })
})

const outages = computed(() => columns.value.flatMap(({ index, band }) => {
  if (band?.state !== 'outage')
    return []
  const first = props.row.buckets[index]!.period!
  const last = props.row.buckets[band.end - 1]!.period!
  return [{
    start: index,
    end: band.end,
    left: edge(index),
    right: edge(band.end),
    label: `${(last.end - first.start) / 60000}m`,
  }]
}))

// A cursor always identifies a single cell. Only its outline follows the
// merged outage on this particular lane; a sibling may still have a reading.
const overOutage = computed(() => timeline.value && columns.value[props.active]?.mark === 'outage')
const pinnedRun = computed(() => props.pinned && overOutage.value
  ? outages.value.find(span => span.start <= props.active && props.active < span.end)?.start
  : undefined)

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
        <linearGradient v-if="timeline" :id="`${uid}-fade`" x1="0" x2="0" y1="0" y2="1">
          <stop stop-color="var(--wave)" stop-opacity=".26" />
          <stop offset="1" stop-color="var(--wave)" stop-opacity=".015" />
        </linearGradient>
        <template v-if="timeline && glows.length">
          <linearGradient :id="`${uid}-glow`" x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="var(--orange)" stop-opacity="0" />
            <stop offset=".25" stop-color="var(--orange)" stop-opacity=".56" />
            <stop offset=".49" stop-color="var(--orange)" stop-opacity=".42" />
            <stop offset=".82" stop-color="var(--orange)" stop-opacity=".14" />
            <stop offset="1" stop-color="var(--orange)" stop-opacity="0" />
          </linearGradient>
          <radialGradient :id="`${uid}-beam`">
            <stop stop-color="var(--orange)" stop-opacity=".98" />
            <stop offset=".38" stop-color="var(--orange)" stop-opacity=".68" />
            <stop offset=".74" stop-color="var(--orange)" stop-opacity=".22" />
            <stop offset="1" stop-color="var(--orange)" stop-opacity="0" />
          </radialGradient>
          <clipPath v-for="light in glows" :id="light.clip" :key="light.clip">
            <rect :x="light.left" :width="light.width" height="43" rx="1.3" :ry="1.3 * unitY" />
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
          :x="edge(c.index)" :width="edge(c.band.end) - edge(c.index)" y="2" height="39" :rx="radius"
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
        <template v-for="run in runs" :key="run.start">
          <path v-if="run.start !== run.end" :d="`${run.d} L${run.end} 43 H${run.start} Z`" :fill="`url(#${uid}-fade)`" />
        </template>
        <g v-for="light in glows" :key="light.clip" :clip-path="`url(#${light.clip})`" :opacity="light.isolated ? 1 : 0.79">
          <rect
            data-band="loss" :x="light.left" :width="light.width" :y="light.top" :height="43 - light.top"
            :fill="`url(#${uid}-glow)`"
          />
          <ellipse
            :cx="light.left + light.width / 2" :cy="light.cy" :rx="light.width * 0.69" :ry="light.ry"
            :fill="`url(#${uid}-beam)`" :opacity="light.isolated ? 0.98 : 0.74"
          />
        </g>
        <template v-for="run in runs" :key="run.start">
          <line
            v-if="run.start === run.end" class="wave" vector-effect="non-scaling-stroke"
            :x1="run.start - step * 0.36" :x2="run.start + step * 0.36" :y1="run.y" :y2="run.y"
          />
          <path v-else :d="run.d" class="wave" vector-effect="non-scaling-stroke" />
        </template>
        <NodeCardPingOutages v-if="outages.length" :spans="outages" :pinned-run="pinnedRun" />
      </template>
    </svg>
    <span
      v-if="active >= 0" aria-hidden="true" class="cursor"
      :class="{ pinned, 'outage-guide': overOutage, 'over-outage': !timeline && columns[active]?.mark === 'outage' }"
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
