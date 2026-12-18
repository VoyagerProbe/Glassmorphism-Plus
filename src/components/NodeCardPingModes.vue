<script setup lang="ts">
import type { PingLane, PingRow, PingView } from '@/utils/nodeCardPingModes'
import { Icon } from '@iconify/vue'
import { computed, ref } from 'vue'
import NodeCardPingEvents from '@/components/NodeCardPingEvents.vue'
import NodeCardPingInfo from '@/components/NodeCardPingInfo.vue'
import NodeCardPingName from '@/components/NodeCardPingName.vue'
import NodeCardPingPlot from '@/components/NodeCardPingPlot.vue'
import PingMetricMarker from '@/components/PingMetricMarker.vue'
import { usePingCardLabels, usePingDisplayClock } from '@/composables/useNodeCardPingMode'
import { usePingCursor } from '@/composables/usePingCursor'
import { pingCardIcons } from '@/constants/pingCardIcons'
import { useAppStore } from '@/stores/app'
import { timelineBands } from '@/utils/nodeCardPingCurve'
import { overview, projectPingLanes } from '@/utils/nodeCardPingModes'

const props = defineProps<{
  nodeUuid: string
  lanes: PingLane[]
  mode: PingView
  size: 'mini' | 'compact' | 'comfortable' | 'large'
  online: boolean
}>()
const emit = defineEmits<{
  open: [taskId?: number]
  unavailable: []
}>()
const root = ref<HTMLElement | null>(null)
const appStore = useAppStore()
const labels = usePingCardLabels(() => appStore.lang)
const timeline = computed(() => props.mode === 'timeline')
const clock = usePingDisplayClock(() => appStore.nodeCardPingWindow)
const model = computed<ReturnType<typeof projectPingLanes>>(previous =>
  projectPingLanes(props.lanes, appStore.nodeCardPingWindow, clock.value, props.online, previous?.rows, labels.value.missing))
function lineSource(lane: PingLane) {
  return JSON.stringify([props.nodeUuid, lane.key, lane.nodeUuid, lane.taskId, lane.createdAt])
}

const identity = computed(() => JSON.stringify([props.nodeUuid, appStore.nodeCardPingWindow, appStore.publicSettings?.ping_record_preserve_time, props.lanes[0]?.eventSession, ...props.lanes.map(lane => timeline.value ? lineSource(lane) : lane.key)]))
const { index, detailIndex, cursor, pinned, clear, inspect, move, toggle } = usePingCursor(root, model, () => identity.value)
const period = computed(() => index.value >= 0 ? cursor.value : null)

function reading(row: PingRow) {
  const selected = period.value
  if (!selected)
    return row.summary
  if (selected.detail)
    return row.details[detailIndex.value] ?? row.summary
  const bar = row.buckets[index.value]
  if (bar?.period?.start === selected.start)
    return bar
  // The overview grid rolls one base slot at a time. A fixed absolute
  // interval can now straddle two bars: never silently select a new span.
  const cells = row.details.filter(cell => cell.period && cell.period.start >= selected.start && cell.period.end <= selected.end)
  return cells.length ? overview(cells) : row.summary
}

// Build once per projection. Mouse moves only select a reading; the artwork
// and pinned duration share the exact same half-open outage bands.
const lines = computed(() => model.value.rows.map(row => ({
  row,
  source: timeline.value ? lineSource(row) : undefined,
  bands: timeline.value ? timelineBands(row.buckets, row.sample === 'waiting') : undefined,
})))

const displayRows = computed(() => lines.value.map((line) => {
  const { row, source, bands } = line
  const value = reading(row)
  const pin = pinned.value
  const selected = row.buckets[index.value]
  const primary = !!pin && pin.source === source
  let outageStart: number | undefined
  let duration = ''
  if (primary && bands && selected?.mark === 'outage' && selected.period?.start === pin.start && selected.period.end === pin.end) {
    for (const [start, band] of bands) {
      if (band.state !== 'outage' || start > index.value || index.value >= band.end)
        continue
      outageStart = start
      const first = row.buckets[start]!.period!
      const last = row.buckets[band.end - 1]!.period!
      const minutes = (last.end - first.start) / 60000
      if (Number.isInteger(minutes) && minutes > 0)
        duration = ` ${minutes}m`
      break
    }
  }
  return { ...line, value, primary, outageStart, duration }
}))

function showWaiting(row: PingRow) {
  return timeline.value && row.sample === 'waiting' && (!period.value || index.value === row.buckets.length - 1)
}

function open(taskId?: number) {
  clear()
  emit('open', taskId)
}

function taskLabel(row: PingRow) {
  if (row.unavailable)
    return row.unavailable
  const healthy = row.healthy ? labels.value.healthy : ''
  if (showWaiting(row))
    return [row.name, labels.value.waiting, row.lossCount ? `${row.lossCount} 格丢包` : healthy, '打开完整 Ping 图表'].join('，')
  if (timeline.value && !row.lossCount) {
    const state = row.current.currentUnreachable ? row.current.accessibleStatusText : row.state
    return [row.name, state, healthy, '打开完整 Ping 图表'].filter(Boolean).join('，')
  }
  const status = row.taskId === undefined || row.hideStatus ? row.state : row.current.accessibleStatusText
  const count = row.lossCount ? `${row.lossCount} 格丢包` : undefined
  return [row.name, status, count, '打开完整 Ping 图表'].filter(Boolean).join('，')
}
</script>

<template>
  <section
    :key="mode"
    ref="root"
    class="ping-monitor"
    :class="{ 'opacity-60': !online }"
    :data-view="mode"
    :data-size="size"
    :aria-label="timeline ? labels.trend : '事件表'"
    @click.stop
    @keydown.esc.stop="clear"
  >
    <div class="monitor-body">
      <div class="monitor-head">
        <button
          type="button" class="range"
          :title="`${period?.full || model.rangeTitle} 打开完整 Ping 图表`"
          :aria-label="`${period?.full || model.rangeTitle} 打开完整 Ping 图表`"
          @click="open()"
        >
          <Icon :icon="pingCardIcons.clock" />
          <span>{{ period?.label || model.rangeLabel }}</span>
          <span v-if="period" class="cursor-label">{{ pinned ? '已固定' : '时段' }}</span>
          <Icon v-else :icon="pingCardIcons.chart" />
        </button>
        <button v-if="pinned" type="button" class="unlock" aria-label="取消固定时段" @click="clear">
          <Icon :icon="pingCardIcons.close" />
        </button>
        <div v-if="timeline" class="monitor-legend" aria-hidden="true">
          <span><PingMetricMarker metric="latency" summary />{{ period ? '时段延迟' : '平均延迟' }}</span>
          <span><PingMetricMarker metric="loss" summary />丢包率</span>
        </div>
        <span v-else class="monitor-legend">柱高表示延迟</span>
      </div>

      <div
        :class="timeline ? 'timeline' : 'matrix surface'"
        :style="timeline ? { '--lane-count': model.rows.length } : undefined"
      >
        <div v-if="!timeline" class="columns captions">
          <span>线路</span><span>延迟走势</span>
          <span>{{ period ? '时段延迟' : '平均延迟' }}</span><span>丢包率</span>
        </div>
        <div
          v-for="{ row, value, source, bands, primary, outageStart, duration } in displayRows"
          :key="JSON.stringify([nodeUuid, row.key])"
          class="lane"
          :class="timeline ? 'surface' : 'columns'"
          :data-task="row.taskId"
        >
          <NodeCardPingName
            v-if="!timeline && row.taskId !== undefined"
            :row="row" :task-id="row.taskId" :label="taskLabel(row)"
            :waiting-label="row.eventPending ? labels.waiting : undefined"
            @open="open(row.taskId)"
          />
          <button
            v-else
            class="line-title"
            type="button"
            :aria-label="taskLabel(row)"
            :title="timeline ? taskLabel(row) : undefined"
            @click="row.unavailable ? emit('unavailable') : open()"
          >
            <i
              v-if="row.taskId !== undefined"
              class="node-card-ping-status-dot"
              :class="row.gapLabel ? 'no-sample-dot' : row.current.statusClass"
              aria-hidden="true"
            />
            <span class="line-name truncate">{{ row.name }}</span>
            <span v-if="showWaiting(row)" class="wait-tag">
              <span>{{ labels.waiting }}</span>
              <Icon :icon="pingCardIcons.clock" aria-hidden="true" />
            </span>
            <span v-if="timeline && row.lossCount > 2" class="loss-count">
              {{ row.lossCount }}<span> 格丢包</span>
            </span>
            <span
              v-if="!row.unavailable && row.state && !showWaiting(row)"
              class="line-state" :class="{ 'no-sample-value': row.gapLabel }"
            >{{ row.state }}</span>
          </button>
          <NodeCardPingPlot
            :row="row" :mode="mode" :ceiling="model.ceiling"
            :active="index" :detail="detailIndex" :pinned="!!pinned"
            :bands="bands" :primary="primary" :pinned-run="outageStart" :duration="duration"
            @inspect="inspect" @toggle="toggle($event, false, source)" @move="move($event, source)"
          />
          <span class="number latency">
            <PingMetricMarker v-if="timeline" metric="latency" summary />
            <span class="metric-value" :data-tone="value.latencyTone">{{ value.latencyLabel }}{{ duration }}</span>
          </span>
          <span class="number loss">
            <PingMetricMarker v-if="timeline" metric="loss" summary />
            <span class="metric-value" :data-tone="value.lossTone" :data-ping-loss-ink="value.lossInk">{{ value.lossLabel }}</span>
          </span>
          <NodeCardPingInfo
            v-if="timeline && row.taskId !== undefined"
            :task-id="row.taskId" :task-name="row.name"
            :current="row.current" :snapshot="row.snapshot" :hide-status="row.hideStatus"
            :gap-label="row.gapLabel" :average-unreachable="row.summary.mark === 'outage'"
          />
        </div>
        <div :class="timeline ? 'time-footer' : 'columns'">
          <div class="ticks" :class="{ 'with-seconds': model.ticks[0]?.length === 8 }" :title="model.rangeTitle">
            <span v-for="(tick, i) in model.ticks" :key="i">{{ tick }}</span>
          </div>
        </div>
      </div>

      <NodeCardPingEvents
        v-if="!timeline"
        :key="identity"
        :title="labels.traditional ? '異常記錄表' : '异常记录表'"
        :rows="model.rows" :selection="period" :pinned="!!pinned"
        :empty-state="model.emptyState" :healthy-label="labels.healthy"
        :missing-label="labels.missing"
        @inspect="inspect($event, true)" @toggle="toggle($event, true)"
      />
    </div>
  </section>
</template>

<style src="../styles/node-card-ping-modes.css"></style>
